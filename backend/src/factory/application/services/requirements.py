"""Server-side review of Studio briefs, scoped to one conversation and browser."""
import json
from collections import OrderedDict
from dataclasses import dataclass, replace
from threading import Lock
from time import monotonic
from uuid import uuid4

from factory.application.ports.conversation import RequirementAssessor
from factory.application.ports.planning_errors import Busy, PlanningTimeout, Unavailable
from factory.application.telemetry import observe
from factory.domain.links import hide
from factory.domain.projects import BRIEF_LIMIT
from factory.domain.requirements import FIELDS, Audit, Decision, Evaluation, evaluate, normalize
from factory.domain.sheets import ensure
from factory.domain.training_graph import MEANINGS
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .automation import INTERACTIVE
from .business_checks import criteria_failure, register_controls, unsupported_rows, unverified_parameters
from .feasibility import check_feasibility, policy
from .intake_decisions import DecisionCheck, Intake, bind_assessment, environment
from .skill_registry import dag_skills
from .source_proof import assessment_scope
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
    intake: Intake | None
    environment: str
    approvals: tuple


def reference_key(data):
    return digest([data.get("references", []), data["language"], data["capabilities"]["feasibility"],
                   data["capabilities"].get("approved", []), data.get("library_revision"),
                   data["workspace"].get("demo_role")])


def _bind_defaults(report, defaults):
    """Resolve references per field. An app default cannot establish consent or create a goal."""
    for name in FIELDS:
        decision = getattr(report.decisions, name)
        policy = defaults.get(decision.quote) if decision.status == "app" else None
        if policy:
            if policy["field"] == name:
                decision.detail = decision.quote = policy["text"]
            else:
                decision.quote = ""


def _uncertain_fields(report, facts, data, intake):
    """Review an inconsistent ready report only after a scoped parameter answer."""
    if (not intake or report.feasibility.constraint != "none" or report.feasibility.interaction != "none"):
        return {}
    prior = data.get("prior_assessment", {}).get("decisions", {})
    pending = {}
    for name in facts["blockers"]:
        decision = getattr(report.decisions, name)
        if name == "approval" or decision.status not in ("missing", "assumed"):
            continue
        if name in ("trigger", "exceptions"):
            if prior.get(name, {}).get("status") not in ("irrelevant", "assumed", "missing"):
                continue
            if name == "trigger" and any(c.scope.anchor == "trigger" for c in intake.decisions.resolved):
                continue
        pending[name] = decision.model_dump()
    return pending


def _repair_gaps(report, fixed, pending, evidence):
    """Replace only a verified citation or a genuinely inapplicable optional field."""
    if (not fixed.creating or not fixed.brief or fixed.question or fixed.feasibility.constraint != "none"
            or fixed.feasibility.interaction != "none"):
        return
    for name in pending:
        correction = getattr(fixed.decisions, name)
        if name in ("trigger", "exceptions") and correction.status == "irrelevant":
            setattr(report.decisions, name, Decision(status="irrelevant", detail="", quote=""))
            continue
        if correction.status not in ("user", "file", "app") or len(correction.quote.split()) < 2:
            continue
        if name == "goal" and correction.status != "user":
            continue
        origin = "authority" if correction.status == "user" else correction.status
        if any(normalize(correction.quote) in normalize(s) for s in evidence[origin]):
            setattr(report.decisions, name, correction.model_copy(update={"detail": correction.quote}))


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
    if register := (plan.get("_verification") or {}).get("register"):
        return {"steps": steps, "register": register, "trigger": "manual", "delivery": "Studio sheet and CSV"}
    descriptions = dag_skills("tableReport" in steps)
    return {"steps": steps, "meaning": {key: descriptions[key] for key in steps if key in descriptions}}


