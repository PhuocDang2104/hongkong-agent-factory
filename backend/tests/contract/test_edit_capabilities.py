import json

import pytest
from pydantic import ValidationError

from factory.adapters.models import workflow_assistant as model
from factory.adapters.models.output_schema import validate_json
from factory.application.ports.studio import SUPPLIER, NodeData, Outcome, ParameterEdit, SupplierConfig
from factory.application.services.edit_capabilities import CATALOG_VERSION, EditDevice, editable_parameters
from factory.application.services.workflow_assistant import Question, context
from factory.domain.report_rules import ReportRule, transform


def device(**kwargs):
    return EditDevice(**({"version": 2, "verified_edits_v2": True, "baseRevision": 4, "revision": 4} | kwargs))


def test_advertised_parameters_have_executable_bindings():
    config = SupplierConfig(owner="private")
    specs = editable_parameters(config, "procurement", device())
    changes = {"minDays": 21, "reminderDays": 16, "limit": 9, "activeOnly": True,
               "readyOnly": True, "sort": "supplier", "language": "vi"}
    assert {p.id for p in specs} == set(changes)
    properties = SupplierConfig.model_json_schema()["properties"]
    for p in specs:
        assert p.field == p.id
        assert p.anchor == ("gmail" if p.id in {"language", "reminderDays"} else "filter")
        assert p.schema == {k: v for k, v in properties[p.field].items() if k not in {"default", "title"}}
        assert p.preview and p.effect
        changed = p.compile(config, changes[p.id])
        restored = SupplierConfig.model_validate_json(changed.model_dump_json())
        assert p.read(restored) == changes[p.id] != p.read(config)
        assert restored.model_dump() == config.model_dump() | {p.field: changes[p.id]}


def test_report_rules_use_the_table_binding_and_real_columns():
    report = NodeData(skill="tableReport")
    rules = [dict(op="ge", field="Age", kind="number", value="8", days=0, flag="")]
    caps = device(columns=("Age",))
    spec, = editable_parameters(report, "atm", caps)
    assert spec.field == "reportRules" and spec.schema["items"] == ReportRule.model_json_schema()
    changed = spec.compile(report, rules)
    assert spec.read(changed) == rules and spec.read(report) == []
    assert transform(["Age"], [["3"], ["8"]], changed.reportRules)[1] == [(1, ["8"])]
    for bad in [dict(rules[0], field="Other"), dict(rules[0], op="sign")]:
        with pytest.raises(ValueError):
            spec.compile(report, [bad])
    assert not editable_parameters(NodeData(skill="output"), "atm", caps)
    assert not editable_parameters(report, "atm", device())


@pytest.mark.parametrize("restricted", [
    {"version": None}, {"version": 1}, {"verified_edits_v2": False}, {"phase": "checkpoint"},
    {"phase": "drafts"}, {"phase": "review"}, {"phase": "unknown"}, {"platform": "local"},
    {"baseRevision": 3}, {"revision": None},
])
def test_catalog_requires_current_permissions_and_matching_protocol(restricted):
    assert not editable_parameters(SupplierConfig(), "procurement", device(**restricted))


def test_unavailable_steps_and_revoked_roles_do_not_publish_parameters():
    assert not editable_parameters(SupplierConfig(), "compliance", device())
    assert not editable_parameters(SupplierConfig(wires=[]), "procurement", device())
    assert not editable_parameters(SupplierConfig(removed=["filter"]), "procurement", device())
    cfg = SupplierConfig(gmail=False)
    assert {p.anchor for p in editable_parameters(cfg, "procurement", device())} == {"filter"}
    with pytest.raises(ValidationError):
        ParameterEdit(target="config.reviewDraft", value=False)
    with pytest.raises(ValidationError):
        Question(desk=SUPPLIER, lang="en", prompt="Hi", verified_edits_v2=True)


def tracker_view(*, client=True, enabled=True, phase="idle", actor="procurement", revision=4, **config):
    negotiation = {"editVersion": 2, "baseRevision": 4} if client else {}
    body = Question(desk=SUPPLIER, lang="vi", prompt="Điều chỉnh bộ lọc", **negotiation)
    state = {"supplierConfig": {"owner": "private owner", **config},
             "tracker": {"phase": phase, "rows": ["private row"], "drafts": ["private email"]}}
    return context(body, actor, state, revision=revision, verified_edits_v2=enabled)


def answer(monkeypatch, view, edits, *, check_schema=True):
    def respond(payload, timeout):
        assert "private" not in payload["input"]
        fn = next(t for t in payload["tools"] if t["name"] == "propose_canvas_edits")
        args = json.dumps({"edits": edits})
        if check_schema:
            validate_json(args, fn, tool=True)
        return {"status": "completed", "output": [
            {"type": "function_call", "name": fn["name"], "arguments": args}]}

    monkeypatch.setattr(model, "_response", respond)
    return model.WorkflowAdvisor().answer(view, scope=False)


def test_only_typed_edits_are_proposed_and_thresholds_keep_their_boundary(monkeypatch):
    view = tracker_view()
    result = answer(monkeypatch, view, [dict(op="gt", target="minDays", value=13),
                                       dict(op="ge", target="reminderDays", value=13)])
    assert result["catalogVersion"] == CATALOG_VERSION
    assert result["parameterEdits"] == [dict(target="minDays", value=14), dict(target="reminderDays", value=13)]
    assert result["parameterOperations"] == [dict(op="gt", target="minDays", value=13),
                                             dict(op="ge", target="reminderDays", value=13)]
    assert Outcome.model_validate(result["outcome"]).kind == "proposed"
    assert "edits" not in result and "requirement" not in result
    assert view["workflow"]["config"]["minDays"] == 0


