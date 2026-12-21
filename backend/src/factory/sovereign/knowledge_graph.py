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
    return {(r["src"], r["rel"], r["dst"]) for r in conn.execute(
        "SELECT * FROM (SELECT src,rel,dst FROM kg_edge UNION " + HANDOFF_DEPENDENCIES +
        ") rels WHERE src=ANY(%s::text[]) AND dst=ANY(%s::text[])", (ids, ids)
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
    # Keep each required tool next to its first skill on a paginated Global Graph.
    # Show the four sample capabilities before auxiliary control skills.
    anchors = ["Skill:ocr@1", "Skill:nudge@1", "Skill:reconcile@2", "Skill:digest@1"]
    priority = {key: i for i, key in enumerate(anchors)}
    parents = {}
    for src, rel, dst in edges:
        if rel == "REQUIRES":
            parents[dst] = min((priority.get(src, len(anchors)), src), parents.get(dst, (999, "")))
    # Interleave active chains and their skills on Global pages. A long history of
    # releases must not push all skill/tool pairs off the initial viewport.
    featured = {}
    if not focus:
        owners = {a: b for a, r, b in edges if r == "OWNS"}
        active = {a: b for a, r, b in edges if r == "ACTIVE_RELEASE"}
        pins = {a: b for a, r, b in edges if r == "PINS"}
        groups = defaultdict(list)
        for desk in sorted(owners.keys() & active.keys()):
            groups[nodes[owners[desk]]["label"]].append(desk)
        chains = sorted((i, name, desk) for name, desks in groups.items() for i, desk in enumerate(desks))
        for index, (_, _, desk) in enumerate(chains):
            for stage, uid in enumerate((owners[desk], active[desk], pins.get(active[desk]))):
                if uid:
                    featured[uid] = index // 2, stage, index

    def key(uid):
        n = nodes[uid]
        group = order.get(n["kind"], 999)
        item = 0, n["label"].lower()
        if n["kind"] in ("Skill", "Tool"):
            group = order["Skill"]
            item = parents.get(uid, (priority.get(uid, len(anchors)), uid))
        if not focus and uid in featured:
            batch, stage, index = featured[uid]
            return 0, batch * 4 + stage, (index, ""), uid
        if not focus:
            if group == order["Skill"] and item[0] < len(anchors):
                group = 3 + 4 * (item[0] // 3)
            else:
                group += 2 * len(chains) + 8
        return distance.get(uid, 0), group, item, uid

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