class Assessments:
    def __init__(self, model: RequirementAssessor, extensions=None, *, decision_checks_v2="1", public=False):
        self.public = public
        if decision_checks_v2 not in {"0", "shadow", "1"}:
            raise ValueError("INVALID_DECISION_MODE")
        self.decision_checks_v2 = decision_checks_v2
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

    def previous(self, session, body, data, catalog):
        thread, browser, device = body.thread, body.browser, body.device
        approved = self.extensions.available(session, catalog) if self.extensions else []
        approvals = tuple(sorted((item["id"], item["hash"]) for item in approved))
        profile = environment(body, catalog)
        data["library_revision"] = digest([profile, approvals, [ref.model_dump() for ref in body.references]])
        data["capabilities"]["feasibility"] = policy(data["capabilities"], self.extensions, browser,
                                                     device.protocol if device else 0,
                                                     len(device.recordings) if device else 0)
        if self.extensions:
            data["capabilities"]["approved"] = [
                {k: item[k] for k in ("name", "purpose", "source")} for item in approved
            ]
        selected_plan = prior = None
        references = reference_key(data)
        with self.lock:
            self._prune()
            for token, record in reversed(self.records.items()):
                if record.thread != (session, thread):
                    continue
                if record.references != references:
                    # Revoke even on Q&A or a provider failure. A read-only alternative
                    # has no grant. It can still be re-assessed in its exact original context.
                    if record.identity or record.intake and (record.intake.decisions.conflicts or record.intake.answers):
                        del self.records[token]
                elif thread:
                    prior = record.intake
                    data["prior_assessment"] = {k: v for k, v in record.facts.items() if k != "conflict"}
                    selected = record.offers.get(data["latest_user_message"])
                    last = data["conversation"][-1] if data["conversation"] else {}
                    if selected is not None and data["latest_user_message"] in last.get("discovery", {}).get("choices", []):
                        data["selected_scope"] = selected[0]
                        selected_plan = selected[1]
                break
        if body.resolution and self.decision_checks_v2 != "1":
            raise Conflict
        check = None
        if self.decision_checks_v2 != "0":
            check = DecisionCheck(session, body, data, catalog, prior, references, profile, approvals)
        return selected_plan, check

    def check(self, session, body, data, proposed, result, learning, catalog, *, links, allow_retry=True,
              check_alternative=None, selected_plan=None, inline: Evaluation | None = None, decision_check=None):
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
            defaults = data["capabilities"].get("operating_defaults", {})
            _bind_defaults(report, defaults)
            # A validated, parameter-only reply does not replace the task or grant
            # permission. DecisionCheck has checked session, thread, history, file
            # digests and the pending question before exposing a previous goal.
            if decision_check and self.decision_checks_v2 == "1":
                evidence["authority"] = decision_check.authority_sources()
            answering = bool(decision_check and decision_check.answer and self.decision_checks_v2 == "1")
            if answering:
                quote = decision_check.resume.goal_quote
                if quote and report.creating and report.decisions.goal.status in ("user", "app", "file"):
                    report.decisions.goal = Decision(status="user", detail=quote, quote=quote)
            discovery, question, facts = evaluate(report, evidence, proposed, vi)
            check.update(creating=report.creating, blocker_count=len(facts["blockers"]))
        intake = None
        if report.creating and decision_check:
            outcome = decision_check.resolve(report.claims)
            decisions = outcome.decisions
            reason = "conflict" if decisions.conflicts else "needs_input" if decisions.missing else "verified"
            with observe("pip.decision", reason_code=reason,
                         blocker_count=len(decisions.conflicts) + len(decisions.missing)):
                if self.decision_checks_v2 == "1":
                    intake = outcome
        # A paraphrased quotation can look like a gap. Repair only citations, once,
        # without letting a second call override a genuine open question or change the brief.
        missing_quotes = [key for key in facts["blockers"]
                          if facts["decisions"][key]["status"] == "assumed"
                          and getattr(report.decisions, key).status in ("user", "file", "app")]
        pending = _uncertain_fields(report, facts, data, intake) if answering else {}
        if (allow_retry and report.creating and report.brief and not report.question
                and not (intake and (intake.decisions.conflicts or intake.decisions.missing))
                and facts["blockers"] and len(pending) + len(missing_quotes) == len(facts["blockers"])):
            retry = {"check_decision_gaps": pending} if pending else {}
            if missing_quotes:
                retry["unmatched_citations"] = {k: getattr(report.decisions, k).model_dump() for k in missing_quotes}
            with observe("pip.recheck_evidence", "evaluator"):
                fixed = learning.provider(lambda: Evaluation.model_validate(
                    self.model.assess(data | retry, proposed)))
            _bind_defaults(fixed, defaults)
            _repair_gaps(report, fixed, pending, evidence)
            for name in missing_quotes:
                previous = getattr(report.decisions, name)
                correction = getattr(fixed.decisions, name)
                # A second pass may cite a different verified non-user source, but it
                # cannot promote file content to consent or change the requested task.
                reattributed = (name not in ("goal", "approval") and correction.status in ("app", "file")
                                and inline is not None)
                # When a model attributed the task to its supporting document,
                # repair only from a literal, independently verified prior user turn.
                original_request = (answering and name == "goal" and correction.status == "user"
                                    and len(correction.quote.split()) >= 2
                                    and any(normalize(correction.quote) in normalize(s) for s in evidence["authority"])
                                    and not any(normalize(correction.quote) in normalize(s) for s in evidence["file"]))
                if fixed.creating and (previous.status == correction.status or reattributed or original_request):
                    previous.status = correction.status
                    previous.quote = correction.quote
                    if inline is not None or original_request:
                        previous.detail = correction.quote
            discovery, question, facts = evaluate(report, evidence, proposed, vi)
        if intake and facts["decisions"]["goal"]["status"] == "user":
            intake = replace(intake, goal_quote=report.decisions.goal.quote)
        offers = {}
        identity = ""
        checked = None
        if report.creating:
            if intake and (blocked := decision_check.project(intake, facts, discovery)):
                question, choices = blocked
                for field in facts["decisions"].values():
                    field["detail"] = links.plain(training_message(field["detail"], catalog))
                result.update(reply=question, memory=None, assessment=facts,
                              discovery={"stage": "clarify", "brief": "", "choices": choices})
                self._remember(session, body, data, facts, intake=intake, check=decision_check)
                return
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
                        binding = assessment_scope(body.thread, reference_key(data), intake)
                        checked = check_alternative(brief, catalog, effect if effect in INTERACTIVE else "",
                                                    source_scope=binding,
                                                    controls=register_controls(intake.decisions if intake else None),
                                                    decisions=facts["decisions"])
                    except (Busy, Unavailable):
                        # A retry can use these facts, but no old approval, plan or offer.
                        self._remember(session, body, data, facts, intake=intake, check=decision_check)
                        raise
                uncovered = unverified_parameters(
                    checked, intake.decisions if intake else None,
                    allow_summary_preview=not self.public and not body.input_reports)
                if uncovered:
                    with observe("factory.verification", "evaluator", criteria_required=len(uncovered),
                                 criteria_checked=0, outcome="blocked", reason_code="unverified"):
                        reason = unsupported_rows(vi)
                        checked = {"issue": "business_check", "reasonCode": "unverified", "clarify": reason}
                if checked and checked.get("issue") and checked.get("reasonCode"):
                    result["reasonCode"] = checked["reasonCode"]
                if checked and checked.get("reasonCode") == "unverified_criteria":
                    question = criteria_failure(vi)
                    discovery = {"stage": "clarify", "brief": "", "choices": []}
                    facts["blockers"] = ["logic"]
                    checked = None
                elif checked and checked.get("issue") and checked.get("reasonCode") and checked.get("clarify"):
                    lead = ("Factory chưa xác minh được toàn bộ tác vụ." if vi else
                            "Factory could not verify the complete task.")
                    question = lead + " " + links.plain(training_message(checked["clarify"], catalog))
                    discovery = {"stage": "clarify", "brief": "", "choices": []}
                    facts["blockers"] = ["logic"]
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
                        identity = [brief, body.locale, body.input_reports]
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
            # Intake can classify a one-off analysis as a request while the second pass
            # correctly declines to build an agent. Audit the text actually shown, not
            # an empty clarification. Never revive an unverified proposed workflow.
            prepared = any(t["name"] == "prepare_query" for t in result.get("tools", []))
            candidate = report.question or ("" if prepared else result.get("reply", ""))
            audit = self.audit(learning, {"phase": "question", "question": candidate, "answers": []})
            result["reply"] = (training_message(candidate, catalog)
                               if candidate and audit.intent == "dialogue" and not audit.blocks_scope else
                               "Bạn muốn làm gì tiếp theo?" if vi else "What would you like to do next?")
        discovery["choices"] = [links.plain(choice) for choice in discovery["choices"]]
        result["discovery"] = discovery if report.creating else None
        if not report.creating:
            self.pause(session, body.thread)
            return
        token = self._remember(session, body, data, facts, identity, offers, checked,
                               intake=intake, check=decision_check)
        result["assessment"] = {**facts, **({"id": token} if identity else {})}

    def _remember(self, session, body, data, facts, identity="", offers=None, checked=None, *, intake=None, check=None):
        token = str(uuid4())
        profile, approvals = (check.profile, check.approvals) if intake else ("", ())
        if identity:
            identity = bind_assessment(identity, profile, intake.proof if intake else "", facts)
        with self.lock:
            for key, prior in list(self.records.items()):
                if prior.thread == (session, body.thread):
                    del self.records[key]
            self.records[token] = Review(monotonic() + 1800, (session, body.thread), identity,
                                         facts, reference_key(data), offers or {}, checked, intake, profile, approvals)
            self._prune()
        return token

    def pause(self, session, thread):
        with self.lock:
            for key, record in list(self.records.items()):
                if record.thread == (session, thread):
                    del self.records[key]

    def verify(self, session, token, identity, body, catalog, *, preview=False):
        with self.lock:
            self._prune()
            record = self.records.get(token)
            if not record or record.thread[0] != session or not record.identity:
                raise Conflict
        profile = environment(body, catalog) if record.intake else ""
        proof = record.intake.proof if record.intake else ""
        if profile != record.environment or bind_assessment(identity, profile, proof, record.facts) != record.identity:
            raise Conflict
        if record.intake and unverified_parameters(
                record.checked_plan, record.intake.decisions,
                allow_summary_preview=preview and not self.public and not body.input_reports):
            raise Conflict
        if self.extensions and record.approvals:
            live = {(item["id"], item["hash"]) for item in self.extensions.available(session, catalog)}
            if not live.issuperset(record.approvals):
                raise Conflict
        return record
