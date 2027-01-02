"""One reviewed brief builds one Studio project per browser session."""
from collections import OrderedDict
from time import monotonic
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import Model, Name, Recipe
from factory.application.telemetry import observe
from factory.domain.automation import Device
from factory.domain.conversation import Chat
from factory.domain.intent import Intent
from factory.domain.links import hide
from factory.domain.projects import BRIEF_LIMIT, PIP_EXCHANGES, PIP_REPLY_CHARS, TableApproval, TableRun
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .skill_registry import graph_effects, registry
from .source_proof import assessment_scope
from .reviewed_examples import reviewed_example
from .factory_context import protect
from .workflow_assistant import CanvasOutline, Question, context, mask_brief


IDENTIFIER = r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$"


# Reasons Pip can settle with the person: a missing detail, a plan Factory could not confirm in the
# short check, a demonstration, the browser extension, or a new skill to approve. The offer still
# shows. Anything else is withheld.
ASK = {"details", "unverified", "teach", "extension", "skill", "continuous"}

# Reviewed English examples from mirror/sampleActivity.ts. Each digest binds the
# language, unmodified prompt and complete description, before any masking.
# Both require monitoring. This can only return an invitation to discuss, never
# a plan. Any copy change falls back to a fresh audit until it is reviewed.
MONITORING_EXAMPLES = frozenset({
    "b4b48a30b93d0ba3a2a892f89fa77e70f6ac3743b8a70551ce2d44ffd70b0583",  # Procurement progress
    "d2634e522fafcd0db5312c8c2f319b4204800e4f75f90c33d44dcefc7e4c43f7",  # Invoices to payment sheet
})


def refusal(reason):
    return {"supported": False, "ask": reason in ASK, "reason": reason}


def unplanned(result):
    """Why the short check returned no plan."""
    if "stuck" in result:
        return result["stuck"]
    issue = result.get("issue")
    return issue if issue in ("teach", "unsupported") else "details"


class RequestBrief(Model):
    device: Device = Field(default_factory=Device)
    brief: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    language: Literal["vi", "en"]
    input_reports: bool = False


class PipChat(Chat):
    recipes: list[Recipe] = Field(default_factory=list, max_length=64)


class CheckBrief(RequestBrief):
    recipes: list[Recipe] = Field(default_factory=list, max_length=64)


class Recommendation(CheckBrief):
    description: str = Field(default="", max_length=1500)


class PreviewBrief(CheckBrief):
    assessment: str = Field(pattern=IDENTIFIER)


class Brief(CheckBrief):
    project: str = Field(pattern=IDENTIFIER)
    ticket: str = Field(pattern=IDENTIFIER)


class Recent(Model):
    role: Literal["You", "Query"]
    text: str = Field(max_length=PIP_REPLY_CHARS)


class CanvasQuestion(Model):
    intent: Intent | None = None
    mode: Literal["ask", "suggest"] = "ask"
    goal: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    title: Name
    fields: list[Name] = Field(max_length=14)
    memory_summary: str = Field(default="", max_length=2400)
    history: list[Recent] = Field(default_factory=list, max_length=PIP_EXCHANGES * 2)
    prompt: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    lang: Literal["en", "vi"]
    canvas: CanvasOutline
    table: TableApproval | None = None
    proactive: bool = False
    focus: str = Field(default="", max_length=80)


