"""Bounded observe/decide/act/verify sessions for approved Factory workflows.

Only a trusted extension handles DOM references. Each command consumes the previous
sequence number. A retry can request a fresh observation, never repeat an applied edit.
"""
from contextlib import nullcontext
from dataclasses import dataclass, field
from threading import Lock
from time import monotonic, time
from uuid import uuid4

from factory.application import telemetry
from factory.domain.automation import (
    MAX_ACTIONS, MAX_SECONDS, Begin, Binding, Decision, ReviewedTask, RunEvent, current_goal, projection,
)
from factory.domain.direct_browser import Edit, Proposal, safe, validate_plan
from factory.domain.sheets import ensure
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict

from .automation import AutomationFactory, card, owner
from .privacy import Grant, Principal, Vault, scope as privacy_scope, trusted_lookup
from .teaching import Busy, Unavailable


@dataclass
class Run:
    owner: str
    agent: str
    version: str
    binding: Binding
    goal: str
    lookup: str
    id: str = field(default_factory=lambda: str(uuid4()))
    until: float = field(default_factory=lambda: monotonic() + MAX_SECONDS)
    stage: str = "source"
    seq: int = 0
    total: int = 0
    facts: list[str] = field(default_factory=list)
    snapshot: str = ""
    calculated: str = ""
    single_output: str = ""
    trail: list[str] = field(default_factory=list)
    visited: set = field(default_factory=set)
    busy: bool = False
    authorization: str = ""
    projected: dict[str, str] = field(default_factory=dict)
    mapping_key: str = ""
    slots: tuple[int, ...] = ()
    privacy: Vault = field(init=False, repr=False)
    lookup_grant: Grant = field(init=False, repr=False)

    def __post_init__(self):
        subject = Principal(self.owner, self.agent + ":" + self.version, self.id)
        self.privacy = Vault(subject, expires=self.until)
        self.lookup_grant = Grant(subject, "sheet.lookup", self.binding.plan.match)

    def command(self, action, **data):
        return {"run": self.id, "seq": self.seq, "action": action, "stage": self.stage, **data}


