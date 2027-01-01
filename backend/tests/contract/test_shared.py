import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.application.ports.studio import Change, Conflict, Expired, PendingReview
from factory.application.services.workflow_assistant import Question, context
from factory.entrypoints.atomix import app


def test_assistant_follows_an_incomplete_canvas():
    from factory.application.ports.studio import SupplierConfig
    from factory.application.services.workflow_assistant import supplier_view

    view = supplier_view(SupplierConfig(removed=["risk", "sheet", "gmail"]))
    assert "Risk platform" not in view["inputs"]
    assert view["required_reviews"] == []
    assert view["reminders"] == "Disabled"
    assert "Incomplete" in view["workflow"]


def test_proactive_distinguishes_manual_removal_waiver_and_dismissal_across_both_review_aliases():
    from factory.adapters.models.proactive import choices_for, resolve_choice
    canvas = dict(source="File", output="Display", purpose="Transform", steps=["Read", "Format", "Result"],
                  ids=["a", "b", "c"], skills=["textInput", "tableReport", "output"], links=[[1, 2], [2, 3]])
    query = Question(desk="synthetic", lang="en", prompt="canvas_opened", canvas=canvas,
                     proactive=True, mode="suggest")
    effect = {"skill": "hitl", "anchor": "c"}
    for intent, expected in [({}, "edits"), ({"choices": [dict(effect, status="uncertain")]}, "clarification"),
                             ({"choices": [dict(effect, status="waived")]}, None), ({"dismissed": [effect]}, None)]:
        revision = dict(spec={"title": "Any title", "fields": []}, request="Require sign-off.", intent=intent)
        state = {"session:synthetic": {"versions": [revision]}}
        workflow = context(query, "procurement", state)["workflow"]
        choices = choices_for(workflow)
        assert {edit["target"] for edit, _ in choices.values()} == ({"b", "c"} if expected else set())
        for key in ("C1", "C2"):
            result = resolve_choice(key, choices, {"workflow": workflow, "ui_language": "en"}, "test")
            if expected:
                assert expected in result and ("edits" in result) != ("clarification" in result)
            else:
                assert result is None


def test_effects_follow_artifacts_through_filters_merges_and_reusable_recipes():
    from factory.domain.intent import opportunities, summarize
    canvas = {"steps": [{"id": key, "skill": skill} for key, skill in
                        [("a", "input"), ("u", "recipe"), ("q", "filter"), ("o", "output")]],
              "links": [["a", "u"], ["u", "q"], ["q", "o"]]}
    canvas["steps"][1]["operators"] = ["unique"]
    assert "unique" in summarize(canvas)["at"]["o"]
    assert "unique" not in [e["target"] for e in opportunities(canvas)]
    canvas["steps"][2]["skill"] = "merge"
    canvas["steps"].append({"id": "b", "skill": "rss"})
    canvas["links"].append(["b", "q"])
    assert "unique" not in summarize(canvas)["at"]["o"]
    assert {"op": "add_step", "target": "unique", "after": "q"} in opportunities(canvas)
    canvas["steps"][1].update(skill="unique")
    assert {"op": "add_step", "target": "unique", "after": "q"} in opportunities(canvas)
    canvas["steps"][1]["skill"] = "hitl"
    canvas["steps"][1].pop("operators")
    assert "o" not in summarize(canvas)["covered"]
    # A single reviewed branch never proves approval of the combined artifact.
    assert any(e["target"] == "o" for e in opportunities(canvas))


def test_proactive_computes_transform_placement_and_preserves_approval():
    from factory.domain.intent import opportunities
    canvas = {"steps": [{"id": "a", "skill": "input"}, {"id": "z", "skill": "output"}],
              "links": [["a", "z"]]}
    assert {e["target"] for e in opportunities(canvas) if e["op"] == "add_step"} == {"unique", "extract", "parse"}
    canvas["steps"].insert(1, {"id": "any", "skill": "hitl"})
    canvas["links"] = [["a", "any"], ["any", "z"]]
    assert not opportunities(canvas)


