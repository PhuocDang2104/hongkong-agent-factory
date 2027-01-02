"""Bounded text-only reference extraction. Invoked as a short-lived process without a shell."""
from base64 import b64encode
import csv
from io import BytesIO, StringIO
import json
import re
import sys
from xml.etree import ElementTree
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

MAX_TEXT = 60_000
MAX_FILE = 3 * 1024 * 1024
MAX_AI_PDF = 10_000_000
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


def check_limits(archive):
    parts = archive.infolist()
    if (len(parts) > 1000 or sum(p.file_size for p in parts) > 24 * 1024 * 1024
            or len({p.filename.casefold() for p in parts}) != len(parts)
            or any(p.flag_bits & 1 or p.filename.lower().endswith("vbaproject.bin")
                   or p.compress_type not in (ZIP_STORED, ZIP_DEFLATED) for p in parts)):
        raise ValueError("Invalid office container")


def checked_package(kind, content, download):
    """Check every entry in the resource-limited child. Repack only validated parts for downloads."""
    main = {"docx": "word/document.xml", "xlsx": "xl/workbook.xml", "pptx": "ppt/presentation.xml"}[kind]
    buffer = BytesIO()
    with ZipFile(BytesIO(content)) as archive, ZipFile(buffer, "w", ZIP_DEFLATED) as output:
        check_limits(archive)
        if not {"[Content_Types].xml", "_rels/.rels", main} <= set(archive.namelist()):
            raise ValueError("Missing package metadata")
        for part in archive.infolist():
            name = part.filename
            if (part.orig_filename != name or "\\" in name or ".." in name or name.startswith("/")
                    or ":" in name or (part.external_attr >> 16) & 0o170000 == 0o120000):
                raise ValueError("Invalid package path")
            if part.is_dir():
                if part.file_size:
                    raise ValueError("Invalid directory")
                continue
            data = archive.read(part)
            if name.endswith((".xml", ".rels")):
                check_part(data)
            elif name.endswith(".png") and data.startswith(b"\x89PNG\r\n\x1a\n"):
                pass
            elif name.endswith((".jpeg", ".jpg")) and data.startswith(b"\xff\xd8\xff"):
                pass
            else:
                raise ValueError("Unsupported embedded object")
            if download:
                output.writestr(name, data)
    if buffer.tell() > MAX_FILE:
        raise ValueError("Oversized output")
    return buffer.getvalue()


def check_part(data):
    if b"<!" in data.replace(b"\x00", b""):
        raise ValueError("Unexpected declaration")
    for element in ElementTree.fromstring(data).iter():
        if (element.get("TargetMode", "Internal") != "Internal"
                or re.search(r"[:\\]|^//", element.get("Target", ""))
                or element.tag.split("}")[-1] in {"object", "oleObj", "altChunk", "instrText", "fldSimple"}
                or re.search("macroenabled|vba|activex|oleobject", element.get("ContentType", ""), re.I)):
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


def office(kind, content):
    with ZipFile(BytesIO(content)) as archive:
        parts = archive.infolist()
        check_limits(archive)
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
    if kind == "pdf":
        from pypdf import PdfReader
        if not content.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF")
        reader = PdfReader(BytesIO(content))
        if reader.is_encrypted:
            raise ValueError("Encrypted")
        for i, page in enumerate(reader.pages, 1):
            text = page.extract_text().strip(" \r\n")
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


def inspection_text(kind, raw):
    """Scan data that would travel with an original file, beyond the visible excerpt."""
    if kind == "pdf":
        from pypdf import PdfReader
        pdf = PdfReader(BytesIO(raw))
        if pdf.is_encrypted or pdf.attachments or pdf.trailer["/Root"].get("/Metadata"):
            raise ValueError("Unscanned PDF data")
        for page in pdf.pages:
            resources = page.get("/Resources")
            if (page.get("/Annots") or page.get("/Metadata")
                    or resources and resources.get_object().get("/XObject")):
                raise ValueError("Unscanned PDF data")
        for key, value in (pdf.metadata or {}).items():
            if key not in ("/CreationDate", "/ModDate") and isinstance(value, str):
                yield value
        return
    if kind not in {"docx", "pptx", "xlsx"}:
        raise ValueError("Unexpected media")
    checked_package(kind, raw, False)
    with ZipFile(BytesIO(raw)) as archive:
        if archive.comment:
            raise ValueError("Unscanned Office data")
        for item in archive.infolist():
            if item.is_dir():
                continue
            if item.comment or not item.filename.endswith((".xml", ".rels")):
                raise ValueError("Unscanned Office data")
            root = xml(archive, item.filename)
            for node in root.iter():
                for attr, value in node.attrib.items():
                    key = attr.split("}")[-1].lower()
                    if key in ("hidden", "state") and value.lower() in ("1", "true", "hidden", "veryhidden"):
                        raise ValueError("Hidden Office data")
                    if key in {"author", "title", "descr", "name", "tooltip", "target", "initials", "alt"}:
                        yield value
                # A name or ID may be split over styled runs in a header, footer or comment.
                local = node.tag.split("}")[-1]
                if local in {"p", "si", "is", "comment", "text"}:
                    yield "".join(node.itertext())
                elif node.text and node.text.strip() and local not in {"created", "modified"}:
                    yield node.text


def extract(kind, raw):
    if not 0 < len(raw) <= (MAX_AI_PDF if kind == "private-pdf" else MAX_FILE):
        raise ValueError("Invalid reference")
    inspect = kind.startswith("private-")
    if inspect:
        kind = kind.removeprefix("private-")
    if kind in {"inspect-docx", "inspect-xlsx", "inspect-pptx"}:
        checked_package(kind.removeprefix("inspect-"), raw, False)
        return {"checked": True}
    if kind in {"converted-docx", "converted-pptx"}:
        target = kind.removeprefix("converted-")
        safe = checked_package(target, raw, True)
        return {**extract(target, safe), "artifact": {"extension": target, "data": b64encode(safe).decode()}}
    if kind not in KINDS:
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
    text = "\n".join(chunks).strip(" \r\n")
    if not text.strip() or (kind in ("xlsx", "pptx")
                    and all(s.startswith(("[Sheet ", "[Slide ")) for s in chunks)):
        raise ValueError("No readable text")
    if inspect:
        extra = []
        for value in inspection_text(kind, raw):
            size += len(value) + 1
            if size > MAX_TEXT:
                raise ValueError("Incomplete privacy inspection")
            extra.append(value)
        text = "\n".join([text, *extra])
    return {"text": text[:MAX_TEXT], "clipped": incomplete or len(text) > MAX_TEXT}


if __name__ == "__main__":
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (192 << 20, 192 << 20))
    resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    try:
        limit = MAX_AI_PDF if sys.argv[1] == "private-pdf" else MAX_FILE
        print(json.dumps(extract(sys.argv[1], sys.stdin.buffer.read(limit + 1))))
    except Exception:
        sys.exit(2)
