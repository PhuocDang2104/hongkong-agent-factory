"""Factory Graph. All durable writes share a PostgreSQL transaction with the checkpoint."""

from copy import deepcopy

from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from factory.domain.errors import require
from factory.domain.workflow import digest
from . import compiler, examples, execution, knowledge
from .db import now, uid
from .decision import DecisionModel, classify, gate, normalize
from .departments import BuildState, DepartmentAgent, OUTPUTS as OUTPUTS
from .knowledge_store import mask

TITLES = {"web": "Web Knowledge Monitor", "tracker": "Supplier Status Tracker",
          "nudger": "Next-Step Nudger", "documents": "Document Checklist"}
CONTRACTS = {
    "web": ("article_id", ["approved feeds", "canonical articles", "last successful baseline"],
            ["case_ref", "decision", "evidence_refs"], "changed, duplicate, conflict, source down"),
    "tracker": ("contract_id + supplier_id + risk_id", ["Ariba", "Risk", "Supplier", "Mail"],
                ["case_ref", "status", "step_id", "owner_ref", "revision"], "ready, waiting, hold, unknown"),
    "nudger": ("case_ref + step_id", ["Waiting handoff", "Directory", "Calendar", "Mail"],
               ["case_ref", "owner_ref", "decision"], "due, early, reply, stale assessment"),
    "documents": ("document_id", ["SmartReader fixture", "checklist"],
                  ["case_ref", "decision", "reason_code"], "complete, missing, uncertain"),
}
STRATEGY = DecisionModel("atlas.select", 1, (
    ("denied", "BLOCKED", "PERMISSION_REQUIRED"), ("unknown", "EXTEND", "UNREGISTERED_CAPABILITY"),
    ("same", "REUSE", "EXACT_TESTED_LOCK"), ("similar", "CONFIGURE", "COMPATIBLE_LOCK"),
    ("available", "COMPOSE", "REGISTERED_SKILLS"),
))


def authorize(db, compiled):
    require(all(db.can(p) for p in compiled["required_permissions"]), "PERMISSION_REQUIRED")
    for lock in compiled["skill_lock"]:
        require(not knowledge.revoked(db.conn, db.scope, lock["tool"]), "REVOKED", 403, lock["skill"])


def plan(db, state):
    job, compiled = state["job"], state["compiled"]
    matching = [r for r in db.all("release") if r["kind"] == job["kind"]
                and not knowledge.release_blocked(db.conn, db.scope, r["id"])]
    same = next((r for r in matching if r["digest"] == compiled["digest"]), None)
    missing = [p for p in compiled["required_permissions"] if not db.can(p)]
    missing += [x["tool"] for x in compiled["skill_lock"] if knowledge.revoked(db.conn, db.scope, x["tool"])]
    strategy = STRATEGY.evaluate({"denied": bool(missing), "same": bool(same), "similar": bool(matching),
                                  "available": True}, [compiled["digest"]])
    matches = knowledge.search(db.conn, db.scope, job["title"], limit=3, mode="hybrid")
    preview = {"rows": []} if missing else execution.execute(compiled, examples.snapshot(job["kind"]))
    tracker = job["kind"] == "tracker"
    return strategy | {"agents": 2 if tracker else 1,
                       "desks": [job["title"], TITLES["nudger"]] if tracker else [job["title"]],
                       "schedule": {"web": "07:30", "tracker": "08:00"}.get(job["kind"], "Manual"),
                       "activation": "Manual until enabled on each approved desk",
                       "permissions": compiled["required_permissions"],
                       "missing": missing, "reuse": same["id"] if same else None,
                       "sources": [x.get("id") for x in matches], "sample": preview["rows"][:4],
                       "contract": state["artifacts"]["Owen"]["value"],
                       "acceptance": state["artifacts"]["Ava"]["value"]}


