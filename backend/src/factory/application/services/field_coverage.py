"""Independent field coverage of the masked, pre-transform source table."""
from functools import lru_cache
import re

from factory.application.ports.studio import CellFinding, ReportTable
from factory.application.services.report_records import Record, evidence_records

# Shapes concern field *types*. A value in a different record is never a candidate.
_DATE = re.compile(
    r"\b(?:\d{1,4}[-/.年]\d{1,2}[-/.月]\d{1,4}日?|\d{1,2}\s+[^\W\d_]{3,12}\s+\d{4}"
    r"|[^\W\d_]{3,12}\s+\d{1,2},?\s+\d{4}|(?:mon|tues|wednes|thurs|fri|satur|sun)day"
    r"|today|tomorrow|yesterday|hôm nay|ngày mai)\b", re.I)
_NUMBER = re.compile(r"(?<![\w-])[+-]?\d[\d.,]*(?!\w)")
_ABSENT = re.compile(r"(?:n/?a|null|unknown|unavailable|not (?:available|provided|specified|stated)"
                     r"|none|tbd|chưa (?:có|rõ)|không có|未定|不詳|未提供|[-–—])(?=$|[\s.,;。])", re.I)
_MASK = re.compile(r"\[(?:secret|email|number|id|identity|hkid|masked)\]", re.I)
_WORD = re.compile(r"[^\W\d_]+", re.UNICODE)
# Function words alone do not indicate an omitted fact.
_GLUE = frozenset("a an the is was are were of for by at in on with and or to from it là và của từ tại".split())


def _spec(spec, name):
    entry = spec if isinstance(spec, dict) else spec.model_dump()
    if entry.get("name", name) != name:
        raise ValueError("Field definition changed")
    return entry


def _locations(text, value):
    """Match a complete lexical unit, allowing only spacing changes."""
    parts = value.split()
    if not parts:
        return
    pattern = r"\s+".join(map(re.escape, parts))
    # Han text need not use spaces. Avoid matching 7 inside 17 and Red inside Redder.
    if re.match(r"[A-Za-z0-9]", value[:1]):
        pattern = r"(?<![A-Za-z0-9])" + pattern
    if re.search(r"[A-Za-z0-9]$", value):
        pattern += r"(?![A-Za-z0-9])"
    yield from re.finditer(pattern, text)


def locate(text, value):
    return next(_locations(text, value), None)


@lru_cache(maxsize=256)
def _label(name):
    key = r"\s+".join(map(re.escape, name.strip().split()))
    return re.compile(rf"(?<!\w){key}\s*(?:[:=：]|\bis\b|\blà\b)\s*", re.I)


def _unassigned(record: Record, cells, columns):
    # Remove evidence already explained by a different field. This avoids
    # treating the year in an observed date as a missing monetary value.
    remaining = list(record.source)
    for cell in sorted(filter(None, cells), key=len, reverse=True):
        match = locate("".join(remaining), cell)
        if match:
            remaining[match.start():match.end()] = " " * len(match[0])
    value = "".join(remaining)
    for column in columns:
        value = _label(column).sub(lambda m: " " * len(m[0]), value)
    # Bare labels often introduce a copied value without punctuation.
    words = {term.casefold() for name in columns for term in _WORD.findall(name)}
    value = _WORD.sub(lambda m: " " * len(m[0]) if m[0].casefold() in words else m[0], value)
    return value


def _candidate(residual, kind):
    if kind == "date":
        return _DATE.search(residual)
    if kind == "number":
        return _NUMBER.search(_DATE.sub(lambda m: " " * len(m[0]), residual))
    if kind == "email":
        return re.search(r"@|\[email\]", residual)
    # For open-vocabulary fields we cannot prove absence from a short quote.
    # Bring unexplained lexical content to the reviewer, never fill from peers.
    for match in _WORD.finditer(residual):
        if match[0].casefold() not in _GLUE:
            return match
    return _NUMBER.search(residual)


def _kind(spec, table, column):
    kind = spec.get("type", "text")
    if kind == "text":
        # A builder can export all fields as text. Repeated date formatting
        # provides a type hint, never a replacement value.
        known = [r.cells[column] for r in table.rows if r.cells[column].strip()]
        if len(known) >= 2 and all(_DATE.fullmatch(v) for v in known):
            return "date"
    return kind


