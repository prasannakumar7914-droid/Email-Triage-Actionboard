"""Context-aware Email Threading & Duplicate Ticket Prevention Engine."""

import re
from typing import Dict, List, Optional
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .preprocessor import clean_text, normalize_subject, tokenize

FOLLOW_UP_PHRASES = [
    "following up",
    "follow up",
    "still waiting",
    "previous complaint",
    "previous email",
    "earlier email",
    "earlier ticket",
    "last email",
    "any update",
    "status update",
    "haven't heard",
    "have not heard",
    "no response",
    "please resolve",
    "reminder",
    "checking in",
    "update on my",
    "again",
]

# Contextual cue mapping when follow-up mentions a domain word briefly
CATEGORY_HINTS = {
    "REFUND REQUEST": {"refund", "money", "payment", "deducted", "charged", "reimbursement", "cancelled"},
    "BUG REPORT": {"bug", "crash", "crashes", "error", "down", "broken", "login", "fix"},
    "GENERAL INQUIRY": {"hours", "address", "delivery", "shipping", "invoice", "question"},
}


def _jaccard_overlap(tokens_a: List[str], tokens_b: List[str]) -> float:
    set_a, set_b = set(tokens_a), set(tokens_b)
    if not set_a or not set_b:
        return 0.0
    return len(set_a & set_b) / len(set_a | set_b)


def _has_follow_up_intent(subject: str, body: str) -> bool:
    subj = (subject or "").strip().lower()
    if re.match(r"^(re|fwd?)\s*:", subj):
        return True
    combined = f"{subj} {(body or '').lower()}"
    return any(phrase in combined for phrase in FOLLOW_UP_PHRASES)


