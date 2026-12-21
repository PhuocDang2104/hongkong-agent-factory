"""Knowledge API. All mutating calls share the caller's business transaction."""
from factory.domain.errors import require
from .compiler import compile_workflow, workflow
from .knowledge_graph import HANDOFF_DEPENDENCIES, DEPENDENCY, backfill, drain, enqueue, graph, reverse, snapshot
from .knowledge_search import benchmark, search
from .knowledge_store import artifact, chunks, identity, ingest, link, mask, node

__all__ = [
    "artifact", "backfill", "benchmark", "bootstrap", "drain", "graph", "impact", "index_release",
    "index_run", "ingest", "mask", "release_blocked", "retire", "revoke", "revoked", "search", "set_active",
    "sync_handoffs", "index_preset",
]

CAPABILITIES = {
    "discover": "Discover approved sources and feeds · Tìm nguồn tin",
    "fetch": "Read approved pages · Đọc bài viết",
    "compare": "Detect document changes and duplicates · So sánh thay đổi",
    "verify": "Verify claims against sources · Kiểm tra mâu thuẫn",
    "digest": "Create a hospital robot news digest · Bản tin robot bệnh viện",
    "gmail.draft": "Draft Gmail messages only · Soạn thư",
    "telegram.draft": "Draft Telegram messages only · Soạn tin nhắn",
    "ariba": "Read procurement contracts · Tra hợp đồng mua sắm",
    "risk": "Read risk review status · Tra trạng thái rủi ro",
    "supplier": "Check supplier eligibility · Xác minh nhà cung cấp",
    "mail": "Read latest email response · Kiểm tra thư trả lời",
    "join": "Join contract, risk and supplier records by key · Ghép đúng hồ sơ",
    "reconcile": "Reconcile supplier risk status before signing · Đối chiếu rủi ro nhà cung cấp",
    "board": "Present procurement status · Bảng theo dõi tiến độ",
    "handoff": "Project waiting cases · Bàn giao hồ sơ chờ xử lý",
    "eligibility": "Check owner and working day calendar · Kiểm tra ngày làm việc",
    "nudge": "Draft an internal reminder · Soạn thư nhắc việc nội bộ",
    "ocr": "Read scanned document text · Nhận dạng chứng từ",
    "check": "Check document completeness · Đối chiếu hồ sơ",
    "approval": "Require human approval · Phê duyệt thủ công",
    "recheck": "Recheck live source before approval · Đọc lại trạng thái gốc",
}


def _locks(conn, workflow_id, locks):
    for item in locks:
        name = item["skill"].split("@")[0]
        description = item.get("description") or CAPABILITIES.get(name, name.replace(".", " ").capitalize())
        required = item.get("permissions", [])
        skill = node(conn, "Skill", item["skill"], item.get("label"), description=description, required=required)
        tool = node(conn, "Tool", item["tool"], description=f"{item['provider']} · {item['mode']}",
                    required=[item["tool"]] if item["tool"] in required else [])
        if workflow_id:
            link(conn, workflow_id, "USES", skill)
        link(conn, skill, "REQUIRES", tool)
        for connector in required:
            if connector != item["tool"]:
                link(conn, skill, "REQUIRES", node(conn, "Tool", connector,
                                                    description="Read connector", required=[connector]))
        link(conn, skill, "PROVIDES", node(conn, "Capability", name, description))
        link(conn, tool, "CONSUMES", node(conn, "Schema", item["input_schema"]))
        link(conn, tool, "PRODUCES", node(conn, "Schema", item["output_schema"]))
        if item["mode"] != "UNAVAILABLE":
            chunks(conn, skill, f"{item['skill']} {description} {item['tool']} {item['output_schema']}")
            chunks(conn, tool, f"{item['tool']} {description}")
    for item in locks:
        for field, rel in (("children", "INVOKES"), ("fallback", "FALLBACK")):
            for dst in item.get(field, ()):
                link(conn, f"Skill:{item['skill']}", rel, f"Skill:{dst}")


