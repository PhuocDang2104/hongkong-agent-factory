import asyncio
import json
from contextlib import nullcontext
from uuid import uuid4

import pytest

from factory.adapters.models import live_webrtc as rtc
from factory.application.ports.live_voice import VoiceRequest
from factory.application.services.live_voice import VoiceSessions

REQUEST = {"locale": "vi", "source": "tab", "consent": True, "screen": True,
           "surface": "window", "transport": "webrtc"}
SDP = ("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=sendrecv\r\na=rtpmap:111 opus/48000/2\r\n"
       "m=video 9 UDP/TLS/RTP/SAVPF 100\r\na=sendonly\r\na=rtpmap:100 H264/90000\r\n"
       "m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=sctp-port:5000\r\n")


class Peer:
    def __init__(self, terminal):
        self.inputs = [json.dumps({"type": "offer", "sdp": SDP}), terminal]
        self.output = []

    async def read(self):
        return self.inputs.pop(0)

    async def send(self, data):
        self.output.append(data)


@pytest.mark.parametrize("values", [{"screen": False, "surface": None}, {"source": "sheet"},
                                    {"surface": "monitor"}, {"consent": False}, {"model": "other"}])
def test_webrtc_needs_its_own_screen_grant(values):
    with pytest.raises(ValueError):
        VoiceRequest.model_validate(REQUEST | values)


def test_offer_requires_one_h264_sender_and_data_channel():
    assert rtc.Offer(type="offer", sdp=SDP).sdp.startswith("v=0")
    for invalid in (SDP.replace("sendonly", "sendrecv"), SDP.replace("H264", "VP8"),
                    SDP.replace("webrtc-datachannel", "extra"), SDP + "m=video 9\r\n", "x" * 32769):
        with pytest.raises(ValueError):
            rtc.Offer(type="offer", sdp=invalid)
    config = rtc.configuration("vi")
    assert config["model"] == "gpt-live-1.2" and config["store"] is False
    assert "format" not in config["audio"] and config["delegation"] == {"type": "client"}


@pytest.mark.parametrize("terminal", [None, '{"type":"finish"}', b"sound"])
def test_signaling_cannot_carry_media_and_abandoned_peers_are_closed(monkeypatch, terminal):
    releases = []

    async def exchange(locale, offer, hybrid=False):
        return "opaque", "answer"

    async def release(key):
        releases.append(key)

    monkeypatch.setattr(rtc, "exchange", exchange)
    monkeypatch.setattr(rtc, "release", release)
    peer = Peer(terminal)
    call = rtc.DirectSession().run(VoiceRequest(**REQUEST), {}, peer)
    if isinstance(terminal, bytes):
        with pytest.raises(ValueError):
            asyncio.run(call)
    else:
        asyncio.run(call)
    assert peer.output == [{"type": "answer", "sdp": "answer"}]
    assert releases == ([] if isinstance(terminal, str) else ["opaque"])


def test_direct_uses_one_grant_and_never_invokes_an_observer_or_graph():
    calls = []

    class Budget:
        def budget(self, session):
            return nullcontext()

    class Direct:
        async def run(self, request, catalog, client):
            assert not catalog
            calls.append(request.transport)

    sessions = VoiceSessions(Budget(), None, direct=Direct())
    ticket = sessions.issue(uuid4(), VoiceRequest(**REQUEST))
    asyncio.run(sessions.start(ticket, Peer(None)))
    with pytest.raises(ValueError, match="INVALID_TICKET"):
        asyncio.run(sessions.start(ticket, Peer(None)))
    assert calls == ["webrtc"]
