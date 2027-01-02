"""Local, rule-based span recognizers for VI, EN and Chinese texts. No model calls."""
import re

from .privacy_fields import CURRENCY, field_kind

# Labels may contain a descriptive phrase, but cannot cross a previous value or another field.
_BODY = r"[a-z]{1,2}[ \t-]?[0-9]{6}"
_COMPACT = rf"{_BODY}[ \t-]?[0-9a](?![a-z0-9])"
_LABEL = r"(?:HK[ \t]*ID|Hong Kong (?:ID|Identity Card)|(?:香港)?身[份分][證证])"
_FLAGS = re.I | re.ASCII
_BRACKET = re.compile(rf"(?<![a-z0-9]){_BODY}[ \t]*[(（][ \t]*[0-9a][ \t]*[)）]", _FLAGS)
_STANDALONE = re.compile(rf"^([ \t]*)({_COMPACT})(?=[ \t]*\r?$)", _FLAGS | re.M)
_LABELLED = re.compile(
    rf"(?<![a-z0-9])({_LABEL}(?:(?:[ \t]*(?:No\.?|Number|號碼?|号码?))?"
    r"(?:[ \t]*(?:is|là|是|為|为))?(?:[ \t]*[：:#=])?|"
    r"(?=[ \t(（])[^\r\n0-9,;|：:#/，；\[\]]{1,64}[：:#])"
    rf"""[ \t]*["'“‘]?)({_COMPACT})""", _FLAGS,
)
# Common business series prefixes give otherwise ambiguous bare identifiers a type.
_SERIES = re.compile(r"(?:po|pr|so|ar|ap|rf|wo|cn|dn|gr|inv|sku|req|ord|ref|txn)-", re.I)
_REFERENCE_END = re.compile(r"(?<!\w)" + _SERIES.pattern + r"$", re.I)


def identity(text, replace, *, reference=False):
    def compact(match):
        if reference or _SERIES.match(match[2]):
            return match[0]
        return match[1] + replace("HKID", match[2])

    text = _BRACKET.sub(lambda m: replace("HKID", m[0]), text)
    text = _LABELLED.sub(lambda m: m[1] + replace("HKID", m[2]), text)
    return _STANDALONE.sub(compact, text)


