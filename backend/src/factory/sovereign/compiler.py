"""Typed, versioned, closed-world workflow compiler for the staged desk runtime."""

from collections import defaultdict
from copy import deepcopy
from dataclasses import dataclass
from graphlib import CycleError, TopologicalSorter
import re

from factory.domain.errors import Rejected, require
from factory.domain.workflow import digest
from .decision import ARTICLE, DOCUMENT, LEDGER, NUDGE, SUPPLIER


@dataclass(frozen=True)
class Skill:
    inputs: tuple[str, ...]
    output: str
    tool: str
    ports: tuple[str, ...] = ("next",)
    permissions: tuple[str, ...] = ()
    children: tuple[str, ...] = ()
    fallback: tuple[str, ...] = ()
    model: str = "rules@1"
    uses_llm: bool = False
    remote: bool = False


def reader(schema, tool):
    return Skill((), schema, tool, permissions=(tool,))


# Port types are identifiers of complete contracts, not storage primitives.
# In particular, risk and supplier identifiers are *not* interchangeable.
CATALOG = {
    "message@1": Skill((), "sheet.message", "sample.message@1"),
    "deduplicate@1": Skill(("sheet.message",), "sheet.unique", "invoice.unique@1"),
    "lookup.po@1": Skill(("sheet.unique",), "sheet.amounts", "sample.lookup@1"),
    "subtract@1": Skill(("sheet.amounts",), "sheet.delta", "amount.subtract@1"),
    "ledger.row@1": Skill(("sheet.delta",), "observation", "sandbox.row@1"),
    "discover@1": reader("web.feeds", "feeds.read@1"),
    "fetch@1": Skill(("web.feeds",), "web.articles", "pages.read@1", permissions=("pages.read@1",)),
    "extract@1": Skill(("web.articles",), "web.excerpts", "text.extract@1"),
    "compare@1": Skill(("web.excerpts",), "web.changes", "hash.compare@1"),
    "verify@1": Skill(("web.changes",), "web.verified", "claims.verify@1"),
    "update@1": Skill(("web.verified",), "web.knowledge", "memory.update@1",
                      permissions=("memory.update@1",)),
    "digest@1": Skill(("web.knowledge",), "web.digest", "digest.template@1"),
    "gmail.draft@1": Skill(("web.digest",), "draft", "gmail.compose@1"),
    "telegram.draft@1": Skill(("web.digest",), "draft", "telegram.compose@1"),
    "ariba@1": reader("contract", "ariba.read@1"),
    "risk@2": reader("risk", "risk.read@2"),
    "supplier@1": reader("supplier", "supplier.read@1"),
    "mail@1": reader("contact", "mail.read@1"),
    "join@1": Skill(("contract", "risk", "supplier", "contact"), "joined", "join.keys@1"),
    "reconcile@2": Skill(("joined",), "status", "risk.read@2", permissions=("risk.read@2",)),
    "board@1": Skill(("status",), "board", "board.project@1"),
    "handoff@1": Skill(("board",), "handoff", "project.waiting@1"),
    "receive@1": reader("waiting", "handoff.read@1"),
    "eligibility@2": Skill(("waiting",), "eligible", "contact.check@1",
                           permissions=("calendar.read@1", "mail.read@1", "directory.read@1")),
    "nudge@1": Skill(("eligible",), "draft", "internal.compose@1"),
    "ocr@1": reader("document.text", "smartreader.ocr@1"),
    "check@1": Skill(("document.text",), "document.checked", "checklist.compare@1",
                     ports=("missing", "complete", "review")),
    "request@1": Skill(("document.checked",), "draft", "supplement.compose@1"),
    "referral@1": Skill(("document.checked",), "draft", "specialist.compose@1"),
    "observed@1": Skill(("document.checked",), "observation", "show.observations@1"),
    "approval@1": Skill(("draft",), "review.ticket", "human.approve@1"),
    "recheck@1": Skill(("review.ticket",), "rechecked", "source.recheck@1"),
    "queue@1": Skill(("rechecked",), "pending", "queue.intent@1"),
    "output@1": Skill(("pending", "handoff", "observation"), "run.result", "results.show@1", ()),
    # Explicit fixture metadata exercises both nested and fallback restrictions.
    "summarize@1": Skill(("web.knowledge",), "web.digest", "vnpt.summarize@1",
                         model="summary.fixture@1", uses_llm=True),
    "smart.digest@1": Skill(("web.knowledge",), "web.digest", "digest.compose@1",
                           children=("summarize@1",), fallback=("digest@1",)),
    "backup.digest@1": Skill(("web.knowledge",), "web.digest", "digest.backup@1",
                            children=("digest@1",), fallback=("summarize@1",)),
}

