"""Hybrid retrieval of candidates, with cited documents kept separate from instructions."""
from collections import defaultdict
from math import ceil
from time import perf_counter

from factory.domain.errors import require
from .knowledge_graph import DEPENDENCY, snapshot
from .knowledge_store import MODEL, VISIBLE, embedding, grants, identity, mask, text_tokens

MODES = ("keyword", "hybrid", "kg", "graphrag")
RELATED = {"PREVIOUS", "DUPLICATES", "CONFLICT_WITH", "SUPPORTED_BY", "READ", "FOR_CASE"}


def _expand(conn, scope, scores, include_sources):
    nodes, edges, _ = snapshot(conn, scope)
    # Limit expansion to the two most pertinent seed entities and two hops.
    # Preserve both sides of conflicting claims; never let text choose a graph operation.
    links = defaultdict(list)
    for a, rel, b in edges:
        if rel in DEPENDENCY:
            links[a].append(b)
        elif include_sources and rel in RELATED:
            links[a].append(b)
            links[b].append(a)
    frontier = sorted(scores, key=lambda i: (-scores[i], i))[:2]
    for _ in range(2):
        added = set()
        for src in frontier:
            for dst in sorted(links[src])[:20]:
                if dst in scores or dst not in nodes:
                    continue
                scores[dst] = scores[src] * .95
                added.add(dst)
        frontier = sorted(added)


def search(conn, scope, q, *, limit=10, mode="hybrid"):
    identity(conn, scope)
    require(mode in MODES and isinstance(q, str) and 0 < len(q.strip()) <= 1024, "INVALID_SEARCH", 422)
    q = mask(q.strip())
    limit = min(max(int(limit), 1), 50)
    terms = " | ".join(dict.fromkeys(text_tokens(q).split()))
    if not terms:
        return []
    exact = conn.execute(
        """SELECT n.id FROM kg_node n WHERE
           (lower(n.id)=lower(%s) OR lower(n.label)=lower(%s)
            OR right(lower(n.id),length(%s::text)+1)=':'||lower(%s))
           AND """ + VISIBLE + " ORDER BY n.id LIMIT 50", (q, q, q, q, *grants(scope)),
    ).fetchall()
    # Native FTS + cosine distance. Chunk ordinals determine citation locations.
    keyword = conn.execute(
        """SELECT c.id,c.part,ts_rank_cd(c.words,query) AS weight
           FROM kg_chunk c JOIN kg_node n USING(scope,id),to_tsquery('simple',%s) AS query
           WHERE c.words @@ query AND c.model=%s AND """ + VISIBLE +
        " ORDER BY weight DESC,c.id,c.part LIMIT 60", (terms, MODEL, *grants(scope)),
    ).fetchall()
    ranks = [keyword]
    if mode != "keyword":
        vector = conn.execute(
            """SELECT c.id,c.part,c.embedding <=> %s::vector AS distance
               FROM kg_chunk c JOIN kg_node n USING(scope,id)
               WHERE c.model=%s AND c.embedding IS NOT NULL AND """ + VISIBLE +
            " ORDER BY distance,c.id,c.part LIMIT 60", (embedding(q), MODEL, *grants(scope)),
        ).fetchall()
        ranks.append([r for r in vector if r["distance"] < .72])
    scores = defaultdict(float, {row["id"]: 1.0 for row in exact})
    parts = {}
    for rank in ranks:
        seen = set()
        for pos, hit in enumerate(rank):
            uid = hit["id"]
            if uid not in seen:
                scores[uid] += 1 / (61 + pos)
                parts.setdefault(uid, hit["part"])
                seen.add(uid)
    if scores and mode in ("kg", "graphrag"):
        _expand(conn, scope, scores, mode == "graphrag")
    best = sorted(scores, key=lambda i: (-scores[i], i))[:limit]
    if not best:
        return []
    rows = conn.execute(
        """SELECT n.id,n.kind,n.label,n.version,n.description,d.layer,d.source,d.record_key,d.location,
                  d.artifact_id::text,d.observed_at::text,
                  coalesce(n.valid_until,d.fixture_valid_until)::text AS valid_until,
                  d.reference_only,coalesce(left(c.masked_text,480),'') AS excerpt,c.part
           FROM kg_node n LEFT JOIN kg_document d USING(scope,id)
           JOIN unnest(%s::text[],%s::integer[]) AS wanted(uid,part) ON wanted.uid=n.id
           LEFT JOIN kg_chunk c ON c.id=n.id AND c.part=wanted.part AND c.model=%s
           WHERE """ + VISIBLE, (best, [parts.get(i, 0) for i in best], MODEL, *grants(scope)),
    ).fetchall()
    return sorted(rows, key=lambda row: best.index(row["id"]))


def benchmark(conn, scope):
    """Small reproducible fixture benchmark. No model calls, no production corpus."""
    from .compiler import compile_workflow, workflow
    from .execution import execute, sandbox
    from .examples import snapshot as fixture

    # Independent expected case citations are pinned to the synthetic source snapshots.
    queries = [
        ("tracker", "đối chiếu rủi ro nhà cung cấp", "risk.read@2", "P-024",
         {"CW-024@2", "RA-024@5", "S-24@1", "TH-024@1"}),
        ("web", "robot bệnh viện bản tin", "digest.template@1", "B-18", {"B-18@1", "B-18@2"}),
        ("nudger", "soạn nhắc việc nội bộ", "internal.compose@1", "P-024",
         {"WAIT-024@5", "TEAM-RISK@1", "WORKDAYS@1", "TH-024@1"}),
        ("documents", "nhận dạng chứng từ", "smartreader.ocr@1", "TF-1041", {"TF-1041@1"}),
    ]
    results = {}
    for mode in MODES:
        hits = passed = cited = correct = 0
        elapsed = []
        for kind, query, tool, case, expected in queries:
            before = perf_counter()
            rows = search(conn, scope, query, mode=mode, limit=5)
            elapsed.append(1000 * (perf_counter() - before))
            if "Tool:" + tool in {row["id"] for row in rows}:
                hits += 1
                compiled = compile_workflow(workflow(kind))
                result = execute(compiled, fixture(kind))
                evidence = {item["id"] for item in result["evidence"] if item.get("location")}
                if result.get("rows") and sandbox(compiled)["passed"]:
                    passed += 1
                    refs = {ref for row in result["rows"] if row["case_ref"] == case
                            for ref in row.get("evidence_refs", [])}
                    cited += int(bool(refs) and refs <= evidence)
                    correct += int(refs == expected and refs <= evidence)
        n = len(queries)
        results[mode] = {
            "queries": n, "tool_recall_at_5": hits / n, "workflow_pass_rate": passed / n,
            "citation_coverage": cited / n, "citation_accuracy": correct / n,
            "p95_ms": round(sorted(elapsed)[ceil(.95 * n) - 1], 2),
            "model_cost_usd": 0,
        }
    return results
