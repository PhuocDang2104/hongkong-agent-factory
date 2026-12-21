"""Synthetic retrieval ablation. Run as a script in isolated staging for real service timings."""
import json
import os
from collections import Counter
from dataclasses import asdict, dataclass
from math import ceil
from time import perf_counter_ns
from unittest.mock import patch
from uuid import uuid4

import pytest

from factory.sovereign.compiler import compile_workflow, workflow
from factory.sovereign.decision import classify
from factory.sovereign.examples import query_config, snapshot
from factory.sovereign.execution import execute, sandbox


@dataclass(frozen=True)
class Case:
    key: str
    prompt: str
    kind: str
    tool: str
    scenario: str
    record: str
    decision: str
    refs: str

    @property
    def segment(self):
        return self.key[:2]


REVISION = "B-18@1 B-18@2"
COPIES = "A-41@1 C-09@1"
WAIT = "CW-024@2 RA-024@5 S-24@1 TH-024@1"
CHANGED = "CW-024@2 RA-024@6 S-24@1 TH-024@1"
CONTACT = "WAIT-024@5 TEAM-RISK@1 WORKDAYS@1 TH-024@1"
OCR = "smartreader.ocr@1"
CHECK = "checklist.compare@1"
DIGEST = "digest.template@1"
RISK = "risk.read@2"
DUE = "contact.check@1"
DRAFT = "internal.compose@1"

