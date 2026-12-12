"""Regex and text-processing based structured information extraction."""

import re
from typing import Dict


GENERIC_SENDER_NAMES = {"", "not provided", "unknown", "customer", "user", "support", "n/a", "none"}

NAME_PATTERNS = [
    re.compile(r"\b(?:hello|hi|hey|dear\s+team|greetings)[,\s]+(?:i\s+am|i'm|this\s+is|my\s+name\s+is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)", re.IGNORECASE),
    re.compile(r"\b(?:i\s+am|i'm|my\s+name\s+is|this\s+is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b"),
    re.compile(r"(?:regards|thanks|thank\s+you|sincerely|best|cheers)[,\s]*\n+\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)", re.IGNORECASE),
]

ORDER_ID_PATTERNS = [
    re.compile(r"\b(ORD[-_#]?\d{3,10})\b", re.IGNORECASE),
    re.compile(r"\border\s*(?:id|no|number|#)?\s*[:#-]?\s*([A-Z]{2,5}[-_]?\d{3,10}|\d{5,10})\b", re.IGNORECASE),
]

ACCOUNT_ID_PATTERNS = [
    re.compile(r"\b((?:ACC|ACCT|USR|CUST|CID)[-_#]?\d{3,10})\b", re.IGNORECASE),
    re.compile(r"\baccount\s*(?:id|no|number|#)?\s*[:#-]?\s*([A-Z0-9-]{4,14})\b", re.IGNORECASE),
]

ACTION_RULES = [
    ("Replacement", [r"\breplacement\b", r"\breplace\b", r"\bexchange\b", r"\bsend a new\b"]),
    ("Full Refund", [r"\bfull refund\b", r"\brefund my money\b", r"\breturn my money\b", r"\bmoney back\b"]),
    ("Refund", [r"\brefund\b", r"\breimburse\b", r"\bcredit back\b", r"\breverse the charge\b", r"\bdeducted\b"]),
    ("Order Cancellation", [r"\bcancel\b", r"\bcancellation\b"]),
    ("Account Access Restoration", [r"\bunlock\b", r"\breset password\b", r"\blog\s*in\b", r"\baccess my account\b"]),
    ("Bug Fix / Technical Support", [r"\bfix\b", r"\bcrash", r"\bbug\b", r"\berror\b", r"\bnot working\b", r"\bwebsite is down\b", r"\btroubleshoot\b"]),
    ("Order / Delivery Status Update", [r"\btracking\b", r"\bdelivery\b", r"\bshipped\b", r"\bwhere is my order\b", r"\bdelayed\b"]),
    ("Information Request", [r"\bworking hours\b", r"\boffice hours\b", r"\btimings\b", r"\baddress\b", r"\bpricing\b", r"\bplease provide\b", r"\bcould you tell\b"]),
]


def _extract_name(sender_name: str, body: str) -> str:
    """Extract customer name from body introductions/sign-offs or clean sender_name."""
    for pattern in NAME_PATTERNS:
        match = pattern.search(body or "")
        if match:
            candidate = match.group(1).strip(" .,!?\n\r")
            if candidate.lower() not in GENERIC_SENDER_NAMES and len(candidate) >= 2:
                return candidate

    cleaned_sender = (sender_name or "").strip()
    if cleaned_sender.lower() not in GENERIC_SENDER_NAMES and "@" not in cleaned_sender:
        return cleaned_sender

    return "Not Provided"


def _extract_order_id(subject: str, body: str) -> str:
    combined = f"{subject or ''} {body or ''}"
    for pattern in ORDER_ID_PATTERNS:
        match = pattern.search(combined)
        if match:
            val = match.group(1).strip().upper()
            if val not in {"NUMBER", "ID", "ORDER"}:
                return val
    return "Not Provided"


def _extract_account_id(subject: str, body: str) -> str:
    combined = f"{subject or ''} {body or ''}"
    for pattern in ACCOUNT_ID_PATTERNS:
        match = pattern.search(combined)
        if match:
            val = match.group(1).strip().upper()
            if val not in {"NUMBER", "ID", "ACCOUNT", "IS"} and any(c.isdigit() for c in val):
                return val
    return "Not Provided"


def _extract_requested_action(subject: str, body: str) -> str:
    combined = f"{subject or ''} {body or ''}".lower()
    for action_label, patterns in ACTION_RULES:
        for pat in patterns:
            if re.search(pat, combined):
                return action_label
    return "Not Provided"


def _generate_issue_summary(subject: str, body: str) -> str:
    """Create a concise summary of the customer's email without inventing facts."""
    raw = (body or "").strip()
    if not raw:
        return (subject or "No issue details provided").strip()

    # Split into sentences and filter out pure greetings / pleasantries / sign-offs
    sentences = re.split(r"(?<=[.!?])\s+|\n+", raw)
    skip_re = re.compile(
        r"^(hi|hello|hey|dear|greetings|thanks|thank you|regards|sincerely|best|cheers|i am \w+|my name is \w+)[.,!\s]*$",
        re.IGNORECASE,
    )
    meaningful = []
    for sent in sentences:
        s = sent.strip()
        if not s or skip_re.match(s):
            continue
        # Strip leading "Hello, I am Rahul." inside a compound sentence if short
        s = re.sub(r"^(?:hello|hi|hey),?\s*(?:i\s+am|i'm|my\s+name\s+is)\s+[a-z\s]+?\.\s*", "", s, flags=re.IGNORECASE)
        if s and not re.match(r"^(?:my\s+order\s+id\s+is|order\s+id\s*:)\s*[a-z0-9-]+\.?$", s, re.IGNORECASE):
            meaningful.append(s)

    if not meaningful:
        meaningful = [s.strip() for s in sentences if s.strip()]

    summary = " ".join(meaningful[:2]).strip()
    if len(summary) > 190:
        summary = summary[:187].rstrip() + "..."
    return summary or (subject or "Not Provided")


def extract_information(sender_name: str, sender_email: str, subject: str, body: str) -> Dict[str, str]:
    """Extract required customer and issue fields, never fabricating missing data."""
    return {
        "customer_name": _extract_name(sender_name, body),
        "sender_email": (sender_email or "Not Provided").strip(),
        "order_id": _extract_order_id(subject, body),
        "account_id": _extract_account_id(subject, body),
        "issue_summary": _generate_issue_summary(subject, body),
        "requested_action": _extract_requested_action(subject, body),
    }
