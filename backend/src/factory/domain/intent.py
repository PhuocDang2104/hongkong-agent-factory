"""A revision's confirmed decisions and read-only effect analysis. Never grants execution authority."""
from graphlib import TopologicalSorter
from typing import Annotated, Literal

from pydantic import Field, model_validator

from .decision_set import DecisionSet
from .requirements import FIELDS, Origin, project_decisions
from .sheets import Strict

Identifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,100}$")]
ScopedParameter = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,100}\.[A-Za-z0-9_-]{1,100}$")]


class Fact(Strict):
    status: Origin
    detail: str = Field(max_length=420)
    revised: bool = False


class ParameterFact(Strict):
    """A confirmed setting, independent of the optional prose describing business logic."""
    value: bool | int | Annotated[str, Field(max_length=80)]
    unit: Identifier | Literal[""] = ""
    revision: int = Field(ge=1)
    decisionDigest: str = Field(pattern=r"^[a-f0-9]{64}$")


def _parameter_summary(facts: dict[str, ParameterFact]) -> Fact:
    details = [f"{key} set {fact.value} {fact.unit}".strip() for key, fact in sorted(facts.items())]
    return Fact(status="user", detail=" · ".join(details)[:420])


class Effect(Strict):
    skill: Identifier
    # A checkpoint belongs to a boundary. An empty anchor denotes the whole result.
    anchor: Identifier | Literal[""] = ""


class Choice(Effect):
    status: Literal["required", "waived", "uncertain"]


class Intent(Strict):
    decisions: dict[str, Fact] = Field(default_factory=dict, max_length=len(FIELDS))
    choices: list[Choice] = Field(default_factory=list, max_length=64)
    dismissed: list[Effect] = Field(default_factory=list, max_length=64)
    observed: list[Effect] | None = Field(default=None, max_length=96)
    parameterFacts: dict[ScopedParameter, ParameterFact] = Field(
        default_factory=dict, max_length=64, exclude_if=lambda facts: not facts)

    def with_parameter_edits(self, result: DecisionSet, revision: int) -> "Intent":
        """Replace only explicitly assigned settings. Keep authored notes verbatim."""
        if not result.ready:
            raise ValueError("Unresolved settings")
        facts = self.parameterFacts.copy()
        for claim in result.resolved:
            if claim.scope.condition != "*" or claim.op != "set" or claim.scope.revision + 1 != revision:
                raise ValueError("Invalid setting scope")
            key = f"{claim.scope.anchor}.{claim.scope.field}"
            facts[key] = ParameterFact(value=claim.value, unit=claim.unit, revision=revision,
                                       decisionDigest=result.decision_digest)
        decisions = self.decisions.copy()
        # The compatibility summary is replaceable only while it is still our projection.
        # A user can replace it with a requirement note between two confirmed edits.
        if "logic" not in decisions or self.parameterFacts and decisions["logic"] == _parameter_summary(self.parameterFacts):
            decisions["logic"] = _parameter_summary(facts)
        return self.model_copy(update={"parameterFacts": facts, "decisions": decisions})

    def with_decisions(self, result: DecisionSet, fields: dict[tuple[str, str], str]) -> "Intent":
        summary = project_decisions(result, fields)
        updates = {name: Fact(**values) for name, values in summary.items()}
        return self.model_copy(update={"decisions": self.decisions | updates})

    @model_validator(mode="after")
    def bounded(self):
        if set(self.decisions).difference(FIELDS):
            raise ValueError("Unknown requirement field")
        for items in (self.choices, self.dismissed, self.observed or []):
            if len(items) != len({(item.skill, item.anchor) for item in items}):
                raise ValueError("One current decision per effect and boundary")
        return self


# Facts about operators, independent of project titles, node names, languages and prompts.
# Absence from this table means no proof that an incoming property survives the operation.
PRESERVES = {
    "output": "*", "hitl": "*", "model": "*",
    "filter": ("unique", "parse", "extract"), "limit": ("unique", "parse", "extract"),
    "unique": ("parse", "extract"), "sort": ("unique", "parse", "extract"),
    "keep": ("unique", "parse", "extract"), "exclude": ("unique", "parse", "extract"),
}
# Only pure, argument-free transforms can be suggested autonomously. Adding a
# parameterized or external operation needs an explicit design conversation.
TRANSFORMS = {
    "unique": "One row per normalized whole line, keeping its first position.",
    "parse": "Trim whitespace around pipe-separated columns.",
    "extract": "Strip hashtags and collapse whitespace in text lines.",
}
TRACKER_TRANSFORMS = {
    "dedupe": "One record per contract ID.", "active": "Keep active suppliers only.",
    "waiting": "Only records needing follow-up.", "oldest": "Oldest first.",
    "byName": "Alphabetical supplier order.", "top3": "First three records.",
}


def manifests(skills):
    return {skill: {"provides": skill, "preserves": PRESERVES.get(skill, []),
                    "scope": "boundary" if skill == "hitl" else "rows"}
            for skill in sorted(skills)}


