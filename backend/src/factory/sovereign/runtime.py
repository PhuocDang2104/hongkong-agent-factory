"""Pinned Runtime Graph, isolated draft workflows and transactional internal receipts."""

from datetime import datetime, timedelta
from time import monotonic
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from factory.domain.errors import Rejected, require
from factory.domain.workflow import digest
from . import compiler, examples, execution, knowledge
from .builder import authorize
from .db import now, uid
from .decision import gate
from .graphs import review, run_graph
from .knowledge_store import mask

TARGETS = {"sandbox-telegram", "brief@bank.invalid", "risk-regional@bank.invalid",
           "specialist@bank.invalid", "trade@bank.invalid"}


def pin(db, desk, rid=None):
    rid = rid or desk["active_release_id"]
    require(rid, "DETACHED", 409)
    release = db.get("release", rid)
    require(release["desk_id"] == desk["id"] and release["tested"], "WRONG_RELEASE", 409)
    require(not knowledge.release_blocked(db.conn, db.scope, rid), "REVOKED")
    checked = compiler.compile_workflow(release["workflow"], without_llm=release["without_llm"],
                                        offline=release["offline"])
    require(checked["digest"] == release["digest"], "RETEST_REQUIRED", 409)
    authorize(db, checked)
    return release


def validate_link(db, desk):
    visited, chain = set(), []
    while desk:
        require(desk["id"] not in visited and len(visited) < 8, "INVALID_CHAIN", 409)
        visited.add(desk["id"])
        chain.append(pin(db, desk))
        desk = db.get("desk", desk["next_desk_id"]) if desk.get("next_desk_id") else None
    for i, release in enumerate(chain[:-1]):
        compiler.compile_workflow(release["workflow"], downstream=[chain[i+1]],
                                  without_llm=release["without_llm"], offline=release["offline"])
    return chain


def configure(db, key, action, *, schedule=None, timezone=None, release_id=None, next_desk_id=None):
    require(db.can("deploy"))
    desk = db.get("desk", key)
    if action in ("DETACH", "ROLLBACK"):
        dest = release_id
        if action == "DETACH":
            dest = desk["releases"][0]["id"] if len(desk["releases"]) > 1 else None
        if action == "ROLLBACK":
            require(dest, "RELEASE_REQUIRED", 422)
        if dest:
            pin(db, desk, dest)
        desk["active_release_id"] = dest
        desk["generation"] = uid()
        desk.update(schedule=None, next_desk_id=None)
        knowledge.set_active(db.conn, db.scope, key, dest)
    if action == "SCHEDULE":
        require(db.can("schedule"))
        try:
            ZoneInfo(timezone or desk["timezone"])
        except (ZoneInfoNotFoundError, ValueError):
            raise Rejected("INVALID_TIMEZONE", 422) from None
        desk.update(schedule=schedule, timezone=timezone or desk["timezone"])
    if action == "HANDOFF":
        desk["next_desk_id"] = next_desk_id
        desk["handoff_generation"] = uid()
    if desk.get("schedule") or desk.get("next_desk_id"):
        validate_link(db, desk)
    db.put("audit", {"id": uid(), "desk": key, "action": action, "at": now().isoformat()})
    db.put("desk", desk, replace=True)
    knowledge.sync_handoffs(db.conn, db.scope, db.all("desk"))
    return desk


def scenario_for(db, kind, selected):
    # Only a change in the authoritative fixture connector can invalidate the current case revision.
    source = "tracker" if kind == "nudger" else kind
    return db.find("source", source).get("scenario", selected)


def input_state(db, release, desk, selected, parent=None, baseline=None):
    kind = release["kind"]
    scenario = scenario_for(db, kind, selected)
    source = examples.snapshot(kind, scenario)
    if kind == "web":
        prior = baseline if baseline is not None else db.find("baseline", desk["id"]).get("value")
        if prior and selected != "no_change":
            source["baseline"] = prior
    if parent:
        require(kind == "nudger" and parent["kind"] == "tracker", "HANDOFF_SCHEMA", 409)
        source["handoff"] = [{k: entry[k] for k in examples.HANDOFF} for entry in parent["result"]["handoff"]]
    return source


