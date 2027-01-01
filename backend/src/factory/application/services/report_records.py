"""Discover source records before extraction, independently of the generated table."""
import csv
from dataclasses import dataclass, field
from io import StringIO
import re


@dataclass(frozen=True)
class Record:
    source: str
    # Exact column bindings from delimited data. Never infer one from the model's first row.
    bindings: dict[int, str] = field(default_factory=dict)


def _label(value):
    return " ".join(value.casefold().split())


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
                source = "".join(lines[start:data.line_num]).strip()
                start = data.line_num
                if not source:
                    continue
                if len(row) != len(header):
                    raise ValueError("Inconsistent delimited record")
                records.append(Record(source, {i: row[j].strip() for i, j in bindings.items()}))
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
    return []


def records_for(source, columns):
    source = source.strip()
    if not source:
        raise ValueError("No input")
    records = _delimited(source, columns) or _narrative(source)
    if len(records) > 20:
        raise ValueError("Split the source into smaller batches")
    return records
