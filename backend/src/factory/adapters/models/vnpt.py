"""Private, opt-in SmartVoice and SmartReader clients for synthetic samples."""

import asyncio
import json
from abc import ABC, abstractmethod
from dataclasses import dataclass
from uuid import uuid4

import httpx

from factory.application.ports.recognition import NoText, RecognitionFailed

ORIGIN = "https://api.idg.vnpt.vn"
SCAN_TABLE = "/rpa-service/aidigdoc/v1/integration/ocr/scan-table"
DOCUMENT_TYPES = {"application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg"}


async def _post(client: httpx.AsyncClient, path: str, **body) -> dict:
    async with client.stream("POST", path, **body) as response:
        response.raise_for_status()
        raw = bytearray()
        async for chunk in response.aiter_bytes():
            if len(raw) + len(chunk) > 2_000_000:
                raise RecognitionFailed
            raw.extend(chunk)
    payload = json.loads(raw)
    if not isinstance(payload, dict) or not isinstance(payload.get("object"), dict):
        raise RecognitionFailed
    if payload.get("message") != "IDG-00000000":
        raise RecognitionFailed
    return payload["object"]


def _text(value: object) -> str:
    if not isinstance(value, str):
        raise RecognitionFailed
    if not value.strip():
        raise NoText
    return value.strip()


@dataclass(repr=False, kw_only=True)
class _Service(ABC):
    headers: dict[str, str]
    transport: httpx.AsyncBaseTransport | None = None

    @abstractmethod
    async def _extract(self, client: httpx.AsyncClient, media_type: str, data: bytes) -> str: ...

    async def recognize(self, media_type: str, data: bytes) -> str:
        try:
            async with httpx.AsyncClient(
                base_url=ORIGIN,
                headers=self.headers,
                transport=self.transport,
                trust_env=False,
                follow_redirects=False,
                timeout=httpx.Timeout(60.0, connect=5.0),
            ) as client:
                return await self._extract(client, media_type, data)
        except httpx.TimeoutException:
            raise TimeoutError from None
        except (httpx.HTTPError, ValueError, RecursionError):
            raise RecognitionFailed from None


class SmartVoice(_Service):
    async def _extract(self, client: httpx.AsyncClient, media_type: str, data: bytes) -> str:
        result = await _post(
            client,
            "/stt-service/v3/standard",
            content=data,
            headers={"Content-Type": media_type, "save-log": "false"},
        )
        return _text(result.get("transcript"))


def _document_text(value: object, path: tuple[str, ...]) -> str:
    # The configured field can occur once per page or once per document.
    if isinstance(value, list):
        return "\n".join(_document_text(item, path) for item in value)
    if path and isinstance(value, dict):
        return _document_text(value.get(path[0]), path[1:])
    if path or not isinstance(value, str):
        raise RecognitionFailed
    return value.strip()


@dataclass(repr=False, kw_only=True)
class SmartReader(_Service):
    """The scan-table profile requires the result field from the team's contract."""

    text_path: tuple[str, ...]

    async def _extract(self, client: httpx.AsyncClient, media_type: str, data: bytes) -> str:
        extension = DOCUMENT_TYPES[media_type]
        name = f"sample.{extension}"
        uploaded = await _post(
            client,
            "/file-service/v1/addFile",
            data={"title": name},
            files={"file": (name, data, media_type)},
        )
        file_hash = uploaded.get("hash")
        if not isinstance(file_hash, str) or not file_hash:
            raise RecognitionFailed
        trace = uuid4().hex
        job = await _post(
            client,
            SCAN_TABLE,
            json={
                "client_session": trace,
                "token": trace,
                "file_hash": file_hash,
                "file_type": extension,
                "exporter": "json",
                "details": True,
            },
        )
        session = job.get("session_id")
        if not isinstance(session, str) or not session:
            raise RecognitionFailed
        # Only poll the session we just created. Never retry an upload or a scan.
        for _ in range(45):
            result = await _post(client, SCAN_TABLE + "/result", json={"session_id": session})
            status = result.get("status")
            if not isinstance(status, str) or status.upper() in {"ERROR", "FAILED", "CANCELLED"}:
                raise RecognitionFailed
            if status.upper() == "SUCCESS":
                return _text(_document_text(result, self.text_path))
            await asyncio.sleep(2)
        raise TimeoutError