def index_release(conn, scope, release):
    identity(conn, scope)
    rid, did = str(release["id"]), str(release["desk_id"])
    title, version = release["title"], str(release["version"])
    desk = node(conn, "Desk", did, title + " · Desk")
    agent = node(conn, "Agent", did, title)
    pinned = node(conn, "Release", rid, f"{title} · v{version}", version, release["digest"])
    wid = "wf.status@4" if rid == "tracker@3" else rid
    wf = node(conn, "Workflow", wid, "wf.status@4" if rid == "tracker@3" else f"{release['kind']} · v{version}",
              "4" if rid == "tracker@3" else version, release["digest"])
    link(conn, desk, "OWNS", agent)
    link(conn, agent, "HAS_RELEASE", pinned)
    link(conn, pinned, "PINS", wf)
    _locks(conn, wf, release["skill_lock"])
    test = node(conn, "TestCase", release["digest"], f"{title} · Test v{version}", version)
    link(conn, test, "COVERS", wf)
    for dependency in release.get("dependencies", []):
        require(conn.execute("SELECT 1 FROM kg_node WHERE id=%s", (f"Release:{dependency}",)).fetchone(),
                "MISSING_RELEASE_DEPENDENCY", 409)
        link(conn, pinned, "DEPENDS_ON", f"Release:{dependency}")
    return {"id": pinned, "workflow": wf}


def set_active(conn, scope, desk_id, release_id):
    identity(conn, scope)
    did = f"Desk:{desk_id}"
    rid = f"Release:{release_id}"
    if release_id:
        require(conn.execute("SELECT 1 FROM kg_edge WHERE src=%s AND rel='HAS_RELEASE' AND dst=%s",
                             (f"Agent:{desk_id}", rid)).fetchone(), "WRONG_DESK", 409)
    # Resolve the prospective release against its active upstream. Roll back the
    # edge swap even if a scheduler catches the rejection and continues its batch.
    with conn.transaction():
        conn.execute("DELETE FROM kg_edge WHERE src=%s AND rel='ACTIVE_RELEASE' AND dst<>%s", (did, rid))
        if release_id:
            link(conn, did, "ACTIVE_RELEASE", rid)
            require(not release_blocked(conn, scope, release_id), "REVOKED")
    return {"desk_id": desk_id, "release_id": release_id}


def sync_handoffs(conn, scope, desks):
    """Maintain the live desk topology in the transaction which changed the handoff."""
    identity(conn, scope)
    desired = {(f"Desk:{d['next_desk_id']}", f"Desk:{d['id']}") for d in desks
               if d.get("next_desk_id") and d.get("active_release_id")}
    current = {(r["src"], r["dst"]) for r in conn.execute(
        "SELECT src,dst FROM kg_edge WHERE rel='DEPENDS_ON' AND starts_with(src,'Desk:')"
    )}
    for src, dst in current - desired:
        conn.execute("DELETE FROM kg_edge WHERE src=%s AND dst=%s AND rel='DEPENDS_ON'", (src, dst))
    for src, dst in desired - current:
        link(conn, src, "DEPENDS_ON", dst)
    return {"handoffs": len(desired)}


def revoked(conn, scope, tool):
    identity(conn, scope)
    return bool(conn.execute("SELECT 1 FROM kg_deny WHERE tool=%s", (tool,)).fetchone())


def release_blocked(conn, scope, release_id):
    """Resolve exact transitive pins in SQL. A missing manifest fails closed."""
    identity(conn, scope)
    root = f"Release:{release_id}"
    return conn.execute(
        """WITH RECURSIVE links AS (
               SELECT src,rel,dst FROM kg_edge UNION """ + HANDOFF_DEPENDENCIES + """
           ), paths(id) AS (
               SELECT id FROM kg_node WHERE id=%s
               UNION
               SELECT e.dst FROM paths p JOIN links e ON e.src=p.id WHERE e.rel=ANY(%s::text[])
           ) SELECT NOT EXISTS (SELECT 1 FROM paths WHERE id LIKE 'Tool:%%') OR EXISTS (
               SELECT 1 FROM paths p JOIN kg_node n ON p.id=n.id
               WHERE n.retired OR n.valid_until <= clock_timestamp()
                  OR EXISTS (SELECT 1 FROM kg_deny d WHERE 'Tool:'||d.tool=n.id
                                                       OR d.tool=ANY(n.required))
           ) AS blocked""", (root, sorted(DEPENDENCY))
    ).fetchone()["blocked"]