def find_matching_ticket(
    sender_email: str,
    subject: str,
    body: str,
    predicted_category: str,
    extracted_order_id: str,
    candidate_tickets: List[Dict],
    similarity_threshold: float = 0.40,
    uncertain_min: float = 0.22,
) -> Dict:
    """
    Search existing unresolved tickets to detect follow-ups or duplicate complaints.

    Each candidate dict contains:
      - ticket_id, ticket_code, customer_email, subject, issue_summary,
        category, order_id, combined_text (subject + all emails in thread)

    Returns:
      {
        "matched": bool,
        "uncertain": bool,
        "ticket_id": Optional[int],
        "similarity_score": float,
        "is_follow_up": bool,
        "match_reason": str,
      }
    """
    if not candidate_tickets or predicted_category == "SPAM":
        return {
            "matched": False,
            "uncertain": False,
            "ticket_id": None,
            "similarity_score": 0.0,
            "is_follow_up": False,
            "match_reason": "No eligible unresolved tickets to match",
        }

    sender_norm = (sender_email or "").strip().lower()
    same_sender_tickets = [
        t for t in candidate_tickets if (t.get("customer_email") or "").strip().lower() == sender_norm
    ]

    incoming_text = clean_text(f"{subject} {body}")
    incoming_subj = normalize_subject(subject)
    incoming_tokens = tokenize(f"{subject} {body}")
    is_follow_up = _has_follow_up_intent(subject, body)

    best_match = None
    best_score = 0.0
    best_reason = ""

    # Evaluate same-sender tickets first with rich contextual signals
    pool = same_sender_tickets if same_sender_tickets else candidate_tickets

    corpus = [incoming_text] + [clean_text(t["combined_text"]) for t in pool]
    try:
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        tfidf_matrix = vectorizer.fit_transform(corpus)
        cos_scores = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:]).flatten()
    except ValueError:
        cos_scores = [0.0] * len(pool)

    for idx, ticket in enumerate(pool):
        is_same_sender = (ticket.get("customer_email") or "").strip().lower() == sender_norm
        ticket_order_id = (ticket.get("order_id") or "Not Provided").upper()
        incoming_order_up = (extracted_order_id or "Not Provided").upper()

        # Hard conflict guard: distinct explicit Order IDs must NEVER merge
        if (
            ticket_order_id != "NOT PROVIDED"
            and incoming_order_up != "NOT PROVIDED"
            and ticket_order_id != incoming_order_up
        ):
            continue

        cos_sim = float(cos_scores[idx])
        subj_sim = _jaccard_overlap(tokenize(incoming_subj), tokenize(normalize_subject(ticket["subject"])))
        kw_overlap = _jaccard_overlap(incoming_tokens, tokenize(ticket["combined_text"]))

        # Exact Order ID match from same sender
        order_match = (
            is_same_sender
            and incoming_order_up != "NOT PROVIDED"
            and ticket_order_id == incoming_order_up
        )

        # Contextual category compatibility check
        same_category = ticket["category"] == predicted_category
        body_lower = f"{subject} {body}".lower()
        hint_overlap = any(
            kw in body_lower for kw in CATEGORY_HINTS.get(ticket["category"], set())
        )

        # Composite similarity score
        composite = (0.55 * cos_sim) + (0.25 * subj_sim) + (0.20 * kw_overlap)

        if order_match:
            composite = max(composite, 0.88)
            reason = f"Same sender & matching Order ID ({incoming_order_up})"
        elif is_same_sender and is_follow_up and (same_category or hint_overlap or len(same_sender_tickets) == 1):
            # Differently worded follow-ups ("Following Up / Urgent Help / still waiting / previous complaint")
            # Do not merge if incoming clearly states a completely different explicit problem category without generic phrasing
            is_generic_followup = len(incoming_tokens) <= 10 or any(
                p in body_lower for p in ["previous complaint", "previous email", "earlier", "still waiting", "following up", "any update"]
            )
            if same_category or hint_overlap or is_generic_followup:
                composite = max(composite, 0.72 if same_category or hint_overlap else 0.58)
                reason = (
                    f"Same sender follow-up cue detected with contextual continuity "
                    f"(TF-IDF={cos_sim:.2f}, category={ticket['category']})"
                )
            else:
                reason = f"Same sender but distinct complaint topic (TF-IDF={cos_sim:.2f})"
        elif is_same_sender:
            # Same sender without explicit follow-up phrase: require strong text similarity and compatible category
            if not same_category and cos_sim < 0.55:
                composite *= 0.45
                reason = f"Same sender but unrelated category ({predicted_category} vs {ticket['category']})"
            else:
                composite = max(composite, cos_sim)
                reason = f"Same sender text similarity (TF-IDF={cos_sim:.2f}, subject overlap={subj_sim:.2f})"
        else:
            # Different sender: only match near-identical duplicate blasts/forwards
            composite = cos_sim
            if composite < 0.85:
                continue
            reason = f"Near-identical cross-sender duplicate content (TF-IDF={cos_sim:.2f})"

        if composite > best_score:
            best_score = composite
            best_match = ticket
            best_reason = reason

    best_score = round(min(1.0, best_score), 3)

    if best_match and best_score >= similarity_threshold:
        return {
            "matched": True,
            "uncertain": False,
            "ticket_id": best_match["ticket_id"],
            "similarity_score": best_score,
            "is_follow_up": is_follow_up,
            "match_reason": best_reason,
        }

    if best_match and best_score >= uncertain_min:
        return {
            "matched": False,
            "uncertain": True,
            "ticket_id": best_match["ticket_id"],
            "similarity_score": best_score,
            "is_follow_up": is_follow_up,
            "match_reason": (
                f"Uncertain similarity ({best_score:.0%}) with {best_match['ticket_code']} — "
                f"created separate ticket and flagged for manual review"
            ),
        }

    return {
        "matched": False,
        "uncertain": False,
        "ticket_id": None,
        "similarity_score": best_score,
        "is_follow_up": is_follow_up,
        "match_reason": "No matching unresolved ticket above similarity threshold",
    }
