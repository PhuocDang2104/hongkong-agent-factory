"""Permission-checked materialized property graph. PostgreSQL owns every decision."""
import os
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

import httpx

from factory.domain.errors import require
from .knowledge_store import DENIED, MODEL, VISIBLE, embedding, grants, identity, objects, text_tokens

RELATIONS = {
    "ACTIVE_RELEASE", "HAS_RELEASE", "OWNS", "PINS", "USES", "REQUIRES", "PROVIDES",
    "CONSUMES", "PRODUCES", "DEPENDS_ON", "HAS_STEP", "ASSIGNED_TO", "SUPPORTED_BY",
    "USED", "READ", "COVERS", "CONTAINS", "FOR_CASE", "PREVIOUS", "DUPLICATES",
    "CONFLICT_WITH", "EXECUTES", "INVOKES", "FALLBACK", "DERIVED_FROM",
}
# Causal dependency direction only. An inactive release cannot affect an active desk.
DEPENDENCY = {"PINS", "USES", "REQUIRES", "DEPENDS_ON", "INVOKES", "FALLBACK", "DERIVED_FROM"}
IMPACT = DEPENDENCY | {"COVERS", "ACTIVE_RELEASE"}
# The call goes from tracker to nudger. Dependency runs in the opposite direction.
# Resolve live handoffs without changing any release manifest or its original pins.
HANDOFF_DEPENDENCIES = """
    SELECT child.dst AS src,'DEPENDS_ON'::text AS rel,parent.dst AS dst
    FROM kg_edge h JOIN kg_edge child ON child.src=h.src AND child.rel='ACTIVE_RELEASE'
                   JOIN kg_edge parent ON parent.src=h.dst AND parent.rel='ACTIVE_RELEASE'
    WHERE h.rel='DEPENDS_ON'
"""
KINDS = ("Agent", "Release", "Workflow", "Skill", "Tool", "Desk", "Run", "Source",
         "TestCase", "Capability", "Schema", "Context", "StepRun", "Case", "Step", "Owner", "Claim")


class GraphOffline(Exception):
    """Safe failure. Never expose Neo4j server errors or transport credentials."""


def _tx(statements, timeout=3):
    endpoint = os.environ["NEO4J_URL"].rstrip("/") + "/db/neo4j/tx/commit"
    password = Path(os.environ["NEO4J_PASSWORD_FILE"]).read_text().strip()
    payload = [{"statement": sql, "parameters": params} for sql, params in statements]
    try:
        resp = httpx.post(endpoint, auth=("neo4j", password), json={"statements": payload},
                          timeout=timeout, trust_env=False)
        resp.raise_for_status()
        body = resp.json()
        if body["errors"] or len(body["results"]) != len(statements):
            raise GraphOffline()
        return [[item["row"] for item in data["data"]] for data in body["results"]]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise GraphOffline() from exc


@lru_cache(maxsize=1)
def _schema():
    raw = Path("/app/infra/sovereign/neo4j.cypher").read_text(encoding="utf8")
    _tx([(q.strip(), {}) for q in raw.split(";") if q.strip()], timeout=15)


def _publish(principal, revision, nodes, edges):
    _schema()
    base = {"scope": principal, "revision": revision}
    # A principal is the smallest independent projection. Replacing it atomically
    # eliminates stale ACTIVE_RELEASE edges and naturally deduplicates retries.
    tx = [("MATCH (n:Atoms {scope:$scope}) DETACH DELETE n", base)]
    for kind in KINDS:
        subset = [n for n in nodes.values() if n["kind"] == kind]
        if subset:
            tx.append(("UNWIND $rows AS row CREATE (n:Atoms:" + kind + ") "
                       "SET n = row, n.scope = $scope", base | {"rows": subset}))
    grouped = defaultdict(list)
    for src, rel, dst in edges:
        require(rel in RELATIONS, "UNKNOWN_RELATION", 422)
        grouped[rel].append([src, dst])
    for rel, pairs in grouped.items():
        tx.append(("UNWIND $pairs AS p MATCH (a:Atoms {scope:$scope,id:p[0]}),"
                   "(b:Atoms {scope:$scope,id:p[1]}) CREATE (a)-[:" + rel + "]->(b)",
                   base | {"pairs": pairs}))
    tx.append(("MERGE (m:AtomsProjection {scope:$scope}) SET m.revision=$revision", base))
    _tx(tx, timeout=12)


