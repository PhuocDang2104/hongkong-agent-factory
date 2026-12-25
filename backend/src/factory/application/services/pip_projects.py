"""One reviewed brief builds one Studio project per browser session."""
from collections import OrderedDict
from time import monotonic
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import Model, Name
from factory.domain.workflow import digest
from .teaching import Unavailable
from .workflow_assistant import CanvasOutline, Question, context, mask


class Brief(Model):
    project: str = Field(pattern=r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$")
    brief: str = Field(min_length=1, max_length=700)
    language: Literal["vi", "en"]
    input_reports: bool = False


class Recent(Model):
    role: Literal["You", "Query"]
    text: str = Field(max_length=800)


class CanvasQuestion(Model):
    goal: str = Field(min_length=1, max_length=700)
    title: Name
    fields: list[Name] = Field(max_length=14)
    history: list[Recent] = Field(max_length=6)
    prompt: str = Field(min_length=1, max_length=700)
    lang: Literal["en", "vi"]
    canvas: CanvasOutline
    proactive: bool = False
    focus: str = Field(default="", max_length=80)


class PipProjects:
    def __init__(self, learning, advisor, factory):
        self.learning = learning
        self.advisor = advisor
        self.factory = factory
        self.completed = OrderedDict()

    def build(self, session, body: Brief):
        key = (session, body.project)
        brief = mask(body.brief.strip())
        if not brief:
            raise ValueError("Empty brief")
        fingerprint = digest([brief, body.input_reports])
        with self.learning.budget(session):
            with self.learning.lock:
                while self.completed and next(iter(self.completed.values()))[0] <= monotonic():
                    self.completed.popitem(last=False)
                saved = self.completed.get(key)
                if saved and saved[1] == fingerprint:
                    return saved[2]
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

    def answer(self, session, body: CanvasQuestion):
        # Local drafts use the same edit vocabulary as signed-in Studio, with no account lookup.
        question = Question(desk="local", lang=body.lang, prompt=body.prompt, canvas=body.canvas,
                            proactive=body.proactive, focus=body.focus)
        spec = {"title": body.title, "fields": [{"name": field} for field in body.fields]}
        items = {"session:local": {"messages": [m.model_dump() for m in body.history],
                                   "versions": [{"request": body.goal, "spec": spec}]}}
        with self.learning.budget(session):
            answer = self.advisor.answer(context(question, "", items), False)
            if not answer:
                raise Unavailable("PROVIDER_UNAVAILABLE")
            return answer