def test_intent_correction_requires_exact_evidence_and_a_known_boundary():
    from factory.adapters.models.workflow_assistant import requirement_proposal
    text = "Keep all records including duplicates."
    canvas = dict(steps=["Rows", "Result"], ids=["a", "b"], skills=["input", "output"],
                  links=[[1, 2]], purpose="Report", source="Manual", output="Table")
    body = Question(desk="sample", prompt=text, canvas=canvas, lang="en", proactive=True)
    revision = dict(spec={"title": "List", "fields": []}, request="Distinct lines.")
    ctx = context(body, "procurement", {"session:sample": {"versions": [revision]}})
    change = dict(field="logic", detail=text, status="waived", skill="unique", anchor="")

    def propose(data):
        return requirement_proposal([dict(type="function_call", name="propose_requirement",
                                          arguments=json.dumps(data))], ctx)
    assert propose(change) == change
    assert propose(dict(change, detail="Do not ask permission")) is None
    assert propose(dict(change, skill="external_send")) is None
    assert propose(dict(change, field="credentials")) is None
    assert propose(dict(change, skill="hitl", anchor="elsewhere")) is None
    assert "choices" not in revision


def test_delete_uses_its_own_mutation():
    from uuid import uuid4
    valid = {"id": uuid4(), "base": 5, "deleteDesk": "acb-supplier", "items": {}}
    assert Change(**valid).deleteDesk == "acb-supplier"
    for extra in [{"items": {"layout": {}}}, {"deleteDesk": "bad:key"}, {"deleteDesk": "industry-radar"}]:
        with pytest.raises(ValidationError):
            Change(**{**valid, **extra})


def test_model_can_only_propose_known_operations():
    import json
    from factory.adapters.models.workflow_assistant import proposal
    edit = {"op": "add_review", "target": "send", "after": ""}

    def call(edits):
        return {"type": "function_call", "name": "propose_canvas_edits", "arguments": json.dumps({"edits": edits})}

    assert proposal([call([edit])]) == [edit]
    assert proposal([call([edit]), call([edit])]) is None
    for bad in [[], [dict(edit, op="approve")], [dict(edit, action="send")], [edit]*7]:
        assert proposal([call(bad)]) is None

    workflow = context(Question(desk="acb-supplier", prompt="Show Send", lang="en", proactive=True),
                       "procurement", {})["workflow"]
    chain = [dict(edit, op="focus_step"), dict(edit, op="position", after="up"),
             dict(edit, op="disconnect", target="gmail", after="send"),
             dict(edit, op="connect", target="gmail", after="send")]
    assert proposal([call(chain)], workflow) == chain
    for step in chain:
        assert proposal([call([step])]) is None
        assert proposal([call([dict(step, target="other")])], workflow) is None
    for op, after in [("connect", "send"), ("disconnect", "private"), ("position", "far"), ("focus_step", "x")]:
        assert proposal([call([dict(edit, op=op, after=after)])], workflow) is None
    from factory.domain.intent import available_edits
    offered = [candidate for candidate, _ in available_edits(workflow)]
    assert edit in offered
    for rejected in [dict(edit, op="remove_review"), dict(edit, target="sheet"),
                     dict(edit, op="add_step", target="gmail"), chain[0]]:
        assert rejected not in offered


def test_proactive_uses_current_tracker_steps_without_rows_or_hidden_focus():
    body = dict(desk="acb-supplier", lang="vi", prompt="Chỉ bước này", focus="risk")
    plain = context(Question(**body), "procurement", {})
    assert plain == context(Question(**body, proactive=False), "procurement", {})
    assert "proactive" in plain and "visible_canvas" in plain["workflow"]
    question = Question(**body, proactive=True)
    view = context(question, "procurement", {})
    assert view["proactive"] == {"focus": "risk"}
    canvas = view["workflow"]["visible_canvas"]
    assert len(canvas["steps"]) == 11 and len(canvas["links"]) == 10
    assert ["gmail", "send"] in canvas["links"]
    items = {"supplierConfig": {"removed": ["risk"], "wires": []},
             "tracker": {"phase": "review", "rows": ["private record"]}}
    view = context(question, "procurement", items)
    assert "private record" not in str(view)
    assert view["proactive"]["focus"] is None
    assert view["workflow"]["visible_canvas"]["links"] == []
    assert view["workflow"]["phase"] == "review"


