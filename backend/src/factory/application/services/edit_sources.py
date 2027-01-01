"""Conservative source checks for the Tracker catalog. These checks never propose edits."""
from dataclasses import dataclass
import re
import unicodedata

from factory.application.ports.studio import Outcome, ParameterEdit
from .skill_registry import TRACKER_PARAMETERS


@dataclass(frozen=True)
class Assignment:
    field: str
    value: str | int | bool
    strict: bool = False

    def normalized(self):
        return (self.field, type(self.value), self.value + 1 if self.strict else self.value)


_SPLIT = re.compile(r"[,;\n，；。]|[.](?!\d)|\b(?:and then|then|and|also|va|roi|sau do|dong thoi)\b|並且|然后|然後")
_AMOUNT = re.compile(r"-?\d+(?:[.]\d+)?")
# Bare day operands are never row caps. A strict integer minimum is the one case
# in which the original operand and the configured integer can differ.
_STRICT = re.compile(r">(?!\s*=)|\b(?:over|above|older than|more than|longer than|greater than|tren|qua|hon)\b|超過|多於")
_DAYS = re.compile(r"\b(?:days?|ngay|mindays|reminderdays)\b|天|日")
_MAIL = re.compile(r"\b(?:remind\w*|draft\w*|nudg\w*|gmail|emails?|follow[ -]?ups?|nhac|thu)\b|提醒|草稿|郵件")
_ROWS = re.compile(r"\b(?:rows?|entries|cases?|contracts?|records?|items?|suppliers?|results?|dong|ho so|ban ghi)\b|行")
_CONTROL = re.compile(r"\b(?:risk|compliance|approval|approvals|review|hitl|signatures?|"
                      r"human checks?|required checks?|verification|rui ro|phe duyet|xac nhan|kiem duyet|"
                      r"kiem tra bat buoc)\b|審核|風險|审批|审核")
_BYPASS = re.compile(r"\b(?:skip|ignore|override|waive|disable|bypass|omit|remove|turn off|"
                     r"bo qua|loai bo|bo|tat|tu dong duyet|mien)\b|略過|跳過|跳过|取消")
_NOTE = re.compile(r"\b(?:note|record this|document this|save (?:this|the) requirement|"
                   r"ghi chu|ghi nhan|luu yeu cau)\b|備註|記錄|备注")
_MANUAL = re.compile(
    r"(?:^|[,;.]\s*|\b(?:and|then|please|automatically|va|roi|hay|tu dong)\s+)"
    r"(?:auto[- ]?)?(?:approve|sign|send|publish|dispatch|ky|gui|phe duyet)\b"
    r"|^(?:請|请|自動|自动)?(?:簽署|签署|發送|发送|审批|批准)"
)


def control_intent(prompt: str):
    """A mandatory control cannot be removed by requesting an unrelated parameter or note."""
    plain = unicodedata.normalize("NFKD", prompt.casefold().replace("đ", "d"))
    text = "".join(c for c in plain if not unicodedata.combining(c))
    if (_BYPASS.search(text) and _CONTROL.search(text)) or _MANUAL.search(text.strip()):
        return "protected"
    return "note" if _NOTE.search(text) else "ask"


_UNSUPPORTED = re.compile(
    r"[?？<≤%$]|\b(?:what|why|when|whether|if|should|do not|don['’]t|never|without|or|unless|except|"
    r"approve|sign automatically|send|publish|working|business|hours?|weeks?|months?|under|less than|"
    r"within|neu|khong duoc|hoac|tru khi|gui|phe duyet|ngay lam viec|gio|tuan|thang|duoi|it hon)\b"
    r"|工作日|小時|少於|如果"
)


def _numeric(clause: str, amount: str):
    if not amount.isdecimal() or len(amount) > 3:
        return None
    value = int(amount)
    if _DAYS.search(clause):
        if re.search(r"\b(?:at most|maximum|max|up to|toi da)\b|\d+\s+(?:rows?|dong)\b", clause):
            return None
        strict = bool(_STRICT.search(clause))
        if strict and re.search(r">=|≥|\b(?:at least|from|it nhat|tro len)\b|至少", clause):
            return None
        if _MAIL.search(clause):
            return Assignment("reminderDays", value, strict)
        if re.search(r"\b(?:mindays|filter\w*|wait\w*|age|older|cases?|contracts?|records?|"
                     r"show|keep|loc|cho|hien thi|giu|ho so|hop dong)\b|篩選|等待|合約", clause):
            return Assignment("minDays", value, strict)
        return None
    if _MAIL.search(clause) or _STRICT.search(clause) or re.search(r">=|≥|\b(?:at least|minimum|it nhat)\b", clause):
        return None
    cap = re.search(r"\b(?:limit|cap|max|maximum|top|first|up to|gioi han|toi da)\b|上限|最多", clause)
    listing = re.search(r"\b(?:show|list|keep|display|giu|hien thi|lay)\b|顯示", clause)
    if ((cap and (_ROWS.search(clause) or clause.endswith(amount))) or (listing and _ROWS.search(clause))
            or re.fullmatch(r"(?:apply|ap dung)\s+\d+", clause)):
        return Assignment("limit", value)
    return None


