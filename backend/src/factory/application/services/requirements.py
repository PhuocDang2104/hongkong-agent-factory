"""Server-side review of Studio briefs, scoped to one conversation and browser."""
import json
import re
from collections import OrderedDict
from dataclasses import dataclass
from threading import Lock
from time import monotonic
from uuid import uuid4

from factory.application.ports.conversation import RequirementAssessor
from factory.domain.requirements import Evaluation, evaluate
from factory.domain.sheets import ensure
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .feasibility import check_feasibility, policy
from .teaching import training_message
from .workflow_assistant import mask


@dataclass(frozen=True)
class Review:
    expires: float
    thread: tuple
    identity: str
    facts: dict
    references: str
    offers: dict[str, tuple[str, dict | None]]
    checked_plan: dict | None


def reference_key(data):
    return digest([data.get("references", []), data["language"], data["capabilities"]["feasibility"]])


class Assessments:
    def __init__(self, model: RequirementAssessor, extensions=None):
        self.model = model
        self.extensions = extensions
        self.lock = Lock()
        self.records = OrderedDict()

    def _prune(self):
        while self.records and (next(iter(self.records.values())).expires <= monotonic() or len(self.records) > 256):
            self.records.popitem(last=False)

    def previous(self, session, thread, data, catalog, browser):
        data["capabilities"]["feasibility"] = policy(data["capabilities"], self.extensions, browser)
        if self.extensions:
            data["capabilities"]["approved"] = [
                {k: item[k] for k in ("name", "purpose", "source")} for item in self.extensions.available(session, catalog)
            ]
        if not thread:
            return
        with self.lock:
            self._prune()
            for record in reversed(self.records.values()):
                if record.thread == (session, thread) and record.references == reference_key(data):
                    data["prior_assessment"] = record.facts
                    selected = record.offers.get(data["latest_user_message"])
                    last = data["conversation"][-1] if data["conversation"] else {}
                    if selected is not None and data["latest_user_message"] in last.get("discovery", {}).get("choices", []):
                        data["selected_scope"] = selected[0]
                        return selected[1]
                    break

    def check(self, session, body, data, proposed, result, learning, catalog, *, allow_retry=True,
              check_alternative=None, selected_plan=None):
        if selected_plan:
            proposed = dict(stage="ready", brief=data["selected_scope"], choices=[])
        report = learning.provider(lambda: Evaluation.model_validate(self.model.assess(data, proposed)))
        vi = body.locale == "vi"
        evidence = {
            "user": [x["user"] for x in data["conversation"]] + [data["latest_user_message"]],
            "file": [f["text"] for f in data.get("references", [])],
            "app": [json.dumps(data.get(k), ensure_ascii=False) for k in
                    ("workspace", "graph", "capabilities", "observed")],
        }
        discovery, question, facts = evaluate(report, evidence, proposed, vi)
        # A paraphrased quotation can look like a gap. Repair only citations, once,
        # without letting a second call override a genuine open question or change the brief.
        missing_quotes = [key for key in facts["blockers"]
                          if facts["decisions"][key]["status"] == "assumed"
                          and getattr(report.decisions, key).status in ("user", "file", "app")]
        if (allow_retry and report.creating and report.brief and not report.question
                and missing_quotes and len(missing_quotes) == len(facts["blockers"])):
            retry = {name: getattr(report.decisions, name).model_dump() for name in missing_quotes}
            fixed = learning.provider(lambda: Evaluation.model_validate(
                self.model.assess(data | {"unmatched_citations": retry}, proposed)))
            for name in missing_quotes:
                previous = getattr(report.decisions, name)
                correction = getattr(fixed.decisions, name)
                if fixed.creating and previous.status == correction.status:
                    previous.quote = correction.quote
            discovery, question, facts = evaluate(report, evidence, proposed, vi)
        offers = {}
        identity = ""
        if report.creating:
            discovery, question, offers = check_feasibility(
                report, discovery, question, facts, data, catalog, vi, check_alternative)
            for field in facts["decisions"].values():
                field["detail"] = training_message(field["detail"], catalog)
            for value in (discovery["brief"], *discovery["choices"]):
                ensure("[masked]" not in training_message(value, catalog)
                       and not re.search(r"https?://|\btoken\s*[:=]", value, re.I), "PRIVATE_BRIEF")
            if discovery["stage"] == "ready":
                discovery["brief"] = mask(discovery["brief"])
                identity = digest([discovery["brief"], body.locale, body.input_reports])
                if proposed["stage"] != "ready":
                    result["reply"] = ("Mình đã tổng hợp yêu cầu từ các thông tin bạn cung cấp."
                                       if vi else "I put the agreed requirements together for review.")
            else:
                result["reply"] = training_message(question, catalog)
        else:
            result["reply"] = training_message(report.question, catalog) or (
                "Bạn muốn làm gì tiếp theo?" if vi else "What would you like to do next?")
        result["discovery"] = discovery if report.creating else None
        token = str(uuid4())
        with self.lock:
            for key, prior in list(self.records.items()):
                if prior.thread == (session, body.thread):
                    del self.records[key]
            if report.creating:
                self.records[token] = Review(monotonic() + 1800, (session, body.thread), identity,
                                             facts, reference_key(data), offers,
                                             selected_plan if discovery["brief"] == data.get("selected_scope") else None)
                result["assessment"] = {**facts, **({"id": token} if identity else {})}
            self._prune()

    def pause(self, session, thread):
        with self.lock:
            for key, record in list(self.records.items()):
                if record.thread == (session, thread):
                    del self.records[key]

    def verify(self, session, token, identity):
        with self.lock:
            self._prune()
            record = self.records.get(token)
            if not record or record.thread[0] != session or record.identity != digest(list(identity)):
                raise Conflict
            return record.checked_plan