def binding(ticket):
    return digest({k: v for k, v in ticket.items() if k not in {"binding", "status", "verdict"}})


def issue(db, run, draft):
    item = draft | {"id": uid(), "run_id": run["id"], "release_id": run["release_id"],
                    "policy": "sovereign@1", "reviewer": db.scope["user"], "account": "internal-sandbox",
                    "expires": (now() + timedelta(hours=24)).isoformat(), "status": "PENDING"}
    item["binding"] = binding(item)
    review(db, item)
    return db.put("approval", item)


def run(db, desk_id, idempotency_key, scenario="default", trigger="manual", live=False, gateway=None):
    require(db.can("run"))
    request = digest([trigger, desk_id, idempotency_key])
    existing = db.find("request", request)
    desk = db.get("desk", desk_id)
    if existing:
        prior = db.get("run", existing["run_id"])
        require(prior["scenario"] == scenario and (prior["mode"] == "LIVE") == live,
                "IDEMPOTENCY_MISMATCH", 409)
        pin(db, desk, prior["release_id"])
        return prior
    require(desk["kind"] == "web" or scenario == "default", "UNSUPPORTED_SCENARIO", 422)
    chain = validate_link(db, desk)
    if live:
        require(gateway is not None and db.can("generate") and trigger == "manual"
                and not chain[0]["offline"] and not chain[0]["without_llm"], "LLM_FORBIDDEN")
    previous = None
    ids = [uid() for release in chain]
    for i, release in enumerate(chain):
        started = monotonic()
        child = db.get("desk", release["desk_id"])
        selected = scenario if i == 0 else "default"
        source = input_state(db, release, child, selected, previous)
        result = run_graph(db, release, source, ids[i])
        if child["kind"] == "web":
            db.put("baseline", {"id": child["id"], "value": result["updates"]["baseline"]}, replace=True)
        record = {"id": ids[i], "desk_id": child["id"], "release_id": release["id"], "kind": child["kind"],
                  "job_id": release["job_id"], "status": result["status"], "result": result, "trigger": trigger,
                  "generation": child.get("generation"), "handoff_generation": child.get("handoff_generation"),
                  "at": now().isoformat(), "parent_id": previous["id"] if previous else None,
                  "next_run_id": ids[i+1] if i+1 < len(ids) else None, "scenario": selected,
                  "baseline": source.get("baseline"), "mode": "FIXTURE", "model_calls": 0, "cost": 0,
                  "latency_ms": round((monotonic() - started) * 1000)}
        if live and i == 0:
            note = gateway.summarize(child["kind"], "runtime", rows=len(result.get("rows", [])),
                                     drafts=len(result["drafts"]))
            record.update(mode="LIVE", model_calls=1, model=note, cost=None,
                          latency_ms=round((monotonic() - started) * 1000))
        db.put("run", record)
        knowledge.index_run(db.conn, db.scope, record)
        for draft in result["drafts"]:
            issue(db, record, draft)
        db.event(release["job_id"], "Jude", record["status"], record["id"])
        previous = record
    db.put("request", {"id": request, "run_id": ids[0]})
    return db.get("run", ids[0])


def scheduled(db, at=None):
    instant = at or now()
    for desk in db.all("desk"):
        if not desk["schedule"]:
            continue
        local = instant.astimezone(ZoneInfo(desk["timezone"]))
        if local.strftime("%H:%M") < desk["schedule"]:
            continue
        token = digest([desk["id"], desk["timezone"], desk["schedule"], str(local.date())])
        if db.find("slot", token):
            continue
        try:
            with db.conn.transaction():
                record = run(db, desk["id"], token, trigger="schedule")
                status = record["id"]
        except Rejected as err:
            status = err.code
        db.put("slot", {"id": token, "desk_id": desk["id"], "outcome": status})


