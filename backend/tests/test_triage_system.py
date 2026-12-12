"""Comprehensive test suite covering NLP, threading, deduplication, SLA, and REST APIs."""

from datetime import timedelta
import io
import json
import os
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base, get_db
from app.main import app
from app.models import Ticket, utc_now
from app.nlp.classifier import email_classifier
from app.nlp.extractor import extract_information
from app.nlp.sentiment import analyze_sentiment
from app.nlp.urgency import compute_urgency
from app.services.sla_engine import (
    evaluate_and_escalate_tickets,
    seed_sla_configurations,
)
from app.services.triage_pipeline import seed_application_settings

TEST_DB_PATH = os.path.join(os.path.dirname(__file__), "test_triage.db")
TEST_ENGINE = create_engine(
    f"sqlite:///{TEST_DB_PATH}", connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_clean_db():
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    db = TestingSessionLocal()
    try:
        seed_sla_configurations(db)
        seed_application_settings(db)
    finally:
        db.close()
    yield
    TEST_ENGINE.dispose()
    if os.path.exists(TEST_DB_PATH):
        try:
            os.remove(TEST_DB_PATH)
        except OSError:
            pass


client = TestClient(app)


def test_1_to_4_classification_examples_and_unseen():
    # 1. Refund Request
    res_ref = email_classifier.classify(
        "Order Problem", "My money was deducted but my order was cancelled."
    )
    assert res_ref["predicted_category"] == "REFUND REQUEST"
    assert res_ref["confidence"] >= 0.6

    # 2. Bug Report
    res_bug = email_classifier.classify(
        "Login Error", "Application crashes whenever I log in."
    )
    assert res_bug["predicted_category"] == "BUG REPORT"

    # 3. General Inquiry
    res_inq = email_classifier.classify(
        "Support Info", "What are your working hours?"
    )
    assert res_inq["predicted_category"] == "GENERAL INQUIRY"

    # 4. Spam Detection
    res_spam = email_classifier.classify(
        "Winner!", "Congratulations! You won a free prize. Click here."
    )
    assert res_spam["predicted_category"] == "SPAM"

    # Unseen phrasing
    res_unseen = email_classifier.classify(
        "Billing discrepancy",
        "The card charge went through twice and I would appreciate getting the extra amount credited back.",
    )
    assert res_unseen["predicted_category"] == "REFUND REQUEST"


def test_5_sentiment_detection():
    pos, _ = analyze_sentiment("Feedback", "I love your service.")
    assert pos == "Positive"

    neg, _ = analyze_sentiment("Complaint", "I am extremely disappointed.")
    assert neg == "Negative"

    neu, _ = analyze_sentiment("Address", "Please provide your office address.")
    assert neu == "Neutral"


def test_6_urgency_scoring_and_negative_sentiment_distinction():
    u_crit, s_crit, _ = compute_urgency("BUG REPORT", "Outage", "Your entire website is down.", "Negative")
    assert u_crit == "CRITICAL" and s_crit >= 85

    u_high, s_high, _ = compute_urgency("REFUND REQUEST", "Billing", "My payment was deducted twice.", "Negative")
    assert u_high == "HIGH" and 65 <= s_high < 85

    u_med, _, _ = compute_urgency("GENERAL INQUIRY", "Shipping", "My delivery is delayed.", "Negative")
    assert u_med in {"MEDIUM", "HIGH"}

    u_low, _, _ = compute_urgency("GENERAL INQUIRY", "Question", "What are your office timings?", "Neutral")
    assert u_low == "LOW"

    # Negative sentiment alone should NOT produce CRITICAL urgency
    u_neg_only, _, _ = compute_urgency("GENERAL INQUIRY", "Disappointed", "I am disappointed with the slow shipping reply.", "Negative")
    assert u_neg_only != "CRITICAL"


def test_7_information_extraction():
    ext = extract_information(
        "Not Provided",
        "rahul@example.com",
        "Damaged Laptop",
        "Hello, I am Rahul. My order ID is ORD12345. I purchased a laptop, but it arrived damaged. Please arrange a replacement.",
    )
    assert ext["customer_name"] == "Rahul"
    assert ext["order_id"] == "ORD12345"
    assert ext["account_id"] == "Not Provided"
    assert "laptop" in ext["issue_summary"].lower()
    assert ext["requested_action"] == "Replacement"

    # Never invent missing info
    ext_missing = extract_information("", "anon@example.com", "Hours", "What are your timings?")
    assert ext_missing["customer_name"] == "Not Provided"
    assert ext_missing["order_id"] == "Not Provided"
    assert ext_missing["account_id"] == "Not Provided"


def test_8_and_9_follow_up_threading_and_duplicate_prevention():
    # Email 1: Initial Refund Complaint
    r1 = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Rahul",
            "sender_email": "rahul.demo@example.com",
            "subject": "Refund Request",
            "body": "Hello, I am Rahul. My payment was deducted for ORD12345 but my order was cancelled.",
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["action_taken"] == "NEW_TICKET_CREATED"
    ticket_id = d1["ticket"]["id"]
    ticket_code = d1["ticket"]["ticket_code"]

    # Email 2: Differently worded follow-up
    r2 = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Rahul",
            "sender_email": "rahul.demo@example.com",
            "subject": "Following Up",
            "body": "I am still waiting for my refund.",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["duplicate_prevented"] is True
    assert d2["ticket"]["id"] == ticket_id
    assert d2["ticket"]["ticket_code"] == ticket_code
    assert d2["ticket"]["email_count"] == 2

    # Email 3: Completely generic wording follow-up
    r3 = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Rahul",
            "sender_email": "rahul.demo@example.com",
            "subject": "Urgent Help",
            "body": "Please resolve my previous complaint.",
        },
    )
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["duplicate_prevented"] is True
    assert d3["ticket"]["id"] == ticket_id
    assert d3["ticket"]["email_count"] == 3

    # Unrelated complaint from the SAME sender (different Order ID / different category) must NOT merge
    r4 = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Rahul",
            "sender_email": "rahul.demo@example.com",
            "subject": "App crash on settings",
            "body": "Unrelated issue: application crashes whenever I log in on mobile. Account ACC9911.",
        },
    )
    assert r4.status_code == 200
    d4 = r4.json()
    assert d4["duplicate_prevented"] is False
    assert d4["ticket"]["id"] != ticket_id


