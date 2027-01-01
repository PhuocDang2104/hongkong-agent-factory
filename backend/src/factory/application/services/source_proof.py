"""Short-lived evidence of synthetic extraction, held only on a server-checked plan."""
from hmac import compare_digest, digest as mac
from secrets import token_bytes
from time import monotonic_ns

from factory.domain.workflow import digest

VALIDATOR = "report-source@1"
TTL_NS = 120 * 1_000_000_000
_KEY = token_bytes(32)


def assessment_scope(thread, references, intake):
    # The Recorder workspace is the account-scoped browser session. The server derives
    # the intake authority from that session, the effective grants and the input revision.
    if not intake or not references:
        return ""
    return digest([thread, references, intake.scope.model_dump(), intake.proof])


def source_scope(state, compiled, catalog, runtime, profile):
    if not (runtime and runtime.get("source_scope") and runtime.get("session") and profile):
        return ""
    request = state["request"]
    if not request.get("intent", {}).get("decisions") or not request.get("input_reports"):
        return ""
    recipes = [item.model_dump() for item in request["recipes"]]
    return digest([VALIDATOR, profile, str(runtime["session"]), runtime["source_scope"],
                   runtime["device"].model_dump(), request | {"recipes": recipes},
                   catalog, state["capabilities"], state["knowledge"], state["verification"],
                   state["candidate"], compiled])


def _signature(scope, evidence, issued):
    return mac(_KEY, digest([scope, evidence, issued]).encode(), "sha256").hex()


def bind_examples(scope, examples):
    return digest([scope, {k: v for k, v in examples.items() if k != "_source_proof"}])


def issue(scope, evidence):
    issued = monotonic_ns()
    return {"issued": issued, "signature": _signature(scope, evidence, issued)}


def matches(proof, scope, evidence):
    if not scope or type(proof) is not dict or proof.keys() != {"issued", "signature"}:
        return False
    issued, signature = proof["issued"], proof["signature"]
    return (type(issued) is int and 0 <= monotonic_ns() - issued < TTL_NS
            and isinstance(signature, str) and signature.isascii()
            and compare_digest(signature, _signature(scope, evidence, issued)))
