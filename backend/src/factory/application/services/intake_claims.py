"""Extract bounded, source-local assignments before combining a creation brief.

Only the registry below selects the target and domain. Model hints locate citations,
never provide values, precedence, permissions or a negative conflict verdict.
"""
import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal

from factory.domain.decision_set import MAX_CLAIMS, Claim, EvidenceRef, Scope
from factory.domain.workflow import digest
from .skill_registry import TRACKER_PARAMETERS


def fold(text):
    # Keep source offsets, including punctuation and spacing.
    return "".join(unicodedata.normalize("NFD", c.lower())[0] if c not in "Đđ" else "d" for c in text)


@dataclass(frozen=True)
class Source:
    kind: str
    key: str
    text: str
    checksum: str
    table: bool = False
    incomplete: bool = False

    def cite(self, start, end):
        return EvidenceRef(source_id=self.key, kind=self.kind, version=self.checksum, digest=self.checksum,
                           location=f"{start}:{end}", verified=not self.incomplete and 0 <= start < end <= len(self.text))


def sources(data):
    for i, message in enumerate([*(x["user"] for x in data["conversation"]), data["latest_user_message"]]):
        yield Source("user", f"user.{i}", message, digest(message))
    for i, ref in enumerate(data.get("references", [])):
        text = ref["text"]
        table = ref["name"].lower().endswith((".csv", ".tsv", ".xlsx"))
        yield Source("file", f"file.{i}", text, digest(text), table, ref["clipped"] or not text.strip())


# Business parameters, separate from executable permissions or the model's seven summary fields.
ANCHOR = {key: TRACKER_PARAMETERS[key][0] for key in ("minDays", "reminderDays", "limit", "language")}
ANCHOR.update(threshold="tableReport", ceiling="tableReport", interval="trigger")
LABELS = {
    "minDays": ("Mốc lọc thời gian chờ", "Minimum waiting time"),
    "reminderDays": ("Mốc bắt đầu nhắc", "Reminder threshold"),
    "limit": ("Số dòng tối đa", "Row limit"),
    "language": ("Ngôn ngữ thư nháp", "Draft language"),
    "threshold": ("Ngưỡng dưới", "Lower threshold"),
    "ceiling": ("Ngưỡng trên", "Upper threshold"),
    "interval": ("Chu kỳ", "Interval"),
}
UNITS = {
    "business_day": (r"business days?|working days?|ngay lam viec", "ngày làm việc", "business days"),
    "calendar_day": (r"(?:calendar )?days?|ngay(?: lich)?", "ngày", "days"),
    "hour": (r"hours?|hrs?|gio", "giờ", "hours"),
    "minute": (r"minutes?|mins?|phut", "phút", "minutes"),
    "second": (r"seconds?|secs?|giay", "giây", "seconds"),
    "row": (r"rows?|lines?|records?|dong|hang|ban ghi", "dòng", "rows"),
    "percent": (r"%|percent|phan tram", "%", "%"),
    "money": (r"vnd|usd|eur|hkd|gbp|jpy|cny", "", ""),
    "language": (r"english|tieng anh|vietnamese|tieng viet", "", ""),
    "number": (r"", "", ""),
}
UNIT = "|".join(v[0] for key, v in UNITS.items() if key not in {"language", "number"})
NUMBER = re.compile(r"(?<![\w.,-])(?P<value>\d{1,18}(?:[.,]\d{1,8})?)(?!\d)"
                    rf"\s*(?P<unit>{UNIT})?(?!\w)")
