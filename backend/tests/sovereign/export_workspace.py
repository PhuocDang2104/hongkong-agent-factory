"""Export synthetic, approved Factory releases using the real proposals API in a QA tenant."""

import json
import sys
from uuid import uuid4

from fastapi.testclient import TestClient

from factory.entrypoints import sovereign as api
from factory.sovereign import builder, graphs, runtime
from factory.sovereign.db import ACTOR, transaction

QUERY = "Tạo agent đối soát hóa đơn từ tin nhắn. Tìm PO theo mã trong đơn mua, tính tiền hóa đơn trừ giá trị PO, ghi một dòng vào Sheets. Dừng nếu trùng hóa đơn hoặc thiếu PO. Đánh dấu kiểm tra khi chênh lệch khác 0."
CASES = [
    ("HD-008", "PO-008", 240080000, [240000000], [], "REVIEW", 80000),
    ("INV-197", "PO-104", 731, [731], [], "MATCH", 0),
    ("INV-662", "PO-994", 450319, [452123], [], "REVIEW", -1804),
    ("INV-379", "PO-114", 101, [], [], "MISSING", None),
    ("INV-552", "PO-119", 401, [300, 210], [], "MISSING", None),
    ("INV-992", "PO-882", 9001, [1080], ["INV-992"], "DUPLICATE", None),
]


def build_release(client, reverse):
    def post(path, **kwargs):
        r = client.post(path, json=kwargs)
        assert r.status_code == 200, (path, r.status_code, r.text[:180])
        return r.json()

    query = QUERY.replace("tiền hóa đơn trừ giá trị PO", "giá trị PO trừ tiền hóa đơn") if reverse else QUERY
    j = post("proposals", query=query)
    key = j["id"]
    print(key, j["kind"], j["phase"], file=sys.stderr)
    assert j["kind"] == "ledger"
    for action in ("CONFIRM", "PROPOSE", "TEST", "APPROVE", "DEPLOY"):
        if action in ("TEST", "DEPLOY"):
            step = "tests" if action == "TEST" else "deploy"
            j = post(f"workflows/{key}/{step}", version=j["version"])
        else:
            j = post(f"jobs/{key}/decisions", version=j["version"], decision=action)
        print(action, j["phase"], file=sys.stderr)
    assert set(j["artifacts"]) == set(builder.OUTPUTS)
    assert j["reports"]["Theo"]["passed"] and j["reports"]["Zara"]["decision"] == "ALLOW"
    run = post("runs", desk_id=j["desk_id"], idempotency_key="proof-v1")
    assert run["release_id"] == j["release_id"]
    print("run", run["id"], run["result"]["rows"][0], file=sys.stderr)
    with transaction(api.ACTOR) as db:
        rel = runtime.pin(db, db.get("desk", j["desk_id"]))
        assert rel["id"] == run["release_id"]
        graph = graphs.compiled_graph(rel).compile()
        for invoice, code, billed, amounts, seen, decision, delta in CASES:
            message = {"invoice": invoice, "code": code, "billed": billed}
            orders = [{"code": "PO-000", "amount": 60}] + [{"code": code, "amount": a} for a in amounts]
            source = {"message": message, "orders": orders, "seen": seen, "clock": "2026-05-25T08:00:00Z"}
            result = runtime.run_graph(db, rel, source, str(uuid4()))
            assert result == graph.invoke({"source": source})["result"]
            out = result["updates"].get("row")
            print(invoice, result["rows"][0]["decision"], out, file=sys.stderr)
            assert result["rows"][0]["decision"] == decision
            expected = None if delta is None else message | {"amount": amounts[0], "delta": -delta if reverse else delta}
            assert out == expected
        return {k: rel[k] for k in ("id", "version", "job_id", "desk_id", "workflow", "digest", "without_llm",
                                     "offline", "tested", "manifest")} | {"query": query, "proof_run": run["id"]}


if __name__ == "__main__":
    api.ACTOR = ACTOR | {"tenant": "qa-" + str(uuid4())}
    with TestClient(api.app, base_url="http://localhost/api/v1/", headers={"X-Atoms-Actor": ACTOR["user"]}) as c:
        releases = [build_release(c, reverse) for reverse in (False, True)]
    print(json.dumps(releases, ensure_ascii=False, indent=2, sort_keys=True))