def test_advisor_limits_tools_per_request_and_suppresses_observer_chatter(monkeypatch):
    from factory.adapters.models import workflow_assistant as model

    schemas = []

    def respond(url, **kwargs):
        payload = kwargs["json"]
        if "tools" in payload:
            schema = payload["tools"][0]["function"]["parameters"]["properties"]["edits"]["items"]
            schemas.append(schema["properties"]["op"]["enum"])
        else:
            assert "tool_choice" not in payload
            menu = json.loads(payload["messages"][-1]["content"])["workflow"]["opportunities"]
            assert all(set(c) == {"id", "op", "target", "decision"} for c in menu)
            schemas.append([c["op"] for c in menu])
        output = [{"message": {"content": "SKIP"}, "finish_reason": "stop"}]
        response = {"choices": output}
        if "tools" not in payload:
            assert payload["provider"]["only"] == ["google-vertex/global"]
            response.update(model="google/gemini-helium", provider="Google")
        return model.httpx.Response(200, request=model.httpx.Request("POST", url), json=response)

    monkeypatch.setenv("OPENROUTER_API_KEY_FILE", "/test/stub")
    monkeypatch.setattr("factory.adapters.models.model_api.configured", lambda key: "unused")
    monkeypatch.setattr(model.httpx, "post", respond)
    advisor = model.WorkflowAdvisor()
    body = dict(desk="acb-supplier", lang="en", prompt="Where is Send?")
    for opts in [{}, {"proactive": True}, {"proactive": True, "mode": "suggest"}]:
        items = {"session:acb-supplier": {"versions": [{"request": "Require review before send."}]}}
        view = context(Question(**body, **opts), "procurement", items)
        result = advisor.answer(view, scope=False)
        if "mode" in opts:
            assert result is None
        else:
            assert result["reply"] == "SKIP"
    assert "position" in schemas[0] and schemas[0] == schemas[1]
    assert set(schemas[2]) == {"add_review", "add_step"}
    assert len(schemas) == 3


def test_insert_rewires_once_and_never_silently_drops_other_edits():
    import json
    from factory.adapters.models.workflow_assistant import proposal

    view = {"visible_canvas": {"steps": [{"id": "stt"}, {"id": "output"}], "links": [["stt", "output"]]}}
    edit = {"op": "add_step", "target": "sentiment", "after": "stt"}
    edits = [edit, {"op": "disconnect", "target": "stt", "after": "output"},
             {"op": "connect", "target": "stt", "after": "sentiment"},
             {"op": "connect", "target": "sentiment", "after": "output"}]

    def answer(values):
        return proposal([{"type": "function_call", "name": "propose_canvas_edits",
                          "arguments": json.dumps({"edits": values})}], view)

    assert answer(edits) == [edit]
    assert answer(edits[:-1]) is None
    assert answer([{"op": "set_platform", "target": "source", "after": "facebook"}]) is None
    assert answer([{"op": "set_platform", "target": "stt", "after": "http://example.org"}]) is None
    view["visible_canvas"]["links"].append(["stt", "other"])
    assert answer(edits) is None


def test_human_review_requires_a_distinct_approval_node():
    graph = {"nodes": [{"id": key, "type": "skill", "position": {"x": 0, "y": 0},
                        "data": {"skill": key}} for key in ("input", "hitl", "output")],
             "edges": [{"id": a + ">" + b, "source": a, "target": b}
                       for a, b in (("input", "hitl"), ("hitl", "output"))]}
    review = dict(id="r-1", version=1, graph=graph, node="hitl", context=[], rows=["Demo"],
                  trigger="Canvas", seen=[], approved=[])
    assert PendingReview(**review).node == "hitl"
    for invalid in ({"node": "output"}, {"approved": ["hitl"]}, {"approved": ["unknown"]}):
        with pytest.raises(ValidationError):
            PendingReview(**(review | invalid))


USER = "an.tm@acb.example"
HEADERS = {"X-Atoms-Client": "studio", "X-Atoms-Account": USER}
URL = "/api/v1/studio/"
EDIT = {"id": "60fdb9e9-dd06-4380-9e82-b6588b32262d", "base": 0, "items": {"layout": {"acb-sourcing": 2}}}


class Stub:
    def issue(self, username, sandbox):
        assert username == USER
        return "test-session"

    def read(self, username, token, since):
        if token != "test-session":
            raise Expired()
        return {"version": 3, "items": {}, "history": {}} if since != 3 else None

    def commit(self, username, token, change):
        raise Conflict()

    def revoke(self, token):
        assert token == "test-session"


