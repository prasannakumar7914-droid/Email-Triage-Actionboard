"""Urgency & transparent priority scoring engine."""

from typing import Tuple

CRITICAL_PHRASES = [
    ("entire website is down", 42),
    ("website is down", 40),
    ("site is down", 40),
    ("server is down", 40),
    ("system is down", 40),
    ("platform is down", 40),
    ("production outage", 42),
    ("service outage", 38),
    ("complete outage", 42),
    ("all users affected", 38),
    ("everyone is locked out", 38),
    ("payment gateway down", 38),
    ("checkout is completely broken", 36),
    ("security breach", 42),
    ("data leak", 42),
    ("data loss", 38),
    ("cannot access anything", 35),
]

HIGH_PHRASES = [
    ("deducted twice", 26),
    ("charged twice", 26),
    ("double charge", 26),
    ("double deduction", 26),
    ("unauthorized charge", 28),
    ("crashes whenever i log in", 26),
    ("crash on login", 25),
    ("cannot log in", 22),
    ("can't log in", 22),
    ("unable to login", 22),
    ("locked out", 24),
    ("arrived damaged", 22),
    ("completely broken", 22),
    ("urgent", 16),
    ("asap", 16),
    ("immediately", 16),
    ("critical", 20),
    ("still waiting", 14),
    ("days without", 16),
    ("money was deducted", 18),
    ("payment failed", 18),
]

MEDIUM_PHRASES = [
    ("delayed", 12),
    ("delivery is delayed", 14),
    ("refund", 12),
    ("replacement", 12),
    ("missing item", 14),
    ("not working properly", 12),
    ("bug", 10),
    ("error", 10),
    ("follow up", 10),
    ("following up", 10),
]

LOW_PHRASES = [
    ("working hours", -14),
    ("office hours", -14),
    ("office timings", -14),
    ("office address", -14),
    ("pricing", -10),
    ("how do i", -8),
    ("general question", -12),
    ("just wanted to thank", -15),
    ("love your service", -15),
]

CATEGORY_BASE_SCORES = {
    "BUG REPORT": 44,
    "REFUND REQUEST": 48,
    "GENERAL INQUIRY": 22,
    "SPAM": 5,
}


def compute_urgency(
    category: str,
    subject: str,
    body: str,
    sentiment: str,
    email_count: int = 1,
) -> Tuple[str, int, str]:
    """
    Calculate urgency level (CRITICAL, HIGH, MEDIUM, LOW),
    numeric priority score (0-100), and transparent explanation.
    Note: Negative sentiment alone does NOT trigger CRITICAL urgency.
    """
    if category == "SPAM":
        return "LOW", 5, "Classified as SPAM — no support escalation required"

    text = f"{subject or ''} {body or ''}".lower()
    score = CATEGORY_BASE_SCORES.get(category, 30)
    reasons = [f"Base category weight ({category}: {score})"]

    critical_hit = False
    for phrase, weight in CRITICAL_PHRASES:
        if phrase in text:
            score += weight
            critical_hit = True
            reasons.append(f"Critical impact signal: '{phrase}' (+{weight})")
            break

    high_hits = 0
    for phrase, weight in HIGH_PHRASES:
        if phrase in text and high_hits < 2:
            score += weight
            high_hits += 1
            reasons.append(f"High severity indicator: '{phrase}' (+{weight})")

    medium_hits = 0
    for phrase, weight in MEDIUM_PHRASES:
        if phrase in text and medium_hits < 2 and not critical_hit:
            score += weight
            medium_hits += 1
            reasons.append(f"Operational issue signal: '{phrase}' (+{weight})")

    for phrase, weight in LOW_PHRASES:
        if phrase in text:
            score += weight
            reasons.append(f"Informational/low-urgency signal: '{phrase}' ({weight})")
            break

    # Follow-up escalation boost (capped so inquiries don't falsely become critical)
    if email_count > 1:
        follow_up_boost = min(15, (email_count - 1) * 7)
        score += follow_up_boost
        reasons.append(f"Repeated follow-ups ({email_count} emails in thread: +{follow_up_boost})")

    # Small sentiment nuance without letting negative sentiment masquerade as critical outage
    if sentiment == "Negative" and not critical_hit:
        score += 4
        reasons.append("Customer frustration noted (+4)")

    final_score = max(5, min(100, int(round(score))))

    if critical_hit or final_score >= 85:
        urgency = "CRITICAL"
    elif final_score >= 65:
        urgency = "HIGH"
    elif final_score >= 40:
        urgency = "MEDIUM"
    else:
        urgency = "LOW"

    return urgency, final_score, "; ".join(reasons)
