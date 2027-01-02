"""Session-scoped demonstrations. Media is consumed once, never copied to a draft or checkpoint."""
import re
from collections import OrderedDict, deque
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass, field
from threading import Lock
from time import monotonic
from uuid import uuid4

from factory.application.ports.planning_errors import (
    Busy as Busy, CapacityBusy, HourlyLimit, SessionBusy, Unavailable as Unavailable,
)
from factory.application.ports.teaching import (
    Audio, Catalog, Demo, Findings, Revision, Speech, Suggestion, Teacher, Voice, Workshop,
)
from factory.domain.sheets import Program, compile_sheet, ensure, execute
from factory.domain.training_graph import planner_context
from factory.domain.links import hide
from .privacy import ALIAS, protect_text
from factory.sovereign.recorder import Conflict


@dataclass
class Workspace:
    updated: float
    draft: dict | None = None
    job: object | None = None
    verified: OrderedDict = field(default_factory=OrderedDict)
    playback: OrderedDict = field(default_factory=OrderedDict)
    supplier_rooms: OrderedDict = field(default_factory=OrderedDict)


def revision(record: dict | None, expected: Revision):
    if (expected.id, expected.version) != ((record["id"], record["version"]) if record else (None, 0)):
        raise Conflict


def training_message(value: str, catalog: dict) -> str:
    """Keep published VND examples usable when an amount resembles a phone number."""
    amounts = {str(v) for table in catalog["tables"].values() for row in table["rows"]
               for k, v in row.items() if k in ("amount", "budget", "declared", "billed")}

    def clean(match):
        raw = match.group()
        digits = raw.replace(".", "").replace(" ", "")
        # Group the digits to disambiguate this known monetary value from a phone number.
        return f"{int(digits):,}" if digits in amounts else raw

    safe = protect_text(hide(value).replace("\0", ""))
    return re.sub(r"(?<!\d)\d{1,3}(?:\.\d{3}){2,}(?!\d)", clean, safe)


LINK = re.compile(r"https?://[^\s\"<>“”]*", re.I)


def shareable(value: str, catalog: dict, said: list[str]) -> bool:
    """A brief may repeat a link the person wrote in this conversation. No other link, secret or identifier passes."""
    def links(text):
        return {link.rstrip(".,;:!?)") for link in LINK.findall(text)}
    safe = training_message(value, catalog)
    return (links(value) <= links("\n".join(said)) and not ALIAS.search(safe)
            and not re.search(r"\btoken\s*[:=]|\[(?:masked|email|secret)\]", safe, re.I))


def refs_for(demo: Demo) -> dict:
    refs = {f"F{i}": {"ms": frame.ms} for i, frame in enumerate(demo.frames, 1)}
    if demo.actions:
        refs["A1"] = {"source": demo.actions.source}
        for i, step in enumerate(demo.actions.steps, 2):
            refs[f"A{i}"] = step.model_dump()
    return refs


def validated(catalog: dict, suggestion: Suggestion, refs: dict, findings: dict, trace: Program | None):
    if suggestion.state != "ready":
        ensure(not suggestion.steps and not suggestion.evidence, "UNRESOLVED")
        return None, None
    ensure(suggestion.title and len(suggestion.steps) == len(suggestion.evidence), "INCOMPLETE_EVIDENCE")
    usable = {ref for ref in refs if not ref.startswith("F")}
    usable.update(ref for fact in findings["observations"] for ref in fact["evidence"])
    ensure(all(group and set(group) <= usable for group in suggestion.evidence), "UNKNOWN_EVIDENCE")
    program = Program(source=suggestion.source, steps=suggestion.steps)
    if trace and not any(key.startswith("U") for key in refs):
        ensure(trace == program, "MUST_PRESERVE_DEMONSTRATED_STEPS")
    spec = compile_sheet(catalog, program)
    ensure(execute(catalog, program, "changed").fields == spec["columns"], "SCHEMA_MISMATCH")
    return spec, execute(catalog, program).view()


