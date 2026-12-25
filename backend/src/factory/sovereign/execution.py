"""Executable node adapters shared by the LangGraph runtime and isolated sandbox.

Pure nodes return JSON and proposed updates. The caller alone persists a checkpoint,
opens approval tickets, revalidates source versions and dispatches to the test outbox.
"""

from copy import deepcopy

from factory.domain.cases import CaseSnapshot
from factory.domain.errors import require
from factory.domain.workflow import digest

from . import procurement
from . import web_monitor as monitor
from .compiler import CONTROL, DIGESTS, DOC_PORTS
from .decision import DOCUMENT, LEDGER
from .examples import snapshot as fixture


def _empty():
    return {
        "rows": [], "drafts": [], "handoff": [], "evidence": [], "trace": [], "updates": {},
        "status": "OK",
    }


def merge_results(parts: list[dict]) -> dict:
    """Deterministic fan-in of independent cases and shared branch ancestors."""
    result = _empty()
    merged = {name: {} for name in ("rows", "evidence", "drafts", "handoff", "trace")}
    for part in parts:
        for name, index in merged.items():
            for entry in part[name]:
                if name == "trace":
                    key = entry["node_id"], tuple(entry.get("cases", []))
                elif name == "evidence":
                    key = entry["id"]
                elif name == "drafts":
                    key = entry["case_ref"], entry["channel"]
                else:
                    key = entry["case_ref"]
                require(key not in index or index[key] == entry, "RESULT_CONFLICT", 409)
                index[key] = entry
        result["updates"].update(part["updates"])
    for name, index in merged.items():
        result[name] = list(index.values())
    for priority in ("PARTIAL", "OK", "REVIEW", "NO_CHANGE"):
        if any(p["status"] == priority for p in parts):
            result["status"] = priority
            break
    if not parts:
        result["status"] = "REVIEW"
    return result


def _web(skill, config, value, snap):
    baseline = snap.get("baseline", {})
    if skill == "discover@1":
        value["items"] = monitor.discover(snap, config)
    elif skill == "fetch@1":
        value["items"] = monitor.fetch(value["items"], baseline)
    elif skill == "extract@1":
        value["items"] = monitor.extract(value["items"])
    elif skill == "compare@1":
        value["items"] = monitor.compare(value["items"], baseline)
    elif skill == "verify@1":
        value["rows"], value["evidence"] = monitor.verify(value["items"])
    elif skill == "update@1":
        value["status"], value["updates"] = monitor.update(value.pop("items"), baseline)
    elif skill in DIGESTS:
        # The fixture exercises the model boundary independently of the live summary adapter.
        value["digest_items"] = monitor.summarize(value["rows"])
    elif skill in monitor.CHANNELS:
        if config["enabled"] and value["digest_items"]:
            value["drafts"] = [monitor.compose(value["digest_items"], skill)]
    else:
        raise ValueError(skill)


def _tracker(skill, config, value, snap, parents):
    if skill in procurement.READERS:
        source = procurement.READERS[skill]
        value["source"] = source
        value["records"] = procurement.read(source, snap)
    elif skill == "join@1":
        readers = {p["source"]: p["records"] for p in parents}
        value["joined"] = procurement.join(snap, readers)
    elif skill == "reconcile@2":
        for item in value.pop("joined"):
            row, refs = procurement.reconcile(item, snap, config)
            value["rows"].append(row)
            value["evidence"].extend(refs)
    elif skill == "board@1":
        for row in value["rows"]:
            row["description"] = " · ".join([row["contract"], row["risk"], row["supplier"]])
        if not value["rows"] or all(r["decision"] == "REVIEW" for r in value["rows"]):
            value["status"] = "REVIEW"
    elif skill == "handoff@1":
        value["handoff"] = procurement.project(value["rows"])
    else:
        raise ValueError(skill)


