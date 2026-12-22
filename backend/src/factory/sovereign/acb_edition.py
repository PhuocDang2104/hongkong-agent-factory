"""Import the published training edition into the existing, isolated knowledge service."""
import json
import time

from factory.acb import records
from factory.acb_publication import documents

from .db import ACTOR, transaction
from .knowledge_graph import enqueue, snapshot
from .knowledge_search import MODES, search
from .knowledge_store import ingest, link, node

EDITION = "ACB-20261222-v1"
PERMISSION = ["acb.training.read"]


def seed(conn, scope):
    sources = {}
    data = records()
    for kind, rows in data.items():
        for row in rows:
            code = row["code"]
            layer = {"policies": "business", "profile": "enterprise", "services": "enterprise"}.get(
                kind, "operational")
            text = "ACB " + kind + " " + " · ".join(f"{k}: {v}" for k, v in row.items())
            ref = ingest(conn, scope, source=EDITION, layer=layer, record_key=code, version="1",
                         location=f"edition://{EDITION}/{kind}/{code}", text=text, required=PERMISSION)
            sources[code] = ref["id"]
            if kind == "policies":
                owner = node(conn, "Owner", f"{EDITION}/{code}", row["owner"], required=PERMISSION)
                link(conn, ref["id"], "ASSIGNED_TO", owner)
                for suffix, _, extracted in documents(row):
                    name = code + "." + suffix
                    doc = ingest(conn, scope, source=EDITION, layer=layer, record_key=name, version="1",
                                 location=f"edition://{EDITION}/documents/{name}", text=extracted,
                                 required=PERMISSION)
                    link(conn, ref["id"], "SUPPORTED_BY", doc["id"])
    for kind, rows in data.items():
        for row in rows:
            key = sources[row["code"]]
            for field, relation in (("service", "USES"), ("vendor", "DEPENDS_ON"),
                                    ("request", "FOR_CASE"), ("policy", "REQUIRES")):
                if field in row:
                    link(conn, key, relation, sources[row[field]])
            for code in {"requests": ["MS-01", "KS-03", "NCC-02"], "orders": ["DC-04"],
                         "services": ["HT-05", "VH-09"], "vendors": ["NCC-02"]}.get(kind, []):
                link(conn, key, "REQUIRES", sources[code])
    enqueue(conn)
    return len(sources)


QUERIES = [
    ("ba báo giá", "MS-01"), ("hóa đơn nghiệm thu", "DC-04"),
    ("RTO RPO", "HT-05"), ("phân tách nhiệm vụ", "KS-03"),
    ("MCP agentic", "AI-08"), ("gián đoạn P1", "SC-11"),
    ("least privilege IAM", "QL-12"), ("phiếu thay đổi CAB", "VH-09"),
    ("lô chi lương", "LO-10"), ("PII CCCD masking", "DL-06"),
    ("banking watch", "TT-07"), ("hồ sơ nhà cung cấp KYS", "NCC-02"),
]


def verify():
    for _ in range(40):
        with transaction(ACTOR, write=False) as db:
            _, edges, state = snapshot(db.conn, ACTOR)
        if state["source"] == "NEO4J":
            break
        time.sleep(2)
    else:
        raise RuntimeError("Knowledge projection has not caught up")
    print(state, "edition edges", sum(EDITION in src for src, _, _ in edges))
    with transaction(ACTOR, write=False) as db:
        count = db.conn.execute(
            """SELECT count(*) AS n, count(c.embedding) AS vectors, count(d.artifact_id) AS objects
            FROM kg_document d LEFT JOIN kg_chunk c USING (scope,id) WHERE d.source=%s""", (EDITION,)
        ).fetchone()
        print(count)
        assert count["n"] == count["vectors"] == count["objects"]
        assert count["n"] >= sum(map(len, records().values())) + 24
        for mode in MODES:
            times, misses = [], []
            for text, expected in QUERIES:
                start = time.monotonic()
                hits = search(db.conn, ACTOR, text, mode=mode, limit=5)
                times.append(1000 * (time.monotonic() - start))
                if not any(h["source"] == EDITION and h["record_key"].split(".")[0] == expected for h in hits):
                    misses.append(expected)
            print(mode, "hit@5", len(times)-len(misses), "/", len(times),
                  "p95(ms)", round(max(times), 2), "miss", misses)
        limited = ACTOR | {"permissions": []}
        assert not any(h["source"] == EDITION for h in search(db.conn, limited, "MS-01", limit=50))


if __name__ == "__main__":
    with transaction(ACTOR) as db:
        print("Edition records", seed(db.conn, ACTOR))
    verify()
