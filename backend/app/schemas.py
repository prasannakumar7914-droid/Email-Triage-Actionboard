"""Pydantic request and response schemas for REST API endpoints."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class EmailIngestRequest(BaseModel):
    """Payload for processing a single pasted or API-submitted email."""

    sender_name: Optional[str] = Field(default="Not Provided")
    sender_email: str = Field(..., min_length=3)
    subject: str = Field(..., min_length=1)
    body: str = Field(..., min_length=1)
    received_at: Optional[datetime] = None
    message_uid: Optional[str] = None
    ingestion_source: str = Field(default="paste")


class EmailOut(BaseModel):
    id: int
    message_uid: Optional[str]
    sender_name: str
    sender_email: str
    subject: str
    body: str
    received_at: datetime
    processed_at: datetime
    predicted_category: str
    final_category: str
    classification_confidence: float
    needs_manual_review: bool
    reasoning_tags: List[str]
    detected_keywords: List[str]
    sentiment: str
    sentiment_score: float
    urgency: str
    priority_score: int
    urgency_reason: str
    extracted_customer_name: str
    extracted_order_id: str
    extracted_account_id: str
    issue_summary: str
    requested_action: str
    is_duplicate: bool
    is_follow_up: bool
    similarity_score: float
    match_reason: Optional[str]
    ingestion_source: str
    ticket_id: Optional[int]
    ticket_code: Optional[str] = None
    thread_id: Optional[int]

    class Config:
        from_attributes = True


class TicketHistoryOut(BaseModel):
    id: int
    ticket_id: int
    action_type: str
    description: str
    old_value: Optional[str]
    new_value: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class ReplyDraftOut(BaseModel):
    id: int
    ticket_id: int
    draft_body: str
    tone: str
    is_edited: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TicketSummaryOut(BaseModel):
    id: int
    ticket_code: str
    subject: str
    customer_name: str
    customer_email: str
    order_id: str
    account_id: str
    issue_summary: str
    requested_action: str
    category: str
    sentiment: str
    urgency: str
    priority_score: int
    urgency_reason: str
    status: str
    needs_manual_review: bool
    review_reason: Optional[str]
    email_count: int
    duplicate_prevented_count: int
    created_at: datetime
    last_activity_at: datetime
    resolved_at: Optional[datetime]
    sla_duration_hours: float
    sla_deadline: datetime
    sla_status: str
    sla_escalated: bool
    remaining_seconds: int
    elapsed_percentage: float
    thread_id: Optional[int]


class TicketDetailOut(TicketSummaryOut):
    emails: List[EmailOut]
    history: List[TicketHistoryOut]
    reply_drafts: List[ReplyDraftOut]


class TicketUpdateRequest(BaseModel):
    subject: Optional[str] = None
    customer_name: Optional[str] = None
    order_id: Optional[str] = None
    account_id: Optional[str] = None
    issue_summary: Optional[str] = None
    requested_action: Optional[str] = None
    category: Optional[str] = None
    urgency: Optional[str] = None
    status: Optional[str] = None
    needs_manual_review: Optional[bool] = None
    draft_body: Optional[str] = None


class TicketStatusUpdateRequest(BaseModel):
    status: str


class EmailProcessResponse(BaseModel):
    email: EmailOut
    ticket: Optional[TicketSummaryOut]
    action_taken: str
    duplicate_prevented: bool
    follow_up_merged: bool
    message: str


class BulkUploadResponse(BaseModel):
    total_detected: int
    successfully_processed: int
    new_tickets_created: int
    duplicates_prevented: int
    failed_records: int
    errors: List[str]


class SLAConfigOut(BaseModel):
    id: int
    rule_key: str
    label: str
    category: str
    urgency_filter: Optional[str]
    sla_hours: float
    approaching_threshold_pct: float
    updated_at: datetime

    class Config:
        from_attributes = True


class SLAConfigUpdateItem(BaseModel):
    rule_key: str
    sla_hours: float = Field(..., gt=0.1, le=720)
    approaching_threshold_pct: float = Field(default=80.0, ge=10.0, le=99.0)


class SLAConfigUpdateRequest(BaseModel):
    configurations: List[SLAConfigUpdateItem]


class ThreadOut(BaseModel):
    id: int
    thread_code: str
    subject: str
    customer_email: str
    customer_name: str
    order_id: str
    email_count: int
    created_at: datetime
    last_activity_at: datetime
    ticket_id: Optional[int] = None
    ticket_code: Optional[str] = None
    ticket_status: Optional[str] = None
    ticket_urgency: Optional[str] = None
    emails: List[EmailOut] = []


class SettingItemOut(BaseModel):
    key: str
    value: str
    description: str

    class Config:
        from_attributes = True


class SettingsUpdateRequest(BaseModel):
    settings: dict