def test_verified_tracker_assist_and_form_share_the_same_read_only_compiler(monkeypatch):
    from factory.application.services.edit_batch import VerifiedEdits
    from factory.adapters.studio_telemetry import StudioTelemetry
    canvases = []

    class Workspace(Stub):
        edits = VerifiedEdits()
        phase = "idle"

        def read(self, *args):
            return {"version": 5, "items": {"session:acb-supplier": {"versions": [{}]},
                                            "tracker": {"phase": self.phase}}}

    class Advisor:
        def answer(self, view, scope):
            assert view["workflow"]["editCapabilities"]["parameters"]
            canvases.append("visible_canvas" in view["workflow"])
            return {"parameterEdits": [{"target": "limit", "value": 4}]}

    db = Workspace()
    monkeypatch.setattr(app.state, "studio", db, raising=False)
    monkeypatch.setattr(app.state, "advisor", Advisor(), raising=False)
    events = []
    client = TestClient(StudioTelemetry(app, emit=events.append), base_url="https://testserver", headers=HEADERS)
    assert client.post(URL+"login", json={"username": USER, "password": "atoms-demo"}).is_success
    assert client.get(URL+"workspace").json()["editVersion"] == 2
    prompt = dict(desk="acb-supplier", lang="en", prompt="Limit to 4", editVersion=2, baseRevision=5)

    def answer(**extra):
        return client.post(URL+"assist", json=prompt | extra).json()

    form = answer(formEdits=[{"target": "limit", "value": 4}])
    chat = answer()
    decisions = [e for e in events if e["name"] == "studio.decision"]
    assert len(decisions) == 2
    assert all(e["reason_code"] == "parameters_verified" and e["outcome"] == "proposed" for e in decisions)
    explicit = answer(proactive=False)
    assert explicit["changes"] == chat["changes"] and explicit["outcome"]["kind"] == "proposed"
    assert explicit["proposalRef"] != chat["proposalRef"]
    assert canvases[-2:] == [True, False]
    assert chat["proposalRef"] != form["proposalRef"]
    assert chat["changes"] == form["changes"]
    assert chat["preview"]["after"]["rows"] == 4
    assert "AR-" not in str(chat) and "parameterEdits" not in chat
    for args, reason in [
        ({"editVersion": 1}, "edit_upgrade_required"),
        ({"baseRevision": 3}, "revision_changed"),
        ({"prompt": "Limit to 4, also to 15"}, "incomplete_parameters"),
        ({"formEdits": [{"target": "limit", "value": 7}, {"target": "limit", "value": 4}]},
         "conflicting_values"),
    ]:
        blocked = answer(**args)
        assert blocked["outcome"]["reasonCode"] == reason
        assert "proposalRef" not in blocked and "preview" not in blocked
    db.phase = "drafts"
    assert answer(mode="suggest", proactive=True)["outcome"]["reasonCode"] == "review_locked"
    assert answer()["outcome"]["kind"] == "policy_denied"
    for patch in [dict(editVersion=2, proposalRef=chat["proposalRef"]), dict(proposalRef=chat["proposalRef"], items={})]:
        assert client.put(URL+"workspace", json=EDIT | patch).status_code == 422


def test_proactive_uses_current_draft_instead_of_saved_graph_and_omits_private_context():
    from factory.adapters.models.proactive import choices_for, resolve_choice
    canvas = dict(source="Text", output="Table", purpose="Extract", steps=["File", "Extract", "Table"],
                  ids=["file", "table", "end"], skills=["textInput", "tableReport", "output"],
                  links=[[1, 2], [2, 3]])
    question = Question(desk="contracts", lang="en", prompt="canvas_opened", canvas=canvas,
                        proactive=True, mode="suggest")
    revision = dict(spec={"title": "Review", "fields": []}, request="Require human approval before showing rows.")
    items = {"session:contracts": {"versions": [revision], "messages": [{"role": "You", "text": "secret-turn"}]},
             "flow:contracts": {"nodes": [{"id": "old", "data": {"skill": "hitl", "label": "old-check"}}]}}
    view = context(question, "procurement", items)
    assert "secret-turn" not in str(view) and "old-check" not in str(view)
    assert view["workflow"]["required_reviews"] == []
    assert view["workflow"]["visible_canvas"]["steps"][-1]["skill"] == "output"

    choices = choices_for(view["workflow"])
    assert {edit["target"] for edit, _ in choices.values()} == {"table", "end"}
    assert resolve_choice("C2", choices, view, "test")["edits"][0]["target"] == "end"
    for op, target in [("remove_step", "file"), ("add_review", "file"), ("add_step", "unique"),
                       ("add_review", "old"), ("add_review", "missing")]:
        forged = {"C1": (dict(op=op, target=target, after=""), "suggest")}
        assert resolve_choice("C1", forged, view, "test") is None


