"""Synthetic, offline contract for the Hong Kong evidence reader."""

import hashlib
import io
import json
import subprocess
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[2]
JUDGE = ROOT / "tests/e2e/hk_suite.py"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(root, name, value):
    path = root / name
    path.write_text(value if isinstance(value, str) else json.dumps(value), encoding="utf-8")
    path.chmod(0o600)
    return {"file": name, "sha256": digest(path)}


def invoke(root, suite, operation="ledger", *args, valid=True):
    from hk_suite import main

    pin = save(root, "manifest.json", suite)
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        code = main([operation, "--manifest", str(root / "manifest.json"), "--sha256", pin["sha256"], *args])
    assert code == (0 if valid else 2), err.getvalue()
    if not valid:
        assert not out.getvalue() and "private-content" not in err.getvalue()
        assert err.getvalue().startswith("qa-hk: ")
    return [json.loads(row) for row in out.getvalue().splitlines()]


def example(root):
    target = {"original": {"limit": 17}, "exact": [["private-content"]], "effects": {"writes": 0}}
    source = save(root, "source.json", [["private-content"]])
    expected = save(root, "expected.json", target)
    rows = []
    for index, actual in enumerate(({**target, "exact": [[]]}, target), 1):
        evidence = save(root, f"e{index}.json", {
            "run": "trial", "case": "a", "attempt": index, "actual": actual,
            "sourceSha256": source["sha256"], "provider": "lab", "model": "small",
        })
        rows.append(json.dumps({"case": "a", "attempt": index, "evidence": evidence}))
    return {
        "version": 1, "size": 2, "judgeSha256": digest(JUDGE) if JUDGE.exists() else "0" * 64,
        "cases": [
            {"id": "a", "source": source, "expected": expected, "seed": 51},
            {"id": "b", "source": None, "expected": None},
        ],
        "runs": [{
            "id": "trial", "build": "revision-one", "mode": "provider", "route": "edit",
            "branch": "default", "provider": "lab", "model": "small",
            "data": save(root, "trial.jsonl", "\n".join(rows)),
        }],
    }


def test_first_failure_survives_retry(tmp_path):
    suite = example(tmp_path)
    a, b = invoke(tmp_path, suite)
    assert a["status"] == "fail"
    assert [r["status"] for r in a["attempts"]] == ["fail", "pass"]
    first = a["attempts"][0]
    assert first["scores"] == {"original": True, "exact": False, "effects": True}
    assert first["evidence"]["sha256"] == digest(tmp_path / "e1.json")
    assert b["status"] == "blocked" and b["reason"] == "missing_source"
    assert "private-content" not in json.dumps(a)


def historical(root):
    def book(run, labels):
        data = save(root, run + ".csv", "key,grade,detail\n" + labels)
        return {
            "id": run, "build": "revision-" + run, "mode": "archive", "route": "unknown",
            "branch": "original", "data": data,
            "archive": {"key": "key", "value": "grade",
                        "labels": {"ok": "pass", "bad": "fail", "skip": "not_run", "open": "blocked"}},
        }

    return {
        "version": 1, "size": 3, "judgeSha256": digest(JUDGE) if JUDGE.exists() else "0" * 64,
        "cases": [{"id": key, "source": None, "expected": None} for key in ("a", "b", "c")],
        "runs": [
            book("early", 'b,bad,orig\na,ok,"one,two"\nc,open,pending'),
            book("late", "c,bad,trial\nb,skip,old\na,ok,trial"),
        ],
    }


def test_ledger_joins_by_id_without_promoting_inherited_cases(tmp_path):
    suite = historical(tmp_path)
    a, b, c = invoke(tmp_path, suite)
    assert a["status"] == "pass" and not a["inherited"]
    assert b["run"] == "early" and b["status"] == "fail" and b["inherited"]
    assert c["run"] == "late" and c["status"] == "fail"
    assert c["attempts"][0]["mode"] == "archive"
    assert c["attempts"][0]["scores"]["exact"] is None
    first, last = invoke(tmp_path, suite, "compare")
    assert first["counts"] == {"pass": 1, "fail": 1, "blocked": 1}
    assert last["counts"] == {"pass": 1, "fail": 1}
    assert last["notRun"] == 1 and last["cumulative"] == {"pass": 1, "fail": 2}
    assert last["changes"] == [{"case": "c", "before": "blocked", "after": "fail"}]
    assert invoke(tmp_path, suite, "ledger", "--case", "b") == [b]


@pytest.mark.parametrize("issue", ["answer", "source", "evidence", "judge", "duplicate", "gap",
                                    "missing", "extra", "model", "provider", "permission", "symlink",
                                    "unknown", "swapped", "sourceMismatch", "duplicateKey"])
