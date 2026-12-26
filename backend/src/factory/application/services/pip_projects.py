"""One reviewed brief builds one Studio project per browser session."""
from collections import OrderedDict
from time import monotonic
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import Model, Name, Recipe
from factory.domain.projects import BRIEF_LIMIT, PIP_EXCHANGES, PIP_REPLY_CHARS, TableApproval, TableRun
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .skill_registry import registry
from .factory_context import protect
from .workflow_assistant import CanvasOutline, Question, context, mask


IDENTIFIER = r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$"


class RequestBrief(Model):
    brief: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    language: Literal["vi", "en"]
    input_reports: bool = False


class PreviewBrief(RequestBrief):
    assessment: str = Field(pattern=IDENTIFIER)
    recipes: list[Recipe] = Field(default_factory=list, max_length=64)


class Brief(RequestBrief):
    project: str = Field(pattern=IDENTIFIER)
    ticket: str = Field(pattern=IDENTIFIER)


class Recent(Model):
    role: Literal["You", "Query"]
    text: str = Field(max_length=PIP_REPLY_CHARS)


class CanvasQuestion(Model):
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
    def __init__(self, learning, pip, factory, tables, assessments, extensions=None):
        self.assessments = assessments
        self.extensions = extensions
        self.tables = tables
        self.learning = learning
        self.factory = factory
        self.pip = pip
        self.completed = OrderedDict()
        self.pending = OrderedDict()

    def _catalog(self, session, design):
        catalog = self.learning.catalog()
        if self.extensions:
            return self.extensions.bind_approved(session, catalog, design)
        return catalog

    @staticmethod
    def _identity(body):
        brief = mask(body.brief.strip())
        if not brief:
            raise ValueError("Empty brief")
        return brief, body.language, body.input_reports

    def discuss(self, session, body):
        return self.pip.invoke({"chat": True}, context={"session": session, "body": body,
                                                        "extensions": self.extensions})["result"]

    def _start(self, session, identity, recipes, checked_plan):
        brief, language, input_reports = identity
        request = dict(brief=brief, language=language, input_reports=input_reports, recipes=recipes)
        ctx = {"session": session, "catalog": self.learning.catalog(), "extensions": self.extensions,
               "checked_plan": checked_plan}
        return self.pip.invoke({"request": request}, context=ctx)["result"]

    @staticmethod
    def _prune(items):
        while items and (next(iter(items.values()))[0] <= monotonic() or len(items) > 128):
            items.popitem(last=False)

    def preview(self, session, body: PreviewBrief):
        identity = self._identity(body)
        with self.learning.budget(session):
            checked = self.assessments.verify(session, body.assessment, identity)
            result = self._start(session, identity, body.recipes, checked)
            if "clarify" in result:
                return result
            job, review = result["job"], result["review"]
            if job.phase != "PROPOSE":
                raise Conflict
            with self.learning.lock:
                self.pending[session, job.id] = (monotonic() + 1800, identity, job, body.assessment, review)
                self._prune(self.pending)
            return {"ticket": job.id, "trace": job.receipt(), "planning": review,
                    **({"review": job.review} if job.review else {})}

    def build(self, session, body: Brief):
        key = (session, body.project)
        identity = self._identity(body)
        fingerprint = digest([*identity, body.ticket])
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
            if cached:
                if table := cached["factory"].get("table"):
                    approval = TableApproval.model_validate(table)
                    self.factory.verify_cached(approval, self._catalog(session, approval.design), *identity[:2])
                return cached
            self.assessments.verify(session, offer[3], identity)
            result = job.finish(self.learning.catalog()) | {"review": offer[4]}
            with self.learning.lock:
                self.pending.pop((session, job.id), None)
                self.completed.pop(key, None)
                self.completed[key] = (monotonic() + 1800, fingerprint, result)
                self._prune(self.completed)
            return result

    def run_table(self, session, body: TableRun):
        with self.learning.budget(session):
            review = self.tables.prepare(self._catalog(session, body.approval.design), body.approval.design, mask(body.brief.strip()),
                                         body.language, body.approval.digest)
            return review.run(body.digest, body.batch)

    def answer(self, session, body: CanvasQuestion):
        # Local drafts use the same edit vocabulary as signed-in Studio, with no account lookup.
        question = Question(desk="local", lang=body.lang, prompt=body.prompt, canvas=body.canvas,
                            proactive=body.proactive, focus=body.focus)
        spec = {"title": body.title, "fields": [{"name": field} for field in body.fields]}
        messages = [{"role": row.role, "text": protect(row.text)} for row in body.history]
        items = {"session:local": {"messages": messages,
                                   "versions": [{"request": body.goal, "spec": spec}]}}
        with self.learning.budget(session):
            view = context(question, "", items)
            if body.table:
                approval = body.table
                catalog = self._catalog(session, approval.design)
                self.tables.prepare(catalog, approval.design, mask(body.goal.strip()), body.lang, approval.digest)
                view["workflow"].update(table_plan=approval.design.model_dump(),
                                        catalog=registry(catalog)["execution"]["sheet"])
            view["memory_summary"] = protect(body.memory_summary)
            return self.pip.invoke({"canvas": view})["result"]
