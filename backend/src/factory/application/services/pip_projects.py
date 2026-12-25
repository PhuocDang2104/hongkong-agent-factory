"""One reviewed brief builds one Studio project per browser session."""
from collections import OrderedDict
from time import monotonic
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import Model, Name, Recipe
from factory.domain.workflow import digest
from .factory_context import protect
from .workflow_assistant import CanvasOutline, Question, context


class Recent(Model):
    role: Literal["You", "Query"]
    text: str = Field(max_length=1000)


class Conversation(Model):
    history: list[Recent] = Field(default_factory=list, max_length=60)
    memory_summary: str = Field(default="", max_length=2400)

    def messages(self):
        return [{"role": row.role, "text": protect(row.text)} for row in self.history]


class Brief(Conversation):
    project: str = Field(pattern=r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$")
    brief: str = Field(min_length=1, max_length=12000)
    language: Literal["vi", "en"]
    input_reports: bool = False
    recipes: list[Recipe] = Field(default_factory=list, max_length=64)


class CanvasQuestion(Conversation):
    goal: str = Field(min_length=1, max_length=12000)
    title: Name
    fields: list[Name] = Field(max_length=14)
    prompt: str = Field(min_length=1, max_length=12000)
    lang: Literal["en", "vi"]
    canvas: CanvasOutline
    proactive: bool = False
    focus: str = Field(default="", max_length=80)


class PipProjects:
    def __init__(self, learning, pip):
        self.learning = learning
        self.pip = pip
        self.completed = OrderedDict()

    def discuss(self, session, body):
        return self.pip.invoke({"chat": True}, context={"session": session, "body": body})["result"]

    def build(self, session, body: Brief):
        key = (session, body.project)
        brief = protect(body.brief.strip())
        if not brief:
            raise ValueError("Empty brief")
        request = body.model_dump() | {"brief": brief, "history": body.messages(),
                                       "memory_summary": protect(body.memory_summary)}
        fingerprint = digest(request)
        request["recipes"] = body.recipes
        with self.learning.budget(session):
            with self.learning.lock:
                while self.completed and next(iter(self.completed.values()))[0] <= monotonic():
                    self.completed.popitem(last=False)
                saved = self.completed.get(key)
                if saved and saved[1] == fingerprint:
                    return saved[2]
            result = self.pip.invoke({"request": request})["result"]
            if "factory" not in result:
                return result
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
        items = {"session:local": {"messages": body.messages(),
                                   "versions": [{"request": body.goal, "spec": spec}]}}
        with self.learning.budget(session):
            view = context(question, "", items)
            view["memory_summary"] = protect(body.memory_summary)
            return self.pip.invoke({"canvas": view})["result"]