FIELDS = {
    "subtract@1": {"reverse": False},
    "discover@1": {"university_only": False},
    "gmail.draft@1": {"enabled": True},
    "telegram.draft@1": {"enabled": True},
    "reconcile@2": {"rules_confirmed": True},
    "eligibility@2": {"wait_days": 5, "repeat_days": 3},
    "check@1": {"compare": True},
}
DEFAULTS = {
    "ledger": {"reverse": False},
    "web": {"university_only": False, "gmail": True, "telegram": True},
    "tracker": {"rules_confirmed": True},
    "nudger": {"wait_days": 5, "repeat_days": 3},
    "documents": {"compare": True},
}
SKILLS = {
    "ledger": {"message": "message@1", "unique": "deduplicate@1", "lookup": "lookup.po@1",
               "difference": "subtract@1", "row": "ledger.row@1"},
    "web": {
        "discover": "discover@1", "fetch": "fetch@1", "extract": "extract@1", "compare": "compare@1",
        "verify": "verify@1", "update": "update@1", "digest": "digest@1", "gmail": "gmail.draft@1",
        "telegram": "telegram.draft@1",
    },
    "tracker": {
        "ariba": "ariba@1", "risk": "risk@2", "supplier": "supplier@1", "mail": "mail@1",
        "join": "join@1", "reconcile": "reconcile@2", "board": "board@1", "handoff": "handoff@1",
    },
    "nudger": {"receive": "receive@1", "eligibility": "eligibility@2", "nudge": "nudge@1"},
    "documents": {
        "ocr": "ocr@1", "check": "check@1", "request": "request@1",
        "referral": "referral@1", "observed": "observed@1",
    },
}
CONTROL = ("approval@1", "recheck@1", "queue@1")
DIGESTS = ("digest@1", "smart.digest@1", "backup.digest@1", "summarize@1")
DOC_PORTS = {"request@1": "missing", "referral@1": "complete", "observed@1": "review"}
DECISIONS = {"ledger": LEDGER, "web": ARTICLE, "tracker": SUPPLIER, "nudger": NUDGE, "documents": DOCUMENT}


def edge(source, target, port="next"):
    return {"source": source, "target": target, "port": port}


def workflow(kind: str, config: dict | None = None) -> dict:
    require(kind in DEFAULTS, "UNKNOWN_CAPABILITY", 422)
    require(config is None or isinstance(config, dict), "INVALID_CONFIG", 422)
    require(not set(config or {}) - set(DEFAULTS[kind]), "INVALID_CONFIG", 422)
    cfg = DEFAULTS[kind] | (config or {})
    nodes = []
    for key, skill in (SKILLS[kind] | {"output": "output@1"}).items():
        local = {name: cfg[name] for name in FIELDS.get(skill, {}) if name != "enabled"}
        if key in {"gmail", "telegram"}:
            local["enabled"] = cfg[key]
        nodes.append({"id": key, "skill": skill, "config": local})
    if kind == "ledger":
        edges = [edge(a["id"], b["id"]) for a, b in zip(nodes, nodes[1:])]
    elif kind == "web":
        keys = list(SKILLS[kind])[:-2]
        edges = [edge(a, b) for a, b in zip(keys, keys[1:])]
        for name in ("gmail", "telegram"):
            edges.extend([edge("digest", name), edge(name, "output")])
    elif kind == "tracker":
        edges = [edge(name, "join") for name in ("ariba", "risk", "supplier", "mail")]
        edges.extend([edge("join", "reconcile"), edge("reconcile", "board"),
                      edge("board", "handoff"), edge("handoff", "output")])
    elif kind == "documents":
        edges = [edge("ocr", "check")]
        for name in ("request", "referral", "observed"):
            edges.extend([edge("check", name, DOC_PORTS[SKILLS[kind][name]]), edge(name, "output")])
    else:
        edges = [edge("receive", "eligibility"), edge("eligibility", "nudge"), edge("nudge", "output")]
    return {"kind": kind, "nodes": nodes, "edges": edges}


