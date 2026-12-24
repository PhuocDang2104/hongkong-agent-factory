"""Typed inputs for the shared PA. Browser hints never provide records or authority."""
from typing import Literal

from pydantic import Field

from .sheets import Edit, Program, Strict


class ViewRef(Strict):
    id: str = Field(min_length=1, max_length=40)
    version: int = Field(ge=1)


class View(Strict):
    page: Literal["canvas", "home", "catalog", "proposal", "review", "journal", "browser", "workspace", "assistant", "agent"]
    history_run: bool = False
    saved: str | None = Field(default=None, pattern=r"^[a-f0-9-]{36}$")
    receipt: str | None = Field(default=None, pattern=r"^[a-f0-9-]{36}$")
    section: str = Field(default="", max_length=64)
    agent: str = Field(default="", max_length=1600)
    role: str = Field(default="", max_length=80)
    sample: str = Field(default="", max_length=1400)
    draft: ViewRef | None = None
    job: ViewRef | None = None
    batch: Literal["sample", "changed"] | None = None
    edit: Edit | None = None


class Exchange(Strict):
    user: str = Field(max_length=2000)
    assistant: str = Field(max_length=2400)


class Chat(Strict):
    message: str = Field(min_length=1, max_length=2000)
    locale: Literal["vi", "en"]
    view: View
    history: list[Exchange] = Field(default_factory=list, max_length=12)
    preferences: list[str] = Field(default_factory=list, max_length=12)


class Adoption(Strict):
    ticket: str = Field(pattern=r"^[a-f0-9-]{36}$")


class Preview(Program):
    title: str = Field(min_length=1, max_length=86)
    intent: Literal["create", "revise"]


class Note(Strict):
    action: Literal["remember", "forget"]
    text: str = Field(min_length=1, max_length=160)