class Learning:
    """One process on the test stack. Never hold the workspace lock during any network I/O."""
    def __init__(self, graph: Catalog, teacher: Teacher, voice: Voice, workshop: Workshop,
                 *, hourly_limit: int = 120):
        if not 1 <= hourly_limit <= 3600:
            raise ValueError("PA hourly limit must be between 1 and 3600")
        self.hourly_limit = hourly_limit
        self.graph = graph
        self.teacher = teacher
        self.voice = voice
        self.workshop = workshop
        self.workspaces = OrderedDict()
        self.lock = Lock()
        self.inflight = set()
        self.spent = deque()

    def current(self, session) -> Workspace:
        now = monotonic()
        while self.workspaces and next(iter(self.workspaces.values())).updated < now - 6 * 3600:
            self.workspaces.popitem(last=False)
        workspace = self.workspaces.setdefault(session, Workspace(now))
        workspace.updated = now
        self.workspaces.move_to_end(session)
        if len(self.workspaces) > 64:
            self.workspaces.popitem(last=False)
        return workspace

    @contextmanager
    def budget(self, session):
        with self.lock:
            now = monotonic()
            while self.spent and self.spent[0] < now - 3600:
                self.spent.popleft()
            if len(self.spent) >= self.hourly_limit:
                raise HourlyLimit(int(self.spent[0] + 3600 - now) + 1)
            if session in self.inflight:
                raise SessionBusy
            if len(self.inflight) >= 3:
                raise CapacityBusy
            self.spent.append(now)
            self.inflight.add(session)
        try:
            yield
        finally:
            with self.lock:
                self.inflight.discard(session)

    def catalog(self) -> dict:
        try:
            return self.graph.current()
        except Exception as exc:
            print("Training catalog unavailable", type(exc).__name__)
            raise Unavailable("GRAPH_UNAVAILABLE") from None

    @staticmethod
    def provider(function, *args):
        try:
            return function(*args)
        except Exception as exc:
            print("Teaching request failed", function.__name__, type(exc).__name__)
            raise Unavailable("PROVIDER_UNAVAILABLE") from None

    def context(self, session) -> dict:
        catalog = self.catalog()
        with self.lock:
            space = self.current(session)
            return {"catalog": catalog, "draft": space.draft, "job": space.job.view() if space.job else None}

    def interpret(self, session, demo: Demo) -> dict:
        with self.budget(session):
            with self.lock:
                draft = self.current(session).draft
                revision(draft, demo.previous)
                old = deepcopy(draft) if demo.revise else None
            catalog = self.catalog()
            if demo.actions:
                execute(catalog, demo.actions)
            if demo.live_draft:
                execute(catalog, demo.live_draft)
            result = self.infer(catalog, demo, old)
            with self.lock:
                space = self.current(session)
                revision(space.draft, demo.previous)
                if old and space.job and space.job.trace["draft"]["id"] == old["id"]:
                    # A correction invalidates all downstream artifacts, tests and approvals.
                    # Forgetting the replacement must never resurrect a superseded release.
                    space.job = None
                space.draft = result
                return result

    def infer(self, catalog: dict, demo: Demo, old: dict | None) -> dict:
        refs = old["refs"] if old else refs_for(demo)
        turns = old["turns"] if old else []
        ensure(len(turns) < 18, "TOO_MANY_TURNS")
        usage = []
        dom = []
        for action in demo.dom:
            event = action.model_dump(exclude_none=True)
            if action.detail and not action.detail.in_catalog(catalog):
                event.pop("detail")
            dom.append(event)
        if old:
            findings = old["findings"]
        elif demo.frames:
            observer = {"locale": demo.locale, "actions": {k: v for k, v in refs.items() if k.startswith("A")},
                        "schemas": {k: list(v["fields"]) for k, v in catalog["tables"].items()}}
            if dom:
                observer["dom"] = dom
            report, meta = self.provider(self.teacher.observe, observer, demo.frames)
            usage.append(meta | {"stage": "observe"})
            # An invented frame number is never presented as evidence.
            if any(not set(fact.evidence) <= refs.keys() for fact in report.observations):
                print("Observation cited a missing frame")
                raise Unavailable("UNVERIFIED_FRAME")
            findings = report.model_dump()
        else:
            findings = Findings(observations=[], unclear=[],
                                candidates=[demo.actions.source] if demo.actions else []).model_dump()
        message = training_message(demo.message, catalog)
        if message:
            # A demo proposal may have structured evidence without a corresponding chat turn.
            number = max((int(k[1:]) for k in refs if k.startswith("U")), default=0) + 1
            ensure(number <= 99, "NEW_DRAFT_REQUIRED")
            refs[f"U{number}"] = {"user": message}
        prior = old["suggestion"] if old else None
        hint = findings["candidates"] + ([prior["source"]] if prior else [])
        context = {"locale": demo.locale, "catalog": planner_context(catalog, demo.locale, hint),
                   "report": findings, "evidence": refs, "conversation": turns, "previous": prior,
                   "latest_user_message": message}
        if dom:
            context["dom"] = dom
        if demo.live_draft:
            # A reviewed hint is never an action log or an evidence reference.
            context["live_draft"] = demo.live_draft.model_dump()
        spec = preview = None
        for attempt in range(2):
            suggestion, meta = self.provider(self.teacher.plan, context)
            usage.append(meta | {"stage": "repair" if attempt else "plan"})
            try:
                spec, preview = validated(catalog, suggestion, refs, findings, demo.actions)
                break
            except ValueError as exc:
                print("Rejected proposed sheet operation", type(exc).__name__,
                      str(exc) if type(exc) is ValueError and str(exc).isupper() else "SCHEMA")
                if attempt:
                    raise Unavailable("INVALID_PROPOSAL") from None
                context["compiler_feedback"] = {"error": str(exc)[:120], "source": suggestion.source,
                                                "rejected_steps": [s.model_dump() for s in suggestion.steps]}
        turns.append({"message": message, "reply": suggestion.reply})
        return {"id": old["id"] if old else str(uuid4()), "version": old["version"] + 1 if old else 1,
                "refs": refs, "turns": turns, "findings": findings, "suggestion": suggestion.model_dump(),
                "usage": usage, "revision": catalog["revision"], "graph": catalog["source"],
                "spec": spec, "preview": preview}

    def forget(self, session, expected: Revision):
        with self.lock:
            space = self.current(session)
            revision(space.draft, expected)
            space.draft = None
            return {"forgotten": True}

    def submit(self, session, expected: Revision, previous: Revision, project=None) -> dict:
        catalog = self.catalog()
        with self.lock:
            space = self.current(session)
            draft = space.draft
            revision(draft, expected)
            if not draft or not draft["spec"]:
                raise Conflict
            trace = {"draft": expected.model_dump(), "title": draft["suggestion"]["title"],
                     "evidence": draft["suggestion"]["evidence"]}
            if project:
                if project["digest"] != draft["spec"]["digest"]:
                    raise Conflict
                trace["project"] = project["id"]
            if space.job and space.job.trace == trace:
                space.job.verify(catalog)
                return space.job.view()
            revision(space.job.view() if space.job else None, previous)
            if catalog["revision"] != draft["revision"]:
                raise Conflict
            spec = compile_sheet(catalog, Program.model_validate(draft["spec"]["program"]))
            if spec != draft["spec"]:
                raise Conflict
            space.job = self.workshop.build(trace, spec, catalog)
            return space.job.view()

    def change(self, session, expected: Revision, *, action=None, batch=None, edit=None):
        catalog = self.catalog()
        with self.lock:
            space = self.current(session)
            job = space.job
            if not job:
                raise Conflict
            revision(job.view(), expected)
            job.verify(catalog)
            if action:
                return job.advance(action)
            return job.run_batch(batch, edit)

    def audio(self, session, clip: Audio | Speech):
        with self.budget(session):
            return self.provider(self.voice.listen if isinstance(clip, Audio) else self.voice.speak, clip)
