"""Bounded text-only reference extraction. Invoked as a short-lived process without a shell."""
import csv
from io import BytesIO, StringIO
import json
import re
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

MAX_TEXT = 60_000
MAX_FILE = 3 * 1024 * 1024
KINDS = {"txt", "md", "json", "csv", "tsv", "pdf", "docx", "xlsx", "pptx"}


def xml(archive, path):
    raw = archive.read(path)
    if b"<!" in raw.replace(b"\x00", b""):
        raise ValueError("Unexpected declaration")
    return ElementTree.fromstring(raw)


def text_runs(node):
    return "".join(part.text or "" for part in node.iter() if part.tag.endswith("}t"))


def sheets(archive):
    book = xml(archive, "xl/workbook.xml")
    links = {r.get("Id"): r.get("Target", "") for r in xml(archive, "xl/_rels/workbook.xml.rels")
             if r.get("TargetMode") != "External"}
    shared = []
    if "xl/sharedStrings.xml" in archive.namelist():
        shared = [text_runs(s) for s in xml(archive, "xl/sharedStrings.xml").findall("{*}si")]
    for sheet in book.findall(".//{*}sheet"):
        if sheet.get("state", "visible") != "visible":
            continue
        key = next(v for k, v in sheet.attrib.items() if k.endswith("}id"))
        target = links[key]
        path = target.lstrip("/") if target.startswith("/") else "xl/" + target
        if not re.fullmatch(r"xl/worksheets/[\w.-]+\.xml", path):
            raise ValueError("Non-local sheet")
        yield "[Sheet " + sheet.attrib["name"] + "]"
        for row in xml(archive, path).iterfind(".//{*}sheetData/{*}row"):
            if row.get("hidden") == "1":
                continue
            cells = []
            for cell in row.findall("{*}c"):
                value = cell.findtext("{*}v") or ""
                if cell.get("t") == "s":
                    value = shared[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = text_runs(cell)
                formula = cell.findtext("{*}f")
                if formula:
                    value = "=" + formula + (" [cached " + value + "]" if value else "")
                if value:
                    cells.append(cell.get("r", "") + ": " + value[:MAX_TEXT])
                if len(cells) > 1024:
                    raise ValueError("Too many columns")
            if cells:
                yield " | ".join(cells)


def check_conversion(archive):
    """Restrict provider output to passive Office parts before making a download available."""
    if not {"[Content_Types].xml", "_rels/.rels"} <= set(archive.namelist()):
        raise ValueError("Missing package metadata")
    for name in archive.namelist():
        if "\\" in name or ".." in name or name.startswith("/"):
            raise ValueError("Invalid package path")
        if name.endswith(("/", ".png", ".jpg", ".jpeg")):
            continue
        if not name.endswith((".xml", ".rels")):
            raise ValueError("Unsupported embedded object")
        for element in xml(archive, name).iter():
            if (element.get("TargetMode", "Internal") != "Internal"
                    or re.search(r"[:\\]|^//", element.get("Target", ""))
                    or element.tag.split("}")[-1] in {"object", "oleObj", "altChunk", "instrText", "fldSimple"}
                    or re.search("macroenabled|vba", element.get("ContentType", ""), re.I)):
                raise ValueError("Active or external content")


def word_lines(node):
    # Preserve the row and cell boundaries used for source-linked extraction.
    for item in node:
        if item.tag.endswith("}p"):
            yield text_runs(item)
        elif item.tag.endswith("}tr"):
            yield " | ".join(text_runs(cell).strip() for cell in item.findall("{*}tc"))
        else:
            yield from word_lines(item)


def office(kind, content, converted=False):
    with ZipFile(BytesIO(content)) as archive:
        parts = archive.infolist()
        if (len(parts) > 1000 or sum(p.file_size for p in parts) > 24 * 1024 * 1024
                or len(set(archive.namelist())) != len(parts)
                or any(p.flag_bits & 1 or p.filename.lower().endswith("vbaproject.bin") for p in parts)):
            raise ValueError("Invalid office container")
        if converted:
            check_conversion(archive)
        if kind == "xlsx":
            yield from sheets(archive)
        elif kind == "docx":
            doc = xml(archive, "word/document.xml")
            yield from word_lines(doc)
        else:
            slides = sorted(int(m[1]) for p in parts if (m := re.fullmatch(r"ppt/slides/slide(\d+)\.xml", p.filename)))
            for num in slides:
                doc = xml(archive, f"ppt/slides/slide{num}.xml")
                yield f"[Slide {num}]"
                for item in doc.iterfind(".//{*}p"):
                    yield text_runs(item)


def lines(kind, content):
    if kind.startswith("converted-"):
        yield from office(kind.removeprefix("converted-"), content, converted=True)
        return
    if kind == "pdf":
        from pypdf import PdfReader
        if not content.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF")
        reader = PdfReader(BytesIO(content))
        if reader.is_encrypted:
            raise ValueError("Encrypted")
        for i, page in enumerate(reader.pages, 1):
            text = page.extract_text().strip()
            yield f"[Page {i}]\n{text}" if text else None
        return
    if kind in {"docx", "xlsx", "pptx"}:
        yield from office(kind, content)
        return
    text = content.decode("utf-16" if content.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig")
    if any(ord(c) < 32 and c not in "\t\r\n" for c in text):
        raise ValueError("Binary data")
    if kind in {"csv", "tsv"}:
        delimiter = "\t" if kind == "tsv" else (";" if text.partition("\n")[0].count(";") >
                                               text.partition("\n")[0].count(",") else ",")
        for i, row in enumerate(csv.reader(StringIO(text), delimiter=delimiter, strict=True), 1):
            if any(row):
                yield f"[{i}] " + " | ".join(row)
    else:
        if kind == "json":
            json.loads(text)
        yield text


def extract(kind, raw):
    if kind not in KINDS | {"converted-docx", "converted-pptx"} or not 0 < len(raw) <= MAX_FILE:
        raise ValueError("Invalid reference")
    chunks, size, incomplete = [], 0, False
    for line in lines(kind, raw):
        if line is None:
            incomplete = True
            continue
        if not line.strip():
            continue
        chunks.append(line[:MAX_TEXT + 1])
        size += len(line) + 1
        if size > MAX_TEXT + 1:
            incomplete = True
            break
    text = "\n".join(chunks).strip()
    if not text or (kind in ("xlsx", "pptx", "converted-pptx")
                    and all(s.startswith(("[Sheet ", "[Slide ")) for s in chunks)):
        raise ValueError("No readable text")
    return {"text": text[:MAX_TEXT], "clipped": incomplete or len(text) > MAX_TEXT}


if __name__ == "__main__":
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (192 << 20, 192 << 20))
    resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    try:
        print(json.dumps(extract(sys.argv[1], sys.stdin.buffer.read(MAX_FILE + 1))))
    except Exception:
        sys.exit(2)
