from dataclasses import dataclass
from .errors import require


@dataclass(frozen=True)
class AgentSpec:
    role: str
    tools: tuple[str, ...]
    scope: str = "case_run"
    owner: str = "trade_ops"
    creator: str = "maker"
    version: int = 1
    max_steps: int = 3
    max_retries: int = 1
    deadline_s: int = 30
    max_tokens: int = 1200


@dataclass(frozen=True)
class Offer:
    creator: str
    agent: str
    scope: str = "headers:read"

    def decide(self, owner, hours):
        require(owner != self.creator, "SELF_GRANT")
        require(self.scope == "headers:read" and 0 < hours <= 8, "INVALID_SCOPE", 422)


TEAM = {
    "cam": ("Cam", AgentSpec("Intake", ("list_due@1",))),
    "muc": ("Mực", AgentSpec("Verification", ("check@1",))),
    "bong": ("Bông", AgentSpec("Drafting", ("draft@1",))),
    "com": ("Cốm", AgentSpec("Review desk", ("approval.read@1",))),
}