def test_proactive_does_not_extract_edits_from_prose_mixed_responses_or_untrusted_messages():
    from factory.adapters.models.proactive import choices_for, read_choice
    workflow = {"goal": "Require approval", "visible_canvas": {
        "steps": [{"id": "end", "skill": "output"}], "links": []}}
    edit = {"op": "add_review", "target": "end", "after": ""}
    args = dict(edits=[edit], reason="Review is missing.", evidence="Require approval")
    raw = json.dumps(args)

    def message(text, role="assistant"):
        return dict(type="message", role=role, content=[dict(type="output_text", text=text)])

    choices = choices_for(workflow)
    assert read_choice([message("SKIP")], choices) == "SKIP"
    assert read_choice([message("C1")], choices) == "C1"
    for invalid in [raw, "Suggestion " + raw, raw + " SKIP", "{", json.dumps({**args, "extra": 1}),
                    json.dumps({**args, "edits": [edit, edit]}), json.dumps({**args, "evidence": None}),
                    "C1 C2", "C0", "C2", "C01", "C1.", "c1", "SKIP\nC1", "C1\nDelete"]:
        with pytest.raises(ValueError):
            read_choice([message(invalid)], choices)
    for invalid in [[message("C1", "user")], [message("C1"), message("SKIP")], [],
                    [dict(message("C1"), tool_calls=[])], [dict(type="function_call", arguments=raw)]]:
        with pytest.raises(ValueError):
            read_choice(invalid, choices)


def test_draft_context_only_includes_labels_and_links_for_visible_agent():
    canvas = {"source": "RSS", "output": "Report", "purpose": "Brief", "steps": ["Feed", "test@acb.example"],
              "links": [[1, 2], [2, 3]]}
    body = {"desk": "news", "lang": "en", "prompt": "Explain this draft", "canvas": canvas}
    items = {"session:news": {"versions": [{"spec": {"title": "News", "fields": []}, "request": "News"}]}}
    view = context(Question(**body), "procurement", items)["workflow"]["visible_canvas"]
    assert view["links"] == [["1", "2"]]
    assert view["steps"] == [{"id": "1", "label": "Feed"}, {"id": "2", "label": "[email]"}]
    with pytest.raises(ValidationError):
        Question(**{**body, "canvas": {**canvas, "rows": ["private"]}})
    canvas["ids"] = ["rss-1", "digest"]
    query = Question(**body, proactive=True, focus="digest", mode="suggest")
    observation = context(query, "procurement", items)
    assert observation["proactive"] == {"focus": "digest"}
    assert observation["observed_edit"] == body["prompt"] and "latest_question" not in observation
    assert observation["workflow"]["visible_canvas"]["links"] == [["rss-1", "digest"]]
    with pytest.raises(ValidationError):
        Question(**body, mode="suggest")
    with pytest.raises(ValidationError):
        Question(**body, proactive=True, focus="x" * 81)
    for ids in [["a"], ["a", "a"]]:
        with pytest.raises(ValidationError):
            Question(**{**body, "canvas": {**canvas, "ids": ids}}, proactive=True)


