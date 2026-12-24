from factory.application.ports.workspace import Planner, SampleRunner
from factory.application.services.teaching import Learning, Unavailable
from factory.domain.workspace import Check, PlanInput, checked_row, compile_recording, orders, validate_steps, verify_plan
from factory.sovereign.recorder import Conflict


class Workspace:
    def __init__(self, learning: Learning, runner: SampleRunner, planner: Planner):
        self.learning, self.runner, self.planner = learning, runner, planner

    def sources(self):
        return orders(self.learning.catalog())

    def plan(self, session, task: PlanInput):
        validate_steps(task.demonstration)
        source = self.sources()
        if source["revision"] != task.revision:
            raise Conflict
        with self.learning.budget(session):
            plan, usage = self.learning.provider(self.planner.plan, task, source["orders"])
        try:
            verify_plan(task, source["orders"], plan)
        except ValueError:
            raise Unavailable("INVALID_PROPOSAL") from None
        return {**plan.model_dump(), "revision": task.revision, "model": usage["model"],
                "requestId": usage["request_id"]}

    def check(self, session, check: Check, *, retain: bool = True):
        catalog = self.learning.catalog()
        if catalog["revision"] != check.revision:
            raise Conflict
        program, edit, plan = compile_recording(catalog, check)
        result = checked_row(check, self.runner.run(catalog, program, edit), plan)
        # Only the isolated agent library can use a retained demonstration.
        if not retain:
            return result
        with self.learning.lock:
            verified = self.learning.current(session).verified
            verified[result["fingerprint"]] = check
            verified.move_to_end(result["fingerprint"])
            if len(verified) > 128:
                verified.popitem(last=False)
        return result
