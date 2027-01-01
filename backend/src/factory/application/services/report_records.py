"""Discover source records before extraction, independently of the generated table."""
import csv
from dataclasses import dataclass, field, replace
from io import StringIO
import re


@dataclass(frozen=True)
class Record:
    source: str
    # Source bindings from parsed columns or an unambiguous group heading.
    bindings: dict[int, str] = field(default_factory=dict)
    start: int = 0
    # Character spans in the reviewed, masked text. Quoted CSV can span lines.
    spans: dict[int, tuple[int, int]] = field(default_factory=dict)


def _label(value):
    return " ".join(value.casefold().split())


def _spans(source, separator, row):
    """Locate each parsed cell in source order, including repeats and escaped quotes."""
    offset = 0
    result = []
    for value in row:
        while offset < len(source) and source[offset] == " ":
            offset += 1
        quoted = source[offset:offset+1] == '"'
        start = offset + int(quoted)
        raw = value.replace('"', '""') if quoted else value
        end = start + len(raw)
        if source[start:end] != raw or (quoted and source[end:end+1] != '"'):
            raise ValueError("Ambiguous delimited source")
        result.append((start + len(raw) - len(raw.lstrip()), start + len(raw.rstrip()))
                      if raw.strip() else (start, start))
        offset = end + int(quoted)
        if offset < len(source) and source[offset] != separator:
            raise ValueError("Invalid separator")
        offset += 1
    return result


def _delimited(text, columns):
    """Parse quoted delimiters and wrapped cells. Require a recognizable header to avoid prose."""
    lines = text.splitlines(keepends=True)
    for separator in (",", "\t", ";", "|"):
        if separator not in lines[0]:
            continue
        data = csv.reader(StringIO(text), delimiter=separator, strict=True, skipinitialspace=True)
        try:
            header = [_label(key) for key in next(data)]
        except csv.Error:
            continue
        bindings = {i: header.index(_label(name)) for i, name in enumerate(columns)
                    if header.count(_label(name)) == 1}
        if not bindings or len(header) < 2:
            continue
        records = []
        start = data.line_num
        try:
            for row in data:
                source = "".join(lines[start:data.line_num]).rstrip("\r\n")
                start = data.line_num
                if not source.strip():
                    continue
                if len(row) != len(header):
                    raise ValueError("Inconsistent delimited record")
                spans = _spans(source, separator, row)
                records.append(Record(source, {i: row[j].strip() for i, j in bindings.items()},
                                      spans={i: spans[j] for i, j in bindings.items()}))
        except csv.Error:
            raise ValueError("Invalid delimited record") from None
        if not records:
            raise ValueError("No data rows")
        return records
    return []


# Repeated identifiers are anchors, not unique keys. The same identifier may appear on
# multiple lines. Preserve those occurrences, their positions and their individual evidence.
_CODE = re.compile(r"(?<!\w)([^\W\d_]{1,24}[-_/]?|#)\d+[\w-]*")
_BULLET = re.compile(r"^(?:[-*•]|\d+[.)])\s+")
_LABEL = re.compile(r"^([\w ]{1,40})\s*[:=：]", re.MULTILINE)


def _parallel(blocks):
    if len(blocks) < 2:
        return False
    if all(_BULLET.match(b) for b in blocks):
        return True
    families = [{match.casefold() for match in _CODE.findall(b)} for b in blocks]
    if set.intersection(*families):
        return True
    # Paragraphs that each carry at least two of the same field names.
    fields = [{_label(match) for match in _LABEL.findall(b)} for b in blocks]
    return len(set.intersection(*fields)) >= 2


