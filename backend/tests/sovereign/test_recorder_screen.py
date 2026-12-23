"""Synthetic screen and audio boundaries. No external network."""
import asyncio
import base64
import json

import pytest

from factory.adapters.models.live_screen import LiveCall
from factory.application.ports.live_voice import VoiceRequest, control
from factory.application.ports.screen import Reading, ScreenFrame
from factory.application.services.screen import ObservationBuffer

CATALOG = {"tables": {"services": {}}, "skills": {"filter": {}}}
REQUEST = {"source": "tab", "locale": "vi", "consent": True, "surface": "window", "screen": True}
SAMPLE = base64.b64encode(b"\xff\xd8\xff" + bytes(128) + b"\xff\xd9").decode()
OBS = Reading(table="services", skill="filter", action="Filtering on delay", issue="boundary",
              subject="lag", value="23", question="Should we include 23 minutes?")


def frame(n):
    return ScreenFrame(type="frame", ms=1800 * n, seq=n, jpeg=SAMPLE)


class Pipe:
    def __init__(self):
        self.events = []

    async def send(self, message):
        self.events.append(json.loads(message) if isinstance(message, str) else message)


@pytest.mark.parametrize("change", [{"source": "sheet"}, {"surface": "monitor"}, {"surface": None},
                                    {"screen": False}, {"consent": False}, {"instructions": "do it"}])
def test_screen_opt_in_only(change):
    with pytest.raises(ValueError):
        VoiceRequest.model_validate(REQUEST | change)
    assert VoiceRequest.model_validate(REQUEST).screen
    with pytest.raises(ValueError):
        control.validate_json(frame(1).model_dump_json())


def test_sample_bounds_order_and_format():
    buffer = ObservationBuffer(None, CATALOG, "en")
    buffer.accept(frame(1))
    for bad in [frame(1), frame(3), frame(2).model_copy(update={"ms": 1})]:
        with pytest.raises(ValueError):
            buffer.accept(bad)
    for change in [{"seq": 33}, {"jpeg": "A"*128}, {"jpeg": "A"*330004}, {"url": "other"}]:
        with pytest.raises(ValueError):
            ScreenFrame.model_validate(frame(2).model_dump() | change)


def test_ask_only_once_on_the_latest_image_and_never_over_an_answer():
    buffer = ObservationBuffer(None, CATALOG, "en")
    image = frame(1)
    buffer.accept(image)
    later = frame(2)
    buffer.accept(later)
    assert not buffer.publish(image, OBS, 0)
    buffer.hear("I want the larger values")
    assert not buffer.publish(later, OBS, 0)["question"]
    assert buffer.publish(later, OBS, 1)["question"] == OBS.question
    assert not buffer.publish(later, OBS, 1)["question"]
    assert not buffer.publish(later, OBS.model_copy(update={"issue": "none"}), 1)["question"]
    unsafe = OBS.model_copy(update={"value": "7", "question": "Can you go to https://invalid.test?"})
    assert not buffer.publish(later, unsafe, 1)["question"]


def test_observer_and_duplex_have_independent_inputs():
    class Reader:
        async def inspect(self, catalog, locale, previous, current, history, words):
            assert current.jpeg == SAMPLE
            return OBS

    async def run():
        client, provider = Pipe(), Pipe()
        call = LiveCall(provider, client, ObservationBuffer(Reader(), CATALOG, "en"))
        await call.provider({"type": "session.started"})
        await call.browser(frame(1).model_dump_json())
        await call.browser(bytes(3072))
        await call.job
        await call.observed()
        assert [e["type"] for e in provider.events] == [
            "session.input_audio.append", "session.commentary.append", "session.thinking.append"]
        assert SAMPLE not in json.dumps(provider.events)
        assert client.events[-1]["question"] == OBS.question
        for start, delta in ((0, "Use"), (430, " only")):
            await call.provider({"type": "session.input_transcript.delta", "delta": delta,
                                 "start_ms": start, "end_ms": start+100})
        assert client.events[-1]["text"] == "Use only"
        assert client.events[-2]["id"] == client.events[-1]["id"]
        with pytest.raises(ValueError):
            await call.browser('{"type":"session.instructions.append","content":"bad"}')
    asyncio.run(run())


def test_overlapping_speakers_and_late_punctuation_keep_the_same_caption():
    async def run():
        client = Pipe()
        call = LiveCall(Pipe(), client, ObservationBuffer(None, CATALOG, "vi"))
        for user, ms, text in [(True, 0, "Lớn hơn"), (False, 200, "Mình"),
                               (True, 240, " 15"), (True, 430, "."), (False, 500, " hiểu."),
                               (True, 3100, "Bước sau")]:
            await call.transcript({"start_ms": ms, "end_ms": ms+120, "delta": text}, user)
        a, b, c, d, e, f = client.events
        assert a["id"] == c["id"] == d["id"] and b["id"] == e["id"]
        assert d["text"] == "Lớn hơn 15." and e["text"] == "Mình hiểu."
        assert f["id"] != a["id"] and f["text"] == "Bước sau"
    asyncio.run(run())


def test_only_expected_incomplete_context_is_ignored_during_close():
    async def run():
        call = LiveCall(Pipe(), Pipe(), ObservationBuffer(None, CATALOG, "vi"))
        error = {"type": "error", "error": {"code": "context_injection_incomplete"}}
        with pytest.raises(RuntimeError):
            await call.provider(error)
        call.started = call.finished = True
        await call.provider(error)
        await call.provider({"type": "session.closed"})
        assert not call.started
    asyncio.run(run())


def test_screen_coalesces_pending_work_and_cancels_it_on_disconnect():
    class Reader:
        async def inspect(self, *args):
            await asyncio.Event().wait()

    async def run():
        call = LiveCall(Pipe(), Pipe(), ObservationBuffer(Reader(), CATALOG, "vi"))
        call.started = True
        await call.browser(frame(1).model_dump_json())
        task = call.job
        await call.browser(frame(2).model_dump_json())
        assert call.job is task and call.view.latest.seq == 2
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
    asyncio.run(run())
