"""The same Studio tracker, with isolated, expiring workspaces for anonymous demonstrations."""
from dataclasses import dataclass, field
from datetime import datetime, timezone
from hashlib import sha256
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from factory.application.ports.studio import Conflict as Stale, SupplierConfig, TrackerCommand
from factory.application.services import supplier
from factory.domain.supplier import ARIBA, ASSESSMENTS, THREADS, reconcile
from factory.sovereign.recorder import Conflict

Locale = Literal["vi", "en"]
# Translations of the same synthetic facts, never inputs to the risk decision.
VI = {
    "26001": ("Bảo trì lưu trữ", "Risk vẫn đang chờ bổ sung bằng chứng bảo mật."),
    "26002": ("Thiết bị mạng", "Đã nhận điều khoản cuối. Mua sắm đang xác nhận lịch trình ký."),
    "26003": ("Thi công chi nhánh", "Nhà cung cấp đã đề nghị gia hạn đăng ký, đang chờ xác nhận."),
    "26004": ("Hỗ trợ cổng thanh toán", "Pháp chế đề nghị sửa điều khoản trách nhiệm. Hợp đồng vẫn là bản nháp."),
    "26005": ("Khay tiền ATM", "Đánh giá đã hết hạn. Đã yêu cầu gia hạn."),
    "26006": ("Văn phòng phẩm", "Mua sắm chưa nhận được mã hồ sơ thẩm định."),
    "26007": ("Sao lưu đám mây", "Risk yêu cầu bằng chứng khắc phục và tạm dừng tiếp nhận."),
    "26008": ("Làm mát trung tâm dữ liệu", "Đang kiểm tra hồ sơ. Dự kiến cập nhật vào thứ Sáu."),
    "26009": ("Mở rộng lưu trữ", "Mua sắm đề nghị xác nhận lịch kiểm tra cuối."),
    "26010": ("Hỗ trợ CNTT", "Đã nhận điều khoản cuối. Đang chờ người phụ trách xem xét trình ký."),
}


def records(rows, cfg):
    result = []
    for row in rows:
        key = row["id"].removeprefix("AR-")
        vendor, topic, stage, _ = ARIBA[key]
        title, thread = VI[key] if cfg.language == "vi" else (topic, THREADS.get(key, ""))
        history = sorted((v, status) for ref, v, status in ASSESSMENTS if ref == key)
        result.append(row | {"title": title, "stage": stage, "vendorId": "VN-" + vendor,
                             "riskHistory": [{"version": v, "status": status} for v, status in history],
                             "thread": thread, "ownerName": row["owner"].split(" · ")[0],
                             "eligible": not row["ready"] and row["days"] >= cfg.reminderDays})
    return result


def teams_sources(rows):
    for row in rows:
        for source in row["sources"]:
            if source["system"] == "Email":
                source.update(system="Teams inbox", id="TM-" + row["id"][3:])
            source["url"] = "#" + source["id"]
    return rows


class DemoAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    room: UUID
    mutation: UUID
    revision: int = Field(strict=True, ge=0)
    runId: str = Field(default="", max_length=36)
    language: Locale
    action: Literal["preview", "run", "review", "approve", "reject", "send"]
    id: str | None = None
    body: str | None = None


@dataclass
class Room:
    state: dict = field(default_factory=supplier.idle)
    history: list = field(default_factory=list)
    last: tuple[UUID, bytes] | None = None

    def view(self):
        cfg = SupplierConfig.model_validate(self.state["config"])
        return {"tracker": self.state, "records": records(self.state["rows"], cfg), "activity": self.history[:]}


class SupplierDemo:
    def __init__(self, learning):
        self.learning = learning

    @staticmethod
    def sources(language):
        cfg = SupplierConfig(language=language)
        return records(teams_sources(reconcile(cfg, {})), cfg)

    def apply(self, session, request: DemoAction):
        opening = request.action == "preview"
        cmd = TrackerCommand.model_validate(
            request.model_dump(exclude={"room", "language", "runId"})
            | {"config": SupplierConfig(language=request.language) if opening else None})
        fingerprint = sha256(request.model_dump_json().encode()).digest()
        with self.learning.lock:
            rooms = self.learning.current(session).supplier_rooms
            room = rooms.get(request.room)
            if room and room.last and room.last[0] == request.mutation:
                if room.last[1] != fingerprint:
                    raise Conflict
                return room.view()
            if opening != (room is None):
                raise Conflict
            room = room or Room()
            if room.state["runId"] != request.runId or (
                    not opening and room.state["config"]["language"] != request.language):
                raise Conflict
            try:
                state, receipt = supplier.advance(room.state, cmd, datetime.now(timezone.utc))
            except Stale:
                raise Conflict from None
            if opening:
                teams_sources(state["rows"])
            room.state = state
            room.last = request.mutation, fingerprint
            room.history.append(receipt)
            rooms[request.room] = room
            rooms.move_to_end(request.room)
            while len(rooms) > 6:
                rooms.popitem(last=False)
            return room.view()
