"""SLA calculation, deadline monitoring, and automatic escalation engine."""

from datetime import datetime, timedelta, timezone
from typing import Dict, Optional, Tuple
from sqlalchemy.orm import Session

from ..models import ApplicationSetting, SLAConfiguration, Ticket, TicketHistory, utc_now

DEFAULT_SLA_RULES = [
    {
        "rule_key": "CRITICAL_BUG",
        "label": "Critical Bug",
        "category": "BUG REPORT",
        "urgency_filter": "CRITICAL",
        "sla_hours": 4.0,
        "approaching_threshold_pct": 80.0,
    },
    {
        "rule_key": "BUG_REPORT",
        "label": "Standard Bug Report",
        "category": "BUG REPORT",
        "urgency_filter": None,
        "sla_hours": 12.0,
        "approaching_threshold_pct": 80.0,
    },
    {
        "rule_key": "REFUND_REQUEST",
        "label": "Refund Request",
        "category": "REFUND REQUEST",
        "urgency_filter": None,
        "sla_hours": 24.0,
        "approaching_threshold_pct": 80.0,
    },
    {
        "rule_key": "GENERAL_INQUIRY",
        "label": "General Inquiry",
        "category": "GENERAL INQUIRY",
        "urgency_filter": None,
        "sla_hours": 48.0,
        "approaching_threshold_pct": 80.0,
    },
]

URGENCY_ESCALATION_LADDER = {
    "LOW": "MEDIUM",
    "MEDIUM": "HIGH",
    "HIGH": "CRITICAL",
    "CRITICAL": "CRITICAL",
}


def seed_sla_configurations(db: Session) -> None:
    """Ensure default SLA rules exist in the database without overwriting admin edits."""
    existing_keys = {row.rule_key for row in db.query(SLAConfiguration).all()}
    added = False
    for rule in DEFAULT_SLA_RULES:
        if rule["rule_key"] not in existing_keys:
            db.add(SLAConfiguration(**rule))
            added = True
    if added:
        db.commit()


def get_sla_rule_for_ticket(db: Session, category: str, urgency: str) -> Tuple[float, float]:
    """Resolve (sla_hours, approaching_threshold_pct) for a given category and urgency."""
    rules = db.query(SLAConfiguration).all()
    if category == "BUG REPORT" and urgency == "CRITICAL":
        for r in rules:
            if r.rule_key == "CRITICAL_BUG":
                return r.sla_hours, r.approaching_threshold_pct

    for r in rules:
        if r.category == category and r.urgency_filter is None:
            return r.sla_hours, r.approaching_threshold_pct

    # Fallback defaults
    fallback = {"BUG REPORT": 12.0, "REFUND REQUEST": 24.0, "GENERAL INQUIRY": 48.0}
    return fallback.get(category, 24.0), 80.0


def compute_remaining_and_elapsed(ticket: Ticket, now: Optional[datetime] = None) -> Tuple[int, float]:
    """Return (remaining_seconds, elapsed_percentage) from actual UTC timestamps."""
    now = now or utc_now()
    if ticket.status == "RESOLVED":
        return 0, 100.0

    total_seconds = max(1.0, ticket.sla_duration_hours * 3600.0)
    elapsed_seconds = max(0.0, (now - ticket.created_at).total_seconds())
    remaining_seconds = int((ticket.sla_deadline - now).total_seconds())
    elapsed_pct = round(min(200.0, (elapsed_seconds / total_seconds) * 100.0), 1)
    return remaining_seconds, elapsed_pct


def evaluate_and_escalate_tickets(db: Session, now: Optional[datetime] = None) -> Dict[str, int]:
    """
    Recompute SLA statuses for all open tickets against current server UTC time.
    Automatically escalates priority when SLA deadline has passed.
    """
    now = now or utc_now()
    rules = db.query(SLAConfiguration).all()
    threshold_by_cat: Dict[Tuple[str, Optional[str]], float] = {
        (r.category, r.urgency_filter): r.approaching_threshold_pct for r in rules
    }

    auto_escalate_row = (
        db.query(ApplicationSetting)
        .filter(ApplicationSetting.key == "auto_escalate_sla")
        .first()
    )
    auto_escalate = True if not auto_escalate_row else auto_escalate_row.value.lower() == "true"

    open_tickets = db.query(Ticket).filter(Ticket.status != "RESOLVED").all()
    approaching_transitions = 0
    escalated_count = 0

    for ticket in open_tickets:
        approaching_pct = threshold_by_cat.get(
            (ticket.category, "CRITICAL" if ticket.base_urgency == "CRITICAL" else None),
            threshold_by_cat.get((ticket.category, None), 80.0),
        )
        remaining_sec, elapsed_pct = compute_remaining_and_elapsed(ticket, now=now)

        if remaining_sec <= 0:
            if ticket.sla_status != "Overdue":
                ticket.sla_status = "Overdue"
            if auto_escalate and not ticket.sla_escalated:
                old_urgency = ticket.urgency
                new_urgency = URGENCY_ESCALATION_LADDER.get(old_urgency, "CRITICAL")
                ticket.urgency = new_urgency
                ticket.priority_score = min(100, max(ticket.priority_score + 18, 92 if new_urgency == "CRITICAL" else 78))
                ticket.sla_escalated = True
                if "SLA Overdue Escalation" not in ticket.urgency_reason:
                    ticket.urgency_reason = f"{ticket.urgency_reason}; SLA Overdue Escalation ({old_urgency} -> {new_urgency})".strip("; ")

                db.add(
                    TicketHistory(
                        ticket_id=ticket.id,
                        action_type="SLA_ESCALATED",
                        description=f"SLA deadline breached ({ticket.sla_duration_hours}h). Priority automatically escalated from {old_urgency} to {new_urgency}.",
                        old_value=old_urgency,
                        new_value=new_urgency,
                        created_at=now,
                    )
                )
                escalated_count += 1
        elif elapsed_pct >= approaching_pct:
            if ticket.sla_status != "Approaching Deadline":
                old_sla = ticket.sla_status
                ticket.sla_status = "Approaching Deadline"
                db.add(
                    TicketHistory(
                        ticket_id=ticket.id,
                        action_type="SLA_APPROACHING",
                        description=f"Ticket reached {elapsed_pct:.0f}% of its {ticket.sla_duration_hours}h SLA duration.",
                        old_value=old_sla,
                        new_value="Approaching Deadline",
                        created_at=now,
                    )
                )
                approaching_transitions += 1
        else:
            ticket.sla_status = "Within SLA"

    if approaching_transitions or escalated_count:
        db.commit()
    else:
        db.commit()

    return {
        "evaluated": len(open_tickets),
        "approaching_transitions": approaching_transitions,
        "escalated": escalated_count,
    }


def recalculate_ticket_sla_deadlines(db: Session) -> None:
    """Update open tickets' SLA deadlines when an admin modifies SLA configurations."""
    open_tickets = db.query(Ticket).filter(Ticket.status != "RESOLVED").all()
    for ticket in open_tickets:
        hours, _ = get_sla_rule_for_ticket(db, ticket.category, ticket.base_urgency)
        ticket.sla_duration_hours = hours
        ticket.sla_deadline = ticket.created_at + timedelta(hours=hours)
    db.commit()
    evaluate_and_escalate_tickets(db)
