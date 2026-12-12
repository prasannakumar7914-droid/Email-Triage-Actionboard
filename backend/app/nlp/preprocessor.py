"""Text preprocessing utilities for NLP classification and similarity matching."""

import re
from typing import List

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
    "can", "could", "did", "do", "does", "for", "from", "had", "has", "have",
    "he", "hello", "her", "here", "hi", "him", "his", "how", "i", "if", "in",
    "into", "is", "it", "its", "just", "me", "my", "no", "not", "of", "on",
    "or", "our", "out", "please", "regard", "regards", "she", "so", "some",
    "team", "thank", "thanks", "that", "the", "their", "them", "then", "there",
    "these", "they", "this", "those", "to", "too", "us", "very", "was", "we",
    "were", "what", "when", "where", "which", "who", "will", "with", "would",
    "you", "your", "yours", "dear", "sir", "madam", "support",
}


def clean_text(text: str) -> str:
    """Normalize text for NLP feature extraction while preserving alphanumeric tokens."""
    if not text:
        return ""
    lowered = text.lower()
    lowered = re.sub(r"http[s]?://\S+", " url_link ", lowered)
    lowered = re.sub(r"\b[\w\.-]+@[\w\.-]+\.\w+\b", " email_addr ", lowered)
    lowered = re.sub(r"[^a-z0-9\s]", " ", lowered)
    lowered = re.sub(r"\s+", " ", lowered).strip()
    return lowered


def tokenize(text: str, remove_stopwords: bool = True) -> List[str]:
    """Tokenize cleaned text into meaningful words."""
    cleaned = clean_text(text)
    tokens = cleaned.split()
    if remove_stopwords:
        tokens = [t for t in tokens if t not in STOPWORDS and len(t) > 1]
    return tokens


def normalize_subject(subject: str) -> str:
    """Strip common email reply/forward prefixes for subject comparison."""
    if not subject:
        return ""
    stripped = re.sub(r"^(re|fw|fwd)\s*:\s*", "", subject.strip(), flags=re.IGNORECASE)
    return clean_text(stripped)
