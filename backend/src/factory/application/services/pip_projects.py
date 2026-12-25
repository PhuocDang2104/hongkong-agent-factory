"""One reviewed brief builds one Studio project per browser session."""
from collections import OrderedDict
from time import monotonic
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import Model, Name
from factory.domain.projects import BRIEF_LIMIT, PIP_EXCHANGES, PIP_REPLY_CHARS, TableApproval, TableRun
from factory.domain.workflow import digest
from .skill_registry import registry
from .teaching import Unavailable
from .workflow_assistant import CanvasOutline, Question, context, mask


class Brief(Model):
    project: str = Field(pattern=r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$")
    brief: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    language: Literal["vi", "en"]
    input_reports: bool = False
    approval: TableApproval | None = None


class Recent(Model):
    role: Literal["You", "Query"]
    text: str = Field(max_length=PIP_REPLY_CHARS)


class CanvasQuestion(Model):
    goal: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    title: Name
    fields: list[Name] = Field(max_length=14)
    history: list[Recent] = Field(max_length=PIP_EXCHANGES * 2)
    prompt: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    lang: Literal["en", "vi"]
    canvas: CanvasOutline
    table: TableApproval | None = None
    proactive: bool = False
    focus: str = Field(default="", max_length=80)


class PipProjects:
    def __init__(self, learning, advisor, factory, tables, extensions=None):
        self.extensions = extensions
        self.tables = tables
        self.learning = learning
        self.advisor = advisor
        self.factory = factory
        self.completed = OrderedDict()

    def _catalog(self, session, design):
        catalog = self.learning.catalog()
        if self.extensions:
            return self.extensions.bind_approved(session, catalog, design)
        return catalog

    def build(self, session, body: Brief):
        key = (session, body.project)
        brief = mask(body.brief.strip())
        if not brief:
            raise ValueError("Empty brief")
        with self.learning.budget(session):
            review = self.tables.prepare(self._catalog(session, body.approval.design), body.approval.design, brief,
                                         body.language, body.approval.digest) if body.approval else None
            fingerprint = digest([brief, body.input_reports, body.language, review and review.approval.digest])
            with self.learning.lock:
                while self.completed and next(iter(self.completed.values()))[0] <= monotonic():
                    self.completed.popitem(last=False)
                saved = self.completed.get(key)
                if saved and saved[1] == fingerprint:
                    return saved[2]
            if review:
                result = review.build(body.project)
            else:
                plan = self.advisor.project(brief, body.language, body.input_reports)
                if not plan:
                    raise Unavailable("PROVIDER_UNAVAILABLE")
                if "spec" not in plan:
                    return {"clarify": plan["reply"]}
                job = self.factory(body.project, brief, plan)
                result = {"factory": job.draft(), "checkpoints": job.checkpoints,
                          "spec": plan["spec"], "skills": plan["skills"],
                          "reply": plan["reply"], "model": plan["model"]}
            with self.learning.lock:
                self.completed.pop(key, None)
                self.completed[key] = (monotonic() + 1800, fingerprint, result)
                if len(self.completed) > 128:
                    self.completed.popitem(last=False)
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
        items = {"session:local": {"messages": [m.model_dump() for m in body.history],
                                   "versions": [{"request": body.goal, "spec": spec}]}}
        with self.learning.budget(session):
            view = context(question, "", items)
            if body.table:
                approval = body.table
                catalog = self._catalog(session, approval.design)
                self.tables.prepare(catalog, approval.design, mask(body.goal.strip()), body.lang, approval.digest)
                view["workflow"].update(table_plan=approval.design.model_dump(),
                                        catalog=registry(catalog)["execution"]["sheet"])
            answer = self.advisor.answer(view, False)
            if not answer:
                raise Unavailable("PROVIDER_UNAVAILABLE")
            return answer