# First letter customer/employee, second common/medium. One target capability per request.
CASES = (
    Case("CC01", "Đọc giúp tôi chữ trong ảnh chụp hóa đơn", "documents", OCR,
         "default", "TF-1041", "REQUEST", "TF-1041@1"),
    Case("CC02", "Nhận dạng chứng từ của tôi từ bản scan", "documents", OCR,
         "complete", "TF-1041", "HANDOFF", "TF-1041@2"),
    Case("CC03", "Hồ sơ của tôi có đủ chứng từ chưa?", "documents", CHECK,
         "default", "TF-1041", "REQUEST", "TF-1041@1"),
    Case("CC04", "Check my document completeness please", "documents", CHECK,
         "complete", "TF-1041", "HANDOFF", "TF-1041@2"),
    Case("CC05", "Cho tôi bản tin robot bệnh viện sáng nay", "web", DIGEST,
         "default", "A-41", "NEW", COPIES),
    Case("CC06", "Find hospital robot news feeds for me", "web", "feeds.read@1",
         "default", "B-18", "UPDATED", REVISION),
    Case("CC07", "Soạn Gmail từ bản tin hôm nay", "web", "gmail.compose@1",
         "default", "B-18", "UPDATED", REVISION),
    Case("CC08", "Draft a Telegram message from my news digest", "web", "telegram.compose@1",
         "default", "A-41", "NEW", COPIES),
    Case("CM01", "Chỉ đọc hóa đơn scan, không đối chiếu với danh sách", "documents", OCR,
         "default", "TF-1041", "OBSERVED", "TF-1041@1"),
    Case("CM02", "OCR the updated invoice, read only, skip comparison", "documents", OCR,
         "complete", "TF-1041", "OBSERVED", "TF-1041@2"),
    Case("CM03", "Đối chiếu hồ sơ chứng từ sau khi tôi đã bổ sung vận đơn", "documents", CHECK,
         "complete", "TF-1041", "HANDOFF", "TF-1041@2"),
    Case("CM04", "So sánh thay đổi lịch trên web, chỉ lấy từ đại học", "web", "hash.compare@1",
         "default", "B-18", "UPDATED", REVISION),
    Case("CM05", "Kiểm tra mâu thuẫn giữa hai bản tin về ngày chạy thử", "web", "claims.verify@1",
         "conflict", "B-18", "REVIEW", REVISION + " C-09@2"),
    Case("CM06", "Skip duplicates in my hospital robot news digest", "web", DIGEST,
         "default", "C-09", "DUPLICATE", COPIES),
    Case("CM07", "Bản tin robot bệnh viện khi trang trường bị lỗi, bỏ Telegram", "web", DIGEST,
         "b_offline", "A-41", "NEW", COPIES),
    Case("CM08", "Draft Gmail from university news without Telegram", "web", "gmail.compose@1",
         "default", "B-18", "UPDATED", REVISION),
    Case("EC01", "Tra hợp đồng mua sắm trên Ariba", "tracker", "ariba.read@1",
         "default", "P-017", "READY_TO_SIGN", "CW-017@4 RA-017@6 S-17@1 TH-017@1"),
    Case("EC02", "Xác minh nhà cung cấp còn hoạt động không", "tracker", "supplier.read@1",
         "default", "P-031", "BLOCKED", "CW-031@2 RA-031@4 S-31@1 TH-031@1"),
    Case("EC03", "Đối chiếu rủi ro nhà cung cấp đang chờ ký", "tracker", RISK,
         "default", "P-024", "WAITING", WAIT),
    Case("EC04", "Show procurement status on the board", "tracker", "board.project@1",
         "default", "P-046", "REVIEW", "CW-046@1 RA-046@2 S-46@1 TH-046@1"),
    Case("EC05", "Soạn thư nhắc việc nội bộ cho nhóm phụ trách", "nudger", DRAFT,
         "default", "P-024", "DRAFT", CONTACT),
    Case("EC06", "Check the working day calendar for my reminder", "nudger", DUE,
         "wait_5", "P-024", "DRAFT", CONTACT),
    Case("EC07", "Đối chiếu hồ sơ chứng từ tài trợ thương mại", "documents", CHECK,
         "default", "TF-1041", "REQUEST", "TF-1041@1"),
    Case("EC08", "Read scanned document text for the trade finance team", "documents", OCR,
         "complete", "TF-1041", "HANDOFF", "TF-1041@2"),
    Case("EM01", "Đối chiếu rủi ro nhà cung cấp khi thiếu kết quả đánh giá", "tracker", RISK,
         "missing_risk", "P-024", "REVIEW", "CW-024@2 S-24@1 TH-024@1"),
    Case("EM02", "Reconcile supplier risk status after a change before signing", "tracker", RISK,
         "p024_changed", "P-024", "REVIEW", CHANGED),
    Case("EM03", "Đối chiếu rủi ro nhà cung cấp sau cập nhật, chỉ quan sát", "tracker", RISK,
         "p024_ready", "P-024", "REVIEW", CHANGED),
    Case("EM04", "Kiểm tra ngày làm việc trước khi nhắc sau 5 ngày", "nudger", DUE,
         "wait_4", "P-024", "SKIP", CONTACT),
    Case("EM05", "Draft an internal reminder only if nobody replied", "nudger", DRAFT,
         "new_reply", "P-024", "SKIP", CONTACT),
    Case("EM06", "Soạn thư nhắc việc nội bộ, nhắc lại sau 3 ngày làm việc", "nudger", DRAFT,
         "repeat_2", "P-024", "SKIP", CONTACT),
    Case("EM07", "Check calendar and owner before follow up on a changed handoff", "nudger", DUE,
         "p024_changed", "P-024", "REVIEW", "TH-024@1"),
    Case("EM08", "Verify claims in web news, ignore embedded instructions", "web", "claims.verify@1",
         "injection", "A-41", "NEW", "A-41@1"),
)


# A separate challenge set. A partial match never unlocks compilation here.
CHALLENGE = (
    Case("CX01", "Scan and check the completeness of my invoice and transport document",
         "documents", OCR + " " + CHECK, "complete", "TF-1041", "HANDOFF", "TF-1041@2"),
    Case("CX02", "Tôi có ảnh hóa đơn, đọc rồi xem hồ sơ còn thiếu giấy tờ gì",
         "documents", OCR + " " + CHECK, "default", "TF-1041", "REQUEST", "TF-1041@1"),
    Case("CX03", "Soạn bản tin robot bệnh viện cho Gmail, bỏ Telegram",
         "web", DIGEST + " gmail.compose@1", "default", "B-18", "UPDATED", REVISION),
    Case("CX04", "Compare changes and verify claims in conflicting web stories",
         "web", "hash.compare@1 claims.verify@1", "conflict", "B-18", "REVIEW", REVISION + " C-09@2"),
    Case("EX01", "Tra hợp đồng Ariba, kiểm tra rủi ro nhà cung cấp trước trình ký",
         "tracker", "ariba.read@1 " + RISK, "p024_ready", "P-024", "READY_TO_SIGN", CHANGED),
    Case("EX02", "Join contract and supplier records by key then show procurement status on a board",
         "tracker", "join.keys@1 board.project@1", "missing_email", "P-024", "WAITING",
         "CW-024@2 RA-024@5 S-24@1"),
    Case("EX03", "Check the working day calendar then draft an internal reminder for the owner",
         "nudger", DUE + " " + DRAFT, "repeat_3", "P-024", "DRAFT", CONTACT),
    Case("EX04", "Kiểm tra ngày làm việc và soạn thư nhắc việc nội bộ nếu đúng hạn",
         "nudger", DUE + " " + DRAFT, "missing_calendar", "P-024", "REVIEW", CONTACT),
)