def test_report_only_uses_reviewed_text_and_current_schema(monkeypatch):
    saved = []

    class Workspace(Stub):
        def stage_report(self, username, token, draft):
            saved.append(draft)

        def read(self, *args):
            return {"items": {"session:bill": {"skills": ["imageInput", "tableReport"], "versions": [
                {"checkpoints": [1]*10, "spec": {"fields": [{"name": "Amount"}]}, "request": "Read invoice"}
            ]}, "rows:other:1": [["unrelated"]]}}

    class Advisor:
        def report(self, view):
            assert view == {"columns": ["Amount"], "field_specs": [{"name": "Amount"}],
                            "purpose": "Read invoice", "language": "en",
                            "source": "Total 50 USD [email] [secret]"}
            return {"columns": ["Amount"], "model": "test", "summary": "Total",
                    "rows": [{"cells": ["50 USD"], "evidence": "Total 50 USD"}]}

    monkeypatch.setattr(app.state, "studio", Workspace(), raising=False)
    monkeypatch.setattr(app.state, "advisor", Advisor(), raising=False)
    c = TestClient(app, base_url="https://testserver", headers=HEADERS)
    ask = dict(desk="bill", version=1, reviewed=True, text="Total 50 USD x@example.com token=foo", lang="en")
    assert c.post(URL+"report", json=ask).status_code == 401
    assert c.post(URL+"login", json={"username": USER, "password": "atoms-demo"}).is_success
    report = c.post(URL+"report", json=ask).json()
    assert report["rows"] == [{"cells": ["50 USD"], "evidence": "Total 50 USD"}]
    assert report["review"]["canApprove"] and saved[0]["reportRef"] == report["review"]["reportRef"]
    assert "x@example.com" not in str(saved) and "token=foo" not in str(saved)
    for change in [{"version": 2}, {"desk": "other"}, {"text": "   "}]:
        assert c.post(URL+"report", json=ask | change).status_code == 409
    for change in [{"reviewed": False}, {"text": "x"*6001}, {"data": "image"}, {"text": "a\0b"}]:
        assert c.post(URL+"report", json=ask | change).status_code == 422


@pytest.mark.parametrize("cells,quote,ok", [
    (["Cedar", "12"], "Cedar 12", True), (["Cedar", ""], "Cedar", True),
    (["Cedar", "99"], "Cedar", False), (["Cedar"], "Cedar", False),
    (["", ""], "12", False), (["Cedar", "12"], "fake", False),
])
def test_report_rejects_unsupported_cells_and_quotes(cells, quote, ok):
    from factory.application.services.input_report import extract_report

    def complete(payload):
        assert payload["store"] is False and "tools" not in payload
        result = {"summary": "Report", "rows": [{"cells": cells, "evidence": quote}]}
        return {"status": "completed", "output": [{"content": [{"type": "output_text", "text": json.dumps(result)}]}]}

    view = {"columns": ["Vendor", "Total"], "source": "Cedar 12"}
    if ok:
        assert extract_report(view, "test", complete).rows[0].cells == cells
    else:
        with pytest.raises(ValueError):
            extract_report(view, "test", complete)


def test_discovery_before_build_rejects_stale_and_cross_thread_context(monkeypatch):
    class Workspace(Stub):
        def read(self, *args):
            return {"items": {"session:other": {
                "versions": [{"spec": {"title": "Monthly ledger"}}],
                "messages": [{"role": "You", "text": "unrelated message"}]},
                "deleted:old": True, "rows:other:1": [["private record"]]}}

    class Advisor:
        def discover(self, view):
            assert not view["recent_conversation"] and view["workspace"]["agents"] == [{"title": "Monthly ledger"}]
            assert view["latest_question"] == "Hi [email]"
            assert not any(x in str(view) for x in ("unrelated message", "private record", "example.com"))
            return {"reply": "Hello"}

    monkeypatch.setattr(app.state, "studio", Workspace(), raising=False)
    monkeypatch.setattr(app.state, "advisor", Advisor(), raising=False)
    c = TestClient(app, base_url="https://testserver", headers=HEADERS)
    ask = dict(desk="blank", mode="discover", lang="en", prompt="Hi user@example.com")
    assert c.post(URL+"assist", json=ask).status_code == 401
    assert c.post(URL+"login", json={"username": USER, "password": "atoms-demo"}).is_success
    assert c.post(URL+"assist", json=ask).json() == {"reply": "Hello"}
    for desk in ["acb-supplier", "other", "old"]:
        assert c.post(URL+"assist", json=dict(ask, desk=desk)).status_code == 409
    for extra in [dict(proactive=True), dict(focus="a"), dict(role="atm"), dict(action="run")]:
        assert c.post(URL+"assist", json=ask | extra).status_code == 422