def build_graph(db):
    g = StateGraph(BuildState)
    saver = PostgresSaver(db.conn)

    def department(key, **tasks):
        g.add_node(key, DepartmentAgent(key, tasks, db, saver))

    def data_contract(s):
        key, sources, fields, _ = CONTRACTS[s["job"]["kind"]]
        return {"key": key, "sources": sources, "fields": fields,
                "validity": "Read current revisions on run, review and delivery", "sensitive": "masked"}

    def submission(s):
        compiled = s["compiled"]
        authorize(db, compiled)
        return gate("release.policy", s["artifacts"]["Theo"]["value"]["passed"], [compiled["digest"]]) | {
            "policy": compiled["policy_version"], "without_llm": compiled["without_llm"],
            "required_permissions": compiled["required_permissions"], "providers": ["FIXTURE"],
            "checked_edges": len(compiled["workflow"]["edges"]),
        }

    def seal(s):
        c = s["compiled"]
        require(s["answer"]["decision"] == "APPROVE" and s["answer"]["digest"] == c["digest"],
                "APPROVAL_REQUIRED")
        require(s["artifacts"]["Zara"]["value"]["decision"] == "ALLOW", "POLICY_DENIED")
        return {"digest": c["digest"], "skill_lock": c["skill_lock"], "policy": c["policy_version"],
                "persona": s["job"]["persona"], "approved": s["answer"],
                "checksums": {k: v["checksum"] for k, v in s["artifacts"].items()}}

    def verify_assembly(s):
        outputs = s["artifacts"]
        compiled = s["compiled"]
        require(outputs["Nova"]["value"] == compiled["workflow"]
                and outputs["Kai"]["value"]["locks"] == compiled["skill_lock"]
                and outputs["Kai"]["value"]["model"] == compiled["decision_model"]
                and outputs["Mia"]["value"]["columns"] == outputs["Owen"]["value"]["fields"],
                "ASSEMBLY_MISMATCH")
        return execution.sandbox(compiled)

    department("product_business",
               Iris=lambda s: {"objective": s["job"]["query"], "constraints": s["job"]["persona"],
                               "observations": s["job"]["observations"]},
               Ava=lambda s: {"cases": CONTRACTS[s["job"]["kind"]][3], "expect": "verified sources",
                              "requirements": s["artifacts"]["Iris"]["checksum"],
                              "forbid": ["external delivery", "signature", "bypass approval"]})
    department("architecture", Owen=data_contract, Atlas=lambda s: plan(db, s))
    department("engineering",
               Mia=lambda s: {"columns": s["artifacts"]["Owen"]["value"]["fields"],
                              "drilldown": "evidence_refs"},
               Kai=lambda s: {"locks": s["compiled"]["skill_lock"], "model": s["compiled"]["decision_model"]},
               Nova=lambda s: s["compiled"]["workflow"])
    department("quality_risk", Theo=verify_assembly, Zara=submission)
    department("operations", Jude=seal)
    return connect_departments(g, saver)


def connect_departments(g, saver):
    """Keep the same handoffs and checkpoints for each deployment's registered departments."""
    def pause(phase):
        def wait(state):
            response = interrupt({"phase": phase, "job_id": state["job"]["id"]})
            return {"answer": response}
        g.add_node(phase, wait)

    for phase in ("CONFIRM", "PROPOSE", "BUILD", "TESTED"):
        pause(phase)
    g.add_conditional_edges(START, lambda s: "architecture" if s["revise"] else "product_business",
                            ["architecture", "product_business"])
    for a, b in (("product_business", "CONFIRM"), ("CONFIRM", "architecture"),
                 ("PROPOSE", "engineering"), ("engineering", "BUILD"),
                 ("BUILD", "quality_risk"), ("quality_risk", "TESTED"), ("operations", END)):
        g.add_edge(a, b)

    def route(s):
        if s["artifacts"]["Atlas"]["value"]["decision"] == "BLOCKED":
            return END
        return "engineering" if s["revise"] else "PROPOSE"
    g.add_conditional_edges("architecture", route, ["engineering", "PROPOSE", END])
    g.add_conditional_edges("TESTED", lambda s: "operations" if s["answer"]["decision"] == "APPROVE" else END,
                            ["operations", END])
    return g.compile(checkpointer=saver)


def compile_job(job):
    return compiler.compile_workflow(job["workflow"], without_llm=job["without_llm"], offline=job["offline"])


