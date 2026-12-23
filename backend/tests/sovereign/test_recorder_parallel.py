import asyncio
import base64
import json

import pytest

from factory.application.ports.live_voice import VoiceRequest
from factory.application.ports.screen import DraftReading, ScreenFrame
from factory.application.ports.teaching import Demo
from factory.application.services.parallel import ParallelScreen, incoming, observation

CATALOG = {"tables": {"services": {"fields": {"lag": "number"}, "rows": [{"lag": 1}]}},
           "skills": {"filter": {}, "sort": {}}}
SAMPLE = base64.b64encode(b"\xff\xd8\xff" + bytes(128) + b"\xff\xd9").decode()
READING = DraftReading(table="services", skill="filter", action="Filter lag", issue="boundary",
                       subject="lag", value="23", question="Include 23?", correction="",
                       steps=[{"skill": "filter", "args": ["lag", "?", "23"]}])


def frame(seq):
    return ScreenFrame(type="frame", seq=seq, ms=seq * 2200, jpeg=SAMPLE)


def test_parallel_requires_explicit_scope_and_cannot_send_pcm():
    request = dict(source="tab", locale="en", screen=True, surface="browser", consent=True, transport="hybrid")
    VoiceRequest.model_validate(request)
    for change in [{"screen": False}, {"surface": "monitor"}, {"consent": False}, {"source": "sheet"}]:
        with pytest.raises(ValueError):
            VoiceRequest.model_validate(request | change)
    for event in [{"type": "speech", "speaker": "system", "text": "hello"},
                  {"type": "speech", "speaker": "user", "text": "x" * 421}, {"type": "pcm"}]:
        with pytest.raises(ValueError):
            incoming.validate_python(event)


def test_preview_requires_a_valid_graph_and_a_resolved_rule():
    result = observation(CATALOG, frame(1), READING)
    assert result["draft"]["steps"][0]["args"] == ["lag", "?", "23"]
    assert not result["complete"] and result["value"] == "23"
    assert not observation(CATALOG, frame(2), READING.model_copy(update={"value": "31"}))["value"]
    done = READING.model_dump() | {"issue": "none", "steps": [
        {"skill": "filter", "args": ["lag", ">", "23"]}, {"skill": "sort", "args": ["lag", "asc"]}]}
    result = observation(CATALOG, frame(3), DraftReading(**done))
    assert result["complete"] and len(result["draft"]["steps"]) == 2
    for key in ["secret", "unknown"]:
        done["steps"][0]["args"][0] = key
        assert observation(CATALOG, frame(4), DraftReading(**done))["draft"] is None
    assert observation(CATALOG, frame(5), READING.model_copy(update={"table": "other"}))["draft"] is None
    demo = dict(locale="en", consent=True, previous={"id": None, "version": 0}, live_draft=result["draft"])
    with pytest.raises(ValueError):
        Demo.model_validate(demo | {"message": "do it"})
    Demo.model_validate(demo | {"frames": [{"jpeg": SAMPLE, "ms": 1}]})


def test_newer_visual_evidence_supersedes_inflight_work_and_finish_cancels():
    async def exercise():
        data, sent = asyncio.Queue(), asyncio.Queue()
        first, resume, processing = asyncio.Event(), asyncio.Event(), asyncio.Event()

        class Client:
            async def read(self):
                return await data.get()

            async def send(self, event):
                await sent.put(event)

        class Reader:
            async def draft(self, catalog, locale, previous, current, prior, speech):
                if current.seq == 1:
                    first.set()
                    await resume.wait()
                if current.seq == 3:
                    processing.set()
                    await asyncio.Event().wait()
                return READING

        task = asyncio.create_task(ParallelScreen(Reader()).run(Client(), CATALOG, "vi"))
        await data.put(frame(1).model_dump_json())
        await first.wait()
        await data.put(frame(2).model_dump_json())
        await asyncio.sleep(0)
        resume.set()
        result = await sent.get()
        assert result["seq"] == 2 and result["draft"]
        await data.put(frame(3).model_dump_json())
        await processing.wait()
        await data.put(json.dumps({"type": "finish"}))
        assert await task and sent.empty()

    asyncio.run(asyncio.wait_for(exercise(), timeout=8))
