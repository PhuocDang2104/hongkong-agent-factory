"""Attempt-local decisions. Keep enough history to explain repairs, never example contents."""
from .factory_context import protect


def route_attempt(state, review):
    passed = review["verdict"] == "pass"
    result = review.get("result", {})
    example = review.get("counterexample")
    if passed:
        reason = "verified"
    elif example:
        reason = "unverified" if example.get("status") == "unverified" else "business_check"
    elif result.get("clarify"):
        reason = "needs_input"
    elif result.get("issue"):
        reason = "stale" if result["issue"] == "changed" else "unsupported"
    else:
        reason = review.get("reasonCode", "critique")
    audit = dict(attempt=state["attempt"], reasonCode=reason, passed=passed,
                 issueCount=len(review.get("issues", ())))
    updated = {**review, "issues": review.get("issues", []), "counterexample": example,
               "history": [*state.get("history", []), audit], "reasonCode": reason}
    if result:
        updated["result"] = {**result, "reasonCode": reason}
    return updated


def to_pip(state, vi):
    reason = state["reasonCode"]
    failure = state.get("counterexample")
    if failure:
        result = {"issue": "business_check", "reasonCode": reason, "stuck": "unverified"}
        if fields := failure.get("checks"):
            detail = ", ".join(protect(f)[:80] for f in fields[:6])
            result["clarify"] = (f"Mình chưa tạo agent vì chưa kiểm chứng được {detail}." if vi else
                                 f"I haven't created an agent. The following checks did not pass: {detail}.")
        return result
    lead = ("Mình chưa tạo agent." if vi else "I haven't created an agent.")
    issues = [protect(text)[:300] for text in state["issues"][:2]]
    if reason == "unsupported":
        issues = [("Bước xử lý đã chọn chưa khớp với các trường dữ liệu và thao tác khả dụng." if vi else
                   "The proposed operation could not be matched to the available fields and skills.")]
    unsafe = "UNSAFE_GOAL" in state["issues"]
    return {"clarify": lead if unsafe else " ".join([lead, *issues]),
            "reasonCode": reason, "stuck": "unsafe" if unsafe else "unverified"}