# Field-boundary capture and orthographic features reduce false positives on product and tool names.
_NAME_WORD = r"[A-ZÀ-ÖØ-ÞĐĂƠƯẠ-Ỹ][^\W\d_]*(?:['’-][^\W\d_]+)*"
_PERSON = re.compile(
    r"(?i:\b(?:my name is|i am|tôi (?:tên là|là)|họ (?:và )?tên|tên (?:khách hàng|người nhận)|"
    r"full name|customer name|recipient|contact person|account holder|patient|mr\.?|mrs\.?|ms\.?|"
    r"dr\.?|ông|bà|anh|chị)\b\.?(?:[ \t]*[:=][ \t]*|[ \t]+)|(?:^|[;\n])(?:name|tên)[ \t]*[:=][ \t]*)"
    rf"(?P<value>{_NAME_WORD}(?:[ \t]+{_NAME_WORD}){{1,5}})(?![\w@])"
)
_HAN_NAME = re.compile(
    r"(?:姓名|客[戶户](?:姓名)?|收件人|我叫|我的名字是)[ \t]*[：:=]?[ \t]*"
    r"(?P<value>[\u3400-\u9fff]{2,6})(?=[ \t\r\n，。；,;]|$)"
)
_ADDRESS = re.compile(
    r"(?i:(?<!email )(?<!mail )\b(?:home address|address|địa chỉ)(?:[ \t]*[:=][ \t]*|[ \t]+"
    r"(?:(?:is|là)[ \t]+|(?=\d)))|\b(?:lives? at|resides? at|sống tại|trú tại)[ \t]+|"
    r"(?:地址|住址|居住在)(?:[ \t]*[：:=][ \t]*|(?=[\u3400-\u9fff0-9])))"
    r"(?P<value>(?!\[)[^;\r\n|。；\[\]]{3,180})"
)
_STREET = re.compile(
    r"(?i:\b\d{1,5}[a-z]?(?:[ \t]+[^\W\d_]+){1,5}[ \t]+"
    r"(?:street|avenue|road|boulevard|drive|lane|court|highway)\b)"
)
_ID = re.compile(
    r"(?i:\b(?:cccd|cmnd|passport|national id|căn cước(?: công dân)?|hộ chiếu)\b|護照|护照)"
    r"(?:[ \t]*(?:no\.?|số|number|is|là|號碼?|号码?))?[ \t]*[：:#=]?[ \t]*"
    r"(?P<value>[a-zA-Z]{0,3}[0-9]{5,20})(?![a-zA-Z0-9])", re.I
)
_EMAIL = re.compile(r"(?<![\w.+-])[\w.+-]{1,128}@[\w.-]{1,253}\.[a-zA-Z]{2,63}")
_NUMBER = re.compile(
    r"(?P<protocol>https?://[^\s\"'<>]+|\b(?:[0-9a-f]{32,128}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\b)"
    r"|(?<![a-z0-9_])\+?\d(?:[ \t.()-]{0,3}\d){7,}+(?![a-z0-9_])", re.I
)
_DATE = re.compile(r"(?:\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4})")
_UNIT = re.compile(rf"\s*(?:{CURRENCY}\b|[$€¥£₫đ])", re.I)
_AMOUNT = re.compile(rf"(?:(?:{CURRENCY})\b|[$€¥£₫])[ \t]*$", re.I)
_FIELD = re.compile(r"[^0-9\n,;|=:\[\]，；：]{1,48}[ \t]*[:=：#]?[ \t]*$")
_GROUPED = re.compile(r"\d{1,3}(?:\.\d{3}){2,}")


def _number(match, kind, replace):
    value = match[0]
    if match["protocol"] or _DATE.fullmatch(value):
        return value
    before = match.string[max(0, match.start() - 48):match.start()]
    after = match.string[match.end():match.end() + 16]
    label = _FIELD.search(before)
    local = field_kind(label[0]) if label else ""
    if local in {"PHONE", "ID", "ACCOUNT"}:
        return replace(local, value)
    if value.isascii() and value.isdecimal() and _REFERENCE_END.search(before):
        return value
    if kind in {"AMOUNT", "REFERENCE"} or local in {"AMOUNT", "REFERENCE"}:
        return value
    if _UNIT.match(after) or _AMOUNT.search(before) or _GROUPED.fullmatch(value):
        return value
    digits = re.sub(r"\D", "", value)
    return replace("PHONE" if value.startswith(("+", "0")) and 8 <= len(digits) <= 15 else "UNKNOWN", value)


def named_entities(text: str) -> list[tuple[int, int, str]]:
    """Find non-overlapping spans in source coordinates. Prefer longer spans at the same offset."""
    candidates = []
    for pattern, kind in ((_PERSON, "PERSON"), (_HAN_NAME, "PERSON"), (_ADDRESS, "ADDRESS"),
                          (_STREET, "ADDRESS")):
        for match in pattern.finditer(text):
            start, end = match.span("value" if "value" in pattern.groupindex else 0)
            candidates.append((start, end, kind))
    result = []
    for item in sorted(candidates, key=lambda span: (span[0], -span[1])):
        if not result or item[0] >= result[-1][1]:
            result.append(item)
    return result


def entities(text, kind, replace):
    text = identity(text, replace, reference=kind == "REFERENCE")
    text = _EMAIL.sub(lambda m: replace("EMAIL", m[0]), text)
    text = _ID.sub(lambda m: m[0][:-len(m["value"])] + replace("ID", m["value"]), text)
    pieces, offset = [], 0
    for start, end, entity in named_entities(text):
        pieces.extend((text[offset:start], replace(entity, text[start:end])))
        offset = end
    text = "".join(pieces) + text[offset:]
    return _NUMBER.sub(lambda m: _number(m, kind, replace), text)
