"""Server-side review of Studio briefs, scoped to one conversation and browser."""
import json
from collections import OrderedDict
from dataclasses import dataclass
from threading import Lock
from time import monotonic
from uuid import uuid4

from factory.application.ports.conversation import RequirementAssessor
from factory.application.ports.planning_errors import Busy, PlanningTimeout, Unavailable
from factory.application.telemetry import observe
from factory.domain.links import hide
from factory.domain.projects import BRIEF_LIMIT
from factory.domain.requirements import Audit, Evaluation, evaluate
from factory.domain.sheets import ensure
from factory.domain.training_graph import MEANINGS
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .automation import INTERACTIVE
from .feasibility import check_feasibility, policy
from .skill_registry import dag_skills
from .teaching import shareable, training_message
from .workflow_assistant import mask, mask_brief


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
    return digest([data.get("references", []), data["language"], data["capabilities"]["feasibility"],
                   data["capabilities"].get("approved", []), data.get("library_revision")])


def verified_scope(plan):
    """Project business effects only. Never forward code, device bindings or the user's saved skills."""
    if "binding" in plan:
        action = plan["binding"]["plan"]
        return {"interaction": plan["effect"], "read_tab": action["read_tab"], "feed": action["feed"],
                "destination": action["destination"], "columns": action["columns"]}
    if "design" in plan:
        design = plan["design"]
        table = {k: design[k] for k in ("source", "required", "steps") if k in design}
        if design.get("required"):
            table["missing_required"] = "Separate incomplete rows before processing. Zero is a value."
        return {"table": table, "meaning": MEANINGS.get(design.get("source"), ""),
                "needs_skill_review": "contract" in plan}
    steps = [s["skill"] for s in plan.get("steps", [])]
    descriptions = dag_skills("tableReport" in steps)
    return {"steps": steps, "meaning": {key: descriptions[key] for key in steps if key in descriptions}}


