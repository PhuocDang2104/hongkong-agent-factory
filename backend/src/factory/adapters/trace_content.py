"""Copy a selected synthetic payload into telemetry, before it can enter an SDK queue."""
import json
import re

from factory.domain.links import hide
from factory.domain.retrieval import mask

# Four observations per export, two directions each. Keep below the private collector's 2 MiB.
MAX_BYTES = 192 * 1024
HIDDEN = "[redacted]"
PRIVATE = {
    "authorization", "proxyauthorization", "apikey", "password", "passwd", "secret", "token", "accesstoken",
    "refreshtoken", "clientsecret", "cookie", "setcookie", "headers", "credentials", "privatekey", "secretkey",
    "session", "sessionid", "xrecordersession", "thread", "threadid", "ticket", "assessmentid", "grant",
    "email", "phone", "otp", "cccd", "bankaccount", "accountnumber", "publickey", "previousresponseid",
    "references", "attachments", "file", "filedata", "filename", "fileid", "imageurl", "audio", "base64",
    "encryptedcontent", "providermessage", "reasoningcontent", "reasoningdetails", "thinking", "signature",
    "sourceproof",
}
MEDIA = {"input_file", "input_image", "input_audio", "file", "image_url", "audio", "reasoning", "thinking"}
CREDENTIAL = re.compile(
    r"(?i)\b(?:basic\s+[a-z0-9+/=]{24,}|bearer\s+\S+)|\b(?:sk-|pk-lf-|ghp_|github_pat_|eyJ[\w-]{8,}\.)[\w.=-]+|"
    r"\b(?:x-recorder-session|x-api-key|api[-_ ]?key|authorization|password|mật khẩu|otp|token|cookie|secret)"
    r"\s*[:=]\s*[^\r\n]+|data:[^\s,]{0,120};base64,\S+|"
    r"\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b"
)


def _copy(value, depth=0):
    if depth > 36:
        return "[omitted: depth]"
    if isinstance(value, dict):
        if str(value.get("type", "")).lower() in MEDIA:
            return {"type": value["type"], "omitted": True}
        result = {}
        for key, item in value.items():
            normalized = re.sub(r"[^a-z0-9]", "", key.lower())
            if normalized in PRIVATE or normalized.endswith(("apikey", "password", "accesstoken", "secretkey")):
                continue
            if normalized == "reasoning":
                # Only a public effort setting is useful to diagnose provider routing.
                if isinstance(item, dict):
                    item = {"effort": item.get("effort")}
                elif item not in ("none", "minimal", "low", "medium", "high", "max", "xhigh"):
                    continue
            result[_text(key)] = _copy(item, depth + 1)
        return result
    if isinstance(value, (list, tuple)):
        return [_copy(v, depth + 1) for v in value]
    if isinstance(value, str):
        # Responses, chat completions and tool results often wrap the next JSON level in a string.
        if value.lstrip().startswith(("{", "[")):
            try:
                original = json.loads(value)
            except json.JSONDecodeError:
                return _text(value)
            clean = _copy(original, depth + 1)
            return value if clean == original else json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
        return _text(value)
    if value is None or type(value) in (int, float, bool):
        return value
    return "[omitted: unsupported type]"


def _text(value):
    # Avoid treating long unbroken media or opaque tokens as prose.
    value = re.sub(r"[\w+./=-]{256,}", HIDDEN, value)
    return mask(CREDENTIAL.sub(HIDDEN, hide(value)))


def sanitized(payload):
    """No raw fallback on malformed, non-JSON or oversized payloads."""
    try:
        if len(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()) > MAX_BYTES:
            return {"omitted": "size_limit"}
        result = _copy(payload)
        size = len(json.dumps(result, ensure_ascii=False, allow_nan=False).encode())
        if size <= MAX_BYTES:
            return result
        return {"omitted": "size_limit", "bytes": size}
    except Exception:
        return {"omitted": "invalid_payload"}