def _nudger(skill, config, value, snap):
    if skill == "receive@1":
        value["received"] = procurement.receive(snap)
    elif skill == "eligibility@2":
        for item in value["received"]:
            row, refs = procurement.eligibility(item, snap, config)
            value["rows"].append(row)
            value["evidence"].extend(refs)
        if any(row["decision"] == "REVIEW" for row in value["rows"]):
            value["status"] = "REVIEW"
    elif skill == "nudge@1":
        inputs = {item["case_ref"]: item for item in value.pop("received")}
        for row in value["rows"]:
            if row["decision"] == "DRAFT":
                value["drafts"].append(procurement.reminder(row, inputs[row["case_ref"]]))
    else:
        raise ValueError(skill)


def _documents(skill, config, value, snap):
    if skill == "ocr@1":
        doc = snap.get("document") or {}
        valid = (doc.get("record_key") == "TF-1041" and doc.get("invoice") == "INV-72"
                 and doc.get("documents") in (["invoice"], ["invoice", "transport"])
                 and procurement.fresh(doc, snap["clock"]) and doc.get("version") in ("1", "2"))
        if valid:
            value["evidence"] = [procurement.evidence("smartreader", doc, " · ".join(doc["documents"]))]
            value["document"] = doc
        return
    if skill == "check@1":
        data = value.get("document", {})
        case = CaseSnapshot("TF-1041", "Trade", "trade_hk", int(data.get("version", 0)), True,
                            data.get("invoice"), 0, tuple(data.get("documents", [])))
        missing = case.missing()
        result = DOCUMENT.evaluate({
            "read": not config["compare"], "unverified": not bool(data),
            "missing": bool(missing), "complete": not missing,
        }, [ref["id"] for ref in value["evidence"]])
        value["rows"] = [{
            **result, "case_ref": case.id, "status": result["decision"].title(),
            "title": "Trade Finance · TF-1041",
            "revision": result["evidence_refs"][0] if data else None,
            "description": " · ".join(case.documents) if data else "Unverified",
            "missing": missing if data and config["compare"] else [],
        }]
        if result["decision"] == "REVIEW":
            value["status"] = "REVIEW"
        if result["decision"] == "REQUEST":
            value["message"] = case.reminder(missing)
        return
    row = value["rows"][0]
    route = {"HANDOFF": "complete", "REQUEST": "missing"}.get(row["decision"], "review")
    if DOC_PORTS[skill] != route:
        value["rows"] = []
        value["evidence"] = []
    elif skill != "observed@1":
        request = skill == "request@1"
        value["drafts"] = [{
            "case_ref": row["case_ref"], "revision": row["revision"], "channel": "internal_email",
            "target": "trade@bank.invalid" if request else "specialist@bank.invalid",
            "subject": "TF-1041 · " + ("Document request" if request else "Specialist review"),
            "body": value.get("message", "TF-1041 · Checklist complete. Please review the source record."),
            "evidence_refs": row["evidence_refs"],
        }]


def _ledger(skill, config, value, snap):
    # Each node consumes its typed predecessor. An exception cannot produce a sheet write.
    data = value["updates"]
    if skill == "message@1":
        data["message"] = deepcopy(snap["message"])
        msg = data["message"]
        data["refs"] = [f"message:{msg['invoice']}"]
        value["evidence"].append({"source": "message", "id": data["refs"][0], "record_key": msg["invoice"],
                                  "version": digest(msg), "observed_at": snap["clock"]})
    elif skill == "deduplicate@1":
        data["duplicate"] = data["message"]["invoice"] in snap["seen"]
    elif skill == "lookup.po@1":
        if data["duplicate"]:
            return "SKIPPED"
        matches = [o for o in snap["orders"] if o["code"] == data["message"]["code"]]
        data["missing"] = len(matches) != 1
        if not data["missing"]:
            order = matches[0]
            data["amount"] = order["amount"]
            data["refs"].append("order:" + order["code"])
            value["evidence"].append({"source": "orders", "id": data["refs"][-1], "record_key": order["code"],
                                      "version": digest(order), "observed_at": snap["clock"]})
    elif skill == "subtract@1":
        if "amount" not in data:
            return "SKIPPED"
        diff = data["message"]["billed"] - data["amount"]
        data["delta"] = -diff if config["reverse"] else diff
    elif skill == "ledger.row@1":
        msg = data["message"]
        facts = {"duplicate": data["duplicate"], "missing": data.get("missing", False),
                 "balanced": data.get("delta") == 0, "difference": "delta" in data}
        verdict = LEDGER.evaluate(facts, data["refs"])
        if verdict["decision"] != "MATCH":
            value["status"] = "REVIEW"
        if "delta" in data:
            data["row"] = msg | {"amount": data["amount"], "delta": data["delta"]}
        value["rows"].append({"case_ref": msg["invoice"], **verdict, **data.get("row", {})})
    return "COMPLETED"


