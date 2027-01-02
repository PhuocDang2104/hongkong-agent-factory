"""Pinned SCNet file endpoints. Signed result URLs are never accepted from clients."""
import asyncio
from dataclasses import dataclass
from html.parser import HTMLParser
import json
import os
import re
from urllib.parse import urlsplit

import httpx

from factory.application.ports.documents import MEDIA, OFFICE, DocumentRequest
from factory.application.ports.recognition import RecognitionFailed
from factory.application.services.privacy import protect_text
from factory.settings import workflow_release
from ..references import inspect_office, read_conversion
from ..media_privacy import verify_media
from .model_api import configured

BASE = "https://api.scnet.ai/api/llm/v1/"
ASSETS = {"oss.ksai.scnet.cn:58003", "oss.zzai.scnet.ai"}
POLL_INTERVAL = 2


def provider_enabled(provider):
    if not (workflow_release() or (
            os.getenv("ATOMS_LANGFUSE_ENVIRONMENT") == "test-8104"
            and re.fullmatch("[a-f0-9]{64}", os.getenv("ATOMS_QA_RELEASE", "")))):
        return False
    try:
        name = {"SCNet": "SCNETAI_API_KEY", "OpenRouter": "OPENROUTER_API_KEY"}[provider]
        return bool(configured(name))
    except (ValueError, OSError, KeyError):
        return False


def _general(data):
    lines = []
    for group in data:
        for result in group["result"]:
            if str(result.get("status", 200)) != "200":
                raise RecognitionFailed
            lines.extend(item["text"] for item in result["elements"]["text"])
    return "\n".join(lines)


class _Table(HTMLParser):
    """Read cells in source order. No browser DOM, links, images, script or style content."""

    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "iframe", "object", "embed"}:
            raise RecognitionFailed
        if tag == "tr":
            self.row = []
        elif tag in {"td", "th"} and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row:
            self.rows.append(" | ".join(self.row))
            self.row = None


def _parsed(data):
    lines = []
    for document in data["documents"]:
        for page in document["datas"]:
            for block in page["blocks"]:
                if block["type"] == "table":
                    table = _Table()
                    table.feed(block["html"])
                    table.close()
                    if not table.rows:
                        raise RecognitionFailed
                    lines.extend(table.rows)
                else:
                    lines.extend(line["text"] for line in block.get("lines", []))
    return "\n".join(lines)


def _asset(url, suffix):
    if not isinstance(url, str) or len(url) > 8192 or not url.isascii() or not url.isprintable():
        raise RecognitionFailed
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or parsed.netloc not in ASSETS or not parsed.query
            or parsed.fragment or "\\" in url or not parsed.path.lower().endswith("." + suffix)):
        raise RecognitionFailed
    # Rebuild from the verified authority so two parsers cannot disagree on the destination.
    return "https://" + parsed.netloc + parsed.path + "?" + parsed.query


async def _bounded(client, method, url, limit, **kwargs):
    async with client.stream(method, url, headers={"Accept-Encoding": "identity", **kwargs.pop("headers", {})},
                             **kwargs) as response:
        if response.status_code != 200 or response.headers.get("content-encoding", "identity") != "identity":
            raise RecognitionFailed
        raw = bytearray()
        async for chunk in response.aiter_bytes():
            if len(raw) + len(chunk) > limit:
                raise RecognitionFailed
            raw.extend(chunk)
        return bytes(raw)


@dataclass(kw_only=True, repr=False)
class SCNetDocuments:
    transport: httpx.AsyncBaseTransport | None = None

    async def read(self, request: DocumentRequest, data: bytes):
        await asyncio.to_thread(verify_media, request.extension, data)
        if request.extension in OFFICE:
            # Reject invalid, oversized or active packages before sending a byte to the provider.
            await asyncio.to_thread(inspect_office, request.extension, data)
        try:
            key = configured("SCNETAI_API_KEY")
            if not key:
                raise RecognitionFailed
            async with httpx.AsyncClient(
                trust_env=False, follow_redirects=False, transport=self.transport,
                timeout=httpx.Timeout(25, connect=5),
            ) as client:
                async def post(path, **kwargs):
                    raw = await _bounded(client, "POST", BASE + path, 2_000_000,
                                         headers={"Authorization": "Bearer " + key}, **kwargs)
                    body = json.loads(raw)
                    if str(body["code"]) != "0":
                        raise RecognitionFailed
                    return body["data"]

                ext = request.extension
                files = {"file": ("sample." + ext, data, MEDIA[ext])}
                if request.tool == "scnet.general":
                    result = await post("ocr/recognize", data={"ocrType": "GENERAL"}, files=files)
                    return {"text": protect_text(_general(result))}
                if request.tool == "scnet.parse":
                    path, operation = "ocrdoc/submit", "DOC_PARING"
                elif request.tool == "scnet.convert":
                    path = "doc/convert/task"
                    operation = ("PDF_TO_WORD" if ext == "pdf" else
                                 "IMAGE_TO_PPT" if request.target == "pptx" else "IMAGE_TO_WORD")
                else:
                    raise RecognitionFailed
                submission = await post(path, data={"ocr_type": operation}, files=files)
                job = submission["output"]
                task = job["task_id"]
                if (not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", task)
                        or job["task_status"] not in {"running", "pending", "succeeded"}):
                    raise RecognitionFailed
                for _ in range(24):
                    await asyncio.sleep(POLL_INTERVAL)
                    [record] = await post("ocrdoc/result", json={"task_ids": [task]})
                    result = record["output"]
                    if result["task_id"] != task:
                        raise RecognitionFailed
                    if result["task_status"] in {"pending", "running"}:
                        continue
                    if result["task_status"] != "succeeded":
                        raise RecognitionFailed
                    [url] = result["results"]
                    # Only API POSTs carry the key. Never forward cookies to the signed asset host.
                    client.cookies.clear()
                    asset = _asset(url, request.target or "json")
                    raw = await _bounded(client, "GET", asset, 3 * 1024 * 1024)
                    if not request.target:
                        return {"text": protect_text(_parsed(json.loads(raw)))}
                    converted = await asyncio.to_thread(read_conversion, request.target, raw)
                    return {**converted, "text": protect_text(converted["text"])}
                raise TimeoutError
        except httpx.TimeoutException:
            raise TimeoutError from None
        except TimeoutError:
            raise
        except (ValueError, TypeError, KeyError, IndexError, AttributeError, RecursionError,
                httpx.HTTPError, OSError, AssertionError):
            raise RecognitionFailed from None
