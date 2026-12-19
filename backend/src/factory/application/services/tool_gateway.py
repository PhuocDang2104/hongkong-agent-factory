from factory.domain.errors import require
from ..ports.tools import ToolPort


class ToolGateway:
    def __init__(self, registry: ToolPort, clock):
        self.registry, self.clock = registry, clock

    def normalize(self, grant, actor, resource, fields):
        require(grant.allows(actor, "headers:read", self.clock.now(), resource), "ACCESS_REVOKED")
        require(
            len(fields) <= 12 and all(isinstance(f, str) and len(f) <= 64 for f in fields),
            "INVALID_FIELDS",
            422,
        )
        out = self.registry.invoke("normalize_headers@1", fields)
        require(set(out) == {"invoice_id", "amount"}, "MANUAL_REVIEW", 422)
        return out