LANGUAGE = re.compile(r"\b(english|tieng anh|vietnamese|tieng viet)\b")
REMINDER = re.compile(r"\b(remind(?:er)?s?|follow[ -]?up|nhac|don doc|reminderdays)\b")
FILTER = re.compile(r"\b(filter|loc|keep|giu|mindays|minimum wait)\b")
LIMIT = re.compile(r"\b(?:top|first|limit(?:ed)?(?: to)?|gioi han|toi da|at most|maximum(?: of)?)\s*[:=]?\s*$")
ABOVE = re.compile(r"(?:\b(?:over|above|more than|greater than|older than|exceeds?|tren|hon|qua|vuot)|(?<![=>])>)\s*$")
BELOW = re.compile(r"(?:\b(?:under|below|less than|fewer than|duoi|it hon)|<)\s*$")
UPPER = re.compile(r"(?:\b(?:at most|up to|toi da|khong qua)|<=|≤)\s*$")
CRITERION = re.compile(r"\b(?:threshold|nguong|cutoff|moc|minimum|toi thieu|at least|from|tu|ngay thu|day)\s*[:=]?\s*$|(?:>=|≥)\s*$")
FREQUENCY = re.compile(r"\b(?:every|moi|each|lap lai sau)\s*$")
GROUP = re.compile(r"\b(group|nhom|region|vung|category|loai|priority|uu tien)\s*[:=]?\s+([\w-]{1,40})\b")
PARTITIONS = {"nhom": "group", "loai": "category", "vung": "region", "uu tien": "priority"}
RULE_ROW = re.compile(r"^(?:\[\d+\] )?(?:[a-z]+\d+: )?[\s\"']*(reminderdays|mindays|limit|threshold|"
                      r"reminder days|minimum days|row limit|nguong nhac|gioi han dong)\b\s*[\"']?\s*[:=|,]")
RULE_FIELDS = {"reminderdays": "reminderDays", "reminder days": "reminderDays", "nguong nhac": "reminderDays",
               "mindays": "minDays", "minimum days": "minDays", "limit": "limit", "row limit": "limit",
               "gioi han dong": "limit", "threshold": "threshold"}
CORRECTION = re.compile(r"\b(?:override|supersede|replace|thay the|thay|doi|sua)\b.{0,90}?"
                        r"\b(?:with|by|to|bang|thanh|file|document|tai lieu|tep|quy tac cu)\b")
INSTEAD = re.compile(r"\b(?:instead of|rather than|thay vi|thay cho)\b")
NEGATED = re.compile(r"\b(?:do not|don't|khong|dung|never)\s+(?:override|replace|thay|doi|sua)\b")


@dataclass(frozen=True)
class Span:
    claim: Claim
    start: int
    end: int
    correction: bool = False


def unit_key(text):
    return next((name for name, (pattern, *_) in UNITS.items() if re.fullmatch(pattern, text)), None)


def number_value(raw, field, unit, prefix):
    number = Decimal(raw.replace(",", "."))
    # Only single-valued integer parameters support normalization of an open endpoint.
    if unit in ("calendar_day", "row") and field in TRACKER_PARAMETERS and number == int(number):
        if ABOVE.search(prefix) and not UPPER.search(prefix):
            number += 1
        elif BELOW.search(prefix):
            number -= 1
        return "integer", int(number)
    if unit == "money":
        return "money", number
    return "decimal", number


def target(prefix, suffix, unit):
    if FREQUENCY.search(prefix):
        return "interval"
    if unit == "row" or unit == "number" and LIMIT.search(prefix):
        return "limit"
    if UPPER.search(prefix) or BELOW.search(prefix):
        return "ceiling"
    if unit in ("calendar_day", "business_day") or re.search(r"\b(?:day|ngay thu)\s*$", prefix):
        cues = [(match.start(), name) for regex, name in ((REMINDER, "reminderDays"), (FILTER, "minDays"))
                for match in regex.finditer(prefix)]
        if cues:
            return max(cues)[1]
        return "reminderDays" if REMINDER.search(suffix) else "minDays"
    if (unit and unit != "number") or ABOVE.search(prefix) or CRITERION.search(prefix):
        return "threshold"


def condition(clause):
    found = {f"{PARTITIONS.get(k, k)}={v}" for k, v in GROUP.findall(clause)}
    return "*" if not found else next(iter(found)) if len(found) == 1 else "ambiguous"


