"""Shared local privacy policy for text, typed fields and embedded documents.

Callers may supply a run-scoped replacement function. Credentials never enter that function.
The default masks irreversibly. Keep edits and display independent of execution permissions.
"""
import csv
import io
import json
import re
from collections.abc import Callable

from factory.domain.links import swap, tidy
from factory.domain.privacy_entities import entities, identity
from factory.domain.privacy_fields import canonical as canonical, field_kind, record_kinds

Replacement = Callable[[str, str], str]
_MASK = "[masked]"
_TOKEN = re.compile(r"\[(?:masked|redacted|email|number|secret|•+|[a-z]+_[\w:.-]+)\]", re.I)
_OPAQUE = re.compile(
    r"(?i)\b(?:bearer[ \t]+\S+|basic[ \t]+[\w+/=]{20,}|(?:sk-|pk-lf-|ghp_|github_pat_|eyJ[\w-]{8,}\.)[\w.=-]+)"
)
_CREDENTIAL = re.compile(
    r"(?i)(\b(?:authorization|set-cookie|cookie|password|passwd|secret|api[ _-]?key|(?:access[ _-]?|"
    r"refresh[ _-]?)?token|otp|cvv|cvc|mật khẩu|mã xác thực)\b|密碼|密码|驗證碼|验证码)"
    r"([\"']?[ \t]*[:=：][ \t]*)(?:\"[^\"\n]*\"|'[^'\n]*'|[^\r\n,; \t]+)"
)
_DIRECT = {"HKID", "ID", "ACCOUNT", "PHONE", "EMAIL", "PERSON", "ADDRESS"}


def _redact(kind: str, raw: str) -> str:
    return "[email]" if kind == "EMAIL" else _MASK


def mask_identity(text: str) -> str:
    """Backwards-compatible HKID filter for documents with additional, caller-specific filtering."""
    return identity(text, _redact)


def _plain(text: str, kind: str, replace: Replacement) -> str:
    raw = text.strip()
    if kind == "SECRET" and raw:
        return _MASK
    if not raw or _TOKEN.fullmatch(raw):
        return text
    # Preserve numeric transport metadata only, not arbitrary prose under those keys.
    if kind == "PROTOCOL" and re.fullmatch(r"\d{1,20}(?:\.\d{1,12}){0,3}", raw):
        return text
    if "://" in text:
        text = swap(text, tidy)
    text = _CREDENTIAL.sub(lambda m: m[1] + m[2] + _MASK, _OPAQUE.sub(_MASK, text))
    if kind in _DIRECT:
        raw = text.strip()
        if _MASK in raw:
            return _MASK
        return text.replace(raw, replace(kind, raw), 1)
    return entities(text, kind, replace)


def _document(value, kind, replace, depth):
    if depth > 30 or kind == "SECRET":
        return _MASK
    if isinstance(value, dict):
        result = {}
        kinds = record_kinds(value)
        for key, item in value.items():
            name = _plain(key, "", replace)
            if name in result:
                # Distinct private keys must never collapse into a misleading joined record.
                return _MASK
            result[name] = _document(item, kinds[key], replace, depth + 1)
        return result
    if isinstance(value, list):
        return [_document(item, kind, replace, depth + 1) for item in value]
    if isinstance(value, str):
        return _protect(value, kind, replace, depth + 1)
    if type(value) in (int, float) and (kind in _DIRECT or len(str(value)) >= 8):
        result = _plain(str(value), kind, replace)
        if result != str(value):
            return result
    return value


_ROW = re.compile(r"^\[\d+\][ \t]*")
_CELL = re.compile(r"^([A-Z]{1,3})\d+:[ \t]*")


def _reference(text, replace):
    """Preserve source coordinates from reference_reader, including sparse Excel columns."""
    columns = None
    result = []
    for line in text.splitlines(keepends=True):
        if line.startswith("[Sheet "):
            columns = None
            result.append(_plain(line, "", replace))
            continue
        row = _ROW.match(line)
        if not row and not _CELL.match(line):
            result.append(_plain(line, "", replace))
            continue
        prefix = row[0] if row else ""
        cells = []
        labels = {}
        for i, cell in enumerate(line[len(prefix):].split(" | ")):
            address = None if row else _CELL.match(cell)
            key = address[1] if address else i
            marker = address[0] if address else ""
            value = cell[len(marker):]
            labels[key] = value.strip()
            kind = columns.get(key, "") if columns is not None else ""
            ending = value[len(value.rstrip("\r\n")):]
            cells.append(marker + _plain(value.rstrip("\r\n"), kind, replace) + ending)
        if columns is None:
            kinds = record_kinds(labels.values())
            columns = {key: kinds[label] for key, label in labels.items()}
        result.append(prefix + " | ".join(cells))
    return "".join(result)


def _table(text, replace):
    """Respect column metadata and CSV quoting. No header evidence means scan as ordinary prose."""
    head = text.split("\n", 1)[0]
    if _ROW.match(head) or head.startswith("[Sheet ") or _CELL.match(head):
        return _reference(text, replace)
    if not any(d in head for d in ("\t", ",", ";", "|")) and (kind := field_kind(head)):
        if len(head.split()) <= 5 and not re.search(r"[:=：\d]", head):
            return _plain(head, "", replace) + "\n" + "\n".join(
                _plain(line, kind, replace) for line in text.split("\n")[1:])
    for delimiter in ("\t", ",", ";", "|"):
        if delimiter not in head:
            continue
        try:
            rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True))
        except csv.Error:
            continue
        if len(rows) < 2 or not 1 < len(rows[0]) <= 256:
            continue
        kinds = record_kinds(rows[0])
        if not any(kinds.values()) or any(row and len(row) != len(rows[0]) for row in rows):
            continue
        columns = [kinds[key] for key in rows[0]]
        result = [[_plain(key, "", replace) for key in rows[0]]]
        result.extend([_plain(cell, kind, replace) for cell, kind in zip(row, columns)] for row in rows[1:])
        if result == rows:
            return text
        output = io.StringIO(newline="")
        ending = "\r\n" if "\r\n" in text else "\n"
        csv.writer(output, delimiter=delimiter, lineterminator=ending).writerows(result)
        return output.getvalue() if text.endswith("\n") else output.getvalue().removesuffix(ending)
    return None


class _DuplicateKey(ValueError):
    pass


def _unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise _DuplicateKey
    return result


def _protect(text, kind, replace, depth):
    if kind == "SECRET" or depth > 30:
        return _MASK
    if text.lstrip().startswith(("{", "[")):
        try:
            original = json.loads(text, object_pairs_hook=_unique)
        except _DuplicateKey:
            return _MASK
        except (ValueError, RecursionError):
            pass
        else:
            safe = _document(original, kind, replace, depth)
            if safe == _MASK:
                return _MASK
            return text if safe == original else json.dumps(safe, ensure_ascii=False, separators=(",", ":"))
    if "\n" in text and (table := _table(text, replace)) is not None:
        return table
    return _plain(text, kind, replace)


def protect_text(text: str, *, field: str = "", replace: Replacement | None = None) -> str:
    """Protect content before use by untrusted consumers. The field is the original column name."""
    return _protect(text, field_kind(field), replace or _redact, 0)