def _nodes(conn, scope):
    # Keep dependency metadata available to approvers investigating a revoked tool.
    # Never exempt sources, run results or their citations from access checks.
    inspection = "*" in scope["permissions"] or "tool.revoke" in scope["permissions"]
    rows = conn.execute(
        """SELECT n.id,n.kind,n.version,n.label,n.description, """ + DENIED + """ AS revoked
           FROM kg_node n WHERE (""" + VISIBLE + """) OR
                (%s AND NOT n.retired AND n.kind IN ('Skill','Tool','Workflow','Release','Desk','Agent')
                 AND ('*'=ANY(%s::text[]) OR n.required <@ %s::text[]))""",
        (*grants(scope), inspection, *grants(scope)),
    ).fetchall()
    return {row["id"]: row for row in rows}


def _edges(conn, nodes):
    ids = list(nodes)
    # A generic plan assumes a small array even with thousands of allowed IDs.
    # Plan against the actual scope on each call, keeping both endpoint checks.
    return {(r["src"], r["rel"], r["dst"]) for r in conn.execute(
        "SELECT * FROM (SELECT src,rel,dst FROM kg_edge UNION " + HANDOFF_DEPENDENCIES +
        ") rels WHERE src=ANY(%s::text[]) AND dst=ANY(%s::text[])", (ids, ids), prepare=False
    )}


def snapshot(conn, scope):
    """Compute the SQL allowlist before Neo4j traversal and verify every returned edge."""
    principal = identity(conn, scope)
    state = conn.execute(
        """SELECT (SELECT revision::text FROM kg_projection) AS rev,
                  (SELECT synced_at FROM kg_projection) AS synced,
                  EXISTS (SELECT 1 FROM kg_outbox) AS pending,clock_timestamp() AS now"""
    ).fetchone()
    nodes = _nodes(conn, scope)
    edges = _edges(conn, nodes)
    source = "POSTGRES"
    if state["rev"] and not state["pending"]:
        try:
            rows, = _tx([(
                """MATCH (:AtomsProjection {scope:$scope,revision:$revision})
                   UNWIND $allowed AS id MATCH (a:Atoms {scope:$scope,id:id})
                   OPTIONAL MATCH (a)-[r]->(b:Atoms {scope:$scope}) WHERE b.id IN $allowed
                   RETURN a.id,type(r),b.id""",
                {"scope": principal, "revision": state["rev"], "allowed": list(nodes)}
            )], timeout=1.5)
            projected = {(a, r, b) for a, r, b in rows if r}
            if rows and {a for a, _, _ in rows} == set(nodes) and projected == edges:
                edges, source = projected, "NEO4J"
        except (GraphOffline, OSError, KeyError):
            pass
    return nodes, edges, {"source": source, "pending": int(state["pending"]),
                          "as_of": (state["synced"] if source == "NEO4J" else state["now"]).isoformat()}


def _cleanup(conn, principal, sweep):
    conn.execute(
        """UPDATE kg_node n SET retired=true WHERE NOT retired AND kind='Source' AND
           (EXISTS(SELECT 1 FROM kg_deny d WHERE d.tool=ANY(n.required))
            OR n.valid_until<=clock_timestamp()
            OR EXISTS(SELECT 1 FROM kg_document x WHERE x.id=n.id AND x.retain_until<=clock_timestamp()))"""
    )
    for row in conn.execute(
        """SELECT d.id,d.object_key,d.object_version FROM kg_document d JOIN kg_node n USING(scope,id)
           WHERE n.retired AND d.object_version IS NOT NULL FOR UPDATE OF d"""
    ).fetchall():
        objects().remove(row["object_key"], row["object_version"])
        conn.execute(
            "UPDATE kg_document SET digest=NULL,object_key=NULL,object_version=NULL,artifact_id=NULL WHERE id=%s",
            (row["id"],),
        )
    conn.execute(
        "DELETE FROM kg_chunk c USING kg_node n WHERE n.id=c.id AND (n.retired OR " + DENIED + ")"
    )
    if sweep:
        linked = {(r["object_key"], r["object_version"]) for r in conn.execute(
            "SELECT object_key,object_version FROM kg_document WHERE object_version IS NOT NULL"
        )}
        now = conn.execute("SELECT clock_timestamp() AS now").fetchone()["now"]
        return objects().sweep(principal + "/", linked, now)
    return 0


def enqueue(conn):
    conn.execute(
        "INSERT INTO kg_outbox DEFAULT VALUES ON CONFLICT (scope) DO UPDATE SET revision=excluded.revision"
    )


