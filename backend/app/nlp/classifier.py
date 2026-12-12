"""Hybrid Email Classification Engine combining TF-IDF + Logistic Regression and rule-based NLP."""

import re
from typing import Dict, List, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from .preprocessor import clean_text

CATEGORIES = ["BUG REPORT", "REFUND REQUEST", "GENERAL INQUIRY", "SPAM"]

# Diverse, realistic training corpus covering varied expressions of each intent
TRAINING_CORPUS: List[Tuple[str, str]] = [
    # BUG REPORT
    ("Application crashes whenever I log in", "BUG REPORT"),
    ("App keeps crashing on startup after the latest update", "BUG REPORT"),
    ("Your entire website is down and returning 502 bad gateway error", "BUG REPORT"),
    ("Login button is unresponsive on mobile browser", "BUG REPORT"),
    ("Getting 500 internal server error when submitting checkout form", "BUG REPORT"),
    ("Dashboard fails to load charts and freezes the browser tab", "BUG REPORT"),
    ("Two factor authentication code throws invalid token bug", "BUG REPORT"),
    ("Export to PDF feature produces a blank corrupted file", "BUG REPORT"),
    ("Search bar returns no results even for valid product names", "BUG REPORT"),
    ("Session times out every two minutes while editing profile", "BUG REPORT"),
    ("API webhook endpoint is throwing timeout exceptions", "BUG REPORT"),
    ("Password reset link redirects to a broken 404 page", "BUG REPORT"),
    ("Upload button does not work on Safari and Chrome", "BUG REPORT"),
    ("Notifications badge shows unread count even after reading all alerts", "BUG REPORT"),
    ("Payment gateway integration fails with unexpected JavaScript error", "BUG REPORT"),
    ("Account settings page won't save changes and shows network error", "BUG REPORT"),
    ("Mobile app freezes whenever I open my order history", "BUG REPORT"),
    ("Video player crashes with black screen on Android", "BUG REPORT"),

    # REFUND REQUEST
    ("My money was deducted but my order was cancelled", "REFUND REQUEST"),
    ("My payment was deducted twice for the same order please refund", "REFUND REQUEST"),
    ("I returned the damaged item last week and still waiting for my refund", "REFUND REQUEST"),
    ("Charged twice on my credit card for order ORD12345 need money back", "REFUND REQUEST"),
    ("Order was never delivered so I want a full refund immediately", "REFUND REQUEST"),
    ("Please cancel my subscription and reimburse the renewal charge", "REFUND REQUEST"),
    ("I received a defective laptop and would like a refund or replacement", "REFUND REQUEST"),
    ("Duplicate billing occurred on my account today please reverse one charge", "REFUND REQUEST"),
    ("My refund has been pending for ten days without any update", "REFUND REQUEST"),
    ("Amount debited from bank account but transaction failed on your site", "REFUND REQUEST"),
    ("Wrong product shipped please process a return and credit back my card", "REFUND REQUEST"),
    ("I accidentally paid twice and need the extra amount refunded", "REFUND REQUEST"),
    ("Following up on my cancelled order refund status", "REFUND REQUEST"),
    ("Unauthorized renewal fee deducted from my card please refund", "REFUND REQUEST"),
    ("Still waiting for reimbursement of order cancelled three days ago", "REFUND REQUEST"),
    ("Damaged parcel delivered requesting full refund to original payment method", "REFUND REQUEST"),
    ("Money taken from wallet but booking not confirmed need refund", "REFUND REQUEST"),
    ("Please refund my security deposit as account is closed", "REFUND REQUEST"),

    # GENERAL INQUIRY
    ("What are your working hours", "GENERAL INQUIRY"),
    ("Please provide your office address and phone number", "GENERAL INQUIRY"),
    ("Do you offer student discounts on annual plans", "GENERAL INQUIRY"),
    ("What are your office timings on weekends and holidays", "GENERAL INQUIRY"),
    ("Could you share your enterprise pricing brochure", "GENERAL INQUIRY"),
    ("How do I update my billing address on the portal", "GENERAL INQUIRY"),
    ("My delivery is delayed can you check the expected arrival date", "GENERAL INQUIRY"),
    ("Where can I download my tax invoice for last month", "GENERAL INQUIRY"),
    ("Do you ship internationally to Canada and UK", "GENERAL INQUIRY"),
    ("Thank you so much I love your service and fast delivery", "GENERAL INQUIRY"),
    ("Can I upgrade my current subscription tier mid month", "GENERAL INQUIRY"),
    ("What payment methods do you accept for corporate accounts", "GENERAL INQUIRY"),
    ("Could you tell me the warranty period on electronics", "GENERAL INQUIRY"),
    ("How long does standard shipping usually take", "GENERAL INQUIRY"),
    ("Just wanted to appreciate your helpful customer support team", "GENERAL INQUIRY"),
    ("Is there an API documentation portal for developers", "GENERAL INQUIRY"),
    ("Can I change the delivery address before shipment", "GENERAL INQUIRY"),
    ("Do you have a physical store location in Bangalore", "GENERAL INQUIRY"),

    # SPAM
    ("Congratulations you won a free prize click here to claim now", "SPAM"),
    ("Claim your free iPhone 16 reward today limited time offer", "SPAM"),
    ("Earn 5000 dollars weekly working from home no experience needed", "SPAM"),
    ("Urgent crypto investment opportunity double your bitcoin overnight", "SPAM"),
    ("You have been selected for an exclusive lottery cash bonus click link", "SPAM"),
    ("Hot singles in your area waiting to chat register free", "SPAM"),
    ("Buy cheap prescription pills online without doctor approval", "SPAM"),
    ("Act now 90 percent off luxury watches replica clearance sale", "SPAM"),
    ("Your bank account needs immediate verification click unknown link", "SPAM"),
    ("Boost your website SEO rank number one on Google guaranteed", "SPAM"),
    ("Make fast money trading forex signals join our VIP telegram", "SPAM"),
    ("Winner alert claim your gift card voucher before midnight", "SPAM"),
    ("Free casino spins deposit zero dollars and win huge jackpot", "SPAM"),
    ("Unclaimed inheritance funds waiting for your confirmation reply now", "SPAM"),
    ("Discount Viagra and weight loss miracle pill order today", "SPAM"),
    ("Click here to unlock your surprise cash prize reward", "SPAM"),
]

