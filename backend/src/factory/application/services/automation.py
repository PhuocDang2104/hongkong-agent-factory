"""Factory planning, checking, review and publication of executable browser/API programs."""
from uuid import uuid4

from factory.application.ports.automation import AutomationAdvisor, AutomationStore
from factory.domain.automation import (
    FEEDS, Binding, Blueprint, Device, compile_workflow, match_row, projection, usable,
)
from factory.domain.direct_browser import contains, safe
from factory.domain.projects import BRIEF_LIMIT, TableDesign
from factory.domain.sheets import Sheet, ensure
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict

from .skill_registry import execution_catalog
from .teaching import Unavailable

INTERACTIVE = frozenset({"form", "read_tab", "cross_page", "connector"})


def owner(session):
    return digest(["assisted", str(session)])


def card(binding: Binding):
    p = binding.plan
    return {"title": p.title, "nodes": binding.nodes, "tabs": binding.tabs,
            "source_view": p.source_view, "target_view": p.target_view, "feed": p.feed,
            "match": p.match, "position": p.position, "columns": p.columns,
            "calculation": " ".join([p.left, p.operator, p.right, "→", p.result]) if p.operator else "",
            "recording": binding.recording.purpose if binding.recording else "",
            "approved": binding.approved["name"] if binding.approved else ""}


def summary(artifact):
    fields = {k: artifact[k] for k in ("id", "digest", "goal", "language", "last") if k in artifact}
    return fields | card(Binding.model_validate(artifact["binding"]))


class AutomationJob:
    """A Factory preview pins an immutable candidate. Only the build endpoint can publish it."""
    phase = "PROPOSE"
    review = None

    def __init__(self, binding, goal, language, attempts):
        self.id = str(uuid4())
        self.binding = binding
        self.goal = goal
        self.language = language
        self.attempts = attempts
        self.execution = card(binding)

    def receipt(self):
        nodes = ["retrieve", "plan", "critique"] + ["refine", "critique"] * (self.attempts - 1) + ["test"]
        return {"id": self.id, "job": self.id, "phase": self.phase, "nodes": nodes,
                "requires_tab_check": bool(self.binding.tabs),
                "decision": "COMPOSE", "digest": self.binding.fingerprint(self.goal, self.language)}