def advance(db, job, answer=None, revise=False):
    job["version"] += 1
    if answer is None:
        job["thread"] = uid()
    # Refresh version and model guidance at each gate without replacing the
    # checkpoint's compiled workflow or the preceding departments' results.
    current_job = {k: v for k, v in job.items() if k not in ("reports", "artifacts", "plan")}
    if answer is None:
        command = {"job": current_job, "compiled": compile_job(job), "revise": revise,
                   "artifacts": {k: v for k, v in job["artifacts"].items() if k in ("Iris", "Ava")}}
    else:
        command = Command(resume=answer, update={"job": current_job})
    config = db.thread("factory", job["thread"])
    graph = build_graph(db)
    if answer and job["phase"] == "BUILD" and "department" not in job["artifacts"]["Nova"]:
        # Older checkpoints waited on a three-worker join. Restore its BUILD
        # interrupt on the same thread before processing the user's test request.
        saved = graph.get_state(config)
        if not saved.next:
            require(saved.values.get("job", {}).get("id") == job["id"]
                    and saved.values["compiled"]["digest"] == answer["digest"]
                    and saved.values["artifacts"] == job["artifacts"], "CHECKPOINT_MISMATCH", 409)
            graph.update_state(config, {"artifacts": {}}, as_node="engineering")
            parked = graph.invoke(None, config, durability="sync")
            require([i.value["phase"] for i in parked.get("__interrupt__", [])] == ["BUILD"],
                    "CHECKPOINT_MISMATCH", 409)
    state = graph.invoke(command, config, durability="sync")
    waiting = state.get("__interrupt__", [])
    artifacts = job["artifacts"] = state["artifacts"]
    job["phase"] = waiting[0].value["phase"] if waiting else ("APPROVED" if "Jude" in artifacts else "BLOCKED")
    job["plan"] = artifacts.get("Atlas", {}).get("value", {})
    job["reports"] = {a: artifacts[a]["value"] for a in ("Theo", "Zara") if a in artifacts}
    if job["phase"] == "TESTED" and not job["reports"]["Theo"]["passed"]:
        job["phase"] = "BLOCKED"
    if waiting:
        owner = {"CONFIRM": "Ava", "PROPOSE": "Atlas", "BUILD": "Nova", "TESTED": "Zara"}
        db.event(job["id"], owner[waiting[0].value["phase"]], "WAITING", job["phase"])
    return db.put("job", job, replace=True)


def propose(db, gateway, query, kind=None, without_llm=False, live=False, observations=None, offline=False):
    require(db.can("build"), "BUILD_FORBIDDEN")
    clean = mask(query.strip())
    require(clean, "QUERY_REQUIRED", 422)
    intent = classify(clean)
    kind = kind or intent["decision"]
    forbidden = without_llm or examples.no_llm(clean)
    require(not live or (not forbidden and not offline and db.can("generate")), "LLM_FORBIDDEN")
    common = dict(id=uid(), desk_id=uid(), query=clean, kind=kind, version=0, intent=intent,
                  observations=[mask(v) for v in observations or []], artifacts={}, without_llm=forbidden,
                  offline=offline, model={"mode": "FIXTURE"}, base=None)
    if kind not in TITLES:
        return db.put("job", common | {"title": "Select a capability", "phase": "REVIEW", "workflow": None,
                                      "reports": {}, "persona": {}, "plan": intent | {
                                          "options": TITLES, "development": "EXTEND requires schema, examples, "
                                          "permissions and isolated acceptance before registration."}})
    if live:
        common["model"] = gateway.summarize(kind)
    persona = {"version": 1, "role": TITLES[kind], "goal": common["model"].get("summary", clean),
               "inputs": CONTRACTS[kind][1], "held_by_operator": ["authorization", "delivery", "signing"],
               "limits": "Synthetic data only. Each action requires separate review.", "grants": []}
    spec = compiler.workflow(kind, examples.query_config(clean, kind))
    return advance(db, common | {"title": TITLES[kind], "workflow": spec, "persona": persona})


def current(db, key, version):
    job = db.get("job", key)
    require(job["version"] == version, "VERSION_CONFLICT", 412)
    return job


def decide(db, key, version, decision, gateway=None):
    job = current(db, key, version)
    require(db.can("release.approve" if decision == "APPROVE" else "build"))
    phase = job["phase"]
    require(phase in {"CONFIRM", "PROPOSE", "BUILD", "TESTED"}, "INVALID_PHASE", 409)
    if decision == "REJECT":
        db.event(key, "Jude", "REJECTED", phase)
        return db.put("job", job | {"phase": "REJECTED", "version": version + 1}, replace=True)
    require({"CONFIRM": "CONFIRM", "PROPOSE": "PROPOSE", "BUILD": "TEST", "TESTED": "APPROVE"}[phase]
            == decision, "INVALID_PHASE", 409)
    compiled = compile_job(job)
    if phase in {"PROPOSE", "BUILD", "TESTED"}:
        authorize(db, compiled)
    role = {"CONFIRM": "architecture", "PROPOSE": "engineering", "BUILD": "quality_risk"}.get(phase)
    if role and job["model"].get("role") == "product_business" and not job["without_llm"] and not job["offline"]:
        require(db.can("generate") and gateway is not None, "LLM_FORBIDDEN")
        job["model"][role] = gateway.summarize(job["kind"], role)
    answer = {"decision": decision, "actor": db.scope["user"], "digest": compiled["digest"],
              "at": now().isoformat(), "version": version}
    db.put("audit", answer | {"id": uid(), "job_id": key})
    return advance(db, job, answer)