def test_invalid_evidence_never_yields_partial_output(tmp_path, issue):
    suite = example(tmp_path)
    run = suite["runs"][0]
    rows = (tmp_path / "trial.jsonl").read_text().splitlines()
    if issue in ("answer", "source"):
        save(tmp_path, "expected.json" if issue == "answer" else "source.json", {})
    elif issue == "evidence":
        (tmp_path / "e1.json").unlink()
    elif issue == "judge":
        suite["judgeSha256"] = "a" * 64
    elif issue == "duplicate":
        rows.append(rows[0])
    elif issue == "gap":
        rows = rows[1:]
    elif issue == "missing":
        suite["cases"].pop()
    elif issue == "extra":
        suite["cases"][0]["prompt"] = "private-content"
    elif issue in ("model", "provider"):
        run[issue] = "different"
    elif issue == "permission":
        (tmp_path / "source.json").chmod(0o644)
    elif issue == "symlink":
        (tmp_path / "other").symlink_to(tmp_path / "e1.json")
        rows[0] = rows[0].replace("e1.json", "other")
    elif issue == "unknown":
        rows[0] = rows[0].replace('"a"', '"other"')
    elif issue == "swapped":
        row = json.loads(rows[0])
        row["evidence"] = json.loads(rows[1])["evidence"]
        rows[0] = json.dumps(row)
    elif issue == "sourceMismatch":
        suite["cases"][0]["source"] = save(tmp_path, "new.json", [])
    elif issue == "duplicateKey":
        rows[0] = '{"case":"bad",' + rows[0][1:]
    run["data"] = save(tmp_path, "trial.jsonl", "\n".join(rows))
    invoke(tmp_path, suite, "check", valid=False)


@pytest.mark.parametrize("rows", [
    "key,grade\na,ok\nb,ok", "key,grade\na,ok\nb,ok\nb,ok",
    "key,grade\na,ok\nb,ok\nc,unknown", "key,grade\na,ok\nb,ok\nx,ok",
])
def test_rejects_mismatched_case_books_even_with_case_filter(tmp_path, rows):
    suite = historical(tmp_path)
    suite["runs"][1]["data"] = save(tmp_path, "late.csv", rows)
    invoke(tmp_path, suite, "ledger", "--case", "a", valid=False)


def test_manifest_is_pinned_independently_of_data(tmp_path):
    suite = historical(tmp_path)
    pin = save(tmp_path, "manifest.json", suite)
    suite["runs"][0]["archive"]["labels"]["bad"] = "pass"
    save(tmp_path, "manifest.json", suite)
    result = subprocess.run(
        ["sh", "scripts/qa-hk", "check", "--manifest", str(tmp_path / "manifest.json"),
         "--sha256", pin["sha256"]],
        cwd=ROOT, text=True, capture_output=True,
    )
    assert result.returncode == 2 and not result.stdout and "digest" in result.stderr


def test_seeded_replay_and_holdout_are_deterministic(tmp_path):
    from hk_suite import synthetic_rows

    locked = synthetic_rows(51, "fixed")
    assert locked and locked == synthetic_rows(51, "fixed")
    assert locked != synthetic_rows(51, "holdout") != synthetic_rows(52, "holdout")
    suite = example(tmp_path)
    (a,) = invoke(tmp_path, suite, "ledger", "--case", "a", "--seed", "51")
    assert a["seed"] == 51 and a["attempts"][1]["run"] == "trial"
    invoke(tmp_path, suite, "ledger", "--case", "a", "--seed", "53", valid=False)


def test_check_indexes_sources_and_does_not_coerce_numbers_to_booleans(tmp_path):
    suite = example(tmp_path)
    expected = json.loads((tmp_path / "expected.json").read_text())
    expected["effects"]["writes"] = False
    suite["cases"][0]["expected"] = save(tmp_path, "expected.json", expected)
    first, retry, pending = invoke(tmp_path, suite, "check")
    assert first["sourceSha256"] == digest(tmp_path / "source.json")
    assert first["expectedSha256"] == digest(tmp_path / "expected.json")
    assert first["judgeSha256"] == digest(JUDGE)
    assert retry["status"] == "fail" and retry["scores"]["effects"] is False
    assert pending["attempt"] is None and pending["status"] == "blocked"


def test_different_paths_cannot_relabel_archived_evidence(tmp_path):
    suite = historical(tmp_path)
    suite["runs"][1]["branch"] = "new"
    first, second = invoke(tmp_path, suite, "compare")
    assert second["cumulative"] == {"pass": 1, "fail": 1, "not_run": 1}
    assert second["changes"] == []
    assert first["branch"] != second["branch"]
    suite["runs"][0]["mode"] = "ui"
    invoke(tmp_path, suite, "ledger", valid=False)


def test_new_runs_must_match_their_locked_selection(tmp_path):
    suite = example(tmp_path)
    run = suite["runs"][0]
    run["selected"] = ["a"]
    a, b = invoke(tmp_path, suite)
    assert b["status"] == "not_run" and not b["attempts"]
    assert a["status"] == "fail"
    run["selected"] = ["b"]
    invoke(tmp_path, suite, valid=False)


def test_generated_sources_are_recreated_by_seed_instead_of_trusting_the_label(tmp_path):
    from hk_suite import synthetic_rows

    suite = example(tmp_path)
    case = suite["cases"][0]
    case["generated"] = True
    invoke(tmp_path, suite, valid=False)
    case["source"] = save(tmp_path, "source.json", synthetic_rows(case["seed"], "holdout"))
    rows = []
    for line in (tmp_path / "trial.jsonl").read_text().splitlines():
        row = json.loads(line)
        name = row["evidence"]["file"]
        obs = json.loads((tmp_path / name).read_text())
        obs["sourceSha256"] = case["source"]["sha256"]
        row["evidence"] = save(tmp_path, name, obs)
        rows.append(json.dumps(row))
    suite["runs"][0]["data"] = save(tmp_path, "trial.jsonl", "\n".join(rows))
    invoke(tmp_path, suite, valid=False)
    case["split"] = "holdout"
    (a,) = invoke(tmp_path, suite, "ledger", "--case", "a", "--seed", "51")
    assert a["split"] == "holdout"