def impact(conn, scope, tool):
    nodes, edges, _ = snapshot(conn, scope)
    affected = reverse("Tool:" + tool.removeprefix("Tool:"), edges)
    return [nodes[i] for i in sorted(affected, key=lambda k: (affected[k], k))]


def revoke(conn, scope, tool):
    identity(conn, scope)
    require("*" in scope["permissions"] or "tool.revoke" in scope["permissions"])
    require(conn.execute("SELECT 1 FROM kg_node WHERE id=%s", ("Tool:" + tool,)).fetchone(),
            "UNKNOWN_TOOL", 404)
    conn.execute("INSERT INTO kg_deny(tool) VALUES (%s) ON CONFLICT DO NOTHING", (tool,))
    enqueue(conn)
    return {"tool": tool, "revoked": True, "impact": impact(conn, scope, tool)}


def retire(conn, scope, source_id):
    identity(conn, scope)
    require("*" in scope["permissions"] or "knowledge.delete" in scope["permissions"])
    row = conn.execute(
        "UPDATE kg_node SET retired=true WHERE id=%s AND kind='Source' RETURNING id", (source_id,)
    ).fetchone()
    require(row, "SOURCE_NOT_FOUND", 404)
    return {"id": source_id, "retired": True}


def _connector(source, kind):
    if kind == "web":
        return "pages.read@1"
    if kind == "documents":
        return "smartreader.ocr@1"
    return "risk.read@2" if source == "risk" else f"{source}.read@1"


def index_run(conn, scope, run):
    identity(conn, scope)
    result, rid, kind = run["result"], str(run["id"]), run["kind"]
    evidence = result.get("evidence", [])
    sources = {_connector(e["source"], kind) for e in evidence}
    event = node(conn, "Run", rid, f"{kind} · {run['status']}", description=rid, required=sources)
    link(conn, event, "USED", f"Release:{run['release_id']}")
    if run.get("parent_id"):
        link(conn, event, "DEPENDS_ON", f"Run:{run['parent_id']}")
    by_ref = {}
    for ev in evidence:
        source = ev["source"]
        tool = _connector(source, kind)
        ref = ev["id"]
        source_node = ingest(
            conn, scope, ref=f"{source}:{ref}", layer="business" if kind == "web" else "operational",
            source=source, record_key=ev["record_key"], version=ev["version"],
            observed_at=ev["observed_at"], location=ev.get("location", ""),
            reference_only=ev.get("reference_only", False), text=ev.get("excerpt") or "",
            required=[tool], fixture_valid_until=ev.get("valid_until"),
        )["id"]
        by_ref[ref] = source_node
        step = node(conn, "StepRun", f"{rid}:{source}", f"Read · {source}", required=[tool])
        link(conn, event, "CONTAINS", step)
        link(conn, step, "READ", source_node)
        if conn.execute("SELECT 1 FROM kg_node WHERE id=%s", ("Tool:" + tool,)).fetchone():
            link(conn, step, "EXECUTES", "Tool:" + tool)
    for ev in evidence:
        for field in ("previous", "duplicates", "conflict_with"):
            related = ev.get(field)
            refs = related if isinstance(related, list) else [related]
            for key in refs:
                if key and key in by_ref:
                    link(conn, by_ref[ev["id"]], field.upper(), by_ref[key])
    for index, row in enumerate(result.get("rows", [])):
        label = row.get("case_ref") or str(index)
        decision = str(row.get("decision") or row.get("status") or row.get("title") or "Observation")
        refs = [by_ref[x] for x in row.get("evidence_refs", []) if x in by_ref]
        required = sorted({_connector(e["source"], kind) for e in evidence if by_ref[e["id"]] in refs})
        claim = node(conn, "Claim", f"{rid}:{index}", f"{label} · {decision}", required=required)
        link(conn, event, "PRODUCES", claim)
        for ref in refs:
            link(conn, claim, "SUPPORTED_BY", ref)
        if row.get("case_ref"):
            case = node(conn, "Case", f"{kind}:{label}", label, required=required)
            link(conn, claim, "FOR_CASE", case)
            if row.get("step_id"):
                step = node(conn, "Step", f"{rid}:{label}:{row['step_id']}", row["step_id"], required=required)
                link(conn, case, "HAS_STEP", step)
                if row.get("owner_ref"):
                    owner = node(conn, "Owner", f"{kind}:{row['owner_ref']}", row["owner_ref"], required=required)
                    link(conn, step, "ASSIGNED_TO", owner)
    return {"id": event, "evidence": by_ref}


