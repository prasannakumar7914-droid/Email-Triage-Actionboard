"""REST API endpoints for Smart Email Triage & Action Board System."""

from datetime import datetime, timedelta
import io
import json
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
import pandas as pd
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    ApplicationSetting,
    Email,
    EmailThread,
    ReplyDraft,
    SLAConfiguration,
    Ticket,
    TicketHistory,
    utc_now,
)
from ..sample_data import build_sample_inbox_emails
from ..schemas import (
    BulkUploadResponse,
    EmailIngestRequest,
    EmailOut,
    EmailProcessResponse,
    SLAConfigOut,
    SLAConfigUpdateRequest,
    SettingItemOut,
    SettingsUpdateRequest,
    ThreadOut,
    TicketDetailOut,
    TicketHistoryOut,
    TicketStatusUpdateRequest,
    TicketSummaryOut,
    TicketUpdateRequest,
    ReplyDraftOut,
)
from ..services.reply_generator import generate_contextual_reply
from ..services.sla_engine import (
    compute_remaining_and_elapsed,
    evaluate_and_escalate_tickets,
    get_sla_rule_for_ticket,
    recalculate_ticket_sla_deadlines,
    seed_sla_configurations,
)
from ..services.triage_pipeline import (
    get_settings_map,
    process_incoming_email,
    seed_application_settings,
)

router = APIRouter(prefix="/api", tags=["triage"])

VALID_CATEGORIES = {"BUG REPORT", "REFUND REQUEST", "GENERAL INQUIRY", "SPAM"}
VALID_URGENCIES = {"CRITICAL", "HIGH", "MEDIUM", "LOW"}
VALID_STATUSES = {"NEW", "DRAFT READY", "TICKET CREATED", "RESOLVED"}
URGENCY_SORT_ORDER = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}


def _parse_json_list(raw: str) -> List[str]:
    try:
        val = json.loads(raw or "[]")
        return val if isinstance(val, list) else []
    except Exception:
        return []


def _serialize_email(email: Email) -> EmailOut:
    return EmailOut(
        id=email.id,
        message_uid=email.message_uid,
        sender_name=email.sender_name,
        sender_email=email.sender_email,
        subject=email.subject,
        body=email.body,
        received_at=email.received_at,
        processed_at=email.processed_at,
        predicted_category=email.predicted_category,
        final_category=email.final_category,
        classification_confidence=email.classification_confidence,
        needs_manual_review=email.needs_manual_review,
        reasoning_tags=_parse_json_list(email.reasoning_tags),
        detected_keywords=_parse_json_list(email.detected_keywords),
        sentiment=email.sentiment,
        sentiment_score=email.sentiment_score,
        urgency=email.urgency,
        priority_score=email.priority_score,
        urgency_reason=email.urgency_reason,
        extracted_customer_name=email.extracted_customer_name,
        extracted_order_id=email.extracted_order_id,
        extracted_account_id=email.extracted_account_id,
        issue_summary=email.issue_summary,
        requested_action=email.requested_action,
        is_duplicate=email.is_duplicate,
        is_follow_up=email.is_follow_up,
        similarity_score=email.similarity_score,
        match_reason=email.match_reason,
        ingestion_source=email.ingestion_source,
        ticket_id=email.ticket_id,
        ticket_code=email.ticket.ticket_code if email.ticket else None,
        thread_id=email.thread_id,
    )


def _serialize_ticket_summary(ticket: Ticket, now: Optional[datetime] = None) -> TicketSummaryOut:
    rem_sec, elapsed_pct = compute_remaining_and_elapsed(ticket, now=now)
    return TicketSummaryOut(
        id=ticket.id,
        ticket_code=ticket.ticket_code,
        subject=ticket.subject,
        customer_name=ticket.customer_name,
        customer_email=ticket.customer_email,
        order_id=ticket.order_id,
        account_id=ticket.account_id,
        issue_summary=ticket.issue_summary,
        requested_action=ticket.requested_action,
        category=ticket.category,
        sentiment=ticket.sentiment,
        urgency=ticket.urgency,
        priority_score=ticket.priority_score,
        urgency_reason=ticket.urgency_reason,
        status=ticket.status,
        needs_manual_review=ticket.needs_manual_review,
        review_reason=ticket.review_reason,
        email_count=ticket.email_count,
        duplicate_prevented_count=ticket.duplicate_prevented_count,
        created_at=ticket.created_at,
        last_activity_at=ticket.last_activity_at,
        resolved_at=ticket.resolved_at,
        sla_duration_hours=ticket.sla_duration_hours,
        sla_deadline=ticket.sla_deadline,
        sla_status=ticket.sla_status,
        sla_escalated=ticket.sla_escalated,
        remaining_seconds=rem_sec,
        elapsed_percentage=elapsed_pct,
        thread_id=ticket.thread_id,
    )