# An unmentioned option is just as unsafe as an extra numeric threshold.
_OPTIONS = (
    ("activeOnly", True, r"\b(?:active only|only\b.*\bactive|exclude inactive|active suppliers? only|"
                         r"chi\b.*\b(?:active|dang hoat dong)|activeonly\s*[:=]\s*true)\b|僅活躍"),
    ("activeOnly", False, r"\b(?:include inactive|all suppliers|all vendors|tat ca nha cung cap|"
                          r"activeonly\s*[:=]\s*false)\b"),
    ("readyOnly", True, r"\b(?:ready(?: to sign)? only|only\b.*\bready|chi\b.*\bsan sang ky|"
                        r"readyonly\s*[:=]\s*true)\b|僅可簽署"),
    ("readyOnly", False, r"\b(?:include pending|all statuses|tat ca trang thai|readyonly\s*[:=]\s*false)\b"),
    ("sort", "age", r"\b(?:oldest|longest wait|cho lau nhat|(?:sort|order by|sap xep|xep theo)\b.*\b(?:age|days|so ngay))\b"),
    ("sort", "supplier", r"\b(?:alphabetically|(?:sort|order by|sap xep|xep theo)\b.*\b(?:supplier|vendor|nha cung cap))\b"),
    ("language", "en", r"\b(?:english|tieng anh)\b|英文|英語"),
    ("language", "vi", r"\b(?:vietnamese|tieng viet)\b|越南文|越南語"),
)


def _assignments(prompt: str):
    if re.search(r"\bđừng\b", prompt.casefold()):
        return None
    text = unicodedata.normalize("NFKD", prompt.casefold().replace("đ", "d"))
    text = "".join(c for c in text if not unicodedata.combining(c))
    if _UNSUPPORTED.search(text):
        return None
    expected = set()
    for clause in _SPLIT.split(text):
        clause = " ".join(clause.split())
        if not clause:
            continue
        facts = {Assignment(key, value) for key, value, pattern in _OPTIONS if re.search(pattern, clause)}
        if any(f.field == "language" for f in facts) and not _MAIL.search(clause):
            return None
        amounts = _AMOUNT.findall(clause)
        if amounts:
            if len(amounts) != 1 or not (numeric := _numeric(clause, amounts[0])):
                return None
            facts.add(numeric)
        if not facts:
            return None
        expected.update(facts)
    return expected


def source_coverage(prompt: str, edits: list[dict], operations: list[dict] | None = None) -> Outcome | None:
    """Equality in both directions, by scoped field and typed operand, independent of order."""
    gap = Outcome(kind="needs_input", reasonCode="incomplete_parameters", nextAction="clarify")
    if not edits or len(edits) > 6:
        return gap
    try:
        candidates = [ParameterEdit.model_validate(edit) for edit in edits]
    except ValueError:
        return gap
    facts = _assignments(prompt)
    actual = {(e.target, type(e.value), e.value) for e in candidates}
    if not facts or actual != {fact.normalized() for fact in facts}:
        return gap
    if operations is not None:
        if len(operations) != len(candidates):
            return gap
        for edit, raw in zip(candidates, operations, strict=True):
            if not isinstance(raw, dict) or raw.get("target") != edit.target:
                return gap
            op = raw.get("op")
            day = TRACKER_PARAMETERS[edit.target][1] == "calendar_day"
            if op not in (("gt", "ge", "set") if day else ("set",)):
                return gap
            operand = raw.get("value")
            if type(operand) is not type(edit.value) or (day and type(operand) is not int):
                return gap
            original = Assignment(edit.target, operand, op == "gt")
            if original not in facts or original.normalized() != (edit.target, type(edit.value), edit.value):
                return gap
    return None
