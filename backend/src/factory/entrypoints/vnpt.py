"""Private VNPT AI gateway. Never mount this on the public office API."""

import asyncio
import os
from secrets import compare_digest

from fastapi import Depends, FastAPI, HTTPException, Request, Response

from factory.application.ports.recognition import NoText, RecognitionFailed, Recognizer
from factory.application.ports.intent import IntentClassifier, IntentUnavailable
from factory.adapters.models.smartbot import Classification
from factory.bootstrap import smartbot_classifier, vnpt_recognizers
from pydantic import BaseModel, ConfigDict, Field

MAX_SIZE = 10_000_000
FORMATS = {
    "stt": {
        "audio/wav": lambda b: b.startswith(b"RIFF") and b[8:12] == b"WAVE",
        "audio/mpeg": lambda b: b.startswith(b"ID3") or (len(b) >= 2 and b[0] == 255 and b[1] & 224 == 224),
    },
    "ocr": {
        "image/png": lambda b: b.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/jpeg": lambda b: b.startswith(b"\xff\xd8\xff"),
        "application/pdf": lambda b: b.startswith(b"%PDF-"),
    },
}


async def read_sample(request: Request, service: str) -> tuple[str, bytes]:
    media_type = request.headers.get("content-type", "").partition(";")[0].strip().lower()
    matches = FORMATS[service].get(media_type)
    if matches is None:
        raise HTTPException(415, "INVALID_FILE")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) >= MAX_SIZE:
            raise HTTPException(413, "FILE_TOO_LARGE")
        data.extend(chunk)
    if not matches(data):
        raise HTTPException(415, "INVALID_FILE")
    return media_type, bytes(data)


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    text: str = Field(min_length=1, max_length=2000)


def create_gateway(
    services: dict[str, Recognizer], secret: str, budget: int, classifier: IntentClassifier | None = None
) -> FastAPI:
    async def authorize(request: Request, response: Response):
        supplied = request.headers.get("X-VNPT-Gateway", "")
        if len(secret) < 32 or not secret.isascii() or not secret.isprintable():
            raise HTTPException(503, "VNPT_DISABLED")
        if not supplied.isascii() or not compare_digest(secret, supplied):
            raise HTTPException(403, "VNPT_FORBIDDEN")
        response.headers["Cache-Control"] = "no-store"

    gateway = FastAPI(openapi_url=None, dependencies=[Depends(authorize)])

    @gateway.get("/api/vnpt/capabilities")
    async def capabilities() -> dict[str, bool]:
        available = {service: budget > 0 and service in services for service in FORMATS}
        if classifier is not None:
            available["smartbot"] = budget > 0
        return available

    @gateway.post("/api/vnpt/intent")
    async def intent(question: Question) -> Classification:
        nonlocal budget
        if classifier is None:
            raise HTTPException(503, "VNPT_DISABLED")
        if budget <= 0:
            raise HTTPException(429, "VNPT_BUDGET_EXHAUSTED")
        budget -= 1
        try:
            async with asyncio.timeout(4):
                return Classification(intent=await classifier.classify(question.text))
        except (IntentUnavailable, TimeoutError):
            raise HTTPException(502, "VNPT_UNAVAILABLE") from None

    async def extract(service: str, request: Request) -> dict[str, str]:
        nonlocal budget
        if service not in services:
            raise HTTPException(503, "VNPT_DISABLED")
        media_type, data = await read_sample(request, service)
        # One process, one event loop. No await between the check and reservation.
        if budget <= 0:
            raise HTTPException(429, "VNPT_BUDGET_EXHAUSTED")
        budget -= 1
        try:
            async with asyncio.timeout(90):
                text = await services[service].recognize(media_type, data)
                return {"text": text}
        except NoText:
            raise HTTPException(422, "NO_TEXT") from None
        except TimeoutError:
            raise HTTPException(504, "VNPT_TIMEOUT") from None
        except RecognitionFailed:
            raise HTTPException(502, "VNPT_UNAVAILABLE") from None

    @gateway.post("/api/vnpt/stt")
    async def stt(request: Request) -> dict[str, str]:
        return await extract("stt", request)

    @gateway.post("/api/vnpt/ocr")
    async def ocr(request: Request) -> dict[str, str]:
        return await extract("ocr", request)

    return gateway


app = create_gateway(
    vnpt_recognizers(),
    os.getenv("VNPT_GATEWAY_SECRET", ""),
    int(os.getenv("VNPT_MAX_REQUESTS") or 0),
    smartbot_classifier(),
)