def drain(conn, scope, *, sweep=False):
    """One transactional work unit. A lost acknowledgement leaves the revision retryable."""
    principal = identity(conn, scope)
    removed = _cleanup(conn, principal, sweep)
    work = conn.execute("SELECT revision::text AS rev FROM kg_outbox FOR UPDATE SKIP LOCKED").fetchone()
    result = {"indexed": 0, "nodes": 0, "edges": 0, "swept": removed, "pending": 0}
    if not work:
        return result
    for chunk in conn.execute(
        """SELECT c.id,c.part,c.masked_text FROM kg_chunk c JOIN kg_node n USING(scope,id)
           WHERE c.model=%s AND c.embedding IS NULL AND """ + VISIBLE,
        (MODEL, *grants(scope)),
    ).fetchall():
        value = chunk["masked_text"]
        conn.execute(
            """UPDATE kg_chunk SET words=to_tsvector('simple',%s),embedding=%s::vector
               WHERE id=%s AND part=%s AND model=%s AND embedding IS NULL""",
            (text_tokens(value), embedding(value), chunk["id"], chunk["part"], MODEL),
        )
        result["indexed"] += 1
    nodes = _nodes(conn, scope)
    edges = _edges(conn, nodes)
    result.update(nodes=len(nodes), edges=len(edges))
    try:
        _publish(principal, work["rev"], nodes, edges)
    except (GraphOffline, OSError):
        return result | {"pending": 1}
    conn.execute(
        """INSERT INTO kg_projection(revision) VALUES (%s::uuid)
           ON CONFLICT(scope) DO UPDATE SET revision=excluded.revision,synced_at=clock_timestamp()""",
        (work["rev"],),
    )
    conn.execute("DELETE FROM kg_outbox WHERE revision=%s::uuid", (work["rev"],))
    return result


def backfill(conn, scope):
    identity(conn, scope)
    enqueue(conn)
    conn.execute("UPDATE kg_chunk SET embedding=NULL,words=NULL WHERE model=%s", (MODEL,))
    return drain(conn, scope, sweep=True)


def _walk(start, adj, depth=None):
    seen = {start: 0}
    frontier = {start}
    distance = 0
    while frontier and (depth is None or distance < depth):
        distance += 1
        frontier = {v for u in frontier for v in adj.get(u, ()) if v not in seen}
        seen.update(dict.fromkeys(frontier, distance))
    return seen


def reverse(focus, edges):
    backward = defaultdict(set)
    for a, rel, b in edges:
        if rel in IMPACT:
            backward[b].add(a)
    result = _walk(focus, backward)
    result.pop(focus, None)
    return result


def _global_order(conn, nodes, edges):
    """Choose one active deployment per capability, then page its actual dependencies."""
    owners = {a: b for a, r, b in edges if r == "OWNS"}
    active = {a: b for a, r, b in edges if r == "ACTIVE_RELEASE"}
    pins = {a: b for a, r, b in edges if r == "PINS"}
    uses, tools = defaultdict(set), defaultdict(set)
    for src, rel, dst in edges:
        if rel == "USES":
            uses[src].add(dst)
        elif rel == "REQUIRES":
            tools[src].add(dst)
    # Release timestamps come from scoped, immutable records. Bootstrap examples
    # have no application records and rank after the user's actual releases.
    latest = {}
    if active and conn.execute("SELECT has_table_privilege('af_record','SELECT') AS ok").fetchone()["ok"]:
        rows = conn.execute(
            """SELECT id FROM af_record WHERE kind='release' AND id=ANY(%s::text[])
               ORDER BY touched DESC,id""", ([v.removeprefix("Release:") for v in active.values()],)
        )
        latest = {"Release:" + row["id"]: rank for rank, row in enumerate(rows)}
    anchors = ("Skill:reconcile@2", "Skill:nudge@1", "Skill:digest@1", "Skill:ocr@1")
    titles = ("Supplier Status Tracker", "Next-Step Nudger", "Web Knowledge Monitor", "Document Checklist")
    groups = defaultdict(list)
    for desk in owners.keys() & active.keys():
        release = active[desk]
        if release not in pins:
            continue
        workflow = pins[release]
        title = nodes[owners[desk]]["label"]
        anchor = next((i for i, skill in enumerate(anchors)
                       if skill in uses[workflow] or title == titles[i]), None)
        group = (anchor, "") if anchor is not None else (len(anchors), title)
        groups[group].append((latest.get(release, len(latest)), owners[desk], release, workflow))
    chains = [min(groups[key])[1:] for key in sorted(groups)]
    rank = {}

    def include(uid):
        rank.setdefault(uid, len(rank))

    def pair(skill):
        include(skill)
        if tools[skill]:
            include(min(tools[skill], key=lambda t: (t in rank, t)))

    # The first twelve nodes form two complete chains with a shared skill,
    # including the risk connector whenever it is visible. No edges are invented.
    common = ("Skill:output@1", "Skill:approval@1", "Skill:recheck@1", "Skill:queue@1")
    for i, (agent, release, workflow) in enumerate(chains):
        for uid in (agent, release, workflow):
            include(uid)
        primary = next((s for s in anchors if s in uses[workflow]), None)
        if not primary:
            primary = min(uses[workflow] - set(common), default=None)
        if primary:
            pair(primary)
        if i == 1:
            shared = uses[chains[0][2]] & uses[workflow]
            hub = next((s for s in common if s in shared), None)
            if hub:
                pair(hub)

    # A round per representative keeps the four workflows balanced. Additional
    # connectors and duplicate QA deployments remain reachable through pagination.
    skills = [uses[wf] for _, _, wf in chains]
    for skill in common:
        if sum(skill in group for group in skills) >= 2:
            pair(skill)
    while True:
        before = len(rank)
        for candidates in skills:
            remaining = candidates - rank.keys()
            if remaining:
                pair(min(remaining, key=lambda s: (not (tools[s] - rank.keys()), s)))
        if len(rank) == before:
            break
    for skill in list(rank):
        for tool in sorted(tools.get(skill, ())):
            include(tool)
    for key in sorted(groups):
        for _, agent, release, workflow in sorted(groups[key])[1:]:
            for uid in (agent, release, workflow):
                include(uid)
    return rank