def _assess(record, name, column, value, residual, kind):
    text = record.source
    if column in record.bindings:
        cell = record.bindings[column]
        span = record.spans.get(column, (0, len(text)))
        if cell != value:
            return "uncertain", "binding_mismatch", span
        if _MASK.search(cell):
            return "uncertain", "redacted", span
        if span[0] < 0:
            return "observed", "group_heading", span
        return ("observed", "column", span) if cell else ("missing", "empty_column", span)
    labels = list(_label(name).finditer(text))
    explicit = [m for m in labels if not _ABSENT.match(text, m.end()) and text[m.end():].strip()]
    if value.strip():
        match = locate(text, value)
        if not match:
            return "uncertain", "not_in_record", (0, len(text))
        if explicit:
            # If a label assigns another value, occurrence elsewhere in this
            # record cannot establish that it belongs to the requested field.
            spans = [re.split(r"[;\n。]|[.,](?=\s|$)", text[m.end():], 1)[0] for m in explicit]
            if not any(locate(s, value) for s in spans):
                return "uncertain", "label_conflict", (explicit[0].end(), explicit[0].end())
            if len(set(spans)) > 1:
                return "uncertain", "conflicting_values", match.span()
        if _MASK.search(value):
            return "uncertain", "redacted", match.span()
        if kind == "number" and not _NUMBER.search(value):
            return "uncertain", "invalid_format", match.span()
        return "observed", "exact" if match[0] == value else "spacing", match.span()
    if explicit and (kind not in ("date", "number") or _candidate(residual, kind)
                     or any(m[0].strip().endswith((":", "=", "：")) for m in explicit)):
        return "uncertain", "labelled_value_missing", (explicit[0].end(), explicit[0].end())
    if labels:
        return "missing", "explicit_absence", labels[0].span()
    absent = re.search(rf"(?i)(?<!\w)(?:no|without|chưa có|không có)\s+{re.escape(name)}(?!\w)", text)
    if absent:
        return "missing", "explicit_absence", absent.span()
    suspect = _candidate(residual, kind)
    if suspect:
        return "uncertain", "possible_omission", suspect.span()
    return "missing", "no_value", (0, len(text))


def assess_cells(records: list[Record], table: ReportTable, field_specs) -> list[CellFinding]:
    if not records or len(records) != len(table.rows) or len(field_specs) != len(table.columns):
        raise ValueError("Unverified source coverage")
    specs = [_spec(s, name) for s, name in zip(field_specs, table.columns)]
    kinds = [_kind(s, table, i) for i, s in enumerate(specs)]
    findings = []
    for index, (record, row) in enumerate(zip(records, table.rows), 1):
        if not row.evidence.strip() or " ".join(row.evidence.split()) not in " ".join(record.source.split()):
            raise ValueError("Invalid record citation")
        residual = _unassigned(record, row.cells, table.columns)
        for j, (key, value) in enumerate(zip(table.columns, row.cells)):
            status, reason, (start, end) = _assess(record, key, j, value, residual, kinds[j])
            required = specs[j].get("required", False)
            if required and status == "missing":
                status, reason = "uncertain", "required_missing"
            excerpt = ""
            if status == "uncertain":
                start, end, excerpt = snippet(record, start)
            findings.append(CellFinding(
                recordId=f"r{index}", column=j, status=status, reason=reason,
                start=record.start + start, end=record.start + end, excerpt=excerpt,
                canBlank=not required and j not in record.bindings))
    return findings


def snippet(record, position):
    start = max(0, min(position - 60, len(record.source) - 180))
    excerpt = record.source[start:start + 180]
    return start, start + len(excerpt), excerpt


def assess_source(source: str, table: ReportTable, field_specs) -> list[CellFinding]:
    return assess_cells(evidence_records(source, table), table, field_specs)


def evidenced_value(finding, value, findings):
    if not value.strip() or _MASK.search(value):
        return None
    # A reviewer can choose any occurrence in this excerpt, but never inside
    # a redaction marker or a span already assigned to a different field.
    reserved = [m.span() for m in _MASK.finditer(finding.excerpt)]
    reserved.extend((x.start - finding.start, x.end - finding.start) for x in findings
                    if x.recordId == finding.recordId and x.column != finding.column
                    and x.status in ("observed", "corrected") and x.reason != "confirmed_blank")
    for match in _locations(finding.excerpt, value.strip()):
        if not any(left < match.end() and right > match.start() for left, right in reserved):
            return match
    return None