def patch_query(spec, query):
    """Text edits change only mentioned settings. Keep the user's graph and untouched ports."""
    import re

    updated = deepcopy(spec)
    requested = examples.query_config(query, spec["kind"])
    text = normalize(query)
    days = re.findall(r"\d+ (?:ngay|(?:working |business )?days?)\b", text)
    repeat = any(word in text for word in ("nhac lai", "repeat", "cooldown"))
    keys = {
        "university_only": any(w in text for w in ("dai hoc", "universit", "all sources", "tat ca nguon")),
        "rules_confirmed": any(w in text for w in ("xac nhan", "confirm", "quy trinh", "observ", "quan sat")),
        "compare": any(w in text for w in ("compare", "comparison", "doi chieu", "chi doc", "read only")),
        "wait_days": bool(days) and (not repeat or len(days) > 1),
        "repeat_days": bool(days) and (repeat or len(days) > 1),
        "gmail": "gmail" in text, "telegram": "telegram" in text,
    }
    for node in updated["nodes"]:
        for field in node["config"]:
            key = node["skill"].split(".")[0] if field == "enabled" else field
            if keys.get(key):
                node["config"][field] = requested[key]
    return updated


def revise(db, key, version, workflow=None, query=None, preview=False):
    require(db.can("build"))
    job = current(db, key, version)
    require(job["phase"] in {"BUILD", "TESTED", "APPLIED", "APPROVED", "BLOCKED"}, "INVALID_PHASE", 409)
    require(workflow or query, "EMPTY_REVISION", 422)
    if job["phase"] == "APPLIED":
        job["base"] = job["release_id"]
    if query:
        job["revision_query"] = mask(query)
        job["without_llm"] |= examples.no_llm(query)
        if not workflow:
            workflow = patch_query(job["workflow"], query)
    require(workflow.get("kind") == job["kind"], "DIFFERENT_CAPABILITY", 422)
    job["workflow"] = workflow
    authorize(db, compile_job(job))
    if preview:
        return job
    # Earlier design and test advice belonged to the previous draft.
    for role in ("architecture", "engineering", "quality_risk"):
        job["model"].pop(role, None)
    return advance(db, job, revise=True)


def deploy(db, key, version):
    job = current(db, key, version)
    require(db.can("deploy"))
    require(job["phase"] == "APPROVED", "APPROVAL_REQUIRED", 409)
    compiled = compile_job(job)
    authorize(db, compiled)
    manifest = job["artifacts"]["Jude"]["value"]
    require(manifest["digest"] == compiled["digest"] and job["reports"]["Theo"]["passed"]
            and manifest["checksums"]["Theo"] == digest(job["reports"]["Theo"])
            and manifest["checksums"]["Zara"] == digest(job["reports"]["Zara"])
            and manifest["persona"] == job["persona"], "RETEST_REQUIRED", 409)
    desk = db.find("desk", job["desk_id"]) or {
        "id": job["desk_id"], "kind": job["kind"], "title": job["title"], "active_release_id": None,
        "releases": [], "schedule": None, "next_desk_id": None, "timezone": "Asia/Ho_Chi_Minh",
    }
    require(desk["active_release_id"] == job["base"], "DESK_CHANGED", 409)
    rid = uid()
    release = db.put("release", compiled | {"id": rid, "title": job["title"], "desk_id": desk["id"],
                                            "version": len(desk["releases"]) + 1, "job_id": job["id"],
                                            "manifest": manifest, "tested": True, "dependencies": []})
    knowledge.index_release(db.conn, db.scope, release)
    knowledge.set_active(db.conn, db.scope, desk["id"], rid)
    desk["active_release_id"] = rid
    desk["generation"] = uid()
    desk["releases"].append({k: release[k] for k in ["id", "digest", "version"]})
    db.put("desk", desk, replace=True)
    knowledge.sync_handoffs(db.conn, db.scope, db.all("desk"))
    db.event(key, "Jude", "APPLIED", rid)
    return db.put("job", job | {"phase": "APPLIED", "release_id": rid, "version": version + 1}, replace=True)