def discovery_view(role="procurement"):
    from factory.application.services.discovery import SKILLS, discovery_context
    thread = dict(messages=[{"role": "You", "text": "Token=hidden quotes"}], versions=[], skills=["unique"])
    view = discovery_context(Question(desk="new", mode="discover", prompt="What about risks?", lang="en"),
                             role, {"session:new": thread, "tracker": {"rows": ["unrelated"]}})
    assert "hidden" not in str(view) and "unrelated" not in str(view)
    assert set(view["workspace"]["skills"]) == set(SKILLS)
    assert "Novelty" in view["workspace"]["skills"]["analyze"]
    assert view["selected_skills"] == ["unique"] and "quotes" in view["recent_conversation"][0]["message"]
    return view


def test_discovery_routes_only_requested_departments_and_preserves_scope(monkeypatch):
    from factory.adapters.models import workflow_assistant as model
    calls = []

    def response(payload, timeout):
        calls.append(payload)
        assert not payload["store"] and not payload["parallel_tool_calls"] and 0 < timeout <= 24
        view = json.loads(payload["input"])
        if len(calls) == 1:
            assert "department_findings" not in view
            args = dict(departments=["quality_risk", "architecture", "quality_risk"], pattern="tracker",
                        registers=["quotes", "requests", "grants"], goal="Review", skills=["hitl"],
                        policies=["MS-01", "PQ-19"])
            return {"status": "completed", "output": [
                {"type": "function_call", "name": "consult_factory", "arguments": json.dumps(args)}]}
        assert "consult_factory" not in {t["name"] for t in payload["tools"]}
        found = view["department_findings"]
        assert found["architecture"]["joins"] == {"quotes.request": "requests.code"}
        assert found["architecture"]["suggested_strategy"]["decision"] == "EXTEND"
        assert found["architecture"]["unavailable"] == ["grants"]
        assert found["architecture"]["reference_only"]["sources"][0] == "Ariba"
        assert [p["code"] for p in found["quality_risk"]["controls"]] == ["MS-01"]
        return {"status": "completed", "output": [{"type": "message", "content": [
            {"type": "output_text", "text": "Review quotes"}]}]}

    monkeypatch.setattr(model, "_response", response)
    result = model.WorkflowAdvisor().discover(discovery_view())
    assert len(calls) == 2 and result["reply"] == "Review quotes"
    assert result["departments"] == ["architecture", "quality_risk"] and "intake" not in result
    assert "requests" not in discovery_view("atm")["workspace"]["registers"]
    assert "quotes" not in discovery_view("compliance")["workspace"]["registers"]


def test_discovery_one_call_chat_and_proposals_are_data_only(monkeypatch):
    from factory.adapters.models import workflow_assistant as model
    advisor = model.WorkflowAdvisor()
    output = [{"type": "message", "content": [{"type": "output_text", "text": "Blue light scatters."}]}]
    monkeypatch.setattr(model, "_response", lambda *_: {"status": "completed", "output": output})
    context = discovery_view()
    assert advisor.discover(context)["departments"] == []

    def ask(name, **args):
        args.update(reply="Check this plan", lang="en", goal="Quotation tracker")
        output[:] = [{"type": "function_call", "name": name, "arguments": json.dumps(args)}]
        return advisor.discover(context)

    draft = dict(title="Quote deadlines", layout="Board", skills=["unique", "hitl"],
                 fields=[{"name": "Deadline", "type": "date"}, {"name": "Stage", "type": "status"}])
    result = ask("propose_draft", **draft)
    assert result["intake"]["skills"] == ["hitl"] and result["intake"]["kind"] == "proposal"
    assert result["intake"]["spec"]["fields"] == draft["fields"]
    for bad in [dict(skills=["send"]), dict(fields=draft["fields"][:1]), dict(fields=draft["fields"]*2),
                dict(title="x"*65), dict(layout="SQL")]:
        assert ask("propose_draft", **(draft | bad)) is None
    assert ask("plan_policy", codes=["MS-01"], depth="brief")["intake"]["codes"] == ["MS-01"]
    assert ask("plan_policy", codes=["PQ-19"], depth="brief") is None
    assert ask("run") is None and ask("send") is None


