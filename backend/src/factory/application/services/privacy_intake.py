"""Resolve sensitive, ambiguous spreadsheet columns before handing a goal to Pip.

The browser can choose a meaning, never grant raw read access. Scope each choice
to the recorder user, conversation, exact set of sanitized documents and column.
"""
from collections import OrderedDict
from dataclasses import dataclass
from threading import Lock
from time import monotonic
import json
import re

from factory.domain.privacy import field_kind
from factory.domain.workflow import digest
from .privacy import protect_text, semantic
from .private_table import LocalStatistics, table

_AMBIGUOUS = re.compile(r"\[UNKNOWN_[A-Z]{12}\]")
_MEASURE = re.compile(
    r"(?i)\b(sum|total(?!\s+(?:number of )?(?:rows|records|items)\b)|add up|amount|average|subtract|multiply|divide|mean|median|threshold|sort|largest|"
    r"smallest|compare|value above|greater than|less than|tổng(?!\s+(?:số )?(?:dòng|bản ghi)\b)|cộng|trừ|nhân|chia|trung bình|"
    r"cao nhất|thấp nhất|lớn hơn|nhỏ hơn|ngưỡng|chênh lệch|sắp xếp)\b|[<>≤≥]|求和|金[额額]|平均|相减|差额|加總|總額"
)
_CONTACT = re.compile(r"(?i)\b(call|phone|sms|contact|gọi|nhắn tin|số điện thoại|liên hệ)\b|聯繫|電話|撥打")
_TYPES = ("amount", "phone", "identifier")
_OPTIONS = {
    "vi": ["Số tiền", "Số điện thoại", "Mã định danh"],
    "en": ["Amount", "Phone number", "Identifier"],
}


def _projection(ref, fields, decisions):
    """Hide short companion cells too, without changing the evidence used for a local calculation."""
    data = table(ref.text)
    changed = False
    for key in fields:
        meaning = decisions.get(key)
        if meaning == "amount":
            continue
        hint = "phone" if meaning == "phone" else "national id"
        protected = [protect_text(v, field=hint) if v else v for v in data[key]]
        changed |= data[key] != protected
        data[key] = protected
    if not changed:
        return ref
    records = [dict(zip(data, row)) for row in zip(*data.values())]
    text = json.dumps(records, ensure_ascii=False, separators=(",", ":"))
    if len(text) > 60_000:
        return ref.model_copy(update={"text": "[masked]", "clipped": True})
    return ref.model_copy(update={"text": text})


@dataclass(frozen=True)
class Pending:
    column: tuple
    goal: str
    question: str
    turn: str


class ColumnReview:
    def __init__(self):
        self.lock = Lock()
        self.states = OrderedDict()
        self.statistics = LocalStatistics()

    def check(self, session, chat):
        if not (chat.view.discovery and chat.references and chat.thread):
            return chat, None
        refs = [(r.name, r.text, r.clipped) for r in chat.references]
        key = session, chat.thread, digest(refs)
        tables = [table(ref.text) if _AMBIGUOUS.search(ref.text) else {} for ref in chat.references]
        columns = dict.fromkeys((i, name) for i, data in enumerate(tables)
                                for name, values in data.items()
                                if 0 < len(name) <= 80 and not field_kind(name)
                                and any(_AMBIGUOUS.search(v) for v in values))
        if not columns:
            return chat, None
        choices = _OPTIONS[chat.locale]
        with self.lock:
            now = monotonic()
            until, known, pending = self.states.get(key, (0, {}, None))
            if until <= now:
                known, pending = {}, None
            goal = chat.message
            if (pending and chat.history and chat.history[-1].assistant == pending.question
                    and chat.history[-1].user == pending.turn
                    and chat.message.strip() in choices):
                known[pending.column] = _TYPES[choices.index(chat.message.strip())]
                goal = pending.goal
            pending = None
            # Equality, grouping and row counts work directly on opaque identifiers.
            candidates = []
            if _MEASURE.search(goal) or _CONTACT.search(goal):
                match = [pair for pair in columns if re.search(
                    r"(?<!\w)" + re.escape(pair[1]) + r"(?!\w)", goal, re.I)]
                # A different, typed column may be all the user actually needs.
                named = any(field_kind(k) and re.search(r"(?<!\w)" + re.escape(k) + r"(?!\w)", goal, re.I)
                            for ref in chat.references for k in table(ref.text))
                candidates = match or ([] if named else list(columns))
                for pair in candidates:
                    if pair in known:
                        continue
                    i, name = pair
                    label = f"“{name}”" if len(refs) == 1 else f"“{name}” ({i + 1})"
                    question = (f"Mình đang tạm che các số dài trong cột {label}. Cột này chứa gì để mình "
                                "xử lý đúng cho cả cột?" if chat.locale == "vi" else
                                f"I’ve hidden the long numbers in column {label}. What does this column "
                                "contain? I’ll use that meaning for the entire column.")
                    pending = Pending(pair, goal, question, chat.message)
                    break
            self.states[key] = (now + 1800, known, pending)
            self.states.move_to_end(key)
            while len(self.states) > 128:
                self.states.popitem(last=False)
            if pending:
                return chat, {"reply": pending.question, "tools": [], "memory": None, "proposal": None,
                              "discovery": {"stage": "clarify", "brief": "", "choices": choices}}
            references = [_projection(ref, [name for j, name in columns if i == j],
                                      {name: meaning for (j, name), meaning in known.items() if j == i})
                          for i, ref in enumerate(chat.references)]
            updated = chat.model_copy(update={"references": references})
            if known:
                # Feed semantics only. Resolving a column is never permission to send its contents.
                labels = [f"{index + 1}.{name} = {choices[_TYPES.index(meaning)]}"
                          for (index, name), meaning in known.items()]
                prefix = "Kiểu cột đã xác nhận" if chat.locale == "vi" else "Confirmed column types"
                message = goal + "\n" + prefix + " · " + ", ".join(labels)
                updated.message = message
                if _MEASURE.search(goal):
                    updated._statistics = self.statistics.verified(session, chat, known, candidates, goal)
            return updated, None


def protected_chat(chat):
    """Keep raw multimessage history out of graph state, including previews and audit inputs."""
    history = [turn.model_copy(update={
        "user": protect_text(turn.user), "assistant": protect_text(turn.assistant),
        "discovery": (turn.discovery.model_copy(update={"brief": protect_text(turn.discovery.brief),
                       "choices": [protect_text(c) for c in turn.discovery.choices]}) if turn.discovery else None)
    }) for turn in chat.history]
    refs = [ref.model_copy(update={"name": semantic(ref.name), "text": semantic(ref.text)})
            for ref in chat.references]
    return chat.model_copy(update={"references": refs, "history": history, "message": semantic(chat.message),
                                   "memory_summary": protect_text(chat.memory_summary),
                                   "preferences": [protect_text(note) for note in chat.preferences]})