def _parse_datetime(raw_val) -> Optional[datetime]:
    if raw_val is None or (isinstance(raw_val, float) and pd.isna(raw_val)):
        return None
    text = str(raw_val).strip()
    if not text or text.lower() in {"nan", "nat", "none", ""}:
        return None
    try:
        dt = pd.to_datetime(text, utc=True)
        return dt.to_pydatetime().replace(tzinfo=None)
    except Exception:
        return None


@router.post("/emails/process", response_model=EmailProcessResponse)
def process_single_email(payload: EmailIngestRequest, db: Session = Depends(get_db)):
    """Ingest and triage a single customer email."""
    result = process_incoming_email(db, payload)
    now = utc_now()
    return EmailProcessResponse(
        email=_serialize_email(result["email"]),
        ticket=_serialize_ticket_summary(result["ticket"], now=now) if result["ticket"] else None,
        action_taken=result["action_taken"],
        duplicate_prevented=result["duplicate_prevented"],
        follow_up_merged=result["follow_up_merged"],
        message=result["message"],
    )


@router.post("/emails/upload", response_model=BulkUploadResponse)
async def bulk_upload_emails(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Process bulk emails from a CSV or JSON file with validation and summary counts."""
    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    records: List[Dict] = []
    source_type = "csv"

    if filename.endswith(".json"):
        source_type = "json"
        try:
            parsed = json.loads(raw_bytes.decode("utf-8-sig"))
            if isinstance(parsed, dict) and "emails" in parsed:
                parsed = parsed["emails"]
            if not isinstance(parsed, list):
                raise HTTPException(
                    status_code=400,
                    detail="JSON must be an array of email objects or an object with an 'emails' array.",
                )
            records = parsed
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON file: {exc}")
    elif filename.endswith(".csv"):
        source_type = "csv"
        try:
            df = pd.read_csv(io.BytesIO(raw_bytes))
            df.columns = [str(c).strip().lower() for c in df.columns]
            records = df.to_dict(orient="records")
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid CSV file: {exc}")
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format. Please upload a .csv or .json file.")

    total_detected = len(records)
    successfully_processed = 0
    new_tickets_created = 0
    duplicates_prevented = 0
    failed_records = 0
    errors: List[str] = []

    for idx, row in enumerate(records, start=1):
        try:
            # Normalize keys flexibly
            norm = {str(k).strip().lower(): v for k, v in (row or {}).items()}
            sender_email = str(norm.get("sender_email") or norm.get("email") or norm.get("from") or "").strip()
            subject = str(norm.get("subject") or "").strip()
            body = str(norm.get("body") or norm.get("message") or norm.get("content") or "").strip()
            sender_name = str(norm.get("sender_name") or norm.get("name") or "Not Provided").strip()
            if sender_name.lower() in {"nan", "none", ""}:
                sender_name = "Not Provided"

            if not sender_email or sender_email.lower() == "nan" or "@" not in sender_email:
                raise ValueError("Missing or invalid sender_email")
            if not subject or subject.lower() == "nan":
                raise ValueError("Missing subject")
            if not body or body.lower() == "nan":
                raise ValueError("Missing email body")

            received_at = _parse_datetime(norm.get("received_at") or norm.get("timestamp") or norm.get("date"))
            req = EmailIngestRequest(
                sender_name=sender_name,
                sender_email=sender_email,
                subject=subject,
                body=body,
                received_at=received_at,
                ingestion_source=source_type,
            )
            res = process_incoming_email(db, req)
            successfully_processed += 1
            if res["action_taken"] == "NEW_TICKET_CREATED":
                new_tickets_created += 1
            elif res["duplicate_prevented"]:
                duplicates_prevented += 1
        except Exception as exc:
            failed_records += 1
            errors.append(f"Row {idx}: {exc}")

    return BulkUploadResponse(
        total_detected=total_detected,
        successfully_processed=successfully_processed,
        new_tickets_created=new_tickets_created,
        duplicates_prevented=duplicates_prevented,
        failed_records=failed_records,
        errors=errors[:20],
    )


@router.post("/emails/load-samples")
def load_sample_inbox(db: Session = Depends(get_db)):
    """
    Idempotently load the 54-email synthetic customer-support dataset.
    Does not insert duplicate sample records on repeated clicks.
    """
    seed_sla_configurations(db)
    seed_application_settings(db)
    samples = build_sample_inbox_emails()

    inserted = 0
    skipped = 0
    new_tickets = 0
    duplicates_prevented = 0

    for item in samples:
        uid = item["message_uid"]
        if db.query(Email).filter(Email.message_uid == uid).first():
            skipped += 1
            continue

        demo_status = item.get("demo_status")
        resolved_at = None
        if demo_status == "RESOLVED":
            resolved_at = item["received_at"] + timedelta(hours=3)

        req = EmailIngestRequest(
            sender_name=item["sender_name"],
            sender_email=item["sender_email"],
            subject=item["subject"],
            body=item["body"],
            received_at=item["received_at"],
            message_uid=uid,
            ingestion_source="sample",
        )
        res = process_incoming_email(
            db,
            req,
            initial_status_override=demo_status,
            resolved_at_override=resolved_at,
        )
        inserted += 1
        if res["action_taken"] == "NEW_TICKET_CREATED":
            new_tickets += 1
        elif res["duplicate_prevented"]:
            duplicates_prevented += 1

    evaluate_and_escalate_tickets(db)

    return {
        "total_samples": len(samples),
        "newly_loaded": inserted,
        "already_loaded_skipped": skipped,
        "new_tickets_created": new_tickets,
        "duplicates_prevented": duplicates_prevented,
        "message": (
            f"Loaded {inserted} sample emails ({new_tickets} tickets, {duplicates_prevented} duplicates/follow-ups merged)."
            if inserted > 0
            else f"All {len(samples)} sample inbox emails are already loaded (0 duplicates inserted)."
        ),
    }


@router.get("/emails", response_model=List[EmailOut])
def list_emails(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    sentiment: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """List ingested emails with optional search and category/sentiment filters."""
    query = db.query(Email).order_by(Email.received_at.desc(), Email.id.desc())
    if category and category != "ALL":
        query = query.filter(Email.final_category == category)
    if sentiment and sentiment != "ALL":
        query = query.filter(Email.sentiment == sentiment)

    emails = query.all()
    if search:
        q = search.lower().strip()
        emails = [
            e
            for e in emails
            if q in e.subject.lower()
            or q in e.body.lower()
            or q in e.sender_email.lower()
            or q in e.sender_name.lower()
            or q in e.extracted_order_id.lower()
        ]
    return [_serialize_email(e) for e in emails]


@router.patch("/emails/{email_id}/category", response_model=EmailOut)
def update_email_category(
    email_id: int,
    payload: Dict[str, str],
    db: Session = Depends(get_db),
):
    """Manually override an email's predicted category and sync linked ticket."""
    new_cat = (payload.get("category") or "").strip().upper()
    if new_cat not in VALID_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Invalid category. Choose from {sorted(VALID_CATEGORIES)}")

    email = db.query(Email).filter(Email.id == email_id).first()
    if not email:
        raise HTTPException(status_code=404, detail="Email not found")

    old_cat = email.final_category
    email.final_category = new_cat
    email.needs_manual_review = False

    if email.ticket_id:
        ticket = db.query(Ticket).filter(Ticket.id == email.ticket_id).first()
        if ticket and new_cat != "SPAM":
            ticket.category = new_cat
            ticket.needs_manual_review = False
            hours, _ = get_sla_rule_for_ticket(db, new_cat, ticket.base_urgency)
            ticket.sla_duration_hours = hours
            ticket.sla_deadline = ticket.created_at + timedelta(hours=hours)
            db.add(
                TicketHistory(
                    ticket_id=ticket.id,
                    action_type="CATEGORY_UPDATED",
                    description=f"Category manually corrected from {old_cat} to {new_cat}.",
                    old_value=old_cat,
                    new_value=new_cat,
                )
            )
    elif old_cat == "SPAM" and new_cat != "SPAM":
        # Create a ticket if user promotes a SPAM email to a real category
        sla_hours, _ = get_sla_rule_for_ticket(db, new_cat, email.urgency)
        last_tkt = db.query(Ticket).order_by(Ticket.id.desc()).first()
        next_num = 1001 + (last_tkt.id if last_tkt else 0)
        last_thr = db.query(EmailThread).order_by(EmailThread.id.desc()).first()
        thr_num = 1001 + (last_thr.id if last_thr else 0)

        thread = EmailThread(
            thread_code=f"THR-{thr_num}",
            subject=email.subject,
            customer_email=email.sender_email,
            customer_name=email.extracted_customer_name,
            order_id=email.extracted_order_id,
            email_count=1,
            created_at=email.received_at,
            last_activity_at=email.received_at,
        )
        db.add(thread)
        db.flush()

        ticket = Ticket(
            ticket_code=f"TKT-{next_num}",
            subject=email.subject,
            customer_name=email.extracted_customer_name,
            customer_email=email.sender_email,
            order_id=email.extracted_order_id,
            account_id=email.extracted_account_id,
            issue_summary=email.issue_summary,
            requested_action=email.requested_action,
            category=new_cat,
            sentiment=email.sentiment,
            urgency=email.urgency if email.urgency != "LOW" else "MEDIUM",
            base_urgency=email.urgency,
            priority_score=max(45, email.priority_score),
            urgency_reason="Manually reclassified from SPAM",
            status="NEW",
            needs_manual_review=False,
            created_at=email.received_at,
            last_activity_at=email.received_at,
            sla_duration_hours=sla_hours,
            sla_deadline=email.received_at + timedelta(hours=sla_hours),
            sla_status="Within SLA",
            thread_id=thread.id,
        )
        db.add(ticket)
        db.flush()
        email.ticket_id = ticket.id
        email.thread_id = thread.id
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="CREATED",
                description=f"Ticket created after manual reclassification from SPAM to {new_cat}.",
                old_value="SPAM",
                new_value=new_cat,
            )
        )

    db.commit()
    evaluate_and_escalate_tickets(db)
    db.refresh(email)
    return _serialize_email(email)


