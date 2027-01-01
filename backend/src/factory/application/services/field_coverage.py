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
# Boundaries are more permissive than conversion: even a decimal/date in an
# unsupported locale must not donate a parseable fragment to a comparison.
_NUMERIC_TOKEN = re.compile(
    r"(?:[+\-−＋－][ \t\u00a0\u202f]*)?(?:\d+|[.,]\d+)"
    r"(?:[.,'’:/\-年月]\d+|[ \u00a0\u202f]\d{3}(?!\d))*(?:日|[Ee][+\-−]?\d+)?")
_ABSENT = re.compile(r"(?:n/?a|null|unknown|unavailable|not (?:available|provided|specified|stated)"
                     r"|none|tbd|chưa (?:có|rõ)|không có|未定|不詳|未提供|[-–—])(?=$|[\s.,;。])", re.I)
_MASK = re.compile(r"\[(?:secret|email|number|id|identity|hkid|masked)\]", re.I)
_OWNER = re.compile(r"(?:owner|assignee|assigned to|person responsible|responsible person)", re.I)
_UNASSIGNED = re.compile(
    r"(?:^|[.,;!\n])\s*((?:(?:nobody|no[- ]one)\s+(?:has been|is|was)\s+assigned"
    r"|(?:(?:owner|assignee)\s+)?(?:not assigned|unassigned))(?: yet)?)\s*(?=$|[.,;!\n])", re.I)
_WORD = re.compile(r"[^\W\d_]+", re.UNICODE)
# Function words alone do not indicate an omitted fact.
_GLUE = frozenset("a an the is was are were of for by at in on with and or to from it là và của từ tại".split())


def _spec(spec, name):
    entry = spec if isinstance(spec, dict) else spec.model_dump()
    if entry.get("name", name) != name:
        raise ValueError("Field definition changed")
    return entry


def _interior(text):
    """Character boundaries at which a slice would split a number or date."""
    return {i for pattern in (_NUMERIC_TOKEN, _DATE) for m in pattern.finditer(text)
            for i in range(m.start()+1, m.end())}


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
    interior = _interior(text)
    for match in re.finditer(pattern, text):
        if match.start() not in interior and match.end() not in interior:
            yield match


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
    # A comma separates fields in CSV even when both neighbors are digits.
    # Consume authoritative parser spans before checking unbound prose.
    for start, end in record.spans.values():
        if start >= 0:
            remaining[start:end] = " " * (end - start)
    unbound = (cell for j, cell in enumerate(cells) if cell and j not in record.bindings)
    for cell in sorted(unbound, key=len, reverse=True):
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


def _label_bounds(text, name, columns):
    """Keep labelled evidence local, even when the next field lacks a separator."""
    absent = re.search(rf"(?i)(?<!\w)(?:no|without|chưa có|không có)\s+{re.escape(name)}(?!\w)", text)
    labels = [m for m in _label(name).finditer(text)
              if not absent or not absent.start() <= m.start() < absent.end()]
    owner = _OWNER.fullmatch(name.strip())
    if not labels:
        if absent:
            return [absent.span()], True
        if owner and (negative := _UNASSIGNED.search(text)):
            # Assignment is a person field. A separate delivery or status
            # statement cannot establish that the assignee is unknown.
            rest = text[:negative.start()] + text[negative.end():]
            if not re.search(r"\b(?:owner|assignee|assigned|handled by)\b", rest, re.I):
                return [negative.span(1)], True
        return [], False
    interior = _interior(text)
    stops = {m.start() for m in re.finditer(r"[;\n。]|[.,](?=\s|$)|(?<!\w)[^\W\d_]\w*\s*[:=：]", text)
             if m.start() not in interior}
    stops.update(m.start() for key in columns for m in _label(key).finditer(text))
    spans = [absent.span()] if absent else []
    for label in labels:
        start = label.end()
        end = min((s for s in stops if s >= start), default=len(text))
        spans.append((start, start + len(text[start:end].rstrip())))
    return spans, any(a == b or _ABSENT.match(text[a:b]) or owner and _UNASSIGNED.fullmatch(text[a:b])
                      for a, b in spans)


def _assess(record, name, column, value, residual, kind, bounds, absent):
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
    if bounds:
        if len({text[a:b] for a, b in bounds}) > 1:
            return "uncertain", "conflicting_values", bounds[0]
        if absent:
            if value.strip():
                return "uncertain", "absence_conflict", bounds[0]
            return "missing", "explicit_absence", bounds[0]
    if value.strip():
        start, end = bounds[0] if bounds else (0, len(text))
        match = locate(text[start:end], value)
        if not match:
            if bounds:
                return "uncertain", "label_conflict", bounds[0]
            return "uncertain", "not_in_record", (0, len(text))
        span = start + match.start(), start + match.end()
        if _MASK.search(value):
            return "uncertain", "redacted", span
        if kind == "number" and not _NUMBER.search(value):
            return "uncertain", "invalid_format", span
        return "observed", "exact" if match[0] == value else "spacing", span
    if bounds:
        if (kind in ("date", "number") and not _candidate(residual, kind)
                and not any(m[0].strip().endswith((":", "=", "：")) for m in _label(name).finditer(text))):
            return "missing", "no_value", bounds[0]
        return "uncertain", "labelled_value_missing", bounds[0]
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
            bounds, absent = ([], False) if j in record.bindings else _label_bounds(record.source, key, table.columns)
            status, reason, (start, end) = _assess(record, key, j, value, residual, kinds[j], bounds, absent)
            required = specs[j].get("required", False)
            if required and status == "missing":
                status, reason = "uncertain", "required_missing"
            excerpt = ""
            if status == "uncertain":
                start, end, excerpt = snippet(record, start, j, table.columns)
            findings.append(CellFinding(
                recordId=f"r{index}", column=j, status=status, reason=reason,
                start=record.start + start, end=record.start + end, excerpt=excerpt,
                canBlank=not required and j not in record.bindings))
    return findings


def snippet(record, position, column, columns):
    # The same excerpt restricts both manual corrections and model suggestions.
    # A binding can point into a group heading, before the current row.
    if column in record.bindings:
        start, end = record.spans[column]
        text = record.bindings[column] if start < 0 else record.source[start:end]
        offset = start
        start = 0
    elif len(bounds := _label_bounds(record.source, columns[column], columns)[0]) == 1:
        offset, end = bounds[0]
        text, start = record.source[offset:end], 0
    else:
        text, offset = record.source, 0
        start = max(0, min(position - 60, len(text) - 180))
    end = min(len(text), start + 180)
    if start or end < len(text):
        interior = _interior(text)
        while start < end and start in interior:
            start += 1
        while end > start and end in interior:
            end -= 1
    return start + offset, end + offset, text[start:end]


def assess_source(source: str, table: ReportTable, field_specs) -> list[CellFinding]:
    return assess_cells(evidence_records(source, table), table, field_specs)


def evidenced_value(finding, value, findings):
    if finding.reason == "absence_conflict" or not value.strip() or _MASK.search(value):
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
