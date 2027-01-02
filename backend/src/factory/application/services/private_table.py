"""Keep non-identifying summaries for complete numeric columns. Never cache source rows."""
from collections import OrderedDict
import csv
from decimal import Decimal, InvalidOperation
import io
import json
import re
from threading import Lock
from time import monotonic

from factory.domain.workflow import digest
from factory.domain.privacy import field_kind

ROW = re.compile(r"^\[\d+\]\s*")
CELL = re.compile(r"^([A-Z]{1,3})(\d+):\s*")
ALIAS = re.compile(r"\[UNKNOWN_[A-Z]{12}\]")
_SUM = re.compile(r"(?i)\b(sum|total|add up|tổng|cộng)\b|求和|加總|總額|总额")
_MEAN = re.compile(r"(?i)\b(average|mean|trung bình)\b|平均")
_FILLER = re.compile(
    r"(?i)\b(?:what|is|of|the|and|please|can|you|tell|me|give|find|calculate|compute|show|in|"
    r"file|this|column|whole|entire|all|rows|values|tính|cho|mình|tôi|giúp|của|cột|là|bao|nhiêu|"
    r"và|trong|bảng|này|toàn|bộ|các|dòng)\b|請|求|的|是多少|全部|整列")


def whole_column(goal, name):
    """Only release precomputed evidence for an unqualified aggregate on this column."""
    goal = re.sub(r"\b(?:do not|don't|không) (?:create|build|tạo) (?:an? )?agent\b", "", goal, flags=re.I)
    goal, count = re.subn(r"(?<!\w)" + re.escape(name) + r"(?!\w)", " ", goal, flags=re.I)
    if not count or not (_SUM.search(goal) or _MEAN.search(goal)):
        return False
    residual = _FILLER.sub("", _MEAN.sub(" ", _SUM.sub(" ", goal)))
    return not residual.strip(" \r\n\t?.!,“”'\"‘’")


def summary_answer(request):
    """Answer a whole-column query from verified arithmetic when the planner chooses dialogue."""
    if not request._statistics:
        return ""
    goal = request.message
    vi = request.locale == "vi"
    metrics = []
    if _SUM.search(goal):
        metrics.append(("sum", "tổng" if vi else "sum"))
    if _MEAN.search(goal):
        metrics.append(("mean", "trung bình" if vi else "average"))
    if not metrics:
        return ""
    replies = []
    for item in request._statistics:
        n = item["numeric_rows"]
        totals = ", ".join(f"{label} **{item[k]}**" for k, label in metrics)
        column = item["column"]
        label = f"Cột “{column}” có {n} giá trị" if vi else f"“{column}” has {n} numeric values"
        sentence = f"{label}. {totals[0].upper()}{totals[1:]}."
        if missing := item["blank_rows"]:
            sentence += f" Đã bỏ qua {missing} ô trống." if vi else f" Excluded {missing} blank cells."
        replies.append(sentence)
    return "\n".join(replies)


def table(text):
    """Read the same local CSV/XLSX excerpts as the intake, refusing ambiguous layouts."""
    try:
        obj = json.loads(text)
    except (ValueError, RecursionError):
        obj = None
    if isinstance(obj, dict):
        obj = [obj]
    if isinstance(obj, list) and obj and all(isinstance(item, dict) for item in obj):
        keys = list(obj[0])
        if any(set(row) != set(keys) for row in obj):
            return {}
        return {k: [str(row[k]) for row in obj] for k in keys}
    lines = [ROW.sub("", x) for x in text.splitlines() if x.strip() and not x.startswith("[Sheet ")]
    if len(lines) < 2 or text.count("[Sheet ") > 1:
        return {}
    separator = next((c for c in ("|", "\t", ";", ",") if c in lines[0]), None)
    try:
        if separator:
            rows = list(csv.reader(io.StringIO("\n".join(lines)), delimiter=separator, strict=True))
        else:
            rows = [[line] for line in lines]
    except csv.Error:
        return {}
    if not rows or any(len(row) != len(rows[0]) for row in rows):
        return {}
    addressed = any(CELL.match(s.strip()) for s in rows[0])
    if addressed:
        letters = None
        previous = 0
        for row in rows:
            markers = [CELL.match(s.strip()) for s in row]
            if any(m is None for m in markers):
                return {}
            current = [m[1] for m in markers]
            numbers = {int(m[2]) for m in markers}
            if (len(numbers) != 1 or min(numbers) <= previous or len(set(current)) != len(current)
                    or (letters is not None and letters != current)):
                return {}
            letters, previous = current, min(numbers)
    names = [CELL.sub("", key.strip()) if addressed else key.strip() for key in rows[0]]
    if len(set(names)) != len(names) or len(names) > 256:
        return {}
    return {key: [CELL.sub("", row[i].strip()) if addressed else row[i].strip() for row in rows[1:]]
            for i, key in enumerate(names)}


def _metrics(values):
    # No partial sum, no coercion of a missing cell to zero and no inferred locale.
    entries = [v for v in values if v]
    if len(entries) < 2 or not all(re.fullmatch(r"-?\d{1,16}(?:\.\d{1,6})?", v) for v in entries):
        return None
    try:
        numbers = [Decimal(v) for v in entries]
    except InvalidOperation:
        return None
    if len(set(numbers)) < 2:
        return None
    total = sum(numbers)
    return {"numeric_rows": len(numbers), "blank_rows": len(values) - len(numbers),
            "sum": format(total, ",f"), "mean": format(total / len(numbers), ",.6f").rstrip("0").rstrip(".")}


class LocalStatistics:
    """Pin facts to one conversation and file. A user's type decision controls visibility."""
    def __init__(self):
        self.lock = Lock()
        self.cache = OrderedDict()

    def inspect(self, session, thread, original, protected):
        if not thread or not ALIAS.search(protected):
            return
        raw = table(original)
        safe = table(protected)
        if list(raw) != list(safe):
            return
        stats = {}
        for name, cells in safe.items():
            if (field_kind(name) or not any(ALIAS.fullmatch(v) for v in cells)
                    or len(cells) != len(raw[name]) or not all(ALIAS.fullmatch(v) or v == x
                                                               for v, x in zip(cells, raw[name]))):
                continue
            if summary := _metrics(raw[name]):
                stats[name] = summary
        if stats:
            with self.lock:
                self.cache[session, thread, digest(protected)] = monotonic() + 1800, stats
                while len(self.cache) > 128:
                    self.cache.popitem(last=False)

    def verified(self, session, chat, decisions, selected, goal):
        evidence = []
        with self.lock:
            for (index, key), meaning in decisions.items():
                if (meaning != "amount" or (index, key) not in selected
                        or len(selected) != 1 or not whole_column(goal, key)):
                    continue
                ref = chat.references[index]
                entry = self.cache.get((session, chat.thread, digest(ref.text)))
                if ref.clipped or not entry or entry[0] <= monotonic() or key not in entry[1]:
                    continue
                evidence.append({"file_number": index + 1, "column": key, **entry[1][key]})
        return evidence