def _narrative(text):
    """Only pin row counts for repeated structures. A wrapped memo can be a single record."""
    paragraphs = [p.strip() for p in re.split(r"\n[ \t\r]*\n+", text) if p.strip()]
    lines = [s.strip() for s in text.splitlines() if s.strip()]
    if _parallel(lines):
        return [Record(line) for line in lines]
    if _parallel(paragraphs):
        return [Record(part) for part in paragraphs]
    # A standalone heading can precede an exported list. Keep the heading as context.
    # A dated heading separated from a repeated list is common after OCR. Keep the
    # heading as context, but never skip a leading record identifier or list item.
    separated = (paragraphs[0] == lines[0] and not _CODE.search(lines[0])
                 and not _BULLET.match(lines[0]) and not _LABEL.search(lines[0]))
    if len(lines) > 2 and (separated or not re.search(r"[\d:=：]", lines[0])):
        if _parallel(lines[1:]):
            return [Record(line) for line in lines[1:]]
        if paragraphs[0] == lines[0] and _parallel(paragraphs[1:]):
            return [Record(part) for part in paragraphs[1:]]
    # OCR headings can be dated. A list can also have a labelled footer that
    # must not become another row or supply field values to a real record.
    if len(lines) > 2:
        first = next((i for i, line in enumerate(lines) if _CODE.search(line)), None)
        if first is not None:
            last = max(i for i, line in enumerate(lines) if _CODE.search(line))
            while first < min(last, 2) and not _parallel(lines[first:last+1]) and _LABEL.match(lines[first]):
                first += 1
            prefix = lines[:first]
            suffix = lines[last+1:]
            if (len(prefix) <= 2 and len(suffix) <= 1 and all(_LABEL.match(s) for s in suffix)
                    and not any(_BULLET.match(s) for s in prefix)
                    and _parallel(lines[first:last+1])):
                return [Record(line) for line in lines[first:last+1]]
    return []


def _heading_bindings(source, columns, records):
    if len(records) < 2 or records[0].bindings:
        return records
    heading = source[:records[0].start]
    for j, name in enumerate(columns):
        key = re.escape(name.strip())
        labelled = list(re.finditer(rf"(?im)^[ \t]*{key}[ \t]*[:=：][ \t]*([^,\n;，。]+)", heading))
        if len(labelled) != 1 or any(re.search(rf"(?i)(?<!\w){key}(?!\w)", r.source) for r in records):
            continue
        match = labelled[0]
        value = match[1].strip()
        if not value or len(value) > 180:
            continue
        for record in records:
            record.bindings[j] = value
            start = match.start(1) - record.start
            record.spans[j] = start, start + len(value)
    return records


def records_for(source, columns):
    text = source.strip(" \r\n")
    if not text.strip():
        raise ValueError("No input")
    records = _delimited(text, columns) or _narrative(text)
    if len(records) > 20:
        raise ValueError("Split the source into smaller batches")
    return _heading_bindings(source, columns, _locate(source, records))


def _locate(source, records):
    found = []
    cursor = source.index("\n") + 1 if records and records[0].bindings and "\n" in source else 0
    for record in records:
        # A one-cell value can also be a substring of the CSV heading.
        start = source.index(record.source, cursor)
        while start and source[start-1] not in "\r\n" and source[source.rfind("\n", 0, start)+1:start].strip():
            start = source.index(record.source, start + 1)
        found.append(replace(record, start=start))
        cursor = start + len(record.source)
    return found


def _multiple_subjects(line):
    """Repeated sentence subjects cannot serve as evidence for one combined row."""
    seen = {}
    for part in re.split(r"(?<=[.!?;。！？；])\s*", line):
        match = _CODE.search(part)
        if match:
            key = (_label(part[:match.start()]), match[1].casefold())
            identifier = match[0].casefold()
            if seen.setdefault(key, identifier) != identifier:
                return True
    return False


def _single_note(text, columns):
    """Require independent evidence before treating several lines as one entity."""
    lines = [s.strip() for s in text.splitlines() if s.strip()]
    if any(_multiple_subjects(line) for line in lines):
        return False
    if len(lines) == 1:
        return True
    labels = [_label(m[1]) for line in lines if (m := _LABEL.match(line))]
    fields = {_label(c) for c in columns}
    if not labels or len(labels) != len(set(labels)):
        return False
    if len(labels) == len(lines) and set(labels) <= fields:
        return True
    return bool(_LABEL.match(lines[0]) and labels[0] in fields and _CODE.search(lines[0])
                and len(_CODE.findall(text)) == 1 and not any(_BULLET.match(line) for line in lines[1:]))


def evidence_records(source, table):
    records = records_for(source, table.columns)
    if records:
        return records
    if len(table.rows) == 1:
        if not _single_note(source, table.columns):
            raise ValueError("Unverified source boundaries")
        return [Record(source)]
    # Free text has no indexed keys. Require non-overlapping, in-order quotes
    # from distinct lines/paragraphs. Never ground all rows on a single blob.
    for pattern in (r"\n[ \t\r]*\n+", r"\n"):
        parts = [p.strip() for p in re.split(pattern, source) if p.strip()]
        if (len(parts) == len(table.rows) and all(
                _single_note(part, table.columns) and " ".join(row.evidence.split()) in " ".join(part.split())
                for row, part in zip(table.rows, parts))):
            return _locate(source, [Record(p) for p in parts])
    raise ValueError("Unverified source boundaries")
