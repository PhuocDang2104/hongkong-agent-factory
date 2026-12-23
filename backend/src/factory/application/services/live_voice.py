"""One-shot grants for the test recorder. Single event loop, one ASGI worker."""
import asyncio
from secrets import token_urlsafe
from time import monotonic
from uuid import UUID

from factory.application.ports.live_voice import Channel, Conversation, VoiceRequest
from factory.application.services.teaching import Busy, Learning


class VoiceSessions:
    def __init__(self, learning: Learning, provider: Conversation):
        self.learning = learning
        self.provider = provider
        self.grants: dict[str, tuple[float, UUID, VoiceRequest]] = {}

    def issue(self, session: UUID, request: VoiceRequest) -> str:
        now = monotonic()
        self.grants = {t: g for t, g in self.grants.items() if g[0] > now and g[1] != session}
        if len(self.grants) >= 64:
            raise Busy
        ticket = token_urlsafe(32)
        self.grants[ticket] = (now + 30, session, request)
        return ticket

    async def start(self, ticket: str, client: Channel):
        grant = self.grants.pop(ticket, None)
        if not grant or grant[0] <= monotonic():
            raise ValueError("INVALID_TICKET")
        _, session, request = grant
        with self.learning.budget(session):
            async with asyncio.timeout(125):
                catalog = await asyncio.to_thread(self.learning.catalog)
                await self.provider.run(request, catalog, client)
