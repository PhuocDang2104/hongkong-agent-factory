"""Local masking and bilingual token features for Studio and enterprise retrieval."""
import hashlib
import math
import re
import unicodedata

SECRET = re.compile(
    r"(?i)(?:\b(?:authorization|set-cookie|cookie|password|passwd|api[-_ ]?key|access[-_ ]?token|"
    r"refresh[-_ ]?token|secret|mật khẩu|số tài khoản|cccd|account number)\b['\"]?\s*[:=]\s*[^\n]+|"
    r"\b(?:bearer\s+|sk-)[\w.-]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?<!\w)\+?(?:\d[ .-]?){9,19}(?!\w))"
)


def mask(value: str) -> str:
    """Discard raw identifiers, token-bearing URL fragments and credential lines locally."""
    return SECRET.sub("[masked]", re.sub(r"(https?://[^?#\s]+)[?#]\S*", r"\1", value)).replace("\0", "")


def text_tokens(value: str) -> str:
    norm = unicodedata.normalize("NFKD", value.lower().replace("đ", "d"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in norm if not unicodedata.combining(c))))


def embedding(value: str) -> str:
    """Small reproducible bilingual feature vector. No cloud inference or model downloads."""
    normalized = text_tokens(value)
    aliases = {
        "nha cung cap": "supplier", "rui ro": "risk", "thu dien tu": "email",
        "nhac": "reminder", "benh vien": "hospital", "ban tin": "digest",
        "tai lieu": "document", "hop dong": "contract", "ky": "sign", "tien do": "status",
    }
    for phrase, alias in aliases.items():
        normalized = re.sub(r"\b" + phrase + r"\b", alias, normalized)
    result = [0.0] * 256
    for token in normalized.split():
        features = [token] + [token[i:i + 3] for i in range(len(token) - 2)]
        for i, part in enumerate(features):
            idx, sign = hashlib.blake2b(part.encode(), digest_size=2).digest()
            result[idx] += (1 if sign < 128 else -1) * (2 if not i else .5)
    norm = math.hypot(*result) or 1
    return "[" + ",".join(f"{x/norm:.7f}" for x in result) + "]"
