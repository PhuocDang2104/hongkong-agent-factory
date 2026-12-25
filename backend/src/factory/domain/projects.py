"""Typed contract shared by discovery, Factory and the saved Studio revision."""
from typing import Annotated, Literal

from pydantic import Field

from .sheets import Program, Strict

# This is a transport bound, not a prompt summarization target.
BRIEF_LIMIT = 16_000
PIP_OUTPUT_TOKENS = 12_000
PIP_REPLY_CHARS = 48_000
PIP_TOOL_CALLS = 12
PIP_EXCHANGES = 48
Fingerprint = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class TableDesign(Program):
    business: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=64)
    required: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(max_length=18)


class TableApproval(Strict):
    design: TableDesign
    digest: Fingerprint


class TableRun(Strict):
    approval: TableApproval
    digest: Fingerprint
    brief: str = Field(min_length=1, max_length=BRIEF_LIMIT)
    language: Literal["en", "vi"]
    batch: Literal["sample", "changed"] = "sample"