class Assessments:
    def __init__(self, model: RequirementAssessor, extensions=None):
        self.model = model
        self.extensions = extensions
        self.lock = Lock()
        self.records = OrderedDict()

    def _prune(self):
        while self.records and (next(iter(self.records.values())).expires <= monotonic() or len(self.records) > 256):
            self.records.popitem(last=False)

    def audit(self, learning, view):
        with observe("pip.audit", "evaluator", prechecked=view["phase"] == "verified") as record:
            audit = learning.provider(lambda: Audit.model_validate(self.model.audit(view)))
            if view["phase"] == "verified":
                record["verdict"] = "clarify" if audit.blocks_scope else (
                    "pass" if audit.intent == "dialogue" else "revise")
            return audit

    def previous(self, session, thread, data, catalog, browser, device=None):
        if device:
            data["library_revision"] = digest(device.model_dump())
        data["capabilities"]["feasibility"] = policy(data["capabilities"], self.extensions, browser,
                                                     device.protocol if device else 0,
                                                     len(device.recordings) if device else 0)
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

    def check(self, session, body, data, proposed, result, learning, catalog, *, links, allow_retry=True,
              check_alternative=None, selected_plan=None, inline: Evaluation | None = None):
        if selected_plan:
            proposed = dict(stage="ready", brief=data["selected_scope"], choices=[])
        vi = body.locale == "vi"
        evidence = {
            "user": [x["user"] for x in data["conversation"]] + [data["latest_user_message"]],
            "file": [f["text"] for f in data.get("references", [])],
            "app": [json.dumps(data.get(k), ensure_ascii=False) for k in
                    ("workspace", "graph", "capabilities", "observed")],
        }
        if selected_plan:
            # Only a checked choice resolved by the server can establish template defaults.
            # Its text is never user evidence for the goal or approval.
            evidence["app"].append(data["selected_scope"])
        with observe("pip.assess", "evaluator", combined=inline is not None) as check:
            # Free-text intent recovery and older tool adapters can lack a combined report.
            report = inline or learning.provider(lambda: Evaluation.model_validate(self.model.assess(data, proposed)))
            discovery, question, facts = evaluate(report, evidence, proposed, vi)
            check.update(creating=report.creating, blocker_count=len(facts["blockers"]))
        # A paraphrased quotation can look like a gap. Repair only citations, once,
        # without letting a second call override a genuine open question or change the brief.
        missing_quotes = [key for key in facts["blockers"]
                          if facts["decisions"][key]["status"] == "assumed"
                          and getattr(report.decisions, key).status in ("user", "file", "app")]
        if (allow_retry and report.creating and report.brief and not report.question
                and missing_quotes and len(missing_quotes) == len(facts["blockers"])):
            retry = {name: getattr(report.decisions, name).model_dump() for name in missing_quotes}
            with observe("pip.recheck_evidence", "evaluator"):
                fixed = learning.provider(lambda: Evaluation.model_validate(
                    self.model.assess(data | {"unmatched_citations": retry}, proposed)))
            for name in missing_quotes:
                previous = getattr(report.decisions, name)
                correction = getattr(fixed.decisions, name)
                if fixed.creating and previous.status == correction.status:
                    previous.quote = correction.quote
                    if inline is not None:
                        previous.detail = correction.quote
            discovery, question, facts = evaluate(report, evidence, proposed, vi)
        offers = {}
        identity = ""
        checked = None
        if report.creating:
            discovery, question, offers = check_feasibility(
                report, discovery, question, facts, data, catalog, vi, check_alternative)
            for field in facts["decisions"].values():
                field["detail"] = links.plain(training_message(field["detail"], catalog))
            for value in (discovery["brief"], *discovery["choices"]):
                ensure(shareable(value, catalog, evidence["user"]), "PRIVATE_BRIEF")
            if discovery["stage"] == "ready":
                # The model only read short links. The person gets back, and approves, the ones they wrote.
                scope = discovery["brief"]
                brief = mask_brief(links.restore(scope)).strip()
                if len(brief) > BRIEF_LIMIT:
                    brief = mask_brief(links.plain(scope)).strip()
                discovery["brief"] = brief
                effect = report.feasibility.interaction
                if selected_plan and mask(scope) == data.get("selected_scope"):
                    checked = selected_plan
                else:
                    try:
                        if not check_alternative:
                            raise PlanningTimeout
                        checked = check_alternative(brief, catalog, effect if effect in INTERACTIVE else "",
                                                    decisions=facts["decisions"])
                    except (Busy, Unavailable):
                        # A retry can use these facts, but no old approval, plan or offer.
                        self._remember(session, body, data, facts)
                        raise
                if checked and checked.get("issue") and checked.get("reasonCode") and checked.get("clarify"):
                    lead = ("Factory chưa xác minh được toàn bộ tác vụ." if vi else
                            "Factory could not verify the complete task.")
                    question = lead + " " + links.plain(training_message(checked["clarify"], catalog))
                    discovery = {"stage": "clarify", "brief": "", "choices": []}
                    facts["blockers"] = ["logic"]
                    result["reasonCode"] = checked["reasonCode"]
                    checked = None
                elif checked and checked.get("issue") == "business_check":
                    question = ("Factory chạy thử nhưng kết quả chưa khớp yêu cầu, nên mình chưa tạo agent. "
                                "Bạn cho mình một ví dụ đầu vào và kết quả mong muốn để kiểm tra lại nhé?" if vi else
                                "Factory's test results did not match the brief, so I haven't created an agent. "
                                "Could you share an example input and the output you expect?")
                    discovery = {"stage": "clarify", "brief": "", "choices": []}
                    facts["blockers"] = ["logic"]
                    checked = None
                elif not checked or "issue" in checked:
                    teach = checked and checked.get("issue") == "teach"
                    if teach:
                        facts["recorder"] = "record"
                        question = ("Mình cần xem một lần bạn thực hiện thao tác này trên trang mẫu."
                                    if vi else "Please demonstrate this step once on a sample page.")
                    else:
                        question = ("Factory chưa xác minh được cách thực hiện đầy đủ. Bạn mô tả rõ hơn "
                                    "nguồn dữ liệu và kết quả cần nhận được không?" if vi else
                                    "Factory could not verify the complete task. Which source and output should I use?")
                    discovery = {"stage": "clarify", "brief": "", "choices": []}
                    facts["decisions"]["input"] = {"status": "missing", "detail": question}
                    facts["blockers"] = ["input"]
                    checked = None
                else:
                    # A scoped summary is allowed only after Factory verifies the exact brief.
                    # Do not let a friendly reply silently replace a request for a different effect.
                    audit = self.audit(learning, {"phase": "verified", "user": data["latest_user_message"],
                                                  "brief": hide(brief), "scope": verified_scope(checked),
                                                  "answer": result["reply"]})
                    if audit.blocks_scope:
                        question = ("Phạm vi đã kiểm tra chưa đáp ứng yêu cầu của bạn. Phần nào là bắt buộc?"
                                    if vi else "The verified scope falls short of your request. Which part is essential?")
                        discovery = {"stage": "clarify", "brief": "", "choices": []}
                        facts["decisions"]["input"] = {"status": "missing", "detail": question}
                        facts["blockers"] = ["input"]
                        checked = None
                    else:
                        identity = digest([brief, body.locale, body.input_reports])
                        if audit.intent != "dialogue" or proposed["stage"] != "ready":
                            result["reply"] = ("Bạn xem lại phạm vi bên dưới trước khi tạo agent nhé."
                                               if vi else "Review the scope below before creating the agent.")
            if discovery["stage"] == "clarify":
                model_question = report.question and report.question == question
                if not offers and not facts.get("recorder") and (model_question or discovery["choices"]):
                    audit = self.audit(learning, {"phase": "question", "question": question,
                                                  "answers": discovery["choices"]})
                    if audit.intent != "dialogue":
                        discovery["choices"] = []
                        if facts["decisions"]["goal"]["status"] == "missing":
                            question = ("Bạn muốn giao việc gì cho agent trước? Kể mình nghe cách bạn đang làm nhé."
                                        if vi else "Which task would you like to start with? How do you do it today?")
                        else:
                            question = ("Bạn mô tả thêm quy tắc hoặc dữ liệu còn thiếu được không?" if vi else
                                        "Could you clarify the missing data or rule?")
                result["reply"] = training_message(question, catalog)
        else:
            audit = self.audit(learning, {"phase": "question", "question": report.question, "answers": []})
            result["reply"] = (training_message(report.question, catalog)
                               if report.question and audit.intent == "dialogue" else
                               "Bạn muốn làm gì tiếp theo?" if vi else "What would you like to do next?")
        discovery["choices"] = [links.plain(choice) for choice in discovery["choices"]]
        result["discovery"] = discovery if report.creating else None
        if not report.creating:
            self.pause(session, body.thread)
            return
        token = self._remember(session, body, data, facts, identity, offers, checked)
        result["assessment"] = {**facts, **({"id": token} if identity else {})}

    def _remember(self, session, body, data, facts, identity="", offers=None, checked=None):
        token = str(uuid4())
        with self.lock:
            for key, prior in list(self.records.items()):
                if prior.thread == (session, body.thread):
                    del self.records[key]
            self.records[token] = Review(monotonic() + 1800, (session, body.thread), identity,
                                         facts, reference_key(data), offers or {}, checked)
            self._prune()
        return token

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
            return record
