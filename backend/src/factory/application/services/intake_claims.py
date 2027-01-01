"""Extract bounded, source-local assignments before combining a creation brief.

Only the registry below selects the target and domain. Model hints locate citations,
never provide values, precedence, permissions or a negative conflict verdict.
"""
import re
import unicodedata
from dataclasses import dataclass, replace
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
ANCHOR.update(threshold="tableReport", interval="trigger")
LABELS = {
    "minDays": ("Thời gian chờ", "Waiting time"),
    "reminderDays": ("Mốc bắt đầu nhắc", "Reminder threshold"),
    "limit": ("Số dòng tối đa", "Row limit"),
    "language": ("Ngôn ngữ thư nháp", "Draft language"),
    "threshold": ("Ngưỡng lọc", "Filter threshold"),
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
# Capture the whole token before interpreting grouping. A failed parse must
# never leave a shorter number or a detached currency for a second match.
NUMBER = re.compile(rf"(?<![\w.,-])(?:(?P<currency>{UNITS['money'][0]})[ \t\u00a0\u202f]*)?"
                    r"(?P<value>\d+(?:(?:[.,'’]|[ \u00a0\u202f](?=\d{3}\b))\d+)*)(?!\d|[.,]\d)"
                    rf"[ \t\u00a0\u202f]*(?P<unit>{UNIT})?(?!\w)")
_GROUPED_MONEY = re.compile(
    r"[1-9]\d{0,2}(?:"
    r"(?:,\d{3})+(?:\.\d{1,2})?"
    r"|(?:\.\d{3})+(?:,\d{1,2})?"
    r"|(?P<space>[ '])\d{3}(?:(?P=space)\d{3})*(?:[.,]\d{1,2})?)")
LANGUAGE = re.compile(r"\b(english|tieng anh|vietnamese|tieng viet)\b")
REMINDER = re.compile(r"\b(remind(?:er)?s?|follow[ -]?up|nhac|don doc|reminderdays)\b")
FILTER = re.compile(r"\b(filter|loc|keep|giu|mindays|minimum wait)\b")
LIMIT = re.compile(r"\b(?:top|first|limit(?:ed)?(?: to)?|gioi han)\s*[:=]?\s*$")
ABOVE = re.compile(r"(?:\b(?:over|above|more than|greater than|older than|exceeds?|tren|hon|qua|vuot)|(?<![=>])>)\s*$")
BELOW = re.compile(r"(?:\b(?:under|below|less than|fewer than|duoi|it hon)|<)\s*$")
UPPER = re.compile(r"(?:\b(?:at most|up to|no more than|toi da|khong qua|khong lon hon)|<=|≤)\s*$")
LOWER = re.compile(r"(?:\b(?:at least|no less than|toi thieu|it nhat|khong duoi|from|tu)|>=|≥)\s*$")
COMPARISONS = (("<=", UPPER), (">=", LOWER), ("<", BELOW), (">", ABOVE))
START = re.compile(r"\b(?:from|tu)\s*$")
FLAG = re.compile(r"\b(?:flag|mark|alert|canh bao|danh dau)\b")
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
    cutoff: bool = False
    value_start: int | None = None


def unit_key(text):
    return next((name for name, (pattern, *_) in UNITS.items() if re.fullmatch(pattern, text)), None)


def _decimal(raw, money):
    raw = raw.replace("\u00a0", " ").replace("\u202f", " ").replace("’", "'")
    if money and _GROUPED_MONEY.fullmatch(raw):
        # A lone period followed by three digits could be a decimal or a
        # thousands group. Require another group or a distinct decimal mark.
        if re.fullmatch(r"\d+\.\d{3}", raw):
            raise ValueError("ambiguous_amount")
        separator = next(c for c in raw if not c.isdigit())
        raw = raw.replace(separator, "")
    if not re.fullmatch(r"\d{1,18}(?:[.,]\d{1,2})?" if money else r"\d{1,18}(?:[.,]\d{1,8})?", raw):
        raise ValueError("invalid_number")
    return Decimal(raw.replace(",", "."))


def number_value(raw, field, unit, prefix, *, assignment=True):
    number = _decimal(raw, unit == "money")
    # Only single-valued integer parameters support normalization of an open endpoint.
    if unit in ("calendar_day", "row") and field in TRACKER_PARAMETERS and number == int(number):
        if assignment and ABOVE.search(prefix) and not UPPER.search(prefix):
            number += 1
        elif assignment and BELOW.search(prefix) and not LOWER.search(prefix):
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
    if unit in ("calendar_day", "business_day") or re.search(r"\b(?:day|ngay thu)\s*$", prefix):
        cues = [(match.start(), name) for regex, name in ((REMINDER, "reminderDays"), (FILTER, "minDays"))
                for match in regex.finditer(prefix)]
        if cues:
            return max(cues)[1]
        return "reminderDays" if REMINDER.search(suffix) else "minDays"
    if unit != "number" or CRITERION.search(prefix) or any(regex.search(prefix) for _, regex in COMPARISONS):
        return "threshold"


def comparison(prefix, field):
    # Cutoffs stored in single-valued controls are assignments. Explicit filter
    # bounds on a measured value share a scope, regardless of their direction.
    if field in ("limit", "interval", "reminderDays"):
        return "set", 0
    for op, pattern in COMPARISONS:
        if match := pattern.search(prefix):
            return op, len(match[0])
    return "set", 0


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


def _cells(line):
    """Read reference_reader rows without treating row or column coordinates as values."""
    row = re.match(r"\[\d+\]\s*", line[0])
    start = row.end() if row else 0
    separator = "|" if row or "|" in line[0] else "\t" if "\t" in line[0] else ","
    cells = {}
    row_number = None
    for index, raw in enumerate(line[0][start:].split(separator)):
        value = raw.strip()
        column = index
        if not row and (address := re.match(r"([a-z]+)(\d+):\s*", value)):
            column, number = address.groups()
            if row_number not in (None, number) or column in cells:
                raise ValueError("ambiguous_coordinates")
            row_number = number
            value = value[address.end():]
        offset = line.start() + start + len(raw.rstrip()) - len(value)
        cells[column] = (offset, value)
        start += len(raw) + 1
    return cells


def _sheet_rules(lines):
    if not lines:
        return
    header = _cells(lines[0])
    fields = {col: RULE_FIELDS.get(value) for col, (_, value) in header.items()}
    if all(fields.values()):
        if len(fields) != len(set(fields.values())) or len(lines) == 1:
            raise ValueError("ambiguous_rule_header")
        for line in lines[1:]:
            row = _cells(line)
            if row.keys() != fields.keys():
                raise ValueError("incomplete_rule_row")
            for col, field in fields.items():
                yield *row[col], field
        return
    # A mixed data table such as Supplier | Limit does not configure the
    # workflow. Only a parameter/value table can grant a row this meaning.
    first = next(iter(fields.values()))
    labels = {v: col for col, (_, v) in header.items()}
    if len(header) == 2 and labels.keys() in ({"field", "value"}, {"parameter", "value"}):
        field_col, value_col = labels.get("field", labels.get("parameter")), labels["value"]
        lines = lines[1:]
        if not any(value in RULE_FIELDS for line in lines for _, value in _cells(line).values()):
            return
    elif not first or len(header) != 2 or not NUMBER.fullmatch(list(header.values())[1][1]):
        if any(f in ("reminderDays", "minDays") for f in fields.values()) or sum(map(bool, fields.values())) > 1:
            raise ValueError("ambiguous_rule_header")
        return
    else:
        field_col, value_col = header
    for line in lines:
        row = _cells(line)
        if row.keys() != header.keys() or row[field_col][1] not in RULE_FIELDS:
            raise ValueError("ambiguous_rule_row")
        yield *row[value_col], RULE_FIELDS[row[field_col][1]]


def _clauses(text, table):
    if table:
        lines = []
        for line in re.finditer(r"[^\n\r]+", text):
            if re.fullmatch(r"\[sheet .+]", line[0]):
                yield from _sheet_rules(lines)
                lines = []
            elif line[0].strip():
                lines.append(line)
        yield from _sheet_rules(lines)
    else:
        for line in re.finditer(r"[^;\n!]+", text):
            yield line.start(), line[0], None


def extract(scope: Scope, source: Source, hints=()):
    """Cite literal values at verified locations. Ignore arbitrary instructions inside data rows."""
    if source.incomplete:
        return
    text = fold(source.text)
    for offset, clause, assigned in _clauses(text, source.table):
        explicit = None if assigned else RULE_ROW.match(clause)
        if assigned and not NUMBER.fullmatch(clause):
            raise ValueError("unverified_rule_cell")
        # Search the original string with a starting offset. CSV row numbers
        # and spreadsheet cell coordinates are metadata, never rule values.
        for match in NUMBER.finditer(clause, explicit.end() if explicit else 0):
            start, end = match.start(), match.end("unit") if match["unit"] else match.end("value")
            left = clause[max(0, start - 128):start]
            prefix = re.split(r"\.(?=\s)|,(?=\s)", left)[-1]
            suffix = re.split(r"\.(?=\s)|,(?=\s)", clause[end:end + 96])[0]
            if match["currency"] and match["unit"]:
                raise ValueError("ambiguous_currency")
            literal = match["currency"] or match["unit"] or ""
            unit = unit_key(literal)
            field = assigned or (RULE_FIELDS[explicit[1]] if explicit else target(prefix, suffix, unit))
            pos = offset + start
            for hint in hints:
                if hint[0] <= pos and offset + end <= hint[1] and (not field or field == "threshold"
                                                                 and unit == "number"):
                    field = "threshold" if hint[2] == "ceiling" else hint[2]
            if not field or not unit:
                continue
            if unit == "number" and field in TRACKER_PARAMETERS:
                unit = TRACKER_PARAMETERS[field][1]
            partition = condition(prefix + " " + suffix)
            op, width = comparison(prefix, field)
            domain, value = number_value(match["value"], field, unit, prefix, assignment=op == "set")
            pos -= width
            ref = source.cite(pos, offset + end)
            claim = Claim(id=digest(ref.model_dump()), scope=scope.at(ANCHOR[field], field, partition),
                          op=op, domain=domain, unit=unit, currency=literal.upper() if unit == "money" else "",
                          subject="duration" if unit in ("calendar_day", "business_day", "minute", "hour", "second")
                          else unit, value=value, evidence=[ref], priority=2 if field == "reminderDays" else 1)
            yield Span(claim, pos, offset + end, source.kind == "user" and corrected(clause, start, end),
                       bool(START.search(prefix) or FLAG.search(prefix)), pos + width)
            if explicit:
                break
        if not re.search(r"\b(?:drafts?|emails?|mail|thu|nhap|reminders?|nhac|language|ngon ngu)\b", clause):
            continue
        for match in LANGUAGE.finditer(clause):
            ref = source.cite(offset + match.start(), offset + match.end())
            claim = Claim(id=digest(ref.model_dump()), scope=scope.at(ANCHOR["language"], "language", condition(clause)),
                          unit="language", value="en" if match[0] in ("english", "tieng anh") else "vi",
                          evidence=[ref])
            yield Span(claim, offset + match.start(), offset + match.end(),
                       source.kind == "user" and corrected(clause, match.start(), match.end()))


def collect(scope, inputs, proposals):
    spans, missing = [], []
    hints = {}
    by_key = {source.key: source for source in inputs}
    for proposal in proposals:
        source = by_key.get(proposal.source)
        field = "threshold" if proposal.field == "ceiling" else proposal.field
        if not source or source.table or source.text.count(proposal.quote) != 1 or field not in ANCHOR:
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
            if not any(s.claim.evidence[0].source_id == key and start <= (s.value_start or s.start) and s.end <= end
                       and (s.claim.scope.field == field or field == "ceiling" and s.claim.op.startswith("<"))
                       for s in spans):
                missing.append("citation")
    # "Start from N" and an explicit minDays cell designate one minimum.
    # An upper bound instead makes this a range; keep both endpoints typed.
    cutoffs, intervals, thresholds = set(), set(), {}
    for span in spans:
        c = span.claim
        key = c.scope, c.subject
        if c.scope.field == "minDays" and (c.op == "set" or span.cutoff):
            cutoffs.add(key)
        if c.scope.field == "threshold" and span.cutoff and c.op.startswith(">"):
            thresholds.setdefault(key, set()).add(c.value)
        if c.op.startswith("<"):
            intervals.add(key)
    cutoffs.update(key for key, values in thresholds.items() if len(values) > 1)
    for index, span in enumerate(spans):
        c = span.claim
        key = c.scope, c.subject
        if key in intervals and c.scope.field == "minDays" and c.op == "set":
            spans[index] = replace(span, claim=c.model_copy(update={"op": ">="}))
        elif key in cutoffs and key not in intervals and c.op.startswith(">"):
            value = c.value + int(c.op == ">" and c.domain == "integer")
            spans[index] = replace(span, claim=c.model_copy(update={"op": "set", "value": value}))
    return spans, sorted(set(missing))
