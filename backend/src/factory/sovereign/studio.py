"""Compile a reviewed Pip brief for the public Studio sandbox."""
from graphlib import TopologicalSorter
from time import monotonic

from factory.application.ports.studio import Definition, FactoryDraft, Graph
from factory.domain.workflow import digest
from .recorder import Conflict, Job


SOURCES = {"input", "x", "facebook", "rss", "apify", "linkedin", "stt", "ocr", "vnSocial", "smartbotIn",
           "textInput", "imageInput"}


def compile_canvas(plan: dict) -> dict:
    skills = plan["skills"]
    sources = [s for s in skills if s in SOURCES] or ["operation"]
    steps = [s for s in skills if s not in SOURCES and s != "model"]
    if "model" in skills and "analyze" not in steps:
        raise ValueError("A model requires a novelty step")
    if "filter" in steps and not (plan["keywords"].strip(" ,") and len(plan["keywords"]) <= 240):
        raise ValueError("Missing filter keywords")
    if "limit" in steps and not (plan["limit"].isascii() and plan["limit"].isdecimal()
                                 and 1 <= int(plan["limit"]) <= 100):
        raise ValueError("Invalid row limit")
    nodes, edges = [], []

    def add(skill, column, row):
        data = {"skill": skill}
        if skill == "filter":
            data["text"] = plan["keywords"]
        if skill == "apify":
            platform = plan.get("platform", "board")
            if platform not in ("board", "x", "facebook", "linkedin", "social"):
                raise ValueError("Invalid Apify platform")
            data["text"] = platform
        if skill == "limit":
            data["text"] = str(int(plan["limit"]))
        if skill == "output":
            data["label"] = plan["spec"]["title"]
        if skill in {"smartbotIn", "smartbotReply", "smartbotNotify"}:
            data["channel"] = "Zalo"
        # Studio uses the HITL id prefix to find an attached approval during edits.
        key = "hitl-review" if skill == "hitl" else skill
        nodes.append({"id": key, "type": "skill", "data": data,
                      "position": {"x": column * 222, "y": row * 164}})
        return key

    previous = [add(source, 0, i) for i, source in enumerate(sources)]
    center = (len(sources) - 1) / 2
    for column, skill in enumerate([*steps, "output"], 1):
        key = add(skill, column, center)
        if skill == "analyze" and "model" in skills:
            previous.append(add("model", column, center + 1))
        edges.extend({"id": f"{parent}>{key}", "source": parent, "target": key} for parent in previous)
        previous = [key]
    return Graph(nodes=nodes, edges=edges).model_dump(exclude_none=True)


class StudioProject(Job):
    """Use the Factory assembly and risk gates. Creating a draft grants no release approval."""

    def __init__(self, project, brief, plan):
        self.started = monotonic()
        self.checkpoints = []
        spec = Definition.model_validate(plan["spec"]).model_dump()
        workflow = compile_canvas(plan)
        locks = [{"skill": n["data"]["skill"], "version": 1} for n in workflow["nodes"]]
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
            "locked_skills": [node.data.skill for node in graph.nodes] == [
                lock["skill"] for lock in compiled["skill_lock"]],
        }
        return {"passed": all(checks.values()), "checks": checks}

    def draft(self):
        for action in ("CONFIRM", "PROPOSE", "TEST"):
            self.advance(action)
        self.verify_run()
        return FactoryDraft(id=self.id, digest=self.compiled["digest"], phase=self.phase,
                            graph=self.artifacts["Nova"]["value"]).model_dump(exclude_none=True)
