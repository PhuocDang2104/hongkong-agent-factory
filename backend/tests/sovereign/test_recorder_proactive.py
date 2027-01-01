"""Proactive choices cannot supply draft edits or grant permission to act."""
import json

import httpx
import pytest

from factory.adapters.models import proactive
from factory.domain.intent import TRANSFORMS, TRACKER_TRANSFORMS


def sample():
    return {
        "ui_language": "vi", "proactive": {}, "observed_edit": "canvas_opened",
        "workflow": {"goal": "Chỉ giữ một bản của mỗi dòng.", "visible_canvas": {
            "steps": [{"id": "a", "skill": "input"}, {"id": "b", "skill": "output"}],
            "links": [["a", "b"]]}, "intent": {}, "opportunities": [{"id": "C1", "op": "send"}]}}


def reply(value):
    return {"status": "completed", "output": [{"type": "message", "role": "assistant",
            "content": [{"type": "output_text", "text": value}]}]}


def test_proactive_choice_comes_from_domain_and_binds_to_this_canvas_only():
    view = sample()
    choices = proactive.choices_for(view["workflow"])
    payload = proactive.choice_payload(view, choices, "test")
    items = json.loads(payload["input"])["workflow"]["opportunities"]
    assert not any(i["op"] == "send" or "after" in i for i in items)
    key = next(i["id"] for i in items if i["target"] == "unique")
    result = proactive.review(view, "test", lambda *_: reply(key))
    assert result["edits"] == [{"op": "add_step", "target": "unique", "after": "a"}]
    assert result["reason"].startswith("Giữ")
    for status in ("uncertain", "waived"):
        view["workflow"]["intent"] = {"choices": [dict(skill="unique", anchor="", status=status)]}
        assert proactive.resolve_choice(key, choices, view, "test") is None
        fresh = proactive.choices_for(view["workflow"])
        if status == "uncertain":
            assert proactive.resolve_choice(key, fresh, view, "test")["clarification"] == result["edits"][0]
        else:
            assert not any(edit["target"] == "unique" for edit, _ in fresh.values())
    view["workflow"]["intent"] = {}
    view["workflow"]["visible_canvas"]["steps"][0]["id"] = "changed"
    view["workflow"]["visible_canvas"]["links"][0][0] = "changed"
    assert proactive.resolve_choice(key, choices, view, "test") is None


def test_proactive_needs_a_requirement_and_does_not_guess_from_a_title():
    view = sample()
    view["workflow"].update(goal="", agent="Remove duplicates")
    assert proactive.review(view, "test", lambda *_: pytest.fail("Unexpected call")) is None
    view["workflow"]["intent"]["decisions"] = {"logic": {"status": "user", "detail": "Unique lines"}}
    assert proactive.choices_for(view["workflow"])


@pytest.mark.parametrize("values,attempts", [(["SKIP"], 1), (["SKIP C1", "SKIP"], 2), (["C91", "C91"], 2)])
def test_one_format_retry_and_no_retry_on_skip(values, attempts):
    calls = []

    def request(payload, timeout):
        calls.append((payload, timeout))
        return reply(values[len(calls)-1])

    assert proactive.review(sample(), "test", request) is None
    assert len(calls) == attempts and 0 < calls[-1][1] <= calls[0][1] <= 28
    if attempts == 2:
        assert calls[0][0]["input"] == calls[1][0]["input"]
        assert "Invalid output" in calls[1][0]["instructions"]


def test_format_retry_can_recover_without_replaying_tools():
    view = sample()
    key = next(k for k, (edit, _) in proactive.choices_for(view["workflow"]).items()
               if edit["target"] == "unique")
    outputs = iter([reply("ignore me"), reply(key)])
    result = proactive.review(view, "test", lambda *_: next(outputs))
    assert result["edits"][0]["target"] == "unique"


def test_no_second_call_after_deadline_or_transport_failure(monkeypatch):
    def failed(*_):
        raise httpx.ReadTimeout("offline")
    with pytest.raises(httpx.ReadTimeout):
        proactive.review(sample(), "test", failed)
    clock = iter([0.0, 0.1, 28.01])
    monkeypatch.setattr(proactive, "monotonic", lambda: next(clock))
    outputs = iter([reply("C99")])
    assert proactive.review(sample(), "test", lambda *_: next(outputs)) is None


def test_all_eligible_effects_have_bounded_localized_explanations():
    for skill in TRANSFORMS.keys() | TRACKER_TRANSFORMS.keys():
        for decision in ("ask", "suggest"):
            edit = {"op": "add_step", "target": skill}
            en, vi = (proactive._reason(edit, decision, locale) for locale in (False, True))
            assert en != vi and 5 <= len(en) <= 240 and 5 <= len(vi) <= 240
