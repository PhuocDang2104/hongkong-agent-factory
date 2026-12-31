"""Concurrent, read-only Qwen drafts for the explicitly opted-in screen session."""
import asyncio
import re
from time import monotonic
from typing import Annotated

from pydantic import Field, TypeAdapter

from factory.application.ports.live_voice import Channel, Finish
from factory.application.ports.screen import DraftReader, DraftReading, ScreenFrame, SpeechUpdate
from factory.application.services.screen import FrameWindow, safe_phrase
from factory.domain.sheets import OPERATORS, Program, ensure, execute

incoming = TypeAdapter(Annotated[ScreenFrame | SpeechUpdate | Finish, Field(discriminator="type")])


def checked_plan(catalog, result: DraftReading):
    if result.table not in catalog["tables"] or not result.steps:
        return None, False
    for step in result.steps:
        if step.skill not in OPERATORS or step.skill not in catalog["skills"]:
            return None, False
        if any(len(a) > 80 or not (a in {"<", ">", "<=", ">="} or safe_phrase(a)) for a in step.args):
            return None, False
    pending = "?" in result.steps[-1].args
    prefix = result.steps[:-1] if pending else result.steps
    if any("?" in s.args for s in prefix):
        return None, False
    try:
        sheet = execute(catalog, Program(source=result.table, steps=prefix))
        if pending and result.steps[-1].skill != "take" and result.steps[-1].args[0] not in sheet.fields:
            return None, False
    except (ValueError, ArithmeticError):
        return None, False
    return Program(source=result.table, steps=result.steps).model_dump(), not pending and result.issue == "none"


def observation(catalog: dict, frame: ScreenFrame, result: DraftReading):
    plan, complete = checked_plan(catalog, result)
    question = safe_phrase(result.question)
    if result.issue == "none" or not question.endswith("?") or question.count("?") != 1:
        question = ""
    # Only a decimal threshold can be used in a spoken numeric correction.
    value = result.value if (result.issue == "boundary" and
                             re.fullmatch(r"-?\d{1,16}([.,]\d{1,6})?", result.value)) else ""
    if value and plan and plan["steps"][-1]["skill"] == "filter":
        args = plan["steps"][-1]["args"]
        if len(args) != 3 or args[2].replace(",", ".") != value.replace(",", "."):
            value, question, complete = "", "", False
    return {"type": "observation", "seq": frame.seq, "ms": frame.ms,
            "text": safe_phrase(result.action), "question": question,
            "table": result.table if result.table in catalog["tables"] else "",
            "skill": result.skill if result.skill in catalog["skills"] else "",
            "issue": result.issue, "value": value, "draft": plan, "complete": complete,
            "correction": safe_phrase(result.correction)}


class ParallelScreen:
    """One worker per session. The inbox can advance while the model is reading."""
    def __init__(self, reader: DraftReader):
        self.reader = reader

    async def run(self, client: Channel, catalog: dict, locale: str) -> bool:
        frames = FrameWindow()
        speech = []
        changed = asyncio.Event()
        revision = updates = rechecks = 0

        async def inspect():
            previous = None
            prior = []
            last = -100.0
            # Up to 32 visual changes and 8 additional rechecks after answers.
            for _ in range(40):
                await changed.wait()
                await asyncio.sleep(max(0, last + 1.8 - monotonic()))
                changed.clear()
                frame, version = frames.latest, revision
                last = monotonic()
                try:
                    async with asyncio.timeout(15):
                        result = await self.reader.draft(catalog, locale, previous if previous is not frame else None,
                                                         frame, prior, speech[-4:])
                    event = observation(catalog, frame, result)
                except Exception as exc:
                    print("Draft reader unavailable", type(exc).__name__, flush=True)
                    event = {"type": "vision_error", "seq": frame.seq}
                if frame is not frames.latest or version != revision:
                    continue
                if event["type"] == "observation":
                    previous = frame
                    prior = [event["draft"]] if event["draft"] else []
                await client.send(event)

        async def receive():
            nonlocal revision, updates, rechecks
            while True:
                payload = await client.read()
                if payload is None:
                    return False
                ensure(isinstance(payload, str) and len(payload) <= 335000, "EXPECTED_SCREEN_EVENT")
                event = incoming.validate_json(payload)
                if isinstance(event, Finish):
                    return True
                if isinstance(event, ScreenFrame):
                    frames.accept(event)
                else:
                    updates += 1
                    ensure(updates <= 90, "TRANSCRIPT_LIMIT")
                    text = safe_phrase(event.text)
                    if not text:
                        continue
                    speech.append({"speaker": event.speaker, "text": text})
                    del speech[:-4]
                    # A spoken answer can resolve the current step even on a static screen.
                    if frames.latest is None or rechecks >= 8:
                        continue
                    if event.speaker == "assistant":
                        # Reconcile semantic errors only after a complete question. Numeric conflicts
                        # are compared immediately in the browser, independently of response order.
                        if not text.endswith("?") or re.search(r"\d", text):
                            continue
                    else:
                        revision += 1
                    rechecks += 1
                changed.set()

        worker = asyncio.create_task(inspect())
        try:
            return await receive()
        finally:
            worker.cancel()
            await asyncio.gather(worker, return_exceptions=True)
