"""Rule-based and lexicon-driven sentiment analysis engine."""

import re
from typing import Tuple

POSITIVE_WORDS = {
    "amazing": 2.0,
    "appreciate": 1.6,
    "appreciated": 1.6,
    "awesome": 2.0,
    "best": 1.7,
    "brilliant": 1.9,
    "clean": 1.0,
    "delighted": 2.0,
    "easy": 1.1,
    "enjoy": 1.5,
    "enjoyed": 1.5,
    "excellent": 2.0,
    "fantastic": 2.0,
    "fast": 1.1,
    "friendly": 1.4,
    "glad": 1.4,
    "good": 1.3,
    "grateful": 1.8,
    "great": 1.7,
    "happy": 1.6,
    "helpful": 1.6,
    "impressed": 1.8,
    "love": 2.0,
    "loved": 2.0,
    "nice": 1.2,
    "outstanding": 2.1,
    "perfect": 1.9,
    "pleased": 1.6,
    "polite": 1.3,
    "prompt": 1.3,
    "quick": 1.1,
    "reliable": 1.4,
    "satisfied": 1.7,
    "smooth": 1.3,
    "solved": 1.4,
    "superb": 2.0,
    "thank": 1.2,
    "thankful": 1.7,
    "thanks": 1.1,
    "wonderful": 2.0,
}

NEGATIVE_WORDS = {
    "angry": -2.0,
    "annoyed": -1.6,
    "annoying": -1.6,
    "awful": -2.1,
    "bad": -1.5,
    "broken": -1.8,
    "cancelled": -1.0,
    "charged": -0.6,
    "complaint": -1.4,
    "confused": -0.9,
    "crash": -1.6,
    "crashes": -1.7,
    "crashing": -1.7,
    "damaged": -1.8,
    "deducted": -0.9,
    "defective": -1.8,
    "delay": -1.2,
    "delayed": -1.3,
    "disappointed": -2.0,
    "disappointing": -1.9,
    "disgusted": -2.2,
    "down": -1.0,
    "error": -1.2,
    "failed": -1.5,
    "failure": -1.6,
    "faulty": -1.7,
    "frustrated": -1.9,
    "frustrating": -1.9,
    "furious": -2.3,
    "horrible": -2.2,
    "inconvenience": -1.3,
    "issue": -0.9,
    "late": -1.1,
    "missing": -1.3,
    "nightmare": -2.2,
    "outage": -1.5,
    "pathetic": -2.2,
    "poor": -1.6,
    "problem": -1.1,
    "ridiculous": -2.0,
    "ruined": -2.0,
    "scam": -2.4,
    "slow": -1.1,
    "stuck": -1.2,
    "terrible": -2.2,
    "unable": -1.2,
    "unacceptable": -2.2,
    "unhappy": -1.8,
    "unhelpful": -1.7,
    "unresponsive": -1.7,
    "upset": -1.8,
    "useless": -2.0,
    "waiting": -0.8,
    "worst": -2.3,
    "wrong": -1.2,
}

NEGATIONS = {"not", "no", "never", "neither", "hardly", "barely", "dont", "don't", "didnt", "didn't", "cant", "can't", "wont", "won't"}
INTENSIFIERS = {"extremely": 1.5, "very": 1.35, "really": 1.3, "super": 1.3, "totally": 1.4, "completely": 1.4, "deeply": 1.4, "absolutely": 1.4}

POSITIVE_PHRASES = [
    "love your service",
    "great job",
    "thank you so much",
    "very happy",
    "works great",
    "really appreciate",
]

NEGATIVE_PHRASES = [
    "extremely disappointed",
    "not working",
    "still waiting",
    "worst experience",
    "never arrived",
    "waste of time",
    "money was deducted",
    "charged twice",
    "no response",
]


def analyze_sentiment(subject: str, body: str) -> Tuple[str, float]:
    """
    Detect customer sentiment as Positive, Negative, or Neutral.
    Returns (label, normalized_score_between_-1_and_1).
    """
    full_text = f"{subject or ''} {body or ''}".lower()

    # Neutral courtesy sign-offs should not skew purely informational queries positive
    trimmed_body = re.sub(r"\b(thank you|thanks|please)\b", " ", full_text)

    score = 0.0

    for phrase in POSITIVE_PHRASES:
        if phrase in full_text:
            score += 2.0

    for phrase in NEGATIVE_PHRASES:
        if phrase in full_text:
            score -= 2.0

    tokens = re.findall(r"[a-z']+", trimmed_body)
    for idx, tok in enumerate(tokens):
        val = POSITIVE_WORDS.get(tok, 0.0) or NEGATIVE_WORDS.get(tok, 0.0)
        if val == 0.0:
            continue

        # Check previous 2 tokens for intensifier or negation
        window = tokens[max(0, idx - 2):idx]
        multiplier = 1.0
        for prev in window:
            if prev in INTENSIFIERS:
                multiplier *= INTENSIFIERS[prev]
            if prev in NEGATIONS:
                multiplier *= -0.9
        score += val * multiplier

    # Clamp normalized score to [-1.0, 1.0]
    normalized = max(-1.0, min(1.0, round(score / 4.0, 3)))

    if score >= 1.0:
        return "Positive", normalized
    if score <= -0.8:
        return "Negative", normalized
    return "Neutral", normalized