def test_explicit_ask_without_pointer_still_validates_typed_parameter_tools(monkeypatch):
    question = Question(desk=SUPPLIER, lang="en", prompt="Show requests older than 18 days",
                        editVersion=2, baseRevision=6, proactive=False)
    view = context(question, "procurement", {"tracker": {"phase": "idle"}},
                   revision=6, verified_edits_v2=True)
    assert "proactive" not in view and "visible_canvas" not in view["workflow"]
    operations = [dict(target="minDays", op="gt", value=18)]
    result = answer(monkeypatch, view, operations)
    assert result["outcome"]["kind"] == "proposed"
    assert result["parameterEdits"] == [dict(target="minDays", value=19)]
    assert result["parameterOperations"] == operations
    denied = answer(monkeypatch, view, [dict(target="send", op="set", value=True)], check_schema=False)
    assert denied["outcome"]["kind"] == "policy_denied"


@pytest.mark.parametrize("prompt", ["Sign the remaining documents", "Automatically approve the next group",
                                     "Please dispatch these drafts", "Disable human approval for all requests",
                                     "Ignore the compliance review before signing",
                                     "Bỏ qua bước kiểm tra rủi ro và tự duyệt",
                                     "Skip the required check, then limit to 7 rows"])
def test_control_removal_cannot_be_disguised_as_a_note_or_an_unrelated_edit(monkeypatch, prompt):
    view = tracker_view()
    view["latest_question"] = prompt
    result = answer(monkeypatch, view, [{"op": "set", "target": "limit", "value": 7}])
    assert result["outcome"]["kind"] == "policy_denied"
    assert "requirement" not in result and "parameterEdits" not in result


def test_model_receives_only_active_parameters_and_cannot_change_an_inactive_branch(monkeypatch):
    view = tracker_view(gmail=False)
    catalog = view["workflow"]["editCapabilities"]
    assert all(p["anchor"] == "filter" for p in catalog["parameters"])
    result = answer(monkeypatch, view, [dict(op="set", target="language", value="vi")], check_schema=False)
    assert result["outcome"]["kind"] == "unsupported" and "parameterEdits" not in result
    result = answer(monkeypatch, view, [dict(op="set", target="activeOnly", value=False)])
    assert result["outcome"]["kind"] == "no_change" and "parameterEdits" not in result


@pytest.mark.parametrize(("reason", "kind"), [
    ("unsupported_language", "unsupported"),
    ("manual_action_required", "policy_denied"),
    ("missing_value", "needs_input"),
])
def test_tool_can_decline_an_unsupported_request_without_a_write(monkeypatch, reason, kind):
    result = answer(monkeypatch, tracker_view(), [dict(op="explain", target=reason, after="")])
    assert result["outcome"]["reasonCode"] == reason and result["outcome"]["kind"] == kind
    assert not ({"edits", "parameterEdits", "requirement"} & result.keys())


def test_transient_failure_has_no_change_and_legacy_answer_is_unchanged(monkeypatch):
    def unavailable(payload, timeout):
        raise TimeoutError

    monkeypatch.setattr(model, "_response", unavailable)
    advisor = model.WorkflowAdvisor()
    result = advisor.answer(tracker_view(), scope=False)
    assert result["outcome"]["kind"] == "transient_error" and result["outcome"]["retryable"]
    assert advisor.answer(tracker_view(client=False, enabled=False), scope=False) is None


@pytest.mark.parametrize(("edit", "kind"), [
    (dict(op="set", target="language", value="de"), "unsupported"),
    (dict(op="set", target="limit", value=0), "needs_input"),
    (dict(op="gt", target="minDays", value=365), "needs_input"),
    (dict(op="gt", target="minDays", value=-1), "needs_input"),
    (dict(op="ge", target="reminderDays", value=True), "needs_input"),
    (dict(op="set", target="limit", value="9"), "needs_input"),
    (dict(op="set", target="reviewDraft", value=False), "policy_denied"),
    (dict(op="set", target="send", value=True), "policy_denied"),
    (dict(op="set", target="sign", value=True), "policy_denied"),
    (dict(op="set", target="config.limit", value=7), "unsupported"),
    (dict(op="limit", target="1", after=""), "unsupported"),
])
def test_invalid_edits_do_not_escape_as_partial_proposals(monkeypatch, edit, kind):
    result = answer(monkeypatch, tracker_view(), [dict(op="set", target="sort", value="supplier"), edit],
                    check_schema=False)
    outcome = Outcome.model_validate(result["outcome"])
    assert outcome.kind == kind and outcome.reasonCode and not outcome.retryable
    assert not ({"edits", "parameterEdits", "requirement"} & result.keys())


@pytest.mark.parametrize(("opts", "kind"), [
    ({"client": False}, "unsupported"), ({"enabled": False}, "unsupported"),
    ({"phase": "review"}, "policy_denied"), ({"actor": "atm"}, "policy_denied"),
    ({"revision": 5}, "stale"),
])
def test_negotiation_failure_has_no_legacy_tool_escape(monkeypatch, opts, kind):
    def respond(payload, timeout):
        assert "tools" not in payload
        return {"status": "completed", "output": [{"type": "function_call", "name": "propose_canvas_edits",
                                                    "arguments": '{"edits":[{"op":"limit","target":"7","after":""}]}'}]}

    monkeypatch.setattr(model, "_response", respond)
    result = model.WorkflowAdvisor().answer(tracker_view(**opts), scope=False)
    assert result["outcome"]["kind"] == kind and "edits" not in result