def _seed_catalog(conn):
    from .catalog import catalog
    from .compiler import CATALOG

    if conn.execute("SELECT 1 FROM kg_node WHERE id='Context:catalog@1'").fetchone():
        return False
    locks = []
    for row in catalog():
        definition = CATALOG.get(row["skill"])
        lock = row | {
            "input_schema": "+".join(row["inputs"] or ["none"]) + "@1",
            "output_schema": row["output"] + "@1",
        }
        if definition:
            lock.update(children=definition.children, fallback=definition.fallback)
        else:
            lock.update(label=row["title"],
                        description=f"{row['provider']} · {row['family']} · {row['title']} · {row['mode']}")
        locks.append(lock)
    _locks(conn, None, locks)
    node(conn, "Context", "catalog@1", "Registered interfaces")
    return True


def index_preset(conn, scope, preset):
    """A derived configuration points to its registered skill and exact tool only."""
    from .compiler import CATALOG
    identity(conn, scope)
    base = CATALOG[preset["skill"]]
    require(base.tool == preset["tool"] and not revoked(conn, scope, base.tool), "REVOKED")
    require("*" in scope["permissions"] or set(base.permissions) <= set(scope["permissions"]))
    _seed_catalog(conn)
    key = node(conn, "Skill", f"preset:{preset['id']}@{preset['version']}", preset["title"],
               description=f"Preset · {preset['skill']}", required=base.permissions)
    link(conn, key, "DERIVED_FROM", "Skill:" + preset["skill"])
    link(conn, key, "REQUIRES", "Tool:" + base.tool)
    chunks(conn, key, f"{preset['title']} {preset['skill']} {base.tool}")
    return {"id": key}


def bootstrap(conn, scope):
    """Versioned sandbox examples. Never reset an active desk or resurrect a retired entry."""
    identity(conn, scope)
    if conn.execute("SELECT 1 FROM kg_node WHERE id='Context:examples@1'").fetchone():
        return {"created": _seed_catalog(conn)}
    definitions = [
        ("tracker", "Supplier Status Tracker", 3, []),
        ("nudger", "Next-Step Nudger", 5, ["tracker@3"]),
        ("web", "Web Knowledge Monitor", 1, []),
        ("documents", "Document Checklist", 1, []),
    ]
    for kind, title, version, deps in definitions:
        compiled = compile_workflow(workflow(kind))
        rid = f"{kind}@{version}"
        index_release(conn, scope, compiled | {
            "id": rid, "title": title, "desk_id": kind, "version": version, "dependencies": deps,
        })
        if not release_blocked(conn, scope, rid):
            set_active(conn, scope, kind, rid)
    for layer, text in (
        ("enterprise", "Procurement · Synthetic bank. Use the internal directory for ownership."),
        ("business", "Only the confirmed procurement checklist determines supplier status."),
        ("operational", "Read current case state from approved connectors before taking action."),
        ("factory", "Test each release against its locked workflow before applying it to a desk."),
        ("memory", "Web Monitor keeps versioned citations and flags conflicting claims."),
    ):
        ingest(conn, scope, layer=layer, source="examples", record_key=layer, version="1",
               location=f"fixture://examples/{layer}", text=text)
    node(conn, "Context", "examples@1", "Synthetic sandbox")
    _seed_catalog(conn)
    return {"created": True}