KEYWORD_RULES: Dict[str, List[Tuple[str, float]]] = {
    "BUG REPORT": [
        ("crash", 0.32), ("crashes", 0.35), ("crashing", 0.35), ("website is down", 0.45),
        ("server down", 0.42), ("site is down", 0.42), ("bug", 0.30), ("error", 0.24),
        ("500", 0.25), ("502", 0.28), ("404", 0.25), ("not working", 0.26),
        ("doesn't work", 0.26), ("does not work", 0.26), ("broken", 0.28),
        ("freeze", 0.28), ("freezes", 0.28), ("timeout", 0.28), ("exception", 0.30),
        ("unresponsive", 0.28), ("blank page", 0.30), ("cannot log in", 0.28),
        ("whenever i log in", 0.34), ("glitch", 0.28), ("outage", 0.38),
    ],
    "REFUND REQUEST": [
        ("refund", 0.42), ("money was deducted", 0.40), ("deducted twice", 0.42),
        ("charged twice", 0.42), ("double charge", 0.40), ("money back", 0.36),
        ("reimburse", 0.36), ("reimbursement", 0.36), ("credit back", 0.34),
        ("reverse the charge", 0.36), ("order was cancelled", 0.32), ("cancelled order", 0.32),
        ("debited", 0.30), ("damaged", 0.24), ("replacement", 0.26), ("defective", 0.26),
        ("return", 0.18), ("billing error", 0.30),
    ],
    "GENERAL INQUIRY": [
        ("working hours", 0.40), ("office hours", 0.40), ("office timings", 0.40),
        ("office address", 0.38), ("pricing", 0.30), ("how do i", 0.28),
        ("could you tell", 0.26), ("please provide", 0.22), ("what are your", 0.26),
        ("where can i", 0.26), ("do you offer", 0.30), ("do you ship", 0.32),
        ("warranty", 0.28), ("invoice", 0.22), ("delivery is delayed", 0.26),
        ("tracking", 0.24), ("love your service", 0.34), ("thank you", 0.18),
    ],
    "SPAM": [
        ("won a free", 0.48), ("free prize", 0.48), ("congratulations", 0.34),
        ("click here", 0.36), ("lottery", 0.45), ("jackpot", 0.45),
        ("claim your", 0.36), ("crypto", 0.32), ("bitcoin", 0.35),
        ("work from home", 0.34), ("earn $", 0.36), ("gift card", 0.32),
        ("viagra", 0.50), ("casino", 0.45), ("limited time offer", 0.30),
        ("seo rank", 0.38), ("free iphone", 0.45), ("double your", 0.34),
    ],
}