def validate_config(skill: str, cfg: dict, key=None):
    require(isinstance(skill, str) and skill in CATALOG, "UNREGISTERED_SKILL", 422, key)
    defaults = FIELDS.get(skill, {})
    require(isinstance(cfg, dict) and set(cfg) == set(defaults), "INVALID_CONFIG", 422, key)
    for field, default in defaults.items():
        value = cfg[field]
        require(type(value) is type(default) and (type(value) is not int or 1 <= value <= 365),
                "INVALID_PARAMETER", 422, key)


def _validate(spec: dict, controls: bool):
    require(isinstance(spec, dict) and set(spec) == {"kind", "nodes", "edges"}, "WORKFLOW_SCHEMA", 422)
    kind, nodes, edges = spec["kind"], spec["nodes"], spec["edges"]
    require(isinstance(kind, str) and kind in DEFAULTS, "UNKNOWN_CAPABILITY", 422)
    require(isinstance(nodes, list) and 1 <= len(nodes) <= 32, "INVALID_NODES", 422)
    require(isinstance(edges, list) and len(edges) <= 64, "INVALID_EDGES", 422)
    by_id = {}
    allowed = {*SKILLS[kind].values(), "output@1"}
    if kind == "web":
        allowed.update(DIGESTS)
    if controls:
        allowed.update(CONTROL)
    for node in nodes:
        require(isinstance(node, dict) and set(node) == {"id", "skill", "config"}, "NODE_SCHEMA", 422)
        key, skill, cfg = node["id"], node["skill"], node["config"]
        require(isinstance(key, str) and re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,79}", key),
                "INVALID_NODE_ID", 422)
        require(key not in by_id, "DUPLICATE_NODE", 422, key)
        require(key not in {"run_id", "release_id", "source", "values", "parts", "result", "finish_run"},
                "RESERVED_NODE_ID", 422, key)
        require(isinstance(skill, str) and skill in allowed, "UNREGISTERED_SKILL", 422, key)
        require((key == "output") == (skill == "output@1"), "INVALID_OUTPUT", 422, key)
        validate_config(skill, cfg, key)
        by_id[key] = skill
    require("output" in by_id, "MISSING_OUTPUT", 422)
    if kind == "ledger":
        require(set(by_id.values()) == allowed - set(CONTROL), "INCOMPLETE_LEDGER", 422)
    parents = {key: [] for key in by_id}
    outgoing = defaultdict(set)
    targets = defaultdict(list)
    for link in edges:
        require(isinstance(link, dict) and set(link) == {"source", "target", "port"}
                and all(isinstance(v, str) for v in link.values()), "INVALID_EDGE", 422)
        a, b, port = link["source"], link["target"], link["port"]
        require(a in by_id and b in by_id and a not in parents[b], "INVALID_EDGE", 422)
        require(port in CATALOG[by_id[a]].ports, "INVALID_PORT", 422, a)
        parents[b].append(a)
        outgoing[a].add(port)
        targets[a].append(b)
        if by_id[b] in DOC_PORTS:
            require(port == DOC_PORTS[by_id[b]], "INVALID_CONDITION", 422, b)
    try:
        order = list(TopologicalSorter(parents).static_order())
    except CycleError as exc:
        raise Rejected("CYCLE", 422) from exc
    for key, skill in by_id.items():
        definition = CATALOG[skill]
        require(outgoing[key] == set(definition.ports), "UNTERMINATED_BRANCH", 422, key)
        if skill in CONTROL or definition.output == "draft":
            require(len(targets[key]) == 1, "AMBIGUOUS_APPROVAL_PATH", 422, key)
        incoming = [CATALOG[by_id[p]].output for p in parents[key]]
        if skill == "output@1":
            expected = set(definition.inputs)
            if not controls:
                expected.add("draft")
            require(incoming and set(incoming) <= expected, "APPROVAL_PATH_REQUIRED", 422, key)
        else:
            require(sorted(incoming) == sorted(definition.inputs), "PORT_SCHEMA_MISMATCH", 422, key)
    # Finite DAG + one sink + mandatory typed predecessors proves full connectivity.
    # Each protected edge must have its own ticket; no cloned reader or hidden extra sender.
    unique = [s for s in by_id.values() if s not in CONTROL]
    require(len(unique) == len(set(unique)), "DUPLICATE_SKILL", 422)
    return order


