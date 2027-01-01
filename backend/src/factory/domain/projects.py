"""Typed contract shared by discovery, Factory and the saved Studio revision."""
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from .sheets import Program, Strict

# This is a transport bound, not a prompt summarization target.
BRIEF_LIMIT = 16_000
PIP_OUTPUT_TOKENS = 12_000
PIP_REPLY_CHARS = 48_000
PIP_TOOL_CALLS = 12
PIP_EXCHANGES = 48
Fingerprint = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class ProjectReview(Strict):
    """Only a clean pass can advance the Studio draft. Feedback has a single recipient."""

    verdict: Literal["pass", "revise", "clarify"]
    issues: list[Annotated[str, Field(min_length=1, max_length=300)]] = Field(max_length=5)
    question: str = Field(max_length=800)

    @model_validator(mode="after")
    def consistent_feedback(self) -> Self:
        if bool(self.issues) != (self.verdict == "revise"):
            raise ValueError("Only revise requires nonempty issues")
        if bool(self.question) != (self.verdict == "clarify"):
            raise ValueError("Only clarify requires a nonempty question")
        return self


class TableDesign(Program):
    business: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=64)
    required: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(max_length=18)


class TableApproval(Strict):
    design: TableDesign
    digest: Fingerprint


class RunIdentity(Strict):
    run_id: str = Field(pattern=r"^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$")
    agent_id: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$")
    agent_version: int = Field(ge=1, le=100000000)
    agent_name: str = Field(max_length=150)
    trigger: Literal["Canvas", "Manual", "Scheduled", "Handoff"]


class TableRun(Strict):
    runtime: RunIdentity | None = None
    approval: TableApproval
    digest: Fingerprint
    brief: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    language: Literal["en", "vi"]
    batch: Literal["sample", "changed"] = "sample"
