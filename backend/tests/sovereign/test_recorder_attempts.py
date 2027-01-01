"""The last candidate owns its own diagnosis. Prior diagnostics are audit history only."""
from factory.application.services.verification_attempts import route_attempt, to_pip


def test_old_counterexample_cannot_mask_latest_critique():
    first = route_attempt({"attempt": 1}, {"verdict": "revise", "counterexample": {"bad": "row"},
                                          "issues": ["wrong size"]})
    repaired = route_attempt({"attempt": 2, **first}, {"verdict": "revise", "issues": ["missing indicator"]})
    assert repaired["counterexample"] is None
    assert repaired["history"][0]["reasonCode"] == "business_check"
    assert repaired["history"][1]["reasonCode"] == "critique"
    result = to_pip({"attempt": 2, **repaired}, False)
    assert result["reasonCode"] == "critique" and "missing indicator" in result["clarify"]
    assert "wrong size" not in str(result)
    assert "row" not in str(repaired["history"])
    assert to_pip(first, True)["issue"] == "business_check"


def test_clarification_and_unavailable_checks_are_not_replaced_by_generic_question():
    ask = route_attempt({"attempt": 1}, {"verdict": "clarify", "result": {"clarify": "Which sign?"}})
    assert ask["result"]["reasonCode"] == "needs_input"
    assert ask["result"]["clarify"] == "Which sign?"
    failed = route_attempt({"attempt": 1}, {"verdict": "revise", "issues": ["unknown coverage"],
                  "counterexample": {"checks": ["source"], "status": "unverified"}})
    assert to_pip(failed, False)["reasonCode"] == "unverified"
    passed = route_attempt({"attempt": 2, **failed}, {"verdict": "pass", "examples": {"count": 2}})
    assert passed["counterexample"] is None and not passed["issues"] and passed["history"][-1]["passed"]
    assert "result" not in passed
