"""Compile a reviewed Pip brief for the public Studio sandbox."""
from graphlib import TopologicalSorter
from time import monotonic

from factory.application.ports.studio import Definition, FactoryDraft, Graph
from factory.domain.workflow import digest
from .recorder import Conflict, Job


class StudioProject(Job):
    """Use the Factory assembly and risk gates. Creating a draft grants no release approval."""

    def __init__(self, project, brief, plan):
        self.started = monotonic()
        self.checkpoints = []
        spec = Definition.model_validate(plan["spec"]).model_dump()
        workflow = Graph.model_validate(plan["graph"]).model_dump(exclude_none=True)
        locks = [{"skill": n["data"]["skill"], "version": 1, "config": digest(n["data"])} for n in workflow["nodes"]]
        compiled = {"kind": "studio", "query": brief, "workflow": workflow, "skill_lock": locks,
                    "policy_version": "studio-sandbox@1", "decision_model": plan["model"],
                    "without_llm": False, "required_permissions": []}
        self.start({"project": project}, spec | {"digest": digest([project, spec])}, compiled,
                   {"scope": "studio", "layout": spec["layout"]}, [])

    def event(self, job, role, status, artifact):
        super().event(job, role, status, artifact)
        if status == "DONE":
            self.checkpoints.append(monotonic() - self.started)

    def contract(self):
        return {"fields": self.spec["fields"], "layout": self.spec["layout"]}

    def acceptance(self):
        return {"cases": ["typed_fields", "connected_output", "review_before_output"]}

    def verify_assembly(self, compiled):
        if compiled != self.compiled:
            raise Conflict

    def test(self, compiled):
        graph = Graph.model_validate(compiled["workflow"])
        parents = {node.id: set() for node in graph.nodes}
        for edge in graph.edges:
            parents[edge.target].add(edge.source)
        order = list(TopologicalSorter(parents).static_order())
        reachable = {"output"}
        for key in reversed(order):
            if key in reachable:
                reachable.update(parents[key])
        fields = self.spec["fields"]
        keys = {field["name"].strip().casefold() for field in fields}
        gates = [node.id for node in graph.nodes if node.data.skill == "hitl"]
        checks = {
            "typed_fields": len(keys) == len(fields) and "" not in keys and 1 <= len(keys) <= 14,
            "connected_output": reachable == parents.keys() and bool(parents["output"]),
            "review_before_output": all(parents[key] and order.index(key) < order.index("output") for key in gates),
            "locked_skills": [digest(node.data.model_dump(exclude_none=True)) for node in graph.nodes] == [
                lock["config"] for lock in compiled["skill_lock"]],
        }
        return {"passed": all(checks.values()), "checks": checks}

    def draft(self):
        for action in ("CONFIRM", "PROPOSE", "TEST"):
            self.advance(action)
        self.verify_run()
        return FactoryDraft(id=self.id, digest=self.compiled["digest"], phase=self.phase,
                            graph=self.artifacts["Nova"]["value"]).model_dump(exclude_none=True)
