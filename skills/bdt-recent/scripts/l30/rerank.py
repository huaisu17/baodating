import re

_TRAILING_INTENT_MODIFIER_RE = re.compile(
    r"(?:\s+(?:and|or|&|,)\s*)?"
    r"\b("
    r"use cases|use case|workflows|workflow|"
    r"examples|example|tutorial|tutorials|"
    r"review|reviews|comparison|applications|"
    r"in practice|production use|production|"
    r"how i use"
    r")\b[\s?.,:;!]*$",
    re.IGNORECASE,
)
_LEADING_INTENT_MODIFIER_RE = re.compile(
    r"^(?:emerging|rising|upcoming|growing)(?:\s+|$)", re.IGNORECASE
)
def _primary_entity(topic: str) -> str:
    """Extract the primary entity from the topic for grounding checks.

    Strips leading trend and trailing intent modifiers (see planner._INTENT_MODIFIER_PATTERNS),
    trims trailing punctuation, collapses whitespace. Returns the empty
    string for topics that are all intent modifier with no entity, so
    callers can skip the grounding check.
    """
    stripped = _LEADING_INTENT_MODIFIER_RE.sub("", topic, count=1)
    while True:
        shortened = _TRAILING_INTENT_MODIFIER_RE.sub("", stripped, count=1)
        if shortened == stripped:
            break
        stripped = shortened
    stripped = re.sub(r"\s+", " ", stripped).strip(" \t\r\n?.,:;!")
    return stripped