def test_discovery_retains_typed_fields_and_only_visible_templates():
    from factory.application.services.discovery import discovery_context
    thread = dict(intake=dict(kind="proposal", request="Watch expiry", skills=["hitl"],
                              spec={"layout": "Table", "title": "Watch",
                                    "fields": [{"name": "Due", "type": "date"}]}))
    seeded = dict(versions=[{"spec": {"title": "Quotes"}, "request": "unrelated prompt"}])
    items = {"session:new": thread, "session:acb-supplier": seeded, "session:acb-signals": seeded,
             "deleted:acb-signals": True, "tracker": {"rows": ["private record"]}}
    view = discovery_context(Question(desk="new", mode="discover", prompt="Add owner", lang="en"),
                             "procurement", items)
    assert view["pending"]["fields"] == [{"name": "Due", "type": "date"}]
    assert view["pending"]["skills"] == ["hitl"]
    agents = view["workspace"]["agents"]
    assert len(agents) == 1 and "Supplier Status Tracker" in agents[0]["original_template"]
    assert "unrelated prompt" not in str(view) and "private record" not in str(view)


def test_assistant_uses_scoped_context_without_rows_or_actions(monkeypatch):
    class Workspace(Stub):
        def read(self, username, token, since):
            return {"items": {"session:acb-supplier": {
                "versions": [{}], "messages": [{"role": "You", "text": "my@acb.example"}]},
                "supplierConfig": {"mail": False, "owner": "Private name"},
                "tracker": {"rows": ["unrelated record"]}}}

    class Advisor:
        def answer(self, view, scope):
            assert not scope
            assert "unrelated record" not in str(view) and "Private name" not in str(view)
            assert "my@acb.example" not in str(view) and "123456789" not in str(view)
            assert "Mail inbox" not in view["workflow"]["inputs"]
            return {"reply": "Three sources", "model": "test"}

    monkeypatch.setattr(app.state, "studio", Workspace(), raising=False)
    monkeypatch.setattr(app.state, "advisor", Advisor(), raising=False)
    c = TestClient(app, base_url="https://testserver", headers=HEADERS)
    data = {"desk": "acb-supplier", "lang": "en", "prompt": "What are the sources? 123456789"}
    assert c.post(URL+"assist", json=data).status_code == 401
    assert c.post(URL+"login", json={"username": USER, "password": "atoms-demo"}).is_success
    assert c.post(URL+"assist", json=data).json()["reply"] == "Three sources"
    assert c.post(URL+"assist", json={**data, "desk": "missing"}).status_code == 404
    assert c.post(URL+"assist", json={**data, "mode": "suggest"}).status_code == 422
    assert c.post(URL+"assist", json={**data, "action": "send"}).status_code == 422


def test_account_boundaries(monkeypatch):
    monkeypatch.setattr(app.state, "studio", Stub(), raising=False)
    c = TestClient(app, base_url="https://testserver")
    login = {"username": USER, "password": "atoms-demo"}
    assert c.post(URL+"login", json=login).status_code == 403
    c.headers.update(HEADERS)
    assert c.get(URL+"workspace").status_code == 401
    assert c.post(URL+"login", json={**login, "password": "wrong"}).status_code == 401
    r = c.post(URL+"login", json=login)
    assert r.status_code == 200 and "HttpOnly" in r.headers["Set-Cookie"]
    assert c.get(URL+"workspace?since=3").status_code == 204
    assert c.get(URL+"workspace").json()["version"] == 3
    assert c.get(URL+"workspace", headers={"X-Atoms-Account": "vy.lt@acb.example"}).status_code == 401
    assert c.put(URL+"workspace", json=EDIT).status_code == 409
    assert c.post(URL+"logout").status_code == 200
    assert c.get(URL+"workspace").status_code == 401


@pytest.mark.parametrize("items", [
    {}, {"session:other": {"id": "acb-sourcing", "messages": [], "versions": []}},
    {"desk:test": {"history": []}}, {"account": {}}, {"flow:abc": {"nodes": "no", "edges": []}},
    {"layout": {"__proto__": 0}}, {"recipes": [{"name": "x", "steps": [{"op": "execute"}]}]},
    {"rows:acb-sourcing:0": []}, {"rows:acb-sourcing:1": [[{"field": "data"}]]},
    {"rows:acb-sourcing:1": [["x" * 513]]},
])
def test_invalid_items(items):
    with pytest.raises(ValidationError):
        Change.model_validate({**EDIT, "items": items})
