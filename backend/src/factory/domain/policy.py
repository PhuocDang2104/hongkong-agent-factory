from dataclasses import dataclass
from datetime import datetime
from .errors import require


@dataclass(frozen=True)
class Grant:
    principal: str
    action: str
    resource: str
    purpose: str
    expires_at: datetime
    revoked_at: datetime | None = None

    def allows(self, actor, action, now, resource="team"):
        return (
            self.principal == actor
            and self.action == action
            and self.resource == resource
            and self.purpose == "sandbox"
            and not self.revoked_at
            and self.expires_at > now
        )


@dataclass(frozen=True)
class Policy:
    actor: str
    role: str
    grants: tuple[Grant, ...]
    version = "trade-2"

    def evaluate(self, action, now, resource="team"):
        roles = {
            "decide": {"checker"},
            "build": {"maker"},
            "grant": {"data_owner"},
            "read": {"maker", "checker", "data_owner", "importer"},
            "import": {"importer"},
        }
        require(
            self.role in roles.get(action, set())
            and any(g.allows(self.actor, action, now, resource) for g in self.grants),
            "ACCESS_REVOKED",
        )
