"""SQLAlchemy ORM models for the Smart Email Triage & Action Board System."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utc_now() -> datetime:
    """Return timezone-naive UTC datetime for consistent SQLite storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class EmailThread(Base):
    """Groups related customer emails belonging to the same support conversation."""

    __tablename__ = "email_threads"

    id = Column(Integer, primary_key=True, index=True)
    thread_code = Column(String(32), unique=True, nullable=False, index=True)
    subject = Column(String(500), nullable=False)
    customer_email = Column(String(255), nullable=False, index=True)
    customer_name = Column(String(255), nullable=False, default="Not Provided")
    order_id = Column(String(64), nullable=False, default="Not Provided")
    email_count = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, nullable=False, default=utc_now)
    last_activity_at = Column(DateTime, nullable=False, default=utc_now)

    emails = relationship("Email", back_populates="thread", order_by="Email.received_at")
    tickets = relationship("Ticket", back_populates="thread")


class Ticket(Base):
    """Actionable support ticket tracked through SLA and workflow stages."""

    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    ticket_code = Column(String(32), unique=True, nullable=False, index=True)
    subject = Column(String(500), nullable=False)
    customer_name = Column(String(255), nullable=False, default="Not Provided")
    customer_email = Column(String(255), nullable=False, index=True)
    order_id = Column(String(64), nullable=False, default="Not Provided")
    account_id = Column(String(64), nullable=False, default="Not Provided")
    issue_summary = Column(Text, nullable=False)
    requested_action = Column(String(255), nullable=False, default="Not Provided")

    category = Column(String(64), nullable=False, index=True)
    sentiment = Column(String(32), nullable=False, index=True)
    urgency = Column(String(32), nullable=False, index=True)
    base_urgency = Column(String(32), nullable=False)
    priority_score = Column(Integer, nullable=False, default=50)
    urgency_reason = Column(Text, nullable=False, default="")

    status = Column(String(32), nullable=False, default="NEW", index=True)
    needs_manual_review = Column(Boolean, nullable=False, default=False)
    review_reason = Column(Text, nullable=True)

    email_count = Column(Integer, nullable=False, default=1)
    duplicate_prevented_count = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime, nullable=False, default=utc_now)
    last_activity_at = Column(DateTime, nullable=False, default=utc_now)
    resolved_at = Column(DateTime, nullable=True)

    sla_duration_hours = Column(Float, nullable=False, default=24.0)
    sla_deadline = Column(DateTime, nullable=False)
    sla_status = Column(String(32), nullable=False, default="Within SLA", index=True)
    sla_escalated = Column(Boolean, nullable=False, default=False)

    thread_id = Column(Integer, ForeignKey("email_threads.id"), nullable=True)

    thread = relationship("EmailThread", back_populates="tickets")
    emails = relationship("Email", back_populates="ticket", order_by="Email.received_at")
    history = relationship(
        "TicketHistory",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="TicketHistory.created_at.desc()",
    )
    reply_drafts = relationship(
        "ReplyDraft",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="ReplyDraft.updated_at.desc()",
    )


class Email(Base):
    """Raw and NLP-enriched incoming customer email record."""

    __tablename__ = "emails"

    id = Column(Integer, primary_key=True, index=True)
    message_uid = Column(String(128), unique=True, nullable=True, index=True)
    sender_name = Column(String(255), nullable=False, default="Not Provided")
    sender_email = Column(String(255), nullable=False, index=True)
    subject = Column(String(500), nullable=False)
    body = Column(Text, nullable=False)
    received_at = Column(DateTime, nullable=False, default=utc_now)
    processed_at = Column(DateTime, nullable=False, default=utc_now)

    predicted_category = Column(String(64), nullable=False)
    final_category = Column(String(64), nullable=False)
    classification_confidence = Column(Float, nullable=False)
    needs_manual_review = Column(Boolean, nullable=False, default=False)
    reasoning_tags = Column(Text, nullable=False, default="[]")
    detected_keywords = Column(Text, nullable=False, default="[]")

    sentiment = Column(String(32), nullable=False)
    sentiment_score = Column(Float, nullable=False, default=0.0)

    urgency = Column(String(32), nullable=False)
    priority_score = Column(Integer, nullable=False, default=50)
    urgency_reason = Column(Text, nullable=False, default="")

    extracted_customer_name = Column(String(255), nullable=False, default="Not Provided")
    extracted_order_id = Column(String(64), nullable=False, default="Not Provided")
    extracted_account_id = Column(String(64), nullable=False, default="Not Provided")
    issue_summary = Column(Text, nullable=False, default="")
    requested_action = Column(String(255), nullable=False, default="Not Provided")

    is_duplicate = Column(Boolean, nullable=False, default=False)
    is_follow_up = Column(Boolean, nullable=False, default=False)
    similarity_score = Column(Float, nullable=False, default=0.0)
    match_reason = Column(Text, nullable=True)
    ingestion_source = Column(String(32), nullable=False, default="paste")

    ticket_id = Column(Integer, ForeignKey("tickets.id"), nullable=True, index=True)
    thread_id = Column(Integer, ForeignKey("email_threads.id"), nullable=True, index=True)

    ticket = relationship("Ticket", back_populates="emails")
    thread = relationship("EmailThread", back_populates="emails")


class TicketHistory(Base):
    """Audit trail of all automated and manual actions on a ticket."""

    __tablename__ = "ticket_history"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id"), nullable=False, index=True)
    action_type = Column(String(64), nullable=False)
    description = Column(Text, nullable=False)
    old_value = Column(String(255), nullable=True)
    new_value = Column(String(255), nullable=True)
    created_at = Column(DateTime, nullable=False, default=utc_now)

    ticket = relationship("Ticket", back_populates="history")


class SLAConfiguration(Base):
    """Configurable Service Level Agreement deadline rules."""

    __tablename__ = "sla_configurations"

    id = Column(Integer, primary_key=True, index=True)
    rule_key = Column(String(64), unique=True, nullable=False)
    label = Column(String(128), nullable=False)
    category = Column(String(64), nullable=False)
    urgency_filter = Column(String(32), nullable=True)
    sla_hours = Column(Float, nullable=False)
    approaching_threshold_pct = Column(Float, nullable=False, default=80.0)
    updated_at = Column(DateTime, nullable=False, default=utc_now)


class ReplyDraft(Base):
    """AI-assisted contextual reply draft associated with a ticket."""

    __tablename__ = "reply_drafts"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id"), nullable=False, index=True)
    draft_body = Column(Text, nullable=False)
    tone = Column(String(64), nullable=False, default="Empathetic & Professional")
    is_edited = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=utc_now)
    updated_at = Column(DateTime, nullable=False, default=utc_now)

    ticket = relationship("Ticket", back_populates="reply_drafts")


class ApplicationSetting(Base):
    """Key-value configuration store for thresholds and automation flags."""

    __tablename__ = "application_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(64), unique=True, nullable=False)
    value = Column(String(255), nullable=False)
    description = Column(Text, nullable=False, default="")
    updated_at = Column(DateTime, nullable=False, default=utc_now)
