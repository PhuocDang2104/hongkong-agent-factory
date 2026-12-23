"""One-shot grants for the test recorder. Single event loop, one ASGI worker."""
import asyncio
from secrets import token_urlsafe
from time import monotonic
from uuid import UUID

from factory.application.ports.live_voice import Channel, Conversation, VoiceRequest
from factory.application.services.teaching import Busy, Learning


class VoiceSessions:
    def __init__(self, learning: Learning, provider: Conversation, screen: Conversation | None = None,
                 direct: Conversation | None = None, hybrid: Conversation | None = None):
        self.learning = learning
        self.provider = provider
        self.screen = screen
        self.direct = direct
        self.hybrid = hybrid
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
                if request.transport == "webrtc":
                    if self.direct is None:
                        raise ValueError("DIRECT_UNAVAILABLE")
                    # Negotiation never needs to read rows or wait for a graph request.
                    await self.direct.run(request, {}, client)
                    return
                catalog = await asyncio.to_thread(self.learning.catalog)
                provider = self.screen if request.screen else self.provider
                if request.transport == "hybrid":
                    provider = self.hybrid
                if provider is None:
                    raise ValueError("SCREEN_UNAVAILABLE")
                await provider.run(request, catalog, client)