def test_10_and_11_sla_deadline_and_escalation():
    past_time = (utc_now() - timedelta(hours=5)).isoformat()
    r = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Maya",
            "sender_email": "maya@corp.com",
            "subject": "Website down",
            "body": "Your entire website is down with 502 errors!",
            "received_at": past_time,
        },
    )
    assert r.status_code == 200
    ticket = r.json()["ticket"]
    # Critical Bug SLA is 4 hours, created 5h ago -> Overdue & escalated
    assert ticket["sla_duration_hours"] == 4.0
    assert ticket["sla_status"] == "Overdue"
    assert ticket["sla_escalated"] is True
    assert ticket["remaining_seconds"] < 0


def test_12_ticket_status_and_reply_edit():
    r = client.post(
        "/api/emails/process",
        json={
            "sender_name": "Sana",
            "sender_email": "sana@mail.com",
            "subject": "Refund needed",
            "body": "Order ORD44110 cancelled but amount debited.",
        },
    )
    tid = r.json()["ticket"]["id"]

    # Update draft & status
    upd = client.put(
        f"/api/tickets/{tid}",
        json={"draft_body": "Hello Sana, custom verified update.", "urgency": "HIGH"},
    )
    assert upd.status_code == 200
    assert upd.json()["urgency"] == "HIGH"
    assert upd.json()["reply_drafts"][0]["draft_body"] == "Hello Sana, custom verified update."

    # Mark resolved
    st = client.patch(f"/api/tickets/{tid}/status", json={"status": "RESOLVED"})
    assert st.status_code == 200
    assert st.json()["status"] == "RESOLVED"
    assert st.json()["sla_status"] == "Resolved"


def test_13_and_14_csv_and_json_upload():
    csv_content = (
        "sender_name,sender_email,subject,body\n"
        "Elena,elena@test.com,Login crash,Application crashes whenever I log in.\n"
        "Invalid,,Missing Email,No email address here\n"
    ).encode("utf-8")
    r_csv = client.post(
        "/api/emails/upload",
        files={"file": ("batch.csv", io.BytesIO(csv_content), "text/csv")},
    )
    assert r_csv.status_code == 200
    csv_res = r_csv.json()
    assert csv_res["total_detected"] == 2
    assert csv_res["successfully_processed"] == 1
    assert csv_res["failed_records"] == 1

    json_content = json.dumps(
        [
            {
                "sender_name": "Liam",
                "sender_email": "liam@test.com",
                "subject": "Hours",
                "body": "What are your working hours?",
            },
            {
                "sender_name": "Elena",
                "sender_email": "elena@test.com",
                "subject": "Following up",
                "body": "Still crashing whenever I log in, please help.",
            },
        ]
    ).encode("utf-8")
    r_json = client.post(
        "/api/emails/upload",
        files={"file": ("batch.json", io.BytesIO(json_content), "application/json")},
    )
    assert r_json.status_code == 200
    json_res = r_json.json()
    assert json_res["total_detected"] == 2
    assert json_res["successfully_processed"] == 2
    assert json_res["duplicates_prevented"] == 1


def test_15_sample_inbox_idempotency_and_dashboard_stats():
    r1 = client.post("/api/emails/load-samples")
    assert r1.status_code == 200
    assert r1.json()["newly_loaded"] == 54
    assert r1.json()["duplicates_prevented"] >= 5

    # Clicking Load Sample Inbox again must NOT create duplicates
    r2 = client.post("/api/emails/load-samples")
    assert r2.status_code == 200
    assert r2.json()["newly_loaded"] == 0

    stats = client.get("/api/dashboard/stats").json()
    assert stats["summary"]["total_emails_received"] == 54
    assert stats["summary"]["total_tickets"] > 30
    assert stats["summary"]["duplicates_prevented"] >= 5
    assert stats["summary"]["sla_breaches"] >= 1
