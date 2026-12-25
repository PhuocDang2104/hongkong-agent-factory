from dataclasses import dataclass

from factory.application.ports.workspace import Planner
from factory.application.services.teaching import Learning, Unavailable
from factory.domain.sheets import ensure
from factory.domain.workspace import Check, PlanInput, fingerprint, orders, validate_steps, verify_plan
from factory.sovereign.recorder import Conflict


@dataclass
class Playback:
    release: str
    ticket: str
    verified: bool = False


class Workspace:
    def __init__(self, learning: Learning, planner: Planner):
        self.learning, self.planner = learning, planner

    def sources(self):
        return orders(self.learning.catalog())

    def _execute(self, task: PlanInput, catalog):
        validate_steps(task.demonstration)
        source = orders(catalog)
        if source["revision"] != task.revision:
            raise Conflict
        plan, info = self.learning.provider(self.planner.plan, task, source["orders"])
        try:
            verify_plan(task, source["orders"], plan)
            row = info["row"]
            expected = task.message.model_dump()
            if plan.delta is None:
                ensure(row is None, "UNSAFE_STOP")
            else:
                po = next(r for r in source["orders"] if r["code"] == plan.order)
                ensure(row == expected | {"amount": po["amount"], "delta": plan.delta}, "BAD_ROW")
        except ValueError:
            raise Unavailable("INVALID_PROPOSAL") from None
        return {**plan.model_dump(), "revision": task.revision, "model": info["model"], "row": row,
                "requestId": info["request_id"], "factory": info["factory"]}

    def plan(self, session, task: PlanInput):
        catalog = self.learning.catalog()
        if task.job:
            with self.learning.lock:
                job = self.learning.current(session).job
                if not job or job.id != task.job or job.phase != "APPLIED":
                    raise Conflict
                job.verify(catalog)
                job.verify_run()
                binding = job.view().get("factory")
                if not binding or binding["recipe"] != task.demonstration:
                    raise Conflict
        result = self._execute(task, catalog)
        if task.job:
            with self.learning.lock:
                if (self.learning.current(session).job is not job
                        or binding["digest"] != result["factory"]["digest"]
                        or binding["release"] != result["factory"]["release"]):
                    raise Conflict
            result["factory"]["recording"] = task.job
        if result["row"]:
            # Keep only a session-bound hash, never the operator's message, amounts or frames.
            release = result["factory"]["digest"]
            ticket = fingerprint(task.demonstration, task.revision, result["row"], release)
            with self.learning.lock:
                runs = self.learning.current(session).playback
                runs[result["requestId"]] = Playback(release, ticket)
                if len(runs) > 128:
                    runs.popitem(last=False)
        return result

    def canvas(self, session, run: str):
        with self.learning.lock:
            binding = self.learning.current(session).playback.get(run)
            if not binding or not binding.verified:
                raise Conflict
        return self.learning.provider(self.planner.canvas, binding.release) | {"run": run}

    def check(self, session, check: Check, *, retain: bool = True):
        validate_steps(check.steps)
        row = check.row.model_dump()
        ensure(check.row.model_dump(include={"invoice", "code", "billed"}) == check.message.model_dump(),
               "BAD_MESSAGE")
        if check.run:
            if self.learning.catalog()["revision"] != check.revision:
                raise Conflict
            with self.learning.lock:
                binding = self.learning.current(session).playback.get(check.run)
                if not binding:
                    raise Conflict
                release, ticket = binding.release, binding.ticket
                ensure(ticket == fingerprint(check.steps, check.revision, row, release), "RESULT_MISMATCH")
                binding.verified = True
        else:
            # Human samples and explicit takeovers have no replay receipt. Check them against the same release.
            result = self._execute(PlanInput(revision=check.revision, message=check.message,
                                             demonstration=check.steps, duplicate=False), self.learning.catalog())
            ensure(result["row"] == row, "RESULT_MISMATCH")
            release = result["factory"]["digest"]
            ticket = fingerprint(check.steps, check.revision, row, release)
        if retain:
            with self.learning.lock:
                verified = self.learning.current(session).verified
                verified[ticket] = check
                verified.move_to_end(ticket)
                if len(verified) > 128:
                    verified.popitem(last=False)
        return {"row": row, "revision": check.revision, "program": release, "fingerprint": ticket}
