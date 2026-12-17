"""Title duplicate detection (FR-04, BR-07).

The score blends three measures so that reworded titles, reordered titles
and near-identical spellings are all caught:
  * token overlap  - Jaccard of meaningful words (stemmed, stop words removed)
  * trigram        - Dice coefficient of character trigrams
  * edit distance  - normalized Levenshtein on the cleaned title
"""
import re

THRESHOLD = 70

STOP_WORDS = {
    "a", "an", "the", "and", "or", "of", "for", "in", "on", "to", "with", "at", "by",
    "using", "based", "via", "its", "into", "from", "as", "is", "be", "towards", "toward",
    "system", "systems", "development", "design", "implementation", "application",
    "davao", "oriental", "state", "university", "dorsu", "facet", "mati", "city",
}


def _stem(word):
    for suffix in ("ations", "ation", "ings", "ing", "ment", "ies", "sses", "ches", "shes", "xes", "ed", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            keep = {"sses": 2, "ches": 2, "shes": 2, "xes": 1}.get(suffix, 0)
            return word[: len(word) - len(suffix) + keep]
    return word


def tokens(text):
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {_stem(w) for w in words if w not in STOP_WORDS and len(w) > 1}


def _clean(text):
    return " ".join(sorted(tokens(text)))


def _trigrams(text):
    s = f"  {text} "
    return {s[i:i + 3] for i in range(len(s) - 2)}


def _levenshtein(a, b):
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def score(a, b):
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0, {"token": 0, "trigram": 0, "edit": 0}
    token = len(ta & tb) / len(ta | tb)
    ca, cb = _clean(a), _clean(b)
    ga, gb = _trigrams(ca), _trigrams(cb)
    trigram = 2 * len(ga & gb) / (len(ga) + len(gb))
    edit = 1 - _levenshtein(ca, cb) / max(len(ca), len(cb))
    blended = 0.45 * token + 0.35 * trigram + 0.20 * edit
    # Strong word overlap alone is a duplicate signal, even if phrasing differs.
    blended = max(blended, token * 0.95)
    # Containment: a short title whose words all appear in a longer one (e.g. a
    # renamed project with the same subject) is still a likely duplicate.
    smaller = min(len(ta), len(tb))
    contain = len(ta & tb) / smaller
    blended = max(blended, contain * (0.85 if smaller >= 3 else 0.6))
    parts = {"token": round(token * 100), "trigram": round(trigram * 100), "edit": round(edit * 100),
             "contain": round(contain * 100)}
    return round(blended * 100), parts


def rank(title, candidates, limit=8, minimum=25):
    """candidates: iterable of dicts with 'capstone_id', 'title' (and anything else)."""
    out = []
    for c in candidates:
        s, parts = score(title, c["title"])
        if s >= minimum:
            out.append({**c, "score": s, "parts": parts,
                        "shared": sorted(tokens(title) & tokens(c["title"]))})
    out.sort(key=lambda r: r["score"], reverse=True)
    return out[:limit]