def recheck(db, item):
    require(db.scope["user"] == item["reviewer"] and db.can("send"), "APPROVER_FORBIDDEN")
    require(item["target"] in TARGETS, "TARGET_DENIED")
    require(item["binding"] == binding(item) and item["policy"] == "sovereign@1"
            and datetime.fromisoformat(item["expires"]) > now(), "STALE_ACTION", 409)
    record = db.get("run", item["run_id"])
    desk = db.get("desk", record["desk_id"])
    require(item["release_id"] == desk["active_release_id"]
            and record.get("generation") == desk.get("generation"), "STALE_ACTION", 409)
    release = pin(db, desk)
    parent = None
    if record["parent_id"]:
        parent = db.get("run", record["parent_id"])
        upstream = db.get("desk", parent["desk_id"])
        require(upstream["active_release_id"] == parent["release_id"] and upstream["next_desk_id"] == desk["id"]
                and parent.get("handoff_generation") == upstream.get("handoff_generation")
                and parent.get("generation") == upstream.get("generation"),
                "STALE_ACTION", 409)
        first = pin(db, upstream)
        parent["result"] = execution.execute(first, input_state(db, first, upstream, "default"))
        require(item.get("source_handoff") in parent["result"]["handoff"], "STALE_ACTION", 409)
    source = input_state(db, release, desk, record["scenario"], parent, record.get("baseline"))
    fresh = execution.execute(release, source)
    fields = ("case_ref", "channel", "target", "revision", "evidence_refs", "source_handoff")
    valid = any(all(d.get(k) == item.get(k) for k in fields) for d in fresh["drafts"])
    verdict = gate("delivery.freshness", valid, item["evidence_refs"])
    require(verdict["decision"] == "ALLOW", "STALE_ACTION", 409)
    return verdict


def resolve(db, key, decision, body=None, target=None):
    item = db.get("approval", key)
    require(item["reviewer"] == db.scope["user"] and db.can("review"), "APPROVER_FORBIDDEN")
    require(item["status"] in {"PENDING", "DEFERRED"}, "CONSUMED", 409)
    require(decision == "EDIT" or not (body or target), "EDIT_REQUIRED", 409)
    if decision == "DEFER":
        return db.put("approval", item | {"status": "DEFERRED"}, replace=True)
    if decision == "EDIT":
        require(body or target, "EMPTY_EDIT", 422)
        require(not target or target == item["target"], "TARGET_DENIED")
    if decision == "APPROVE":
        try:
            item["verdict"] = recheck(db, item)
        except Rejected as error:
            if error.code != "STALE_ACTION":
                raise
            decision = "STALE_ACTION"
    answer = {"actor": db.scope["user"], "at": now().isoformat(), "decision": decision}
    resumed = review(db, item, answer)
    require(resumed["answer"] == answer and resumed["fingerprint"] == item["binding"], "INVALID_RESUME", 409)
    db.put("audit", answer | {"id": uid(), "ticket": key, "binding": item["binding"]})
    item["status"] = {"EDIT": "REPLACED", "APPROVE": "QUEUED", "REJECT": "REJECTED"}.get(decision, decision)
    db.put("approval", item, replace=True)
    if decision == "EDIT":
        return issue(db, db.get("run", item["run_id"]), item | {"body": mask(body or item["body"])})
    if decision == "APPROVE":
        db.put("outbox", {"id": key, "status": "QUEUED", "binding": item["binding"]})
    return item


def dispatch(db, *, acknowledged=True):
    # A receipt is only an acceptance from the isolated simulator. No external transport is installed.
    for entry in db.all("outbox"):
        if entry["status"] != "QUEUED":
            continue
        ticket = db.get("approval", entry["id"])
        try:
            require(ticket["status"] == "QUEUED" and ticket["binding"] == entry["binding"], "INVALID_TICKET")
            recheck(db, ticket)
            status = "SENT" if acknowledged else "DELIVERY_UNKNOWN"
            if acknowledged:
                db.put("receipt", {"id": entry["id"], "mode": "FIXTURE", "at": now().isoformat()})
        except Rejected as err:
            status = err.code
        db.put("approval", ticket | {"status": status}, replace=True)
        db.put("outbox", entry | {"status": status}, replace=True)