def _with_controls(spec):
    result = deepcopy(spec)
    skills = {n["id"]: n["skill"] for n in spec["nodes"]}
    links = []
    for link in spec["edges"]:
        source = link["source"]
        if CATALOG[skills[source]].output != "draft":
            links.append(link.copy())
            continue
        previous = source
        for skill in CONTROL:
            key = source + "_" + skill.split("@")[0]
            result["nodes"].append({"id": key, "skill": skill, "config": {}})
            links.append(edge(previous, key))
            previous = key
        links.append(edge(previous, link["target"]))
    result["edges"] = links
    return result


def _lock(skill, seen, stack, without_llm, offline, revoked):
    require(skill not in stack, "DEPENDENCY_CYCLE", 422, skill)
    if skill in seen:
        return
    require(skill in CATALOG, "UNREGISTERED_SKILL", 422, skill)
    item = CATALOG[skill]
    require(not {skill, item.tool, *item.permissions}.intersection(revoked), "REVOKED", 403, skill)
    require(not (without_llm and item.uses_llm), "LLM_FORBIDDEN", 403, skill)
    require(not (offline and item.remote), "OFFLINE_ONLY", 403, skill)
    for child in item.children + item.fallback:
        _lock(child, seen, stack | {skill}, without_llm, offline, revoked)
    seen[skill] = {
        "skill": skill, "tool": item.tool, "permissions": list(item.permissions),
        "input_schema": "+".join(item.inputs or ["none"]) + "@1",
        "output_schema": item.output + "@1",
        "provider": "VNPT" if item.tool.startswith(("vnpt.", "smartreader.")) else "ATOMS",
        "model": item.model, "uses_llm": item.uses_llm, "remote": item.remote,
        "mode": "FIXTURE", "children": list(item.children), "fallback": list(item.fallback),
    }


def compile_workflow(spec, *, without_llm=False, offline=False, revoked=(), downstream=()):
    require(type(without_llm) is bool and type(offline) is bool, "POLICY_SCHEMA", 422)
    compiled = isinstance(spec, dict) and isinstance(spec.get("nodes"), list) and any(
        isinstance(n, dict) and n.get("skill") in CONTROL for n in spec["nodes"]
    )
    _validate(spec, compiled)
    graph = deepcopy(spec) if compiled else _with_controls(spec)
    order = _validate(graph, True)
    locks = {}
    for node in graph["nodes"]:
        _lock(node["skill"], locks, set(), without_llm, offline, revoked)
    require(len(downstream) < 8, "CHAIN_TOO_LONG", 422)
    dependencies = []
    for child in downstream:
        require(isinstance(child, dict) and "workflow" in child, "INVALID_HANDOFF", 422)
        verified = compile_workflow(
            child["workflow"], without_llm=without_llm or child.get("without_llm", False),
            offline=offline or child.get("offline", False), revoked=revoked,
        )
        require(verified["kind"] == "nudger" and graph["kind"] == "tracker", "HANDOFF_SCHEMA", 422)
        require(not child.get("downstream"), "HANDOFF_SCHEMA", 422)
        pinned = compile_workflow(child["workflow"], without_llm=child.get("without_llm", False),
                                  offline=child.get("offline", False), revoked=revoked)
        # A deployed release adds desk/audit metadata. Compare exactly the compiled projection.
        require(all(child.get(k) == v for k, v in pinned.items()), "DOWNSTREAM_LOCK_CHANGED", 409)
        dependencies.append(pinned["digest"])
    require(len(dependencies) <= 1, "CHAIN_BRANCH", 422)
    model = DECISIONS[graph["kind"]]
    result = {
        "kind": graph["kind"], "workflow": graph, "order": order,
        "skill_lock": list(locks.values()),
        "required_permissions": sorted({p for item in locks.values() for p in item["permissions"]}),
        "decision_model": f"{model.name}@{model.version}",
        "without_llm": without_llm, "offline": offline, "downstream": dependencies,
        "policy_version": "sovereign@1",
    }
    return result | {"digest": digest(result)}
