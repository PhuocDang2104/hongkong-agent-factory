"""GPT-Live synthetic smoke probe. Drive its timeline with timed silence, never a personal mic."""
import asyncio
import base64
import json
import time

from websockets.asyncio.client import connect

from factory.adapters.models.speech import authorization


async def check():
    cfg = {"model": "gpt-live-1.2", "store": False, "delegation": {"type": "client"},
           "audio": {"format": {"type": "audio/pcm", "rate": 24000}, "output": {"voice": "marin"}},
           "instructions": "Bạn là PA. Nói tiếng Việt. Chờ câu hỏi từ ứng dụng rồi hỏi người dùng ngay. "
                           "Đừng chào hay chủ động mở lời trước khi có câu hỏi. Chỉ hỏi một câu."}
    async with connect("wss://api.openai.com/v1/live/sessions", proxy=None,
                       additional_headers=authorization(), open_timeout=8, close_timeout=2) as ws:
        async def send(kind, **body):
            await ws.send(json.dumps({"type": kind, **body}))

        async def pump():
            for i in range(220):
                if i == 28:
                    await send("session.commentary.append", event_id="visual_question", delegation_id=None,
                               content="Hỏi ngay: Khi giá trị bằng ngưỡng 23 phút, bạn có giữ dòng đó không?")
                await send("session.input_audio.append", audio=base64.b64encode(bytes(3072)).decode())
                await asyncio.sleep(.064)
            await send("session.close", event_id="end")

        await send("session.start", event_id="begin", session=cfg)
        text = ""
        size = 0
        start = time.monotonic()
        async for message in ws:
            e = json.loads(message)
            kind = e["type"]
            if kind == "error":
                print("error", e["error"].get("code"), e["error"].get("param"))
                raise RuntimeError("event rejected")
            if kind == "session.started":
                print("model", e["session"].get("model"))
                task = asyncio.create_task(pump())
            elif kind == "session.output_audio.delta":
                size += len(base64.b64decode(e["delta"]))
            elif kind == "session.output_transcript.delta":
                if not text:
                    print("first caption", round(time.monotonic()-start, 2), "s", list(e))
                text += e["delta"]
            elif kind == "session.closed":
                print("closed", size, text)
                await task
                assert size > 9600 and text.strip() and ("23" in text or "hai mươi ba" in text)
                return
            else:
                print(kind, list(e), flush=True)
        raise RuntimeError("no terminal event")


asyncio.run(asyncio.wait_for(check(), 33))