class EmailClassifier:
    """Hybrid TF-IDF + LogisticRegression + Rule-Based Email Classifier."""

    def __init__(self):
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)
        texts = [clean_text(t) for t, _ in TRAINING_CORPUS]
        labels = [lbl for _, lbl in TRAINING_CORPUS]
        x_train = self.vectorizer.fit_transform(texts)
        self.model = LogisticRegression(C=2.5, max_iter=500, class_weight="balanced")
        self.model.fit(x_train, labels)
        self.classes = list(self.model.classes_)

    def classify(
        self,
        subject: str,
        body: str,
        confidence_threshold: float = 0.60,
    ) -> Dict:
        """
        Classify an email into BUG REPORT, REFUND REQUEST, GENERAL INQUIRY, or SPAM.
        Returns predicted_category, confidence, reasoning_tags, detected_keywords, needs_manual_review.
        """
        combined_raw = f"{subject or ''} {body or ''}".strip()
        cleaned = clean_text(combined_raw)
        lowered = combined_raw.lower()

        # 1. ML probabilities
        vec = self.vectorizer.transform([cleaned])
        ml_probs_arr = self.model.predict_proba(vec)[0]
        ml_probs = {cls: float(prob) for cls, prob in zip(self.classes, ml_probs_arr)}

        # 2. Rule-based scores and keyword hits
        rule_scores: Dict[str, float] = {cat: 0.0 for cat in CATEGORIES}
        detected_by_cat: Dict[str, List[str]] = {cat: [] for cat in CATEGORIES}

        for cat, rules in KEYWORD_RULES.items():
            for kw, weight in rules:
                if re.search(r"\b" + re.escape(kw) + r"\b", lowered) or kw in lowered:
                    rule_scores[cat] += weight
                    detected_by_cat[cat].append(kw)

        # Normalize rule scores into soft distribution if any rule fired
        total_rule = sum(rule_scores.values())
        if total_rule > 0:
            rule_probs = {cat: rule_scores[cat] / max(total_rule, 1.0) for cat in CATEGORIES}
            # Blend 55% ML + 45% Rules when rules have signal
            blended = {
                cat: (0.55 * ml_probs.get(cat, 0.0)) + (0.45 * rule_probs.get(cat, 0.0))
                for cat in CATEGORIES
            }
        else:
            # Pure ML fallback for unseen phrasing without exact keywords
            blended = {cat: ml_probs.get(cat, 0.0) * 0.88 for cat in CATEGORIES}

        # Pick top two categories
        sorted_cats = sorted(blended.items(), key=lambda x: x[1], reverse=True)
        best_cat, best_score = sorted_cats[0]
        second_cat, second_score = sorted_cats[1]

        # Calibrate confidence cleanly to [0.15, 0.99]
        total_blended = sum(blended.values()) or 1.0
        calibrated_conf = round(min(0.99, max(0.15, best_score / total_blended)), 3)
        margin = (best_score - second_score) / total_blended

        # Boost calibration modestly when both ML and rules agree strongly
        if detected_by_cat[best_cat] and ml_probs.get(best_cat, 0) >= 0.45 and margin >= 0.25:
            calibrated_conf = round(min(0.98, max(calibrated_conf, 0.78 + min(0.18, len(detected_by_cat[best_cat]) * 0.05))), 3)

        needs_review = calibrated_conf < confidence_threshold or margin < 0.12

        reasoning_tags: List[str] = []
        matched_kws = detected_by_cat[best_cat][:6]
        if matched_kws:
            reasoning_tags.append(f"Matched {best_cat.lower()} signals: {', '.join(matched_kws[:3])}")
        else:
            reasoning_tags.append("Classified via TF-IDF semantic similarity (no explicit rule keyword)")

        if ml_probs.get(best_cat, 0) >= 0.5:
            reasoning_tags.append(f"TF-IDF ML model alignment ({round(ml_probs[best_cat] * 100)}%)")

        if needs_review:
            reasoning_tags.append("Low confidence / ambiguous intent — manual review recommended")

        all_detected = matched_kws if matched_kws else [
            kw for cat_kws in detected_by_cat.values() for kw in cat_kws
        ][:4]

        return {
            "predicted_category": best_cat,
            "confidence": calibrated_conf,
            "reasoning_tags": reasoning_tags,
            "detected_keywords": all_detected,
            "needs_manual_review": needs_review,
            "scores": {k: round(v / total_blended, 3) for k, v in blended.items()},
        }


# Singleton classifier instance initialized once on startup
email_classifier = EmailClassifier()
