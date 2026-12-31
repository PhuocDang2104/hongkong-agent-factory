"""Synthetic screen and audio boundaries. No external network."""
import asyncio
import base64
import json

import pytest

from factory.adapters.models.qwen_live import OmniCall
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
        stream, client = Pipe(), Pipe()
        call = OmniCall(stream, client, VoiceRequest(**REQUEST), CATALOG, Reader())
        await call.provider({"type": "session.updated"})
        await call.browser(bytes(4800))
        assert len(base64.b64decode(stream.events[-1]["audio"])) == 3200
        await call.browser(frame(1).model_dump_json())
        await call.browser(frame(2).model_dump_json())
        await call.job
        await call.observed()
        assert client.events[-1]["seq"] == 2
        assert SAMPLE not in str(stream.events)
        assert not any("image" in e["type"] for e in stream.events)
        assert client.events[-1]["question"] == OBS.question
        with pytest.raises(ValueError):
            await call.browser(frame(1).model_dump_json())
    asyncio.run(run())