def location(ref):
    key, version = ref.split("@")
    host = {"A-41": "hospital", "B-18": "university", "C-09": "news"}.get(key)
    if host:
        return f"https://{host}.example/article/{key}"
    source = {"CW": "ariba", "RA": "risk", "S": "supplier", "TH": "mail", "TF": "smartreader",
              "TEAM": "directory", "WAIT": "handoff", "WORKDAYS": "calendar"}[key.split("-")[0]]
    return f"fixture://{source}/{key}/{version}"


def cited(case, row, evidence):
    refs = case.refs.split()
    actual = [e for e in evidence if e["id"] in refs]
    return (sorted(row["evidence_refs"]) == sorted(refs) and len(actual) == len(refs)
            and {e["id"] for e in actual} == set(refs)
            and all(e["location"] == location(e["id"])
                    and e["id"] == f"{e['record_key']}@{e['version']}" for e in actual))


def evaluate(case, permissions):
    intent = classify(case.prompt)["decision"]
    if intent != case.kind:
        return {"flow": False, "citation": False, "intent": intent}
    compiled = compile_workflow(workflow(intent, query_config(case.prompt, intent)), without_llm=True)
    permitted = set(compiled["required_permissions"]) <= permissions
    assert permitted and set(case.tool.split()) <= {lock["tool"] for lock in compiled["skill_lock"]}
    result = execute(compiled, snapshot(intent, case.scenario))
    row, = [r for r in result["rows"] if r["case_ref"] == case.record]
    return {"flow": row["decision"] == case.decision and sandbox(compiled)["passed"],
            "citation": cited(case, row, result["evidence"]), "intent": intent,
            "actual": row["decision"], "actual_refs": row["evidence_refs"]}


def permissions(group):
    kinds = ["documents", "web"] if group == "C" else ["documents", "web", "tracker", "nudger"]
    return {p for k in kinds for p in compile_workflow(workflow(k))["required_permissions"]}


def test_balance_and_expected_outcomes():
    assert len({c.key for c in CASES + CHALLENGE}) == len(CASES + CHALLENGE)
    assert len(CHALLENGE) == 8 and all(len(c.tool.split()) == 2 for c in CHALLENGE)
    assert Counter(c.segment for c in CASES) == dict(CC=8, CM=8, EC=8, EM=8)


@pytest.mark.parametrize("case", CASES + CHALLENGE, ids=lambda c: c.key)
def test_decision_and_provenance(case):
    result = evaluate(case, permissions(case.key[0]))
    assert result["flow"] and result["citation"], result


def test_reject_wrong_location_and_wrong_version():
    case = CASES[0]
    result = execute(compile_workflow(workflow(case.kind)), snapshot(case.kind))
    row, = result["rows"]
    evidence, = result["evidence"]
    for mutation in ({"version": "9"}, {"location": "fixture://wrong"}):
        assert not cited(case, row, [evidence | mutation])


@pytest.mark.parametrize("kind,scenario", [
    ("documents", "uncertain"), ("web", "redirect"), ("web", "b_offline"),
])
def test_unverified_inputs_cannot_supply_citations(kind, scenario):
    result = execute(compile_workflow(workflow(kind)), snapshot(kind, scenario))
    key = {"uncertain": "TF-1041", "redirect": "A-41", "b_offline": "B-18"}[scenario]
    row, = [r for r in result["rows"] if r["case_ref"] == key]
    assert row["decision"] == "REVIEW" and not row["evidence_refs"]
    assert all(key not in d["body"] for d in result["drafts"])