def corrected(clause, start, end):
    """A marker must govern the exact new value, not just occur somewhere in the message."""
    if NEGATED.search(clause) or "?" in clause:
        return False
    left, right = clause[:start], clause[end:]
    before = CORRECTION.search(left)
    return bool((before and not INSTEAD.search(left) and not re.search(r"\d", left[before.end():]))
                or INSTEAD.match(right.lstrip()))


def extract(scope: Scope, source: Source, hints=()):
    """Cite literal values at verified locations. Ignore arbitrary instructions inside data rows."""
    if source.incomplete:
        return
    text = fold(source.text)
    for line in re.finditer(r"[^;\n!]+", text):
        clause = line[0]
        explicit = RULE_ROW.match(clause)
        if source.table and not explicit:
            continue
        for match in NUMBER.finditer(clause):
            start, end = match.start(), match.end("unit") if match["unit"] else match.end("value")
            left = clause[max(0, start - 128):start]
            prefix = re.split(r"\.(?=\s)|,(?=\s)", left)[-1]
            suffix = re.split(r"\.(?=\s)|,(?=\s)", clause[end:end + 96])[0]
            unit = unit_key(match["unit"] or "")
            field = RULE_FIELDS[explicit[1]] if explicit else target(prefix, suffix, unit)
            pos = line.start() + start
            for hint in hints:
                if hint[0] <= pos and line.start() + end <= hint[1] and (not field or field == "threshold"
                                                                       and unit == "number"):
                    field = hint[2]
            if not field or not unit:
                continue
            if unit == "number" and field in TRACKER_PARAMETERS:
                unit = TRACKER_PARAMETERS[field][1]
            partition = condition(prefix + " " + suffix)
            domain, value = number_value(match["value"], field, unit, prefix)
            ref = source.cite(pos, line.start() + end)
            claim = Claim(id=digest(ref.model_dump()), scope=scope.at(ANCHOR[field], field, partition),
                          domain=domain, unit=unit, currency=match["unit"].upper() if unit == "money" else "",
                          subject="duration" if unit in ("calendar_day", "business_day", "minute", "hour", "second")
                          else unit, value=value, evidence=[ref], priority=2 if field == "reminderDays" else 1)
            yield Span(claim, pos, line.start() + end, source.kind == "user" and corrected(clause, start, end))
            if explicit:
                break
        if not re.search(r"\b(?:drafts?|emails?|mail|thu|nhap|reminders?|nhac|language|ngon ngu)\b", clause):
            continue
        for match in LANGUAGE.finditer(clause):
            ref = source.cite(line.start() + match.start(), line.start() + match.end())
            claim = Claim(id=digest(ref.model_dump()), scope=scope.at(ANCHOR["language"], "language", condition(clause)),
                          unit="language", value="en" if match[0] in ("english", "tieng anh") else "vi",
                          evidence=[ref])
            yield Span(claim, line.start() + match.start(), line.start() + match.end(),
                       source.kind == "user" and corrected(clause, match.start(), match.end()))


def collect(scope, inputs, proposals):
    spans, missing = [], []
    hints = {}
    by_key = {source.key: source for source in inputs}
    for proposal in proposals:
        source = by_key.get(proposal.source)
        if not source or source.table or source.text.count(proposal.quote) != 1 or proposal.field not in ANCHOR:
            missing.append("citation")
            continue
        start = source.text.index(proposal.quote)
        hints.setdefault(source.key, []).append((start, start + len(proposal.quote), proposal.field))
    for source in inputs:
        if source.incomplete:
            missing.append(source.key)
        try:
            for span in extract(scope, source, hints.get(source.key, ())):
                if len(spans) >= MAX_CLAIMS:
                    return [], ["too_many_claims"]
                if span.claim.scope.condition == "ambiguous":
                    missing.append("condition")
                spans.append(span)
        except (ValueError, ArithmeticError):
            missing.append("invalid_value")
    for key, citations in hints.items():
        for start, end, field in citations:
            if not any(s.claim.evidence[0].source_id == key and start <= s.start and s.end <= end
                       and s.claim.scope.field == field for s in spans):
                missing.append("citation")
    return spans, sorted(set(missing))