@router.get("/tickets", response_model=List[TicketSummaryOut])
def list_tickets(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    urgency: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    sla_status: Optional[str] = Query(default=None),
    sort_by: str = Query(default="priority"),
    db: Session = Depends(get_db),
):
    """List support tickets after running real-time SLA evaluation."""
    evaluate_and_escalate_tickets(db)
    now = utc_now()

    query = db.query(Ticket)
    if category and category != "ALL":
        query = query.filter(Ticket.category == category)
    if urgency and urgency != "ALL":
        query = query.filter(Ticket.urgency == urgency)
    if status and status != "ALL":
        query = query.filter(Ticket.status == status)
    if sla_status and sla_status != "ALL":
        query = query.filter(Ticket.sla_status == sla_status)

    tickets = query.all()
    if search:
        q = search.lower().strip()
        tickets = [
            t
            for t in tickets
            if q in t.ticket_code.lower()
            or q in t.subject.lower()
            or q in t.customer_name.lower()
            or q in t.customer_email.lower()
            or q in t.order_id.lower()
            or q in t.issue_summary.lower()
        ]

    if sort_by == "priority":
        tickets.sort(
            key=lambda t: (
                1 if t.status != "RESOLVED" else 0,
                1 if t.sla_status == "Overdue" else 0,
                URGENCY_SORT_ORDER.get(t.urgency, 0),
                t.priority_score,
                t.last_activity_at,
            ),
            reverse=True,
        )
    elif sort_by == "sla":
        tickets.sort(key=lambda t: (1 if t.status == "RESOLVED" else 0, t.sla_deadline))
    else:
        tickets.sort(key=lambda t: t.last_activity_at, reverse=True)

    return [_serialize_ticket_summary(t, now=now) for t in tickets]