def review_boundaries(canvas):
    kinds = {node["id"]: node.get("skill") for node in canvas["steps"]}
    covered = set()
    for source, dest in canvas["links"]:
        if kinds.get(dest) == "hitl":
            covered.add(source)
        if kinds.get(source) == "hitl" and kinds.get(dest) == "output":
            covered.add(dest)
    return sorted(covered)


def summarize(canvas):
    """Propagate proven properties only. Merging two individually unique sets need not be unique."""
    nodes = {n["id"]: n for n in canvas["steps"]}
    parents = {key: [] for key in nodes}
    if not nodes or len(nodes) != len(canvas["steps"]):
        return {}
    for a, b in canvas["links"]:
        if a not in nodes or b not in nodes:
            return {}
        if nodes[a].get("skill") != "model":
            parents[b].append(a)
    try:
        order = list(TopologicalSorter(parents).static_order())
    except ValueError:
        return {}
    result, operations = {}, set()
    for key in order:
        node = nodes[key]
        inputs = parents[key]
        facts = result[inputs[0]].copy() if len(inputs) == 1 else set()
        kind = node.get("skill") or key
        ops = node.get("operators", [])
        for op in ([kind] if kind != "recipe" or not ops else []) + ops:
            operations.add(op)
            keeps = PRESERVES.get(op, ())
            if keeps != "*":
                facts.intersection_update(keeps)
            if op not in {"output", "model"}:
                facts.add(op)
        result[key] = facts
    return {"operations": sorted(operations), "at": {k: sorted(v) for k, v in result.items()},
            "covered": review_boundaries(canvas)}


def effect_for(canvas, edit):
    if edit["op"] == "add_step":
        return {"skill": edit["target"], "anchor": ""}
    anchor = edit["target"]
    # 'after the final producer' and 'before its only output' are the same cut.
    children = [b for a, b in canvas["links"] if a == anchor]
    if len(children) == 1 and any(s["id"] == children[0] and s.get("skill") == "output" for s in canvas["steps"]):
        if sum(b == children[0] for _, b in canvas["links"]) == 1:
            anchor = children[0]
    return {"skill": "hitl", "anchor": anchor}


def disposition(intent, effect):
    if effect in intent.get("dismissed", []):
        return "dismissed"
    return next((item["status"] for item in intent.get("choices", [])
                 if (item["skill"], item["anchor"]) == (effect["skill"], effect["anchor"])), None)


def available_edits(workflow):
    """Keep approval aliases, actual insertion points and the user's intent in one projection."""
    canvas = workflow["visible_canvas"]
    tracker_reviews = workflow.get("required_reviews", []) if "edit_targets" in workflow else None
    for edit in opportunities(canvas, tracker_reviews):
        status = disposition(workflow.get("intent", {}), effect_for(canvas, edit))
        if status not in {"waived", "dismissed"}:
            yield edit, "ask" if status == "uncertain" else "suggest"


def opportunities(canvas, tracker_reviews=None):
    """Enumerate structurally possible additions. The model still has to establish relevance."""
    tracker = tracker_reviews is not None
    kinds = {s["id"]: s.get("skill") for s in canvas["steps"]}
    if not tracker and (not all(kinds.values()) or "tableStep" in kinds.values()):
        return []
    summary = summarize(canvas)
    if not summary:
        return []
    reviews = set(tracker_reviews or summary["covered"])
    offers = []
    upload = "tableReport" in kinds.values()
    for key, kind in kinds.items():
        if key in reviews or kind in {"model", "hitl"}:
            continue
        if upload and ("hitl" in kinds.values() or kind not in {"tableReport", "output"}):
            continue
        offers.append({"op": "add_review", "target": key, "after": ""})
    if tracker:
        for name in sorted(TRACKER_TRANSFORMS.keys() - kinds.keys()):
            if name in {"oldest", "byName"} and kinds.keys() & {"oldest", "byName"}:
                continue
            offers.append({"op": "add_step", "target": name, "after": ""})
        return offers
    outputs = [key for key, kind in kinds.items() if kind == "output"]
    if len(outputs) != 1 or upload or any(s.get("typed") for s in canvas["steps"]):
        return offers
    output = outputs[0]
    sources = [a for a, b in canvas["links"] if b == output]
    if len(sources) != 1:
        return offers
    anchor = sources[0]
    # Never edit an already approved artifact downstream of its approval.
    if kinds[anchor] == "hitl" or sum(a == anchor for a, _ in canvas["links"]) != 1:
        return offers
    existing = set(summary["at"][output])
    for name in TRANSFORMS:
        if name in existing:
            continue
        # Simulate inserting the exact operator on the final wire. Reject
        # no-ops and any transform that loses a proven result property.
        key = "$candidate"
        candidate = {"steps": [*canvas["steps"], {"id": key, "skill": name}],
                     "links": [[a, key if b == output else b] for a, b in canvas["links"]] + [[key, output]]}
        new = set(summarize(candidate)["at"][output])
        protected = existing & (TRANSFORMS.keys() | {"hitl"})
        if name in new and protected <= new:
            offers.append({"op": "add_step", "target": name, "after": anchor})
    return offers
