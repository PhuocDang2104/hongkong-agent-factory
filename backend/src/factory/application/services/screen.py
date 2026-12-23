"""In-memory evidence for a single live demonstration. Nothing here can advance a workflow."""
import asyncio
import re
from time import monotonic

from factory.application.ports.screen import Reading, ScreenFrame, ScreenReader
from factory.domain.sheets import ensure
from factory.sovereign.knowledge_store import mask


def safe_phrase(value):
    text = " ".join(value.split())
    if mask(text) != text or re.search(r"https?://|www\.|@|[<>{}\x00-\x08]|sk-[\w-]{12,}", text, re.I):
        return ""
    return text


class FrameWindow:
    def __init__(self):
        self.latest: ScreenFrame | None = None
        self.last_frame = -100.0

    def accept(self, frame: ScreenFrame):
        now = monotonic()
        index = self.latest.seq if self.latest else 0
        ensure(frame.seq == index + 1 and (not self.latest or frame.ms > self.latest.ms), "STALE_FRAME")
        # Even if a background tab coalesces timers, total billed work remains capped.
        ensure(frame.seq <= 3 + max(0, now - self.last_frame) / 1.2, "SCREEN_RATE")
        if not index:
            self.last_frame = now
        self.latest = frame


class ObservationBuffer(FrameWindow):
    """At most two stored images plus one in flight. Never queue a backlog of obsolete screens."""

    def __init__(self, reader: ScreenReader, catalog: dict, locale: str):
        super().__init__()
        self.reader, self.catalog, self.locale = reader, catalog, locale
        self.previous: ScreenFrame | None = None
        self.actions: list[str] = []
        self.asked = set()
        self.last_request = -100.0
        self.words = ""
        self.revision = 0

    def hear(self, delta: str):
        self.words = (self.words + delta)[-420:]
        self.revision += 1

    async def inspect(self):
        await asyncio.sleep(max(0, self.last_request + 2.5 - monotonic()))
        current = self.latest
        self.last_request = monotonic()
        revision = self.revision
        try:
            async with asyncio.timeout(15):
                result = await self.reader.inspect(self.catalog, self.locale, self.previous, current,
                                                   list(self.actions), self.words)
        except Exception as exc:
            print("Screen analysis unavailable", type(exc).__name__, flush=True)
            return current, None, revision
        self.previous = current
        return current, result, revision

    def publish(self, current: ScreenFrame, result: Reading, revision: int):
        if current is not self.latest:
            return None
        action = safe_phrase(result.action)
        question = safe_phrase(result.question)
        table = result.table if result.table in self.catalog["tables"] else ""
        skill = result.skill if result.skill in self.catalog["skills"] else ""
        key = (table, skill, result.issue, result.subject.casefold(), result.value.casefold())
        if (revision != self.revision or not action or result.issue == "none" or key in self.asked
                or len(self.asked) >= 6 or not question.endswith("?") or question.count("?") != 1):
            question = ""
        if question:
            self.asked.add(key)
        if action and self.actions[-1:] != [action]:
            self.actions = [*self.actions[-3:], action]
        return {"type": "observation", "seq": current.seq, "ms": current.ms, "table": table,
                "skill": skill, "text": action, "question": question}