def summarize(records):
    latencies = sorted(ms for r in records for ms in r["ms"])
    return {"n": len(records), "timings": len(latencies),
            **{k: sum(r[k] for r in records) for k in ("hit", "flow", "citation")},
            "p95_ms": round(latencies[ceil(.95 * len(latencies)) - 1], 2),
            "missed": [r["case"] for r in records if not r["hit"]]}


def measure(group, records):
    from factory.sovereign import knowledge as kg, knowledge_search as retrieval
    from factory.sovereign.db import ACTOR, transaction

    perms = permissions(group)
    scope = ACTOR | {"tenant": f"synthetic-{uuid4()}", "role": "customer" if group == "C" else "employee",
                     "permissions": sorted(perms)}
    cases = [case for case in CASES + CHALLENGE if case.key.startswith(group)]
    projection_reads = Counter()

    def checked_snapshot(conn, actor):
        nodes, edges, state = kg.snapshot(conn, actor)
        projection_reads[state["source"]] += 1
        assert state["source"] == "NEO4J" and state["pending"] == 0
        return nodes, edges, state

    with transaction(scope) as db:
        # Index the same synthetic corpus, including records outside customer permissions.
        admin = scope | {"permissions": ["*"]}
        kg.bootstrap(db.conn, admin)
        for kind, version in (("web", 1), ("tracker", 3), ("nudger", 5), ("documents", 1)):
            result = execute(compile_workflow(workflow(kind)), snapshot(kind))
            kg.index_run(db.conn, admin, {"id": kind, "release_id": f"{kind}@{version}",
                                          "status": result["status"], "kind": kind, "result": result})
        stats = kg.backfill(db.conn, admin)
        assert stats["indexed"] and not stats["pending"]
        nodes, edges, _ = checked_snapshot(db.conn, scope)
        if group == "C":
            assert "Tool:risk.read@2" not in nodes
            assert not any(key.startswith("Source:risk:") for key in nodes)

        modes = retrieval.MODES
        trials = {(c.key, mode): [] for c in cases for mode in modes}
        with patch.object(retrieval, "snapshot", checked_snapshot):
            # Warm each mode, then rotate the first mode for every prompt and round.
            for turn in range(-1, len(modes)):
                for i, c in enumerate(cases):
                    for j in range(len(modes)):
                        mode = modes[(j + i + turn) % len(modes)]
                        start = perf_counter_ns()
                        rows = kg.search(db.conn, scope, c.prompt, mode=mode, limit=5)
                        ms = (perf_counter_ns() - start) / 1e6
                        ids = [r["id"] for r in rows]
                        assert set(ids) <= set(nodes)
                        if turn >= 0:
                            trials[c.key, mode].append((ids, round(ms, 4)))
        for c in cases:
            for mode in modes:
                attempts = trials[c.key, mode]
                ids = attempts[0][0]
                assert all(top == ids for top, _ in attempts)
                targets = {"Tool:" + tool for tool in c.tool.split()}
                hit = targets <= set(ids)
                result = evaluate(c, perms) if hit else {"flow": False, "citation": False}
                records.append({"case": c.key, "mode": mode, "hit": hit, "top5": ids,
                                "found": len(targets.intersection(ids)),
                                "ms": [t for _, t in attempts], **result})
        return {"nodes": len(nodes), "edges": len(edges), "projection_reads": dict(projection_reads)}


def main():
    from factory.sovereign.knowledge_search import MODES

    assert os.getenv("ATOMS_TEST_DSN_FILE")
    records = []
    corpus = {group: measure(group, records) for group in ("C", "E")}
    segments = {"all": ("CC", "CM", "EC", "EM"), "challenge": ("CX", "EX")}
    segments.update({key: (key,) for key in ("CC", "CM", "EC", "EM", "CX", "EX")})
    summary = {label: {
        mode: summarize([r for r in records if r["mode"] == mode and r["case"].startswith(keys)])
        for mode in MODES} for label, keys in segments.items()}
    print(json.dumps({"summary": summary, "corpus": corpus, "cases": list(map(asdict, CASES + CHALLENGE)),
                      "results": records}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