class PipProjects:
    def __init__(self, learning, pip, factory, tables, assessments, extensions=None, automation=None):
        self.automation = automation
        self.assessments = assessments
        self.extensions = extensions
        self.tables = tables
        self.learning = learning
        self.factory = factory
        self.pip = pip
        self.completed = OrderedDict()
        self.pending = OrderedDict()
        self.recommendations = OrderedDict()

    def _catalog(self, session, design):
        catalog = self.learning.catalog()
        if self.extensions:
            return self.extensions.bind_approved(session, catalog, design)
        return catalog

    @staticmethod
    def _identity(body):
        brief = mask_brief(body.brief.strip())
        if not brief:
            raise ValueError("Empty brief")
        return brief, body.language, body.input_reports

    @staticmethod
    def _offer_key(session, identity, body):
        return (session, digest([*identity, body.device.model_dump(),
                                 [item.model_dump() for item in getattr(body, "recipes", [])]]))

    def discuss(self, session, body):
        checked = None
        if body.view.discovery and not body.history and not body.references and body.browser != "busy":
            key = self._offer_key(session, (mask_brief(body.message.strip()), body.locale, body.input_reports), body)
            with self.learning.lock:
                self._prune(self.recommendations)
                if key in self.recommendations:
                    checked = self.recommendations[key][1]
        return self.pip.invoke({"chat": True}, context={"session": session, "body": body,
                                                        "request_recipes": getattr(body, "recipes", []),
                                                        "suggestion": checked, "extensions": self.extensions})["result"]

    def recommend(self, session, body: Recommendation):
        """Verify Mirror's exact proposal and description. No new assessment, ticket or write."""
        identity = self._identity(body)
        with self.learning.budget(("recommendation", session)):
            key = self._offer_key(session, identity, body)
            with self.learning.lock:
                self.recommendations.pop(key, None)
                self._prune(self.recommendations)
            if (not body.device.protocol and not body.recipes
                    and digest([body.language, body.brief, body.description]) in MONITORING_EXAMPLES):
                return refusal("continuous")
            template = reviewed_example(body)
            if template is not None:
                # Exact, source-reviewed examples still compile and preflight on this
                # session's catalog. A failed check cannot create or pin a project.
                result = self._start(session, identity, body.recipes, template, body.device, check_only=True)
                if not result.get("checked_plan"):
                    return refusal("unverified")
            else:
                screen = self.assessments.audit(self.learning, {
                    "phase": "mirror", "prompt": hide(identity[0]), "description": protect(body.description),
                    "input_reports": body.input_reports,
                })
                if "restricted" in (screen.intent, screen.interaction):
                    return refusal("unsafe")
                if screen.intent != "request":
                    return refusal("mismatch")
                # A recurring goal can be discussed but cannot be authorized by the one-run planner.
                # Keep its trigger intact, even when a connected browser could perform one pass.
                if screen.continuous:
                    return refusal("continuous")
                if screen.interaction == "observe":
                    return refusal("teach")
                effect = "" if screen.interaction == "none" else screen.interaction
                if effect and effect != "connector" and body.device.protocol != 2:
                    return refusal("extension")
                result = self._start(session, identity, body.recipes, None, body.device, check_only=True, effect=effect)
            # Bind an unchanged starter to the reviewed design. This is not an approval.
            # Edits, files, another user or changed devices always require a fresh plan.
            plan = result.get("checked_plan")
            if not plan:
                return refusal(unplanned(result))
            if "contract" in plan:
                return refusal("skill")
            with self.learning.lock:
                self.recommendations[key] = (monotonic() + 300, plan)
                self._prune(self.recommendations)
            return {"supported": True}

    def _start(self, session, identity, recipes, checked_plan, device, *, check_only=False, effect="", intent=None,
               catalog=None, source_scope=""):
        brief, language, input_reports = identity
        request = dict(brief=brief, language=language, input_reports=input_reports, recipes=recipes,
                       effect=(checked_plan or {}).get("effect", effect), intent=intent or {})
        ctx = {"session": session, "catalog": catalog if catalog is not None else self.learning.catalog(),
               "extensions": self.extensions, "source_scope": source_scope,
               "checked_plan": checked_plan, "device": device, "check_only": check_only}
        with observe("factory.handoff", "chain", check_only=check_only, prechecked=bool(checked_plan),
                     payload={"request": request, "checked_plan": checked_plan}) as record:
            result = self.pip.invoke({"request": request}, context=ctx)["result"]
            record["payload"] = {k: v for k, v in result.items() if k in
                                 {"checked_plan", "issue", "clarify", "review"}}
            return result

    @staticmethod
    def _prune(items):
        while items and (next(iter(items.values()))[0] <= monotonic() or len(items) > 128):
            items.popitem(last=False)

    def preview(self, session, body: PreviewBrief):
        identity = self._identity(body)
        with self.learning.budget(session):
            catalog = self.learning.catalog()
            assessment = self.assessments.verify(session, body.assessment, identity, body, catalog, preview=True)
            checked = assessment.checked_plan
            intent = {"decisions": assessment.facts["decisions"]}
            if self.extensions and checked and "contract" in checked:
                exact = self.extensions.approved_match(session, checked["design"], checked["contract"])
                if exact:
                    checked = {**checked, "id": exact}
                    checked.pop("contract")
            scope = assessment_scope(assessment.thread[1], assessment.references, assessment.intake)
            result = self._start(session, identity, body.recipes, checked, body.device, intent=intent,
                                 catalog=catalog, source_scope=scope)
            if "issue" in result:
                raise Conflict
            if "clarify" in result:
                return result
            job, review = result["job"], result["review"]
            if job.phase != "PROPOSE":
                raise Conflict
            with self.learning.lock:
                self.pending[session, job.id] = (monotonic() + 1800, identity, job, body.assessment, review)
                self._prune(self.pending)
            return {"ticket": job.id, "trace": job.receipt(), "planning": review,
                    **({"execution": job.execution} if hasattr(job, "execution") else {}),
                    **({"review": job.review} if job.review else {})}

    def build(self, session, body: Brief):
        key = (session, body.project)
        identity = self._identity(body)
        fingerprint = digest([*identity, body.ticket, body.device.model_dump(), [x.model_dump() for x in body.recipes]])
        with self.learning.budget(session):
            with self.learning.lock:
                self._prune(self.completed)
                self._prune(self.pending)
                saved = self.completed.get(key)
                cached = saved[2] if saved and saved[1] == fingerprint else None
                if not cached:
                    offer = self.pending.get((session, body.ticket))
                    if not offer or offer[1] != identity:
                        raise Conflict
                    job = offer[2]
            with observe("factory.finalize", "chain", cached=bool(cached), payload={"brief": body.brief}):
                if cached:
                    if "execution" in cached:
                        self.automation.verify_saved(session, cached["execution"])
                    if table := cached["factory"].get("table"):
                        approval = TableApproval.model_validate(table)
                        self.factory.verify_cached(approval, self._catalog(session, approval.design), *identity[:2])
                    return cached
                catalog = self.learning.catalog()
                assessment = self.assessments.verify(session, offer[3], identity, body, catalog)
                if hasattr(job, "execution"):
                    result = self.automation.build(session, body.project, job, body.device)
                else:
                    result = job.finish(catalog)
                    result["intent"] = {"decisions": assessment.facts["decisions"]}
                    result["realized"] = graph_effects(result["factory"]["graph"])
            result["review"] = offer[4]
            with self.learning.lock:
                self.pending.pop((session, job.id), None)
                self.completed.pop(key, None)
                self.completed[key] = (monotonic() + 1800, fingerprint, result)
                self._prune(self.completed)
            return result

    def run_table(self, session, body: TableRun):
        with self.learning.budget(session):
            with observe("factory.execute_table", "chain", changed=body.batch == "changed",
                         payload={"batch": body.batch, "design": body.approval.design.model_dump()}) as record:
                design = body.approval.design
                review = self.tables.prepare(self._catalog(session, design), design, mask_brief(body.brief.strip()),
                                             body.language, body.approval.digest)
                result = review.run(body.digest, body.batch)
                record["payload"] = {key: result[key] for key in ("columns", "rows", "exceptions")}
                return result

    def answer(self, session, body: CanvasQuestion):
        # Local drafts use the same edit vocabulary as signed-in Studio, with no account lookup.
        if body.mode == "suggest" and (not body.proactive or body.table or body.history or body.memory_summary):
            return {"reply": None}
        question = Question(desk="local", lang=body.lang, prompt=body.prompt, canvas=body.canvas,
                            proactive=body.proactive, focus=body.focus, mode=body.mode)
        spec = {"title": body.title, "fields": [{"name": field} for field in body.fields]}
        messages = [{"role": row.role, "text": protect(row.text)} for row in body.history]
        items = {"session:local": {"messages": messages,
                                   "versions": [{"request": body.goal, "spec": spec,
                                                 "intent": body.intent.model_dump() if body.intent else None}]}}
        with self.learning.budget(session):
            view = context(question, "", items)
            if body.table:
                approval = body.table
                catalog = self._catalog(session, approval.design)
                self.tables.prepare(catalog, approval.design, mask_brief(body.goal.strip()), body.lang, approval.digest)
                view["workflow"].update(table_plan=approval.design.model_dump(),
                                        catalog=registry(catalog)["execution"]["sheet"])
            if body.mode == "ask":
                view["memory_summary"] = protect(body.memory_summary)
            return self.pip.invoke({"canvas": view})["result"]
