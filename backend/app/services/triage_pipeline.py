"""End-to-end email ingestion, NLP enrichment, deduplication, and ticket creation pipeline."""

from datetime import datetime, timedelta
import json
from typing import Dict, Optional
from sqlalchemy.orm import Session

from ..models import (
    ApplicationSetting,
    Email,
    EmailThread,
    ReplyDraft,
    Ticket,
    TicketHistory,
    utc_now,
)
from ..nlp.classifier import email_classifier
from ..nlp.extractor import extract_information
from ..nlp.sentiment import analyze_sentiment
from ..nlp.threading_engine import find_matching_ticket
from ..nlp.urgency import compute_urgency
from ..schemas import EmailIngestRequest
from .reply_generator import generate_contextual_reply
from .sla_engine import evaluate_and_escalate_tickets, get_sla_rule_for_ticket

URGENCY_RANK = {"LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}

DEFAULT_SETTINGS = [
    {
        "key": "thread_similarity_threshold",
        "value": "0.40",
        "description": "Minimum composite similarity score (0.10 - 0.95) to merge an email into an existing ticket.",
    },
    {
        "key": "uncertain_similarity_min",
        "value": "0.22",
        "description": "Lower similarity bound below threshold where possible matches are flagged for manual review.",
    },
    {
        "key": "classification_confidence_threshold",
        "value": "0.60",
        "description": "Minimum classification confidence before flagging an email for manual category review.",
    },
    {
        "key": "auto_escalate_sla",
        "value": "true",
        "description": "Automatically escalate ticket urgency and priority when SLA deadline passes.",
    },
    {
        "key": "auto_generate_drafts",
        "value": "true",
        "description": "Automatically generate an editable AI reply draft when a new ticket is created.",
    },
]


def seed_application_settings(db: Session) -> None:
    """Seed default application settings if not present."""
    existing = {s.key for s in db.query(ApplicationSetting).all()}
    added = False
    for item in DEFAULT_SETTINGS:
        if item["key"] not in existing:
            db.add(ApplicationSetting(**item))
            added = True
    if added:
        db.commit()


def get_settings_map(db: Session) -> Dict[str, str]:
    seed_application_settings(db)
    return {s.key: s.value for s in db.query(ApplicationSetting).all()}


def _next_code(db: Session, model, col_name: str, prefix: str, start: int = 1001) -> str:
    last = db.query(model).order_by(model.id.desc()).first()
    if not last:
        return f"{prefix}-{start}"
    return f"{prefix}-{start + last.id}"


def _build_candidate_tickets(db: Session) -> list:
    open_tickets = db.query(Ticket).filter(Ticket.status != "RESOLVED").all()
    candidates = []
    for t in open_tickets:
        email_texts = " ".join(f"{e.subject} {e.body}" for e in t.emails)
        candidates.append(
            {
                "ticket_id": t.id,
                "ticket_code": t.ticket_code,
                "customer_email": t.customer_email,
                "subject": t.subject,
                "issue_summary": t.issue_summary,
                "category": t.category,
                "order_id": t.order_id,
                "combined_text": f"{t.subject} {t.issue_summary} {email_texts}".strip(),
            }
        )
    return candidates


def process_incoming_email(
    db: Session,
    payload: EmailIngestRequest,
    initial_status_override: Optional[str] = None,
    resolved_at_override: Optional[datetime] = None,
) -> Dict:
    """
    Process a single incoming email end-to-end:
    1. Idempotency check via message_uid
    2. Classification, Sentiment, Information Extraction, Urgency Scoring
    3. Threading & Duplicate Prevention
    4. Ticket/Thread persistence, SLA initialization, Reply Draft generation
    """
    if payload.message_uid:
        existing_email = (
            db.query(Email).filter(Email.message_uid == payload.message_uid).first()
        )
        if existing_email:
            existing_ticket = (
                db.query(Ticket).filter(Ticket.id == existing_email.ticket_id).first()
                if existing_email.ticket_id
                else None
            )
            return {
                "email": existing_email,
                "ticket": existing_ticket,
                "action_taken": "SKIPPED_EXISTING",
                "duplicate_prevented": False,
                "follow_up_merged": False,
                "message": "Email already ingested previously.",
            }

    settings = get_settings_map(db)
    sim_threshold = float(settings.get("thread_similarity_threshold", "0.40"))
    uncertain_min = float(settings.get("uncertain_similarity_min", "0.22"))
    conf_threshold = float(settings.get("classification_confidence_threshold", "0.60"))
    auto_drafts = settings.get("auto_generate_drafts", "true").lower() == "true"

    received_at = payload.received_at or utc_now()
    if received_at.tzinfo is not None:
        received_at = received_at.astimezone(tz=None).replace(tzinfo=None)

    # 1. NLP Classification
    cls_res = email_classifier.classify(
        payload.subject, payload.body, confidence_threshold=conf_threshold
    )
    predicted_cat = cls_res["predicted_category"]

    # 2. Sentiment Analysis
    sentiment_label, sentiment_score = analyze_sentiment(payload.subject, payload.body)

    # 3. Information Extraction
    extracted = extract_information(
        payload.sender_name or "Not Provided",
        payload.sender_email,
        payload.subject,
        payload.body,
    )

    # 4. Urgency & Priority Scoring
    urgency, priority_score, urgency_reason = compute_urgency(
        predicted_cat, payload.subject, payload.body, sentiment_label, email_count=1
    )

    # 5. Handle SPAM without creating support tickets
    if predicted_cat == "SPAM":
        email_rec = Email(
            message_uid=payload.message_uid,
            sender_name=extracted["customer_name"],
            sender_email=payload.sender_email.strip().lower(),
            subject=payload.subject.strip(),
            body=payload.body.strip(),
            received_at=received_at,
            processed_at=utc_now(),
            predicted_category=predicted_cat,
            final_category=predicted_cat,
            classification_confidence=cls_res["confidence"],
            needs_manual_review=cls_res["needs_manual_review"],
            reasoning_tags=json.dumps(cls_res["reasoning_tags"]),
            detected_keywords=json.dumps(cls_res["detected_keywords"]),
            sentiment=sentiment_label,
            sentiment_score=sentiment_score,
            urgency=urgency,
            priority_score=priority_score,
            urgency_reason=urgency_reason,
            extracted_customer_name=extracted["customer_name"],
            extracted_order_id=extracted["order_id"],
            extracted_account_id=extracted["account_id"],
            issue_summary=extracted["issue_summary"],
            requested_action=extracted["requested_action"],
            is_duplicate=False,
            is_follow_up=False,
            similarity_score=0.0,
            match_reason="Filtered as SPAM — no ticket created",
            ingestion_source=payload.ingestion_source,
            ticket_id=None,
            thread_id=None,
        )
        db.add(email_rec)
        db.commit()
        db.refresh(email_rec)
        return {
            "email": email_rec,
            "ticket": None,
            "action_taken": "SPAM_FILTERED",
            "duplicate_prevented": False,
            "follow_up_merged": False,
            "message": "Email classified as SPAM and excluded from active ticket queue.",
        }

    # 6. Context-Aware Threading & Duplicate Detection
    candidates = _build_candidate_tickets(db)
    match = find_matching_ticket(
        sender_email=payload.sender_email,
        subject=payload.subject,
        body=payload.body,
        predicted_category=predicted_cat,
        extracted_order_id=extracted["order_id"],
        candidate_tickets=candidates,
        similarity_threshold=sim_threshold,
        uncertain_min=uncertain_min,
    )

    if match["matched"] and match["ticket_id"] is not None:
        ticket = db.query(Ticket).filter(Ticket.id == match["ticket_id"]).first()
        thread = (
            db.query(EmailThread).filter(EmailThread.id == ticket.thread_id).first()
            if ticket.thread_id
            else None
        )

        ticket.email_count += 1
        ticket.duplicate_prevented_count += 1
        if received_at > ticket.last_activity_at:
            ticket.last_activity_at = received_at

        # Enrich missing fields from follow-up if newly provided
        if ticket.customer_name == "Not Provided" and extracted["customer_name"] != "Not Provided":
            ticket.customer_name = extracted["customer_name"]
        if ticket.order_id == "Not Provided" and extracted["order_id"] != "Not Provided":
            ticket.order_id = extracted["order_id"]
        if ticket.account_id == "Not Provided" and extracted["account_id"] != "Not Provided":
            ticket.account_id = extracted["account_id"]

        # Recalculate urgency considering thread volume & new follow-up urgency
        new_urg, new_prio, new_reason = compute_urgency(
            ticket.category,
            payload.subject,
            payload.body,
            sentiment_label,
            email_count=ticket.email_count,
        )
        old_urgency = ticket.urgency
        if URGENCY_RANK.get(new_urg, 1) > URGENCY_RANK.get(ticket.urgency, 1) or new_prio > ticket.priority_score:
            ticket.urgency = new_urg
            ticket.priority_score = max(ticket.priority_score, new_prio)
            ticket.urgency_reason = new_reason

        if thread:
            thread.email_count += 1
            if received_at > thread.last_activity_at:
                thread.last_activity_at = received_at
            if thread.order_id == "Not Provided" and ticket.order_id != "Not Provided":
                thread.order_id = ticket.order_id

        email_rec = Email(
            message_uid=payload.message_uid,
            sender_name=extracted["customer_name"],
            sender_email=payload.sender_email.strip().lower(),
            subject=payload.subject.strip(),
            body=payload.body.strip(),
            received_at=received_at,
            processed_at=utc_now(),
            predicted_category=predicted_cat,
            final_category=predicted_cat,
            classification_confidence=cls_res["confidence"],
            needs_manual_review=cls_res["needs_manual_review"],
            reasoning_tags=json.dumps(cls_res["reasoning_tags"]),
            detected_keywords=json.dumps(cls_res["detected_keywords"]),
            sentiment=sentiment_label,
            sentiment_score=sentiment_score,
            urgency=urgency,
            priority_score=priority_score,
            urgency_reason=urgency_reason,
            extracted_customer_name=extracted["customer_name"],
            extracted_order_id=extracted["order_id"],
            extracted_account_id=extracted["account_id"],
            issue_summary=extracted["issue_summary"],
            requested_action=extracted["requested_action"],
            is_duplicate=True,
            is_follow_up=match["is_follow_up"],
            similarity_score=match["similarity_score"],
            match_reason=match["match_reason"],
            ingestion_source=payload.ingestion_source,
            ticket_id=ticket.id,
            thread_id=thread.id if thread else None,
        )
        db.add(email_rec)

        action_type = "FOLLOW_UP_MERGED" if match["is_follow_up"] else "DUPLICATE_PREVENTED"
        db.add(
            TicketHistory(
                ticket_id=ticket.id,
                action_type=action_type,
                description=f"Merged incoming email '{payload.subject.strip()}' into {ticket.ticket_code}. Reason: {match['match_reason']}",
                old_value=old_urgency,
                new_value=ticket.urgency,
                created_at=utc_now(),
            )
        )

        # Refresh unedited draft so it acknowledges follow-up history
        if auto_drafts:
            latest_draft = (
                db.query(ReplyDraft)
                .filter(ReplyDraft.ticket_id == ticket.id)
                .order_by(ReplyDraft.updated_at.desc())
                .first()
            )
            if latest_draft and not latest_draft.is_edited:
                draft_text, tone = generate_contextual_reply(
                    customer_name=ticket.customer_name,
                    category=ticket.category,
                    sentiment=sentiment_label,
                    urgency=ticket.urgency,
                    order_id=ticket.order_id,
                    account_id=ticket.account_id,
                    requested_action=ticket.requested_action,
                    issue_summary=ticket.issue_summary,
                    email_count=ticket.email_count,
                )
                latest_draft.draft_body = draft_text
                latest_draft.tone = tone
                latest_draft.updated_at = utc_now()

        db.commit()
        evaluate_and_escalate_tickets(db)
        db.refresh(email_rec)
        db.refresh(ticket)

        return {
            "email": email_rec,
            "ticket": ticket,
            "action_taken": action_type,
            "duplicate_prevented": True,
            "follow_up_merged": match["is_follow_up"],
            "message": f"Duplicate ticket prevented — merged into {ticket.ticket_code} ({match['match_reason']}).",
        }

    # 7. Create a brand new Thread + Ticket
    thread_code = _next_code(db, EmailThread, "thread_code", "THR", 1001)
    thread = EmailThread(
        thread_code=thread_code,
        subject=payload.subject.strip(),
        customer_email=payload.sender_email.strip().lower(),
        customer_name=extracted["customer_name"],
        order_id=extracted["order_id"],
        email_count=1,
        created_at=received_at,
        last_activity_at=received_at,
    )
    db.add(thread)
    db.flush()

    sla_hours, _ = get_sla_rule_for_ticket(db, predicted_cat, urgency)
    sla_deadline = received_at + timedelta(hours=sla_hours)

    review_reasons = []
    if cls_res["needs_manual_review"]:
        review_reasons.append(f"Low classification confidence ({cls_res['confidence']:.0%})")
    if match["uncertain"]:
        review_reasons.append(match["match_reason"])

    needs_review = bool(review_reasons)
    ticket_status = initial_status_override or (
        "NEW" if (needs_review or not auto_drafts) else "DRAFT READY"
    )
    sla_status = "Resolved" if ticket_status == "RESOLVED" else "Within SLA"

    ticket_code = _next_code(db, Ticket, "ticket_code", "TKT", 1001)
    ticket = Ticket(
        ticket_code=ticket_code,
        subject=payload.subject.strip(),
        customer_name=extracted["customer_name"],
        customer_email=payload.sender_email.strip().lower(),
        order_id=extracted["order_id"],
        account_id=extracted["account_id"],
        issue_summary=extracted["issue_summary"],
        requested_action=extracted["requested_action"],
        category=predicted_cat,
        sentiment=sentiment_label,
        urgency=urgency,
        base_urgency=urgency,
        priority_score=priority_score,
        urgency_reason=urgency_reason,
        status=ticket_status,
        needs_manual_review=needs_review,
        review_reason="; ".join(review_reasons) if review_reasons else None,
        email_count=1,
        duplicate_prevented_count=0,
        created_at=received_at,
        last_activity_at=received_at,
        resolved_at=resolved_at_override if ticket_status == "RESOLVED" else None,
        sla_duration_hours=sla_hours,
        sla_deadline=sla_deadline,
        sla_status=sla_status,
        sla_escalated=False,
        thread_id=thread.id,
    )
    db.add(ticket)
    db.flush()

    email_rec = Email(
        message_uid=payload.message_uid,
        sender_name=extracted["customer_name"],
        sender_email=payload.sender_email.strip().lower(),
        subject=payload.subject.strip(),
        body=payload.body.strip(),
        received_at=received_at,
        processed_at=utc_now(),
        predicted_category=predicted_cat,
        final_category=predicted_cat,
        classification_confidence=cls_res["confidence"],
        needs_manual_review=needs_review,
        reasoning_tags=json.dumps(cls_res["reasoning_tags"]),
        detected_keywords=json.dumps(cls_res["detected_keywords"]),
        sentiment=sentiment_label,
        sentiment_score=sentiment_score,
        urgency=urgency,
        priority_score=priority_score,
        urgency_reason=urgency_reason,
        extracted_customer_name=extracted["customer_name"],
        extracted_order_id=extracted["order_id"],
        extracted_account_id=extracted["account_id"],
        issue_summary=extracted["issue_summary"],
        requested_action=extracted["requested_action"],
        is_duplicate=False,
        is_follow_up=False,
        similarity_score=match["similarity_score"],
        match_reason=match["match_reason"],
        ingestion_source=payload.ingestion_source,
        ticket_id=ticket.id,
        thread_id=thread.id,
    )
    db.add(email_rec)

    db.add(
        TicketHistory(
            ticket_id=ticket.id,
            action_type="CREATED",
            description=f"Ticket {ticket.ticket_code} created from {payload.ingestion_source} email ({predicted_cat}, {urgency}, SLA {sla_hours}h).",
            old_value=None,
            new_value=ticket_status,
            created_at=utc_now(),
        )
    )

    if auto_drafts:
        draft_text, tone = generate_contextual_reply(
            customer_name=ticket.customer_name,
            category=ticket.category,
            sentiment=ticket.sentiment,
            urgency=ticket.urgency,
            order_id=ticket.order_id,
            account_id=ticket.account_id,
            requested_action=ticket.requested_action,
            issue_summary=ticket.issue_summary,
            email_count=1,
        )
        db.add(
            ReplyDraft(
                ticket_id=ticket.id,
                draft_body=draft_text,
                tone=tone,
                is_edited=False,
                created_at=utc_now(),
                updated_at=utc_now(),
            )
        )

    db.commit()
    evaluate_and_escalate_tickets(db)
    db.refresh(email_rec)
    db.refresh(ticket)

    return {
        "email": email_rec,
        "ticket": ticket,
        "action_taken": "NEW_TICKET_CREATED",
        "duplicate_prevented": False,
        "follow_up_merged": False,
        "message": f"Created new ticket {ticket.ticket_code} ({predicted_cat} • {urgency}).",
    }
