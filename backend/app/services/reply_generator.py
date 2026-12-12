"""Contextual AI-assisted reply draft generator with strict safety guardrails."""

from typing import Tuple


def generate_contextual_reply(
    customer_name: str,
    category: str,
    sentiment: str,
    urgency: str,
    order_id: str,
    account_id: str,
    requested_action: str,
    issue_summary: str,
    email_count: int = 1,
) -> Tuple[str, str]:
    """
    Generate an editable, honest, non-committal reply draft.
    Guardrails:
    - Never fabricates order or shipping status.
    - Never claims a refund has been processed.
    - Never makes unauthorized financial commitments.
    Returns (draft_body, tone_label).
    """
    greeting_name = (
        customer_name
        if customer_name and customer_name != "Not Provided"
        else "Customer"
    )

    ref_parts = []
    if order_id and order_id != "Not Provided":
        ref_parts.append(f"Order ID {order_id}")
    if account_id and account_id != "Not Provided":
        ref_parts.append(f"Account ID {account_id}")
    ref_clause = f" regarding {' and '.join(ref_parts)}" if ref_parts else ""

    if sentiment == "Negative":
        opening = (
            "We apologize for the inconvenience and frustration this has caused."
            if email_count == 1
            else "We sincerely apologize for the delay in resolving your follow-up inquiry."
        )
        tone = "Empathetic & Reassuring"
    elif sentiment == "Positive":
        opening = "Thank you for reaching out and for sharing your kind words with us."
        tone = "Warm & Appreciative"
    else:
        opening = "Thank you for contacting our support team."
        tone = "Clear & Professional"

    if category == "REFUND REQUEST":
        body = (
            f"We have received your refund-related complaint{ref_clause} and logged it for review by our billing and support specialists. "
            f"Our team is verifying the transaction details and will follow up with an accurate update as soon as the review is complete."
        )
        if requested_action and requested_action not in {"Not Provided", "Refund"}:
            body += f" Your request for {requested_action.lower()} has been noted on the ticket."
    elif category == "BUG REPORT":
        priority_note = (
            "Given the high severity of the issue, we have escalated this to our engineering team for immediate investigation."
            if urgency in {"CRITICAL", "HIGH"}
            else "Our technical team is reviewing the reported behavior and investigating the root cause."
        )
        body = (
            f"We have logged the technical issue you reported{ref_clause}. "
            f"{priority_note} We will share an update as soon as we have verified findings."
        )
    elif category == "GENERAL INQUIRY":
        if sentiment == "Positive":
            body = (
                f"We truly appreciate your feedback! If there is anything else we can assist you with{ref_clause}, "
                "please feel free to let us know."
            )
        else:
            body = (
                f"We have received your inquiry{ref_clause} and a support representative is reviewing your question "
                "so we can provide accurate information."
            )
    else:
        body = "We have received your message and our team will review it accordingly."

    closing = "Thank you for your patience.\n\nCustomer Support Team"
    draft = f"Hello {greeting_name},\n\n{opening} {body}\n\n{closing}"
    return draft, tone