class Executions:
    def __init__(self, factory: AutomationFactory):
        self.tracing = None
        self.factory = factory
        self.store = factory.store
        self.lock = Lock()
        self.active = {}
        # Only verified, complete column-to-field permutations. No page or row data.
        self.mappings: dict[str, tuple[float, tuple[int, ...]]] = {}

    def _finish(self, run, status, done=0, report=None):
        receipt = {"run": run.id, "status": status, "done": done, "total": run.total,
                   "actions": len(run.trail), "at": int(time())}
        if run.authorization:
            receipt["authorization"] = run.authorization
        with self.lock:
            self.active.pop((run.owner, run.id), None)
        run.facts.clear()
        run.privacy.close()
        self.store.finish(run.owner, run.agent, run.id, receipt)
        if status == "verified" and run.authorization == "session" and run.mapping_key and run.slots:
            with self.lock:
                if len(self.mappings) >= 256:
                    self.mappings.pop(next(iter(self.mappings)))
                self.mappings[run.mapping_key] = (monotonic() + MAX_SECONDS, run.slots)
        return run.command("finish", receipt=receipt, report=report or {})

    def begin(self, session, request: Begin):
        with self.factory.learning.budget(session):
            scope = owner(session)
            data = self.store.get(scope, request.id, request.digest)
            binding = Binding.model_validate(data["binding"])
            if binding.fingerprint(data["goal"], data["language"]) != request.digest:
                raise Conflict
            if request.lookup and (not binding.plan.match or binding.plan.read_tab):
                raise ValueError("UNEXPECTED_LOOKUP")
            catalog = self.factory.learning.catalog()
            binding, rows = self.factory.bind(session, catalog, request.device, binding.plan, binding)
            run = Run(scope, request.id, request.digest, binding, " ".join(data["goal"].split()), request.lookup)
            with self.lock:
                now = monotonic()
                self.active = {k: v for k, v in self.active.items() if v.busy or v.until > now}
                if len(self.active) >= 128 or sum(k[0] == scope for k in self.active) >= 4:
                    raise Busy
                self.store.claim(scope, request.id, request.digest, request.request, run.id)
                self.active[scope, run.id] = run
                run.busy = True
            try:
                with privacy_scope(run.privacy), self._trace(session, run) as record:
                    try:
                        if binding.plan.read_tab:
                            command = run.command("switch")
                        else:
                            with telemetry.observe("request", "tool", payload={"goal": run.goal}) as source:
                                source["payload"] = {"lookup": run.lookup, "feed": binding.plan.feed}
                            command = self._data(session, run, catalog, rows, "")
                    except (ValueError, KeyError, TypeError) as error:
                        command = self._finish(run, self._reason(error))
                    except (Conflict, Unavailable):
                        command = self._finish(run, "stale")
                    self._trace_result(record, command)
                    return command | {"definition": card(binding), "expires_in": MAX_SECONDS, "goal": run.goal,
                                      "language": data["language"],
                                      "record": binding.recording.fingerprint if binding.recording else ""}
            finally:
                with self.lock:
                    run.busy = False

    def _trace(self, session, run, event=None):
        if not self.tracing:
            return nullcontext({})
        meta = {"agent_id": run.agent, "agent_version": run.version, "agent_name": run.binding.plan.title,
                "run_id": run.id.replace("-", ""), "trigger": "Manual", "engine": "factory.execution"}
        # Do not serialize the device, tab grant, recorder session or execution nonce.
        data = {"goal": run.goal, "lookup": run.lookup, "steps": run.binding.nodes}
        operation = "execution.run"
        if event:
            operation = "execution." + event.action
            data = {"stage": run.stage, "action": event.action, "done": event.done, "reason": event.reason}
            if event.view:
                data["view"] = event.view.model_dump()
                operation = "browser.observe" if run.stage == "source" else "browser.inspect"
            elif event.action in ("approve", "cancel") and run.stage == "review":
                operation = "hitl"
            elif event.action in ("complete", "fail") and run.stage == "applying":
                operation = "browser.verify"
                data["expected"] = run.total
        return telemetry.root(self.tracing, operation, str(session),
                              runtime=meta, resume=event is not None, sequence=run.seq, payload=data)

    @staticmethod
    def _trace_result(record, command):
        status = command.get("receipt", {}).get("status")
        if status:
            record["outcome"] = ("ok" if status in ("reported", "verified", "unchanged")
                                 else "rejected" if status == "cancelled" else "error")
        elif command["action"] in ("review", "bind"):
            record["outcome"] = "waiting"
        record["payload"] = {k: v for k, v in command.items() if k in
                             ("action", "stage", "seq", "facts", "edits", "report", "receipt", "params", "label")}

    @staticmethod
    def _reason(error):
        return {"AMBIGUOUS_ROW": "ambiguous", "AMBIGUOUS_FIELD": "ambiguous", "MISSING_VALUE": "missing",
                "MISSING_ROW": "missing", "MISSING_OPERAND": "missing", "DIVISION_BY_ZERO": "missing",
                "RECORDING_CHANGED": "stale", "SOURCE_CHANGED": "stale"}.get(str(error), "unsupported")

    def _data(self, session, run, catalog, rows, quantity):
        p = run.binding.plan
        data = {}
        if p.feed:
            evidence = " ".join(run.facts) if p.read_tab else run.goal
            # The binding has already read the source. Project its actual snapshot, never refetch for telemetry.
            with telemetry.observe(run.binding.nodes[1], "tool", payload={"source": p.feed}) as source:
                source.update(payload={"rows": rows}, output_count=len(rows))
            criteria = {"feed": p.feed, "column": p.match, "position": p.position, "evidence": evidence,
                        "lookup": run.lookup}
            with telemetry.observe("lookup" if p.match else "take", "tool", payload=criteria,
                                   input_count=len(rows)) as log:
                actor = Principal(owner(session), run.agent + ":" + run.version, run.id)
                pos = trusted_lookup(actor, run.lookup_grant, p, rows, evidence, run.lookup)
                log["payload"] = rows[pos]
            if run.lookup and p.destination == "form":
                run.goal = current_goal(p, rows, run.goal, run.lookup)
            transform = telemetry.observe("sheet.derive", "tool", payload=rows[pos]) if run.binding.approved else None
            with transform or nullcontext({}) as log:
                row = self.factory.transform(session, catalog, run.binding, rows[pos])
                log["payload"] = row
            run.snapshot = digest(rows)
            run.trail.append("lookup")
            if run.binding.recording:
                data = {k: str(row[k]) for k in run.binding.recording.columns if row.get(k) is not None}
                ensure(len(data) == len(run.binding.recording.columns) and all(
                    v and safe(v, 160) and v[0] not in "=+@-" for v in data.values()), "INVALID_PARAMETERS")
            else:
                with telemetry.observe("sheet.compute" if p.operator else "sheet.select", "tool",
                                       payload={"row": row, "quantity": quantity, "operator": p.operator}) as log:
                    data = projection(p, row, evidence, quantity)
                    log["payload"] = data
                run.projected = {key: str(value) for key, value in data.items()}
                if p.operator:
                    run.calculated = str(data[p.result])
                    run.trail.append("compute")
                if len(data) == 1 and (p.operator or run.binding.approved or run.lookup):
                    run.single_output = str(next(iter(data.values())))
                # Keep the identifier in the evidence for grid disambiguation. Never expose unused columns.
                lookup = {p.match: row[p.match]} if p.match else {}
                pairs = [f"{k} = {v}" for k, v in (lookup | data).items()]
                evidence = " · ".join(pairs)
                ensure(safe(evidence, 400), "UNSAFE_RESULT")
                run.facts.append(evidence)
        if p.destination == "report":
            with telemetry.observe("report", "tool", payload={"values": data, "facts": run.facts[:]}) as log:
                result = self._finish(run, "reported", report=data or {"excerpts": list(run.facts)})
                log["payload"] = result["report"]
                return result
        run.stage = "target"
        if run.binding.recording:
            run.total = len(run.binding.recording.actions)
            run.stage = "review"
            with telemetry.observe("browser.bind", "tool", payload={"columns": run.binding.recording.columns}) as log:
                log["payload"] = data
                return run.command("bind", params=data)
        return run.command("switch")

    def _mapped_decision(self, run, view, mapping):
        run.mapping_key = ""
        if not mapping or not run.projected or not view.fields or any(f.line for f in view.fields):
            return None
        schema = [(f.label, f.options) for f in view.fields]
        run.mapping_key = digest([run.owner, run.agent, run.version, mapping, list(run.projected), view.group, schema])
        with self.lock:
            expires, slots = self.mappings.get(run.mapping_key, (0, ()))
        if expires <= monotonic():
            return None
        edits = [Edit(field=i, key="", evidence=len(run.facts), value=value)
                 for i, value in zip(slots, run.projected.values(), strict=True)]
        changed = [edit for edit in edits if view.fields[edit.field].current != edit.value]
        return Decision(action="edit" if changed else "unchanged", control=-1, evidence=[],
                        quantity="", edits=changed or edits)

    def _decide(self, session, run, view, mapping):
        ensure(view.pane == run.stage and len(run.trail) < MAX_ACTIONS, "STEP_LIMIT")
        command = {"goal": run.goal, "page": view.model_dump(), "facts": run.facts,
                   "plan": run.binding.plan.model_dump(), "history": run.trail, "lookup": run.lookup,
                   "next_gate": "Propose edits for extension authorization" if run.stage == "target" else "Read evidence"}
        decision = self._mapped_decision(run, view, mapping)
        for attempt in range(2):
            if decision is None or attempt:
                decision = self.factory.learning.provider(self.factory.advisor.observe, command, run.until)
            if monotonic() >= run.until:
                return self._finish(run, "expired")
            action = decision.action
            if action in ("ambiguous", "teach"):
                return self._finish(run, action)
            if action in ("wait", "missing"):
                if "wait" in run.trail:
                    return self._finish(run, "missing")
                run.trail.append("wait")
                return run.command("wait")
            try:
                if action in ("reveal", "up", "down"):
                    if action == "reveal":
                        ensure(0 <= decision.control < len(view.controls), "INVALID_CONTROL")
                        label = view.controls[decision.control]
                        ensure(view.controls.count(label) == 1, "AMBIGUOUS_FIELD")
                    else:
                        ensure(getattr(view, action), "NO_SCROLL")
                        label = ""
                    key = digest([view.model_dump(), action, label])
                    ensure(key not in run.visited, "NO_PROGRESS")
                    run.visited.add(key)
                    run.trail.append(action + " " + label)
                    return run.command(action, control=decision.control, label=label)
                if action == "read" and run.stage == "source":
                    indices = decision.evidence
                    ensure(0 < len(indices) <= 8 and len(indices) == len(set(indices)) and
                           all(1 <= i <= len(view.excerpts) for i in indices), "INVALID_EVIDENCE")
                    run.facts = [view.excerpts[i - 1] for i in indices]
                    run.trail.append(action)
                    break
                ensure(action in ("edit", "unchanged") and run.stage == "target" and view.fields,
                       "NO_EDITABLE_CONTROLS")
                task = ReviewedTask(goal=run.goal, excerpts=run.facts, fields=view.fields)
                plan = validate_plan(task, Proposal(reason="ready", edits=decision.edits),
                                     calculated=run.calculated, unchanged=action == "unchanged")
                if run.single_output:
                    ensure(any(e.evidence == len(run.facts) and e.value == run.single_output for e in plan.edits),
                           "EXPECTED_VERIFIED_OUTPUT")
                if action == "unchanged":
                    return self._finish(run, action)
                if run.mapping_key and len(run.projected) == len(plan.edits):
                    by_value = {e.value: e.field for e in plan.edits if e.evidence == len(run.facts)}
                    if len(by_value) == len(plan.edits) and set(by_value) == set(run.projected.values()):
                        run.slots = tuple(by_value[value] for value in run.projected.values())
                run.total = len(plan.edits)
                run.stage = "review"
                run.trail.append(action)
                return run.command("review", edits=[e.model_dump() for e in plan.edits],
                                   calculated=run.calculated, facts=run.facts[:])
            except ValueError as exc:
                if str(exc) in ("AMBIGUOUS_FIELD", "AMBIGUOUS_ROW"):
                    return self._finish(run, "ambiguous")
                if attempt:
                    return self._finish(run, "teach" if str(exc) in ("NO_PROGRESS", "NO_EDITABLE_CONTROLS")
                                        else "unsupported")
                command["feedback"] = str(exc)[:60] if type(exc) is ValueError else "INVALID_DECISION"
        catalog = self.factory.learning.catalog()
        _, schema, rows = self.factory.source(session, catalog, run.binding.plan.feed)
        ensure(schema == run.binding.schema_id, "SOURCE_CHANGED")
        return self._data(session, run, catalog, rows, decision.quantity)

    def step(self, session, event: RunEvent):
        with self.lock:
            run = self.active.get((owner(session), event.run))
            if run is None or run.busy or run.seq != event.seq:
                raise Conflict
            run.busy = True
        try:
            with privacy_scope(run.privacy), self._trace(session, run, event) as record:
                # Browser edits happen in the extension. Only report its acknowledged count, never guess DOM values.
                if event.action in ("complete", "fail") and run.stage == "applying":
                    name = "browser.recorded" if run.binding.recording else "browser.edit"
                    with telemetry.observe(name, "tool", payload={"expected": run.total}) as client:
                        client.update(payload={"reported": event.done, "reason": event.reason},
                                      outcome="ok" if event.action == "complete" and event.done == run.total else "error")
                command = self._step(session, event, run)
                self._trace_result(record, command)
                return command
        finally:
            with self.lock:
                run.busy = False

    def _step(self, session, event, run):
        try:
            if monotonic() >= run.until:
                return self._finish(run, "expired")
            if event.action == "cancel":
                return self._finish(run, "cancelled")
            if event.action == "fail":
                return self._finish(run, event.reason or "interrupted", min(event.done, run.total))
            if run.stage == "applying" and event.action == "complete" and event.done == run.total:
                return self._finish(run, "verified", event.done)
            if event.action == "observe" and run.stage in ("source", "target"):
                with self.factory.learning.budget(session):
                    run.seq += 1
                    return self._decide(session, run, event.view, event.mapping)
            if event.action != "approve" or run.stage != "review":
                raise Conflict
            # Revalidate the exact agent and connector snapshot immediately before issuing a
            # one-use grant. Deleting a saved workflow also invalidates its pending review.
            self.store.get(run.owner, run.agent, run.version)
            if run.snapshot:
                catalog = self.factory.learning.catalog()
                _, schema, rows = self.factory.source(session, catalog, run.binding.plan.feed)
                if schema != run.binding.schema_id or digest(rows) != run.snapshot:
                    return self._finish(run, "changed")
            run.seq += 1
            # Reporting the source of consent does not bypass any server recheck.
            run.authorization = event.authorization or "manual"
            run.stage = "applying"
            return run.command("apply")
        except (ValueError, KeyError, TypeError) as error:
            return self._finish(run, self._reason(error))
        except Unavailable:
            return self._finish(run, "interrupted")
