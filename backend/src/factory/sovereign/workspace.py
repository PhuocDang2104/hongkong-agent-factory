"""Offline runner for approved, synthetic Factory exports. No Enterprise DB or model access."""
import json
from functools import cache
from importlib.resources import files
from uuid import uuid4

from factory.domain.sheets import ensure
from factory.domain.workflow import digest
from factory.domain.workspace import Plan, PlanInput, replay_actions, validate_steps

from . import builder, examples, graphs

# Trust the reviewed QA exports as a whole, including the approval and proof run.
PINS = {
    "89e63c05d85142dd85d443c695677fb6a32daabf97edd6952ab7f0c3c81e0a40",
    "bf1838d2304c1a3a90cd25dffd2ff447a9b77eb113704d9346de134d1cc490b1",
}


def verify_export(export):
    ensure(digest(export) in PINS, "UNTRUSTED_EXPORT")
    manifest = export["manifest"]
    approved = manifest["approved"]
    compiled = builder.compile_job(export)
    ensure(export["tested"] and compiled["kind"] == "ledger" and approved["decision"] == "APPROVE"
           and approved["digest"] == compiled["digest"] == export["digest"] == manifest["digest"]
           and compiled["skill_lock"] == manifest["skill_lock"]
           and set(manifest["checksums"]) == set(builder.OUTPUTS) - {"Jude"}
           and digest(compiled["workflow"]) == manifest["checksums"]["Nova"], "RETEST_REQUIRED")
    return compiled


@cache
def releases():
    catalogue = {}
    for export in json.loads(files(__package__).joinpath("workspace_releases.json").read_text("utf-8")):
        compiled = verify_export(export)
        meta = {"job": export["job_id"], "release": export["id"], "version": export["version"],
                "digest": compiled["digest"], "proofRun": export["proof_run"],
                "skills": [item["skill"] for item in compiled["skill_lock"]]}
        catalogue[compiled["digest"]] = (meta, graphs.compiled_graph(compiled).compile(), compiled["workflow"])
    return catalogue


def resolve(query):
    # Query and the approved graph must agree. Never accept a graph or release ID from the browser.
    _, _, kind, spec = builder.query_design(query)
    ensure(kind == "ledger", "UNSUPPORTED_RECORDING")
    candidate = builder.compile_job({"workflow": spec, "offline": False, "without_llm": False})
    pinned = releases().get(candidate["digest"])
    ensure(pinned, "NO_APPROVED_RELEASE")
    meta, graph, _ = pinned
    return meta, graph


def ledger_query(steps):
    validate_steps(steps)
    return invoice_query("reverse" in steps)


def invoice_query(reverse):
    expression = "PO minus invoice" if reverse else "invoice minus PO"
    return (f"Invoice reconciliation from messages. Look up the PO by code, compute {expression}, "
            "flag differences and write to Sheets. Stop on duplicate IDs or non-unique POs.")


def run_invoice(graph, meta, message, orders, seen, run):
    source = {"message": message, "orders": orders, "clock": examples.NOW, "seen": seen}
    return graph.invoke({"source": source, "run_id": run, "release_id": meta["release"]})["result"]


class FactoryReplay:
    def canvas(self, release_digest: str) -> dict:
        meta, _, workflow = releases()[release_digest]
        return meta | {"workflow": workflow}

    def plan(self, task: PlanInput, orders: list[dict]) -> tuple[Plan, dict]:
        query = ledger_query(task.demonstration)
        meta, graph = resolve(query)
        run = uuid4().hex
        seen = [task.message.invoice] if task.duplicate else []
        result = run_invoice(graph, meta, task.message.model_dump(), orders, seen, run)
        decision, = result["rows"]
        row = result["updates"].get("row")
        actions = replay_actions(task.demonstration) if row else ["read"]
        if decision["decision"] == "MISSING":
            actions += ["database", "search", "lookup"]
        plan = Plan(actions=actions, outcome=decision["decision"].lower(), order=row["code"] if row else "",
                    delta=row["delta"] if row else None)
        return plan, {"model": "Factory · v" + str(meta["version"]), "request_id": run, "row": row,
                      "factory": meta | {"query": query, "reason": decision["reason_code"]}}