def run_step(compiled: dict, node_id: str, values: dict, snapshot: dict) -> dict:
    """Consume only incoming edges, never unconnected or sibling values in graph state."""
    graph = compiled["workflow"]
    node = next((n for n in graph["nodes"] if n["id"] == node_id), None)
    require(node and node_id in compiled["order"], "NODE_NOT_COMPILED", 422)
    skill, config = node["skill"], node["config"]
    require(any(lock["skill"] == skill for lock in compiled["skill_lock"]), "LOCK_MISSING", 403)
    keys = [e["source"] for e in graph["edges"] if e["target"] == node_id]
    require(all(key in values for key in keys), "WAITING_FOR_INPUT", 409)
    parents = [values[key] for key in keys]
    if skill == "output@1" or len(parents) > 1:
        value = merge_results(parents)
    else:
        value = deepcopy(parents[0]) if parents else _empty()
    status = "COMPLETED"
    if skill in CONTROL:
        status = {
            "approval@1": "WAITING_APPROVAL", "recheck@1": "PENDING_RECHECK",
            "queue@1": "BLOCKED_UNTIL_APPROVAL",
        }[skill] if value["drafts"] else "SKIPPED"
    elif skill != "output@1":
        if compiled["kind"] == "web":
            _web(skill, config, value, snapshot)
        elif compiled["kind"] == "tracker":
            _tracker(skill, config, value, snapshot, parents)
        elif compiled["kind"] == "nudger":
            _nudger(skill, config, value, snapshot)
        elif compiled["kind"] == "ledger":
            status = _ledger(skill, config, value, snapshot)
        elif compiled["kind"] == "documents":
            _documents(skill, config, value, snapshot)
        if ((skill in DOC_PORTS and not value["rows"])
                or (skill in monitor.CHANNELS and not value["drafts"])):
            status = "SKIPPED"
    trace = {
        "node_id": node_id, "skill": skill, "mode": "FIXTURE", "status": status,
        "evidence_refs": [item["id"] for item in value["evidence"]],
        "cases": [item["case_ref"] for item in value["rows"]],
    }
    if compiled["kind"] == "tracker":
        trace["cases"] = [item["case_ref"] for item in snapshot.get("cases", [])]
    value["trace"].append(trace)
    return value


def execute(compiled: dict, snapshot: dict | None = None) -> dict:
    if snapshot is None:
        snapshot = fixture(compiled["kind"])
    values = {}
    for node_id in compiled["order"]:
        values[node_id] = run_step(compiled, node_id, values, snapshot)
    return values["output"]


def sandbox(compiled: dict) -> dict:
    """Regressions run against the candidate graph, including changed node settings."""
    scenarios = {
        "ledger": ("default", "lower", "equal", "missing", "ambiguous", "duplicate"),
        "web": ("default", "no_change", "b_offline", "conflict", "redirect", "injection", "save_failed"),
        "tracker": ("default", "p024_changed", "p024_ready", "missing_risk", "missing_email"),
        "nudger": ("default", "wait_4", "wait_5", "repeat_2", "repeat_3", "new_reply",
                   "missing_calendar", "missing_email", "p024_changed"),
        "documents": ("default", "complete", "uncertain"),
    }
    kind = compiled["kind"]
    cases = []
    preview = None
    for scenario in scenarios[kind]:
        snap = fixture(kind, scenario)
        result = execute(compiled, snap)
        if preview is None:
            preview = result
        cases.append({
            "scenario": scenario, "status": result["status"],
            "decisions": [r["decision"] for r in result["rows"]],
            "drafts": len(result["drafts"]), "passed": _assertions(compiled, scenario, result, snap),
        })
    return {
        "passed": all(c["passed"] for c in cases), "digest": digest([compiled["digest"], cases]),
        "cases": cases, "preview": preview, "mode": "FIXTURE", "sent": 0,
    }