def _nicknames(nodes):
    """Disambiguate repeated deploys without changing labels, IDs or search semantics."""
    repeated = defaultdict(list)
    for node in nodes.values():
        if node["kind"] in ("Agent", "Release", "Workflow"):
            repeated[node["kind"], node["label"]].append(node)
    for (kind, label), group in repeated.items():
        if len(group) < 2:
            continue
        title = label.split(" · ")[0]
        short = {"Supplier Status Tracker": "Tracker", "Next-Step Nudger": "Nudger",
                 "Web Knowledge Monitor": "Monitor", "Document Checklist": "Checklist"}.get(title, title)
        for node in sorted(group, key=lambda n: n["id"]):
            ref = node["id"].split(":", 1)[1]
            suffix = "Demo" if ref.split("@")[0] in {"tracker", "nudger", "documents", "web"} else ref[:6]
            version = {"Agent": "", "Release": f" r{node['version']}", "Workflow": " flow"}[kind]
            node["nickname"] = f"{short}{version} · {suffix}"


def graph(conn, scope, focus="", depth=2, kind="", q="", offset=0, limit=80):
    nodes, edges, meta = snapshot(conn, scope)
    depth = min(8, max(0, int(depth)))
    offset, limit = max(0, int(offset)), min(200, max(1, int(limit)))
    adj = defaultdict(set)
    for a, _, b in edges:
        adj[a].add(b)
        adj[b].add(a)
    distance = _walk(focus, adj, depth) if focus else dict.fromkeys(nodes, 0)
    kinds = {v.lower().strip() for v in (kind or "").split(",") if v.strip()}
    query = (q or "").lower().strip()
    order = {kind: i for i, kind in enumerate(KINDS)}
    _nicknames(nodes)
    rank = {} if focus else _global_order(conn, nodes, edges)

    def key(uid):
        n = nodes[uid]
        return distance.get(uid, 0), rank.get(uid, len(rank)), order.get(n["kind"], 999), n["label"], uid

    matches = sorted(
        (uid for uid, n in nodes.items() if uid in distance and
         (uid == focus or ((not kinds or n["kind"].lower() in kinds) and
          query in f"{uid} {n['label']} {n['description']}".lower()))), key=key
    )
    end = offset + limit
    page, loaded = set(matches[offset:end]), set(matches[:end])
    usage = {a for a, _, b in edges if b == focus}
    effect = reverse(focus, edges)
    return meta | {
        "nodes": [nodes[i] for i in matches[offset:end]],
        "edges": [{"source": a, "target": b, "type": r} for a, r, b in sorted(edges)
                  if a in loaded and b in loaded and (a in page or b in page)],
        "usage": [nodes[i] for i in sorted(usage, key=key)[:100]],
        "impact": [nodes[i] for i in sorted(effect, key=lambda i: (effect[i], i))[:100]],
        "more": len(matches) > end,
    }