@router.get("/tickets/{ticket_id}", response_model=TicketDetailOut)
def get_ticket_detail(ticket_id: int, db: Session = Depends(get_db)):
    """Get complete ticket view including email thread history, audit log, and reply drafts."""
    evaluate_and_escalate_tickets(db)
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    summary = _serialize_ticket_summary(ticket)
    return TicketDetailOut(
        **summary.model_dump(),
        emails=[_serialize_email(e) for e in ticket.emails],
        history=[TicketHistoryOut.model_validate(h) for h in ticket.history],
        reply_drafts=[ReplyDraftOut.model_validate(d) for d in ticket.reply_drafts],
    )


@router.put("/tickets/{ticket_id}", response_model=TicketDetailOut)
def update_ticket(ticket_id: int, payload: TicketUpdateRequest, db: Session = Depends(get_db)):
    """Update ticket fields, category, urgency, status, or edited reply draft."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    now = utc_now()

    if payload.subject is not None and payload.subject.strip():
        ticket.subject = payload.subject.strip()
    if payload.customer_name is not None and payload.customer_name.strip():
        ticket.customer_name = payload.customer_name.strip()
    if payload.order_id is not None and payload.order_id.strip():
        ticket.order_id = payload.order_id.strip().upper() if payload.order_id.strip().lower() != "not provided" else "Not Provided"
    if payload.account_id is not None and payload.account_id.strip():
        ticket.account_id = payload.account_id.strip().upper() if payload.account_id.strip().lower() != "not provided" else "Not Provided"
    if payload.issue_summary is not None and payload.issue_summary.strip():
        ticket.issue_summary = payload.issue_summary.strip()
    if payload.requested_action is not None and payload.requested_action.strip():
        ticket.requested_action = payload.requested_action.strip()

    if payload.category is not None and payload.category != ticket.category:
        if payload.category not in VALID_CATEGORIES - {"SPAM"}:
            raise HTTPException(status_code=400, detail="Invalid ticket category.")
        old_cat = ticket.category
        ticket.category = payload.category
        for em in ticket.emails:
            em.final_category = payload.category
        hours, _ = get_sla_rule_for_ticket(db, payload.category, ticket.base_urgency)
        ticket.sla_duration_hours = hours
        ticket.sla_deadline = ticket.created_at + timedelta(hours=hours)
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="CATEGORY_UPDATED",
                description=f"Category changed from {old_cat} to {payload.category}.",
                old_value=old_cat,
                new_value=payload.category,
                created_at=now,
            )
        )

    if payload.urgency is not None and payload.urgency != ticket.urgency:
        if payload.urgency not in VALID_URGENCIES:
            raise HTTPException(status_code=400, detail="Invalid urgency level.")
        old_urg = ticket.urgency
        ticket.urgency = payload.urgency
        score_map = {"CRITICAL": 92, "HIGH": 75, "MEDIUM": 52, "LOW": 25}
        ticket.priority_score = score_map[payload.urgency]
        ticket.urgency_reason = f"Manually adjusted by operator ({old_urg} -> {payload.urgency})"
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="URGENCY_UPDATED",
                description=f"Urgency manually updated from {old_urg} to {payload.urgency}.",
                old_value=old_urg,
                new_value=payload.urgency,
                created_at=now,
            )
        )

    if payload.status is not None and payload.status != ticket.status:
        if payload.status not in VALID_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid workflow status.")
        old_status = ticket.status
        ticket.status = payload.status
        if payload.status == "RESOLVED":
            ticket.resolved_at = now
            ticket.sla_status = "Resolved"
        else:
            ticket.resolved_at = None
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="STATUS_CHANGED",
                description=f"Status updated from {old_status} to {payload.status}.",
                old_value=old_status,
                new_value=payload.status,
                created_at=now,
            )
        )

    if payload.needs_manual_review is not None:
        ticket.needs_manual_review = payload.needs_manual_review
        if not payload.needs_manual_review:
            ticket.review_reason = None

    if payload.draft_body is not None:
        latest_draft = (
            db.query(ReplyDraft)
            .filter(ReplyDraft.ticket_id == ticket.id)
            .order_by(ReplyDraft.updated_at.desc())
            .first()
        )
        if latest_draft:
            latest_draft.draft_body = payload.draft_body
            latest_draft.is_edited = True
            latest_draft.updated_at = now
        else:
            db.add(
                ReplyDraft(
                    ticket_id=ticket.id,
                    draft_body=payload.draft_body,
                    tone="Custom Operator Reply",
                    is_edited=True,
                    created_at=now,
                    updated_at=now,
                )
            )
        if ticket.status == "NEW":
            ticket.status = "DRAFT READY"
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="DRAFT_SAVED",
                description="Support agent edited and saved the customer reply draft.",
                old_value=None,
                new_value="Saved",
                created_at=now,
            )
        )

    ticket.last_activity_at = now
    db.commit()
    return get_ticket_detail(ticket_id, db)


@router.patch("/tickets/{ticket_id}/status", response_model=TicketSummaryOut)
def update_ticket_status(
    ticket_id: int,
    payload: TicketStatusUpdateRequest,
    db: Session = Depends(get_db),
):
    """Change workflow status of a ticket across the Action Board."""
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {sorted(VALID_STATUSES)}")

    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    now = utc_now()
    old_status = ticket.status
    if old_status != payload.status:
        ticket.status = payload.status
        ticket.last_activity_at = now
        if payload.status == "RESOLVED":
            ticket.resolved_at = now
            ticket.sla_status = "Resolved"
        else:
            ticket.resolved_at = None
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type="STATUS_CHANGED",
                description=f"Ticket moved from {old_status} to {payload.status}.",
                old_value=old_status,
                new_value=payload.status,
                created_at=now,
            )
        )
        db.commit()

    evaluate_and_escalate_tickets(db)
    db.refresh(ticket)
    return _serialize_ticket_summary(ticket, now=now)


@router.post("/tickets/{ticket_id}/generate-reply", response_model=ReplyDraftOut)
def generate_ticket_reply(ticket_id: int, db: Session = Depends(get_db)):
    """Generate or refresh an AI-assisted contextual reply draft for a ticket."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    draft_text, tone = generate_contextual_reply(
        customer_name=ticket.customer_name,
        category=ticket.category,
        sentiment=ticket.sentiment,
        urgency=ticket.urgency,
        order_id=ticket.order_id,
        account_id=ticket.account_id,
        requested_action=ticket.requested_action,
        issue_summary=ticket.issue_summary,
        email_count=ticket.email_count,
    )
    now = utc_now()
    latest = (
        db.query(ReplyDraft)
        .filter(ReplyDraft.ticket_id == ticket.id)
        .order_by(ReplyDraft.updated_at.desc())
        .first()
    )
    if latest:
        latest.draft_body = draft_text
        latest.tone = tone
        latest.is_edited = False
        latest.updated_at = now
        draft_row = latest
    else:
        draft_row = ReplyDraft(
            ticket_id=ticket.id,
            draft_body=draft_text,
            tone=tone,
            is_edited=False,
            created_at=now,
            updated_at=now,
        )
        db.add(draft_row)

    if ticket.status == "NEW":
        ticket.status = "DRAFT READY"
    db.add(
        TicketHistory(
            ticket_id=ticket.id,
            action_type="DRAFT_GENERATED",
            description="Generated fresh contextual AI reply draft.",
            old_value=None,
            new_value=tone,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(draft_row)
    return ReplyDraftOut.model_validate(draft_row)


@router.get("/threads", response_model=List[ThreadOut])
def list_threads(search: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    """List email conversation threads with linked emails and ticket info."""
    evaluate_and_escalate_tickets(db)
    threads = db.query(EmailThread).order_by(EmailThread.last_activity_at.desc()).all()
    results: List[ThreadOut] = []
    for thr in threads:
        linked_ticket = thr.tickets[0] if thr.tickets else None
        if search:
            q = search.lower().strip()
            haystack = " ".join(
                [
                    thr.thread_code,
                    thr.subject,
                    thr.customer_email,
                    thr.customer_name,
                    thr.order_id,
                    linked_ticket.ticket_code if linked_ticket else "",
                ]
            ).lower()
            if q not in haystack:
                continue
        results.append(
            ThreadOut(
                id=thr.id,
                thread_code=thr.thread_code,
                subject=thr.subject,
                customer_email=thr.customer_email,
                customer_name=thr.customer_name,
                order_id=thr.order_id,
                email_count=thr.email_count,
                created_at=thr.created_at,
                last_activity_at=thr.last_activity_at,
                ticket_id=linked_ticket.id if linked_ticket else None,
                ticket_code=linked_ticket.ticket_code if linked_ticket else None,
                ticket_status=linked_ticket.status if linked_ticket else None,
                ticket_urgency=linked_ticket.urgency if linked_ticket else None,
                emails=[_serialize_email(e) for e in thr.emails],
            )
        )
    return results


@router.get("/dashboard/stats")
def get_dashboard_stats(db: Session = Depends(get_db)):
    """Return real-time database metrics, chart breakdowns, activity feed, and priority queue."""
    evaluate_and_escalate_tickets(db)
    now = utc_now()

    emails = db.query(Email).all()
    tickets = db.query(Ticket).all()

    total_emails = len(emails)
    total_tickets = len(tickets)
    critical_issues = sum(1 for t in tickets if t.urgency == "CRITICAL" and t.status != "RESOLVED")
    high_priority_issues = sum(1 for t in tickets if t.urgency == "HIGH" and t.status != "RESOLVED")
    pending_tickets = sum(1 for t in tickets if t.status != "RESOLVED")
    resolved_tickets = sum(1 for t in tickets if t.status == "RESOLVED")
    duplicates_prevented = sum(1 for e in emails if e.is_duplicate)
    sla_breaches = sum(1 for t in tickets if t.sla_status == "Overdue" and t.status != "RESOLVED")
    approaching_sla = sum(1 for t in tickets if t.sla_status == "Approaching Deadline" and t.status != "RESOLVED")

    # Chart 1: Emails by Category
    cat_counts = {c: 0 for c in ["BUG REPORT", "REFUND REQUEST", "GENERAL INQUIRY", "SPAM"]}
    for e in emails:
        cat_counts[e.final_category] = cat_counts.get(e.final_category, 0) + 1
    emails_by_category = [{"name": k, "value": v} for k, v in cat_counts.items()]

    # Chart 2: Urgency Distribution (Tickets)
    urg_counts = {u: 0 for u in ["CRITICAL", "HIGH", "MEDIUM", "LOW"]}
    for t in tickets:
        urg_counts[t.urgency] = urg_counts.get(t.urgency, 0) + 1
    urgency_distribution = [{"name": k, "value": v} for k, v in urg_counts.items()]

    # Chart 3: Ticket Status Distribution
    status_counts = {s: 0 for s in ["NEW", "DRAFT READY", "TICKET CREATED", "RESOLVED"]}
    for t in tickets:
        status_counts[t.status] = status_counts.get(t.status, 0) + 1
    status_distribution = [{"name": k, "value": v} for k, v in status_counts.items()]

    # Chart 4: Email Processing Trends (grouped by date / hour buckets over received emails)
    trend_buckets: Dict[str, Dict] = {}
    for e in sorted(emails, key=lambda x: x.received_at):
        day_key = e.received_at.strftime("%b %d %H:00") if (now - e.received_at).days < 2 else e.received_at.strftime("%b %d")
        # Group cleanly by 6-hour or day windows so chart looks crisp
        bucket_dt = e.received_at.replace(minute=0, second=0, microsecond=0)
        hour_block = (bucket_dt.hour // 6) * 6
        label = bucket_dt.replace(hour=hour_block).strftime("%b %d %H:00")
        if label not in trend_buckets:
            trend_buckets[label] = {"period": label, "received": 0, "new_tickets": 0, "duplicates_prevented": 0}
        trend_buckets[label]["received"] += 1
        if e.is_duplicate:
            trend_buckets[label]["duplicates_prevented"] += 1
        elif e.final_category != "SPAM":
            trend_buckets[label]["new_tickets"] += 1
    processing_trends = list(trend_buckets.values())[-12:]

    # Chart 5: Sentiment Distribution
    sent_counts = {"Positive": 0, "Negative": 0, "Neutral": 0}
    for e in emails:
        sent_counts[e.sentiment] = sent_counts.get(e.sentiment, 0) + 1
    sentiment_distribution = [{"name": k, "value": v} for k, v in sent_counts.items()]

    # Priority Action Queue (top 8 urgent unresolved tickets)
    open_tickets = [t for t in tickets if t.status != "RESOLVED"]
    open_tickets.sort(
        key=lambda t: (
            1 if t.sla_status == "Overdue" else 0,
            URGENCY_SORT_ORDER.get(t.urgency, 0),
            t.priority_score,
            t.last_activity_at,
        ),
        reverse=True,
    )
    priority_queue = [_serialize_ticket_summary(t, now=now) for t in open_tickets[:8]]

    # Recent Activity Feed
    recent_history = (
        db.query(TicketHistory)
        .order_by(TicketHistory.created_at.desc(), TicketHistory.id.desc())
        .limit(12)
        .all()
    )
    recent_activity = [
        {
            "id": h.id,
            "ticket_id": h.ticket_id,
            "ticket_code": h.ticket.ticket_code if h.ticket else "",
            "action_type": h.action_type,
            "description": h.description,
            "created_at": h.created_at,
        }
        for h in recent_history
    ]

    return {
        "summary": {
            "total_emails_received": total_emails,
            "total_tickets": total_tickets,
            "critical_issues": critical_issues,
            "high_priority_issues": high_priority_issues,
            "pending_tickets": pending_tickets,
            "resolved_tickets": resolved_tickets,
            "duplicates_prevented": duplicates_prevented,
            "sla_breaches": sla_breaches,
            "approaching_sla": approaching_sla,
        },
        "charts": {
            "emails_by_category": emails_by_category,
            "urgency_distribution": urgency_distribution,
            "status_distribution": status_distribution,
            "processing_trends": processing_trends,
            "sentiment_distribution": sentiment_distribution,
        },
        "priority_queue": priority_queue,
        "recent_activity": recent_activity,
    }


@router.get("/analytics")
def get_analytics(db: Session = Depends(get_db)):
    """Detailed analytics computed strictly from actual SQLite records."""
    stats = get_dashboard_stats(db)
    now = utc_now()
    emails = db.query(Email).all()
    tickets = db.query(Ticket).all()

    total_tickets = len(tickets)
    resolved = [t for t in tickets if t.status == "RESOLVED"]
    open_tickets = [t for t in tickets if t.status != "RESOLVED"]

    if tickets:
        ages_hours = [
            max(0.0, ((t.resolved_at or now) - t.created_at).total_seconds() / 3600.0)
            for t in tickets
        ]
        avg_ticket_age_hours = round(sum(ages_hours) / len(ages_hours), 1)
    else:
        avg_ticket_age_hours = 0.0

    breached_total = sum(1 for t in tickets if t.sla_status == "Overdue" or t.sla_escalated)
    sla_breach_pct = round((breached_total / total_tickets) * 100, 1) if total_tickets else 0.0
    resolution_rate_pct = round((len(resolved) / total_tickets) * 100, 1) if total_tickets else 0.0

    duplicates_prevented = sum(1 for e in emails if e.is_duplicate)
    follow_ups_merged = sum(1 for e in emails if e.is_follow_up and e.is_duplicate)
    non_spam_emails = sum(1 for e in emails if e.final_category != "SPAM")
    dedup_savings_pct = round((duplicates_prevented / non_spam_emails) * 100, 1) if non_spam_emails else 0.0

    # Category performance table
    category_breakdown = []
    for cat in ["BUG REPORT", "REFUND REQUEST", "GENERAL INQUIRY"]:
        cat_tickets = [t for t in tickets if t.category == cat]
        cat_resolved = sum(1 for t in cat_tickets if t.status == "RESOLVED")
        cat_overdue = sum(1 for t in cat_tickets if t.sla_status == "Overdue")
        cat_dups = sum(t.duplicate_prevented_count for t in cat_tickets)
        avg_prio = round(sum(t.priority_score for t in cat_tickets) / len(cat_tickets), 1) if cat_tickets else 0.0
        category_breakdown.append(
            {
                "category": cat,
                "tickets": len(cat_tickets),
                "resolved": cat_resolved,
                "pending": len(cat_tickets) - cat_resolved,
                "overdue": cat_overdue,
                "duplicates_prevented": cat_dups,
                "avg_priority_score": avg_prio,
            }
        )

    # Merged email log for duplicate prevention table
    merged_emails = [
        {
            "email_id": e.id,
            "subject": e.subject,
            "sender_email": e.sender_email,
            "ticket_code": e.ticket.ticket_code if e.ticket else "N/A",
            "similarity_score": e.similarity_score,
            "match_reason": e.match_reason,
            "received_at": e.received_at,
        }
        for e in sorted(emails, key=lambda x: x.received_at, reverse=True)
        if e.is_duplicate
    ][:15]

    return {
        "kpis": {
            "total_emails_processed": len(emails),
            "total_tickets": total_tickets,
            "resolved_tickets": len(resolved),
            "open_tickets": len(open_tickets),
            "resolution_rate_pct": resolution_rate_pct,
            "avg_ticket_age_hours": avg_ticket_age_hours,
            "sla_breach_pct": sla_breach_pct,
            "duplicates_prevented": duplicates_prevented,
            "follow_ups_merged": follow_ups_merged,
            "dedup_savings_pct": dedup_savings_pct,
            "spam_filtered": sum(1 for e in emails if e.final_category == "SPAM"),
        },
        "charts": stats["charts"],
        "category_breakdown": category_breakdown,
        "merged_emails": merged_emails,
    }


@router.get("/sla")
def get_sla_overview(db: Session = Depends(get_db)):
    """Return SLA rule configurations, live health counts, and open ticket SLA monitor."""
    seed_sla_configurations(db)
    evaluate_and_escalate_tickets(db)
    now = utc_now()

    configs = db.query(SLAConfiguration).order_by(SLAConfiguration.sla_hours.asc()).all()
    tickets = db.query(Ticket).all()
    open_tickets = [t for t in tickets if t.status != "RESOLVED"]
    open_tickets.sort(key=lambda t: t.sla_deadline)

    return {
        "configurations": [SLAConfigOut.model_validate(c) for c in configs],
        "summary": {
            "within_sla": sum(1 for t in open_tickets if t.sla_status == "Within SLA"),
            "approaching_deadline": sum(1 for t in open_tickets if t.sla_status == "Approaching Deadline"),
            "overdue": sum(1 for t in open_tickets if t.sla_status == "Overdue"),
            "resolved": sum(1 for t in tickets if t.status == "RESOLVED"),
            "escalated_count": sum(1 for t in open_tickets if t.sla_escalated),
        },
        "tickets": [_serialize_ticket_summary(t, now=now) for t in open_tickets],
    }


@router.put("/sla/configuration")
def update_sla_configuration(payload: SLAConfigUpdateRequest, db: Session = Depends(get_db)):
    """Update admin SLA duration rules and recalculate active ticket deadlines."""
    seed_sla_configurations(db)
    now = utc_now()
    for item in payload.configurations:
        row = db.query(SLAConfiguration).filter(SLAConfiguration.rule_key == item.rule_key).first()
        if not row:
            raise HTTPException(status_code=404, detail=f"SLA rule '{item.rule_key}' not found")
        row.sla_hours = item.sla_hours
        row.approaching_threshold_pct = item.approaching_threshold_pct
        row.updated_at = now
    db.commit()
    recalculate_ticket_sla_deadlines(db)
    return get_sla_overview(db)


@router.get("/settings", response_model=List[SettingItemOut])
def get_settings(db: Session = Depends(get_db)):
    """Retrieve configurable NLP and SLA automation settings."""
    seed_application_settings(db)
    return [SettingItemOut.model_validate(s) for s in db.query(ApplicationSetting).all()]


@router.put("/settings", response_model=List[SettingItemOut])
def update_settings(payload: SettingsUpdateRequest, db: Session = Depends(get_db)):
    """Persist configurable NLP thresholds and automation flags."""
    seed_application_settings(db)
    now = utc_now()
    for key, value in payload.settings.items():
        row = db.query(ApplicationSetting).filter(ApplicationSetting.key == key).first()
        if row:
            row.value = str(value)
            row.updated_at = now
    db.commit()
    return [SettingItemOut.model_validate(s) for s in db.query(ApplicationSetting).all()]