class AutomationFactory:
    def __init__(self, learning, sources, extensions, advisor: AutomationAdvisor, store: AutomationStore):
        self.learning, self.sources, self.extensions = learning, sources, extensions
        self.advisor, self.store = advisor, store

    def catalog(self, session, catalog, device):
        registered = execution_catalog(device)
        sources = {**registered["connectors"], **{k: t["fields"] for k, t in catalog["tables"].items()}}
        for skill in device.recordings:
            if skill.feed == "factory":
                sources["factory"] = dict.fromkeys(skill.columns, "text")
        approved = self.extensions.available(session, catalog) if self.extensions else []
        return {"browser": registered["browser"] if device.protocol == 2 else {},
                "sources": sources, "recordings": registered["recordings"],
                "approved": [dict(slot=i, **{k: v for k, v in item.items() if k not in ("id", "hash")})
                             for i, item in enumerate(approved, start=1)]}

    def source(self, session, catalog, feed):
        if not feed:
            return {}, "", []
        if feed in (*FEEDS, "factory"):
            table = self.sources.source(session, feed, sample_only=True)
            fields = execution_catalog()["connectors"].get(feed, dict.fromkeys(table["columns"], "text"))
            ensure(set(fields) == set(table["columns"]), "SOURCE_CHANGED")
            return fields, table["schema_id"], table["rows"]
        ensure(feed in catalog["tables"], "UNKNOWN_SOURCE")
        table = catalog["tables"][feed]
        fields = table["fields"]
        return fields, digest([feed, fields]), table["rows"]

    def bind(self, session, catalog, device, plan, previous=None):
        """Resolve slots on initial design only. Later checks compare immutable fingerprints."""
        fields, schema, rows = self.source(session, catalog, plan.feed)
        approved = self.extensions.available(session, catalog) if self.extensions else []
        if previous:
            if previous.recording:
                skill = previous.recording
                ensure(skill in device.recordings, "RECORDING_CHANGED")
                device = Device(protocol=2, recordings=[skill])
            if previous.approved:
                ensure(previous.approved in approved, "SKILL_CHANGED")
                approved = [previous.approved]
        binding = compile_workflow(plan, device, fields, schema, approved, catalog["skills"])
        # Eliminate transient slot positions before saving a reusable definition.
        binding.plan = plan.model_copy(update={"recording": int(bool(binding.recording)),
                                               "approved": int(bool(binding.approved))})
        if previous:
            ensure(previous == binding, "PLAN_CHANGED")
        return binding, rows

    def transform(self, session, catalog, binding, row):
        skill = binding.approved
        if not skill:
            return row
        source = binding.plan.feed
        trial = TableDesign(business="table-analysis", title=binding.plan.title[:64], source=source, steps=[], required=[])
        _, bound, _ = self.extensions.bind_existing(session, catalog, trial, skill["id"])
        ensure(all(row.get(k) is not None for k in skill["inputs"]), "MISSING_VALUE")
        return bound["derive"](Sheet(catalog["tables"][source]["fields"], [row])).rows[0]

    def probe(self, session, catalog, binding, rows, goal, lookup=""):
        """Verify the actual data contract with read-only inputs. No browser invocation or code generation."""
        p = binding.plan
        ensure(not p.feed or bool(rows), "EMPTY_SOURCE")
        if not p.feed:
            return
        if p.read_tab and p.match:
            # The real identifier will come from the authorized live tab at run time.
            candidates = [i for i, row in enumerate(rows) if row.get(p.match) is not None and
                          sum(1 for r in rows if r.get(p.match) == row[p.match]) == 1][:2]
            ensure(candidates, "AMBIGUOUS_ROW")
        else:
            candidates = [match_row(p, rows, goal, lookup)]
        for i in candidates:
            row = self.transform(session, catalog, binding, rows[i])
            if binding.recording:
                ensure(all(safe(str(row[k]), 160) and row[k] is not None for k in binding.recording.columns),
                       "INVALID_BINDINGS")
            else:
                projection(p, row, "1", "1")

    def evaluate(self, session, catalog, device, context, candidate, deadline, pinned=False):
        if candidate.get("issue"):
            return {"verdict": "clarify", "result": {"issue": candidate["issue"]}}
        try:
            previous = Binding.model_validate(candidate["binding"]) if pinned else None
            plan = previous.plan if previous else Blueprint.model_validate(candidate["automation"])
            ensure(safe(" ".join(context["goal"].split()), BRIEF_LIMIT), "UNSAFE_GOAL")
            # A generated title can contain an action word in ordinary prose.
            # Normalize only display text, before binding and independent review.
            # Keep goals, control labels and previously signed definitions intact.
            if not pinned and plan.title and safe(plan.title, 80) and not usable(plan.title, 80):
                if plan.destination == "report":
                    label = "Tra cứu dữ liệu" if context["language"] == "vi" else "Look up data"
                else:
                    label = "Điền biểu mẫu" if context["language"] == "vi" else "Fill form fields"
                plan = plan.model_copy(update={"title": label})
            effect = context["effect"]
            ensure(effect != "cross_page" or (plan.read_tab and plan.destination != "report"), "TRANSFER_EXPECTED")
            ensure(effect != "form" or (not plan.read_tab and plan.destination != "report"), "FORM_EXPECTED")
            ensure(effect != "read_tab" or (plan.read_tab and plan.destination == "report"), "READ_ONLY_EXPECTED")
            ensure(effect != "connector" or (plan.feed and not plan.read_tab and plan.destination == "report"),
                   "FEED_REPORT_EXPECTED")
            ensure(plan.destination != "recording" or not plan.read_tab or plan.match, "UNUSED_SOURCE")
            bound, rows = self.bind(session, catalog, device, plan, previous)
            self.probe(session, catalog, bound, rows, context["goal"])
        except (ValueError, KeyError, TypeError, Unavailable, Conflict) as exc:
            if str(exc) == "UNKNOWN_BUTTON_EFFECT":
                return {"verdict": "clarify", "result": {"issue": "teach"}}
            issue = str(exc) if type(exc) is ValueError else "SOURCE_UNAVAILABLE"
            return {"verdict": "revise", "issues": [issue[:100]]}
        if not pinned:
            runtime = {"probe": "passed", "steps": bound.nodes, "user_grants": bound.tabs,
                       "input": "tab" if plan.read_tab else "goal or runtime override",
                       "goal_at_runtime": True, "grid_requires_unique_row_and_column": True,
                       "stop_on_ambiguity": True}
            if plan.match:
                runtime["feed_lookup_requires_unique_match"] = True
            verdict = self.learning.provider(self.advisor.review, context | {
                "plan": plan.model_dump(), "runtime": runtime}, deadline)
            if verdict in ("teach", "unsupported"):
                return {"verdict": "clarify", "result": {"issue": verdict}}
            if verdict != "pass":
                return {"verdict": "revise", "issues": [verdict]}
        compiled = {"binding": bound.model_dump(), "effect": effect}
        return {"verdict": "pass", "compiled": compiled}

    def preview(self, compiled, request, attempts):
        goal = request["brief"]
        ensure(safe(" ".join(goal.split()), BRIEF_LIMIT), "UNSAFE_GOAL")
        return AutomationJob(Binding.model_validate(compiled["binding"]), goal, request["language"], attempts)

    def build(self, session, project, job, device):
        binding = job.binding
        catalog = self.learning.catalog()
        _, rows = self.bind(session, catalog, device, binding.plan, binding)
        self.probe(session, catalog, binding, rows, job.goal)
        trace = job.receipt() | {"phase": "TESTED"}
        saved = self.store.save(owner(session), project, {
            "id": project, "goal": job.goal, "language": job.language, "digest": trace["digest"],
            "binding": binding.model_dump(), "job": job.id,
        })
        return {"factory": trace, "execution": summary(saved)}

    def verify_saved(self, session, item):
        return self.store.get(owner(session), item["id"], item["digest"])

    def check_resume(self, session, request, item, lookup):
        """Rebind a saved task before Pip offers to run it. Never create a run or a tab grant."""
        try:
            data = self.verify_saved(session, item)
            binding = Binding.model_validate(data["binding"])
            if binding.tabs:
                if request.browser == "busy":
                    return "busy"
                if request.device.protocol != 2:
                    return "setup"
                if binding.recording and binding.recording not in request.device.recordings:
                    return "recording"
            p = binding.plan
            if lookup and not (p.match and not p.read_tab and safe(lookup, 80) and contains(request.message, lookup)):
                return "lookup"
            catalog = self.learning.catalog()
            _, rows = self.bind(session, catalog, request.device, p, binding)
            self.probe(session, catalog, binding, rows, data["goal"], lookup)
        except (Conflict, Unavailable, KeyError, ValueError, TypeError) as exc:
            if str(exc) in ("AMBIGUOUS_ROW", "MISSING_ROW"):
                return "lookup"
            return "stale"
        return ""

    def library(self, session):
        return [summary(item) for item in self.store.list(owner(session))]

    def remove(self, session, ref):
        self.store.remove(owner(session), ref.id, ref.digest)