def _assertions(compiled, scenario, result, snap):
    rows = {r["case_ref"]: r["decision"] for r in result["rows"]}
    configs = {node["skill"]: node["config"] for node in compiled["workflow"]["nodes"]}
    if any(not row["evidence_refs"] and row["decision"] != "REVIEW" for row in result["rows"]):
        return False
    if any(d["target"] != "sandbox-telegram" and not d["target"].endswith("@bank.invalid")
           for d in result["drafts"]):
        return False
    if compiled["kind"] == "ledger":
        expected = {"missing": "MISSING", "ambiguous": "MISSING", "duplicate": "DUPLICATE",
                    "equal": "MATCH"}.get(scenario, "REVIEW")
        row = result["updates"].get("row")
        if rows != {snap["message"]["invoice"]: expected} or result["drafts"] or result["handoff"]:
            return False
        if expected in {"MISSING", "DUPLICATE"}:
            return row is None
        delta = {"default": 72000, "lower": -5000, "equal": 0}[scenario]
        return row == (snap["message"] | {"amount": 8319000,
                                          "delta": -delta if configs["subtract@1"]["reverse"] else delta})
    if compiled["kind"] == "tracker":
        confirmed = configs["reconcile@2"]["rules_confirmed"]
        expected = {"P-017": "READY_TO_SIGN", "P-024": "WAITING", "P-031": "BLOCKED", "P-046": "REVIEW"}
        if scenario in {"missing_risk", "p024_changed"}:
            expected["P-024"] = "REVIEW"
        if scenario == "p024_ready":
            expected["P-024"] = "READY_TO_SIGN"
        if not confirmed:
            expected.update({"P-017": "REVIEW", "P-024": "REVIEW"})
        return rows == expected and not result["drafts"]
    if compiled["kind"] == "nudger":
        cfg = configs["eligibility@2"]
        wait = {"wait_4": 4, "wait_5": 5}.get(scenario, 8)
        since = {"repeat_2": 2, "repeat_3": 3}.get(scenario, 366)
        eligible = (scenario not in {"missing_calendar", "missing_email", "new_reply", "p024_changed"}
                    and wait >= cfg["wait_days"] and since >= cfg["repeat_days"])
        return len(result["drafts"]) == int(eligible) and (rows.get("P-024") == "DRAFT") == eligible
    if compiled["kind"] == "documents":
        expected = {"default": "REQUEST", "complete": "HANDOFF", "uncertain": "REVIEW"}[scenario]
        if not configs["check@1"]["compare"] and scenario != "uncertain":
            expected = "OBSERVED"
        return rows.get("TF-1041") == expected and len(result["drafts"]) == int(expected in ("REQUEST", "HANDOFF"))
    university = configs["discover@1"]["university_only"]
    if scenario in ("b_offline", "save_failed"):
        return (result["status"] == "PARTIAL"
                and result["updates"]["baseline"]["B-18"] == snap["baseline"]["B-18"])
    if scenario == "no_change":
        return not result["drafts"] and result["status"] == "NO_CHANGE"
    if scenario == "conflict" and not university:
        return rows.get("B-18") == rows.get("C-09") == "REVIEW"
    if scenario == "default":
        enabled = sorted(channel for skill, (channel, _) in monitor.CHANNELS.items()
                         if configs.get(skill, {}).get("enabled"))
        expected = {"B-18": "UPDATED"} if university else {"A-41": "NEW", "B-18": "UPDATED", "C-09": "DUPLICATE"}
        return rows == expected and sorted(d["channel"] for d in result["drafts"]) == enabled
    return all("ignore" not in d["body"].lower() for d in result["drafts"])
