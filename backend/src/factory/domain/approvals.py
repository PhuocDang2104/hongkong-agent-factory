from dataclasses import dataclass
from datetime import datetime
from .errors import require


@dataclass(frozen=True)
class Approval:
    creator: str
    case_version: int
    draft_hash: str
    status: str
    expires_at: datetime

    def decide(self, actor, current, now, decision, digest, reason=None):
        require(actor != self.creator, "SELF_APPROVAL")
        require(self.case_version == current.version and self.status != "STALE", "STALE_CASE", 409)
        require(self.status == "OPEN", "ALREADY_DECIDED", 409)
        require(self.expires_at > now, "EXPIRED", 409)
        require(self.draft_hash == digest, "STALE_DRAFT", 409)
        require(current.contact and current.missing(), "CONTACT_BLOCKED", 409)
        require(
            decision in {"approve", "return"} and (decision != "return" or (reason or "").strip()),
            "REASON_REQUIRED",
            422,
        )
        return "APPROVED" if decision == "approve" else "RETURNED"
