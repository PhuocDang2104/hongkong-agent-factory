import hashlib
import json
from dataclasses import dataclass
from .cases import REQUIRED
from .policy import Policy
from .errors import require
from .runs import CaseRun

# A typed port specifies the complete set of permitted successor kinds.
PORTS = {
    "schedule": {"next": ["source"]},
    "source": {"next": ["verify", "overdue"]},
    "verify": {"missing": ["contact"], "complete": ["review_task"]},
    "contact": {"allowed": ["draft"], "disabled": ["internal_task"]},
    "draft": {"next": ["brief", "approval"]},
    "brief": {"next": ["approval"]},
    "approval": {"approved": ["inbox"]},
    "overdue": {"yes": ["internal_task"], "no": ["skip"]},
    "skip": {},
    "internal_task": {},
    "review_task": {},
    "inbox": {},
}


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def template(dataset="trade_hk", days=9, brief=False):
    kinds = ["schedule", "source"] + (
        ["overdue", "internal_task", "skip"]
        if dataset == "invoices"
        else ["verify", "contact", "draft"]
        + (["brief"] if brief else [])
        + ["approval", "inbox", "review_task", "internal_task"]
    )
    nodes, edges = [], []
    for k in kinds:
        cfg = {
            "schedule": {"time": "09:00"},
            "source": {"dataset": dataset},
            "overdue": {"days": days},
            "verify": {"required": list(REQUIRED[dataset])},
        }.get(k, {})
        nodes.append(dict(id=k, kind=k, config=cfg))
        for port, targets in PORTS[k].items():
            edges.append({"source": k, "port": port, "target": next(a for a in targets if a in kinds)})
    return {"nodes": nodes, "edges": edges}


@dataclass(frozen=True)
class WorkflowVersion:
    graph: dict
    model: str = "rules"

    @property
    def fingerprint(self):
        return digest(
            [
                self.graph,
                Policy.version,
                self.model,
                "registry-1",
                "tools-1",
                "suite-2",
                "fixtures-1",
                "hk-2026-v1",
            ]
        )

    def validate(self, partial=False):
        nodes = {n["id"]: n for n in self.graph["nodes"]}

        def check(test, node, code="INVALID_PORT"):
            require(test, code, 422, node)

        check(len(nodes) == len(self.graph["nodes"]) and len(nodes) <= 20, "source", "INVALID_NODES")
        outgoing = {key: {} for key in nodes}
        for e in self.graph["edges"]:
            a, b, p = e["source"], e["target"], e["port"]
            check(a in nodes and b in nodes and p not in outgoing[a], a)
            outgoing[a][p] = b
        start = [i for i, n in nodes.items() if n["kind"] == "schedule"]
        check(len(start) == 1, "schedule", "MISSING_TRIGGER")
        seen = set()

        def visit(i):
            check(i not in seen, i, "CYCLE")
            seen.add(i)
            k = nodes[i]["kind"]
            check(k in PORTS and set(outgoing[i]) <= set(PORTS[k]), i)
            if not partial:
                check(set(outgoing[i]) == set(PORTS[k]), i)
            allowed = {
                "schedule": {"time"},
                "source": {"dataset"},
                "overdue": {"days"},
                "verify": {"required"},
            }.get(k, set())
            check(set(nodes[i]["config"]) <= allowed, i, "INVALID_CONFIG")
            for p, j in outgoing[i].items():
                check(nodes[j]["kind"] in PORTS[k][p], i)
                visit(j)

        visit(start[0])
        check(len(nodes) == len(seen), next(iter(set(nodes) - seen), None), "ORPHAN")
        cfg = {n["kind"]: n["config"] for n in nodes.values()}
        if partial and ("source" not in cfg or not {"verify", "overdue"}.intersection(cfg)):
            return cfg
        ds = cfg["source"].get("dataset")
        check(isinstance(ds, str) and ds in REQUIRED, "source", "INVALID_DATASET")
        check(cfg["schedule"] == {"time": "09:00"}, "schedule", "INVALID_SCHEDULE")
        if ds == "invoices":
            d = cfg.get("overdue", {}).get("days")
            check(type(d) is int and 0 <= d <= 365, "overdue", "INVALID_DAYS")
        else:
            req = cfg.get("verify", {}).get("required")
            check(
                isinstance(req, list)
                and req
                and all(isinstance(k, str) and k in REQUIRED[ds] for k in req)
                and len(set(req)) == len(req),
                "verify",
                "INVALID_CHECKLIST",
            )
        return cfg

    def publish(self, report):
        self.validate()
        require(
            report and report["passed"] and report["digest"] == self.fingerprint, "RETEST_REQUIRED", 409
        )

    def evaluate(self, case):
        cfg = self.validate()
        require(case.dataset == cfg["source"]["dataset"], "DATASET_MISMATCH", 422)
        missing = case.missing(cfg.get("verify", {}).get("required"))
        steps = ["source"]
        if "overdue" in cfg:
            steps.append("overdue")
            state = "internal_task" if case.days > cfg["overdue"]["days"] else "SKIPPED"
        elif any(k not in REQUIRED[case.dataset] for k in case.documents):
            state = "manual_review"
        elif not missing:
            steps.append("verify")
            state = "review_task"
        elif not case.contact:
            steps += ["verify", "contact"]
            state = "internal_task"
        else:
            steps += ["verify", "contact", "draft"] + (["brief"] if "brief" in cfg else []) + ["approval"]
            state = "WAITING_APPROVAL"
        return CaseRun(state, tuple(steps), missing)
