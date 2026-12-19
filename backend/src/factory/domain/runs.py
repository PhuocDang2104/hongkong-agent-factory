from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

HKT = ZoneInfo("Asia/Hong_Kong")


@dataclass(frozen=True)
class Run:
    deployment_id: str
    start: datetime

    @property
    def business_date(self):
        return self.start.astimezone(HKT).date()


@dataclass(frozen=True)
class CaseRun:
    state: str
    steps: tuple[str, ...]
    missing: list[str]

    @property
    def desk(self):
        return {"WAITING_APPROVAL": "desk.com", "SKIPPED": "desk.cam"}.get(self.state, "desk.muc")
