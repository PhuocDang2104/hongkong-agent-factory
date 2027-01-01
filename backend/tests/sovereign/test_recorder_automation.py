"""Exercise the actual Factory graph, API, storage and session controls with synthetic observations."""
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from factory.adapters.automation_store import SQLiteAutomationStore
from factory.domain.automation import Blueprint, Decision, Device, current_goal
from factory.domain.requirements import FIELDS
from factory.entrypoints.recorder import app, assessments, automation, conversation, executions, learning


BASE = "/api/pa/learn/"
DEVICE = {"protocol": 2, "recordings": []}
INSTRUCTION = "Read an order and fill the price difference on another tab."
TARGET = dict(label="Difference", line=2, row=["K-16"], current="", options=[])


def uid():
    return str(uuid4())


def client():
    return TestClient(app, headers={"X-Recorder-Session": uid()})


def choice(action, *, control=-1, indices=None, quantity="", edits=None):
    return Decision(action=action, control=control, evidence=indices or [], quantity=quantity, edits=edits or [])


def plan(**kwargs):
    return Blueprint.model_validate(dict(title="Stock update", read_tab=True, source_view="Orders",
        target_view="Changes", feed="items", match="code", position=0, columns=["delta"],
        left="$number", operator="-", right="price", result="delta", approved=0,
        destination="form", recording=0) | kwargs)


def page(role, *, text=None, fields=None, buttons=None, down=False):
    return dict(pane=role, excerpts=text or [], fields=fields or [], controls=buttons or [], up=False, down=down)


def post(c, path, data, code=200):
    response = c.post(BASE + path, json=data)
    assert response.status_code == code, response.text
    return response.json()


def step(c, state, action, code=200, **kwargs):
    return post(c, "execution/step", dict(run=state["run"], seq=state["seq"], action=action, **kwargs), code)


@pytest.fixture
def lab(monkeypatch, tmp_path, neutral_review):
    current = SimpleNamespace()
    current.db = str(tmp_path / "agents.sqlite")
    store = SQLiteAutomationStore(current.db)
    monkeypatch.setattr(automation, "store", store)
    monkeypatch.setattr(executions, "store", store)
    monkeypatch.setattr(executions, "active", {})
    monkeypatch.setattr(learning, "spent", deque())
    current.table = {"fields": {"code": "text", "price": "number"},
                     "rows": [{"code": "K-16", "price": 120}, {"code": "K-27", "price": 80}]}
    catalog = {"tables": {"items": current.table}, "skills": {"compute": {"id": "compute@1"}}, "paths": []}
    monkeypatch.setattr(learning, "catalog", lambda: catalog)
    current.calls = []
    current.actions = []
    current.plan = plan()
    current.verdict = "pass"
    current.report = dict(creating=True, brief="$candidate", question="", choices=[],
                          feasibility=dict(interaction="cross_page"),
                          decisions={k: dict(status="user", detail=k, quote="Read an order") for k in FIELDS})
    current.body = dict(locale="en", browser="connected", device=DEVICE, thread=uid(), message=INSTRUCTION,
                        view=dict(page="assistant", discovery=True))

    def design(ctx, deadline):
        current.calls.append(("plan", ctx))
        return current.plan

    def review(ctx, deadline):
        current.calls.append(("review", ctx))
        return current.verdict

    def reply(data, invoke):
        return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Review", choices=[]))["reply"]

    monkeypatch.setattr(conversation.model, "reply", reply)
    monkeypatch.setattr(assessments.model, "assess", lambda *_: current.report)
    monkeypatch.setattr(automation.advisor, "plan", design)
    monkeypatch.setattr(automation.advisor, "review", review)
    monkeypatch.setattr(automation.advisor, "observe", lambda *_: current.actions.pop(0))
    return current


def approved(c, lab):
    answer = post(c, "chat", lab.body)
    assert answer["discovery"]["stage"] == "ready", answer
    assert [x[0] for x in lab.calls] == ["plan", "review"]
    runtime = lab.calls[1][1]["runtime"]
    assert runtime["grid_requires_unique_row_and_column"] and runtime["stop_on_ambiguity"]
    assert not c.get(BASE + "execution").json()["agents"]
    assert "K-16" not in str(lab.calls)
    data = dict(language="en", brief=INSTRUCTION, device=lab.body["device"])
    preview = post(c, "project/preview", data | {"assessment": answer["assessment"]["id"]})
    assert preview["planning"]["prechecked"] and preview["trace"]["phase"] == "PROPOSE"
    assert not c.get(BASE + "execution").json()["agents"]
    request = data | {"ticket": preview["ticket"], "project": uid()}
    post(client(), "project", request, 409)
    post(c, "project", request | {"brief": INSTRUCTION + " change"}, 409)
    built = post(c, "project", request)
    assert built["factory"]["phase"] == "TESTED"
    assert built == post(c, "project", request)
    assert len(lab.calls) == 2
    return built["execution"]


def launch(c, agent, device=DEVICE, **extra):
    body = dict(id=agent["id"], digest=agent["digest"], request=uid(), device=device, **extra)
    result = post(c, "execution/begin", body)
    post(c, "execution/begin", body, 409)
    post(client(), "execution/begin", body, 409)
    return result


def test_mixed_runtime_trace_includes_approved_steps_and_extension_acknowledgment(lab, monkeypatch, tmp_path):
    langfuse = pytest.importorskip("langfuse")
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    from factory.adapters.langfuse_tracing import LangfuseSink
    from factory.adapters.runtime_links import RuntimeLinks

    c = client()
    agent = approved(c, lab)
    lab.actions = [choice("read", indices=[1], quantity="170"),
                   choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value="50")])]
    exporter = InMemorySpanExporter()
    sdk = langfuse.Langfuse(public_key="pk-lf-" + uuid4().hex, secret_key="sk-lf-offline",
                           base_url="http://127.0.0.1:1", span_exporter=exporter, tracer_provider=TracerProvider())
    links = RuntimeLinks("https://example.test/project/qa/traces", "test-8104", tmp_path)
    sink = LangfuseSink(sdk, capture_io=True, links=links)
    monkeypatch.setattr(executions, "tracing", sink)
    monkeypatch.setattr(app.state, "tracing", sink, raising=False)
    try:
        initial = launch(c, agent)
        source = step(c, initial, "observe", view=page("source", text=["Order K-16 total 170"]))
        preview = step(c, source, "observe", view=page("target", fields=[TARGET]))
        assert preview["edits"][0]["value"] == "50"
        consent = step(c, preview, "approve")
        receipt = step(c, consent, "complete", done=1)["receipt"]
        assert receipt["status"] == "verified"
        key = receipt["run"].replace("-", "")
        trace = post(c, "runtime/links", {"runs": [key]})["links"][key]
        sdk.flush()
        spans = exporter.get_finished_spans()
        assert {format(s.context.trace_id, "032x") for s in spans} == {trace}
        assert {s.name for s in spans} >= set(agent["nodes"])
        assert all("langfuse.observation.input" in s.attributes and
                   "langfuse.observation.output" in s.attributes for s in spans)
    finally:
        sink.shutdown()


def test_mixed_factory_workflow_rereads_and_checks_every_transition(lab):
    c = client()
    agent = approved(c, lab)
    assert agent["nodes"] == ["browser.observe", "table.read", "lookup", "sheet.compute",
                              "browser.inspect", "hitl", "browser.edit", "browser.verify"]
    for price, delta in [(120, "50"), (80, "90")]:
        lab.table["rows"][0]["price"] = price
        lab.actions = [choice("reveal", control=0), choice("down"), choice("read", indices=[1], quantity="170"),
                       choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value=delta)])]
        initial = launch(c, agent)
        assert initial["stage"] == "source"
        step(client(), initial, "cancel", 409)
        step(c, initial, "approve", 409)
        response = step(c, initial, "observe", view=page("source", buttons=["Order queue"]))
        assert response["action"] == "reveal" and response["label"] == "Order queue"
        step(c, initial, "observe", 409, view=page("source"))
        response = step(c, response, "observe", view=page("source", down=True))
        assert response["action"] == "down"
        response = step(c, response, "observe", view=page("source", text=["Order K-16 total 170"]))
        assert response["stage"] == "target"
        response = step(c, response, "observe", view=page("target", fields=[TARGET]))
        assert response["action"] == "review" and response["edits"][0]["value"] == delta
        step(c, response, "complete", 409, done=1)
        granted = step(c, response, "approve")
        step(c, response, "approve", 409)
        done = step(c, granted, "complete", done=1)
        assert done["receipt"]["status"] == "verified"
        step(c, granted, "complete", 409, done=1)
    assert not client().get(BASE + "execution").json()["agents"]
    persisted = SQLiteAutomationStore(lab.db).list(next(iter(
        automation.store.db.execute("SELECT owner FROM workflows")))[0])
    assert len(persisted) == 1 and persisted[0]["last"]["done"] == 1
    assert "Order K-16" not in str(persisted) and "170" not in persisted[0]["goal"]


def test_do_not_accept_an_unsupported_unchanged_claim_and_retry_loading_once(lab):
    c = client()
    agent = approved(c, lab)
    value = dict(field=0, evidence=2, key="K-16", value="-20")
    lab.actions = [choice("missing"), choice("read", indices=[1], quantity="100"),
                   choice("unchanged"), choice("edit", edits=[value])]
    run = launch(c, agent)
    waiting = step(c, run, "observe", view=page("source"))
    assert waiting["action"] == "wait"
    target = step(c, waiting, "observe", view=page("source", text=["K-16 total 100"]))
    review = step(c, target, "observe", view=page("target", fields=[TARGET]))
    assert review["edits"] == [value]
    assert step(c, review, "cancel")["receipt"]["status"] == "cancelled"
    run = launch(c, agent)
    lab.actions = [choice("read", indices=[1], quantity="100"), choice("unchanged", edits=[value])]
    target = step(c, run, "observe", view=page("source", text=["K-16 total 100"]))
    result = step(c, target, "observe", view=page("target", fields=[TARGET | {"current": "-20"}]))
    assert result["receipt"]["status"] == "unchanged"


def test_display_title_cannot_block_a_valid_plan_or_authorize_a_protected_control(lab):
    lab.plan = plan(title="Tra thời gian xác nhận")
    agent = approved(client(), lab)
    assert agent["title"] == "Fill form fields"
    assert agent["goal"] == INSTRUCTION
    reviewed = lab.calls[1][1]["plan"]
    assert reviewed == lab.plan.model_dump() | {"title": "Fill form fields"}
    for invalid in (plan(target_view="Xác nhận"), plan(source_view="Pay"), plan(title="user@example.com")):
        decision = automation.evaluate(uid(), learning.catalog(), Device.model_validate(DEVICE),
                                       dict(language="en", effect="cross_page", goal=INSTRUCTION),
                                       {"automation": invalid.model_dump()}, 0)
        assert decision == {"verdict": "revise", "issues": ["PRIVATE_DESCRIPTION"]}


def test_rerun_key_only_replaces_a_unique_reference_in_the_current_observation(lab):
    frozen = "Fill the price of K-16. Keep code K-160 untouched."
    form = plan(read_tab=False, source_view="", target_view="", columns=["price"],
                left="", operator="", right="", result="")
    rows = lab.table["rows"]
    assert current_goal(form, rows, frozen, "K-27") == "Fill the price of K-27. Keep code K-160 untouched."
    assert current_goal(form, rows, frozen, "") == frozen
    assert current_goal(plan(), rows, frozen, "K-27") == frozen
    assert current_goal(form, rows, "K-16 and K-27", "K-27") == "K-16 and K-27"
    assert current_goal(form, rows, "K-16 and K-16", "K-27") == "K-16 and K-16"
    assert current_goal(form, [{"code": "3"}], "Use 3 rows", "7") == "Use 3 rows"


def test_session_consent_still_rechecks_the_source_and_consumes_one_step(lab):
    c = client()
    agent = approved(c, lab)
    for stale in [False, True]:
        run = launch(c, agent)
        lab.actions = [choice("read", indices=[1], quantity="170"),
                       choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value="50")])]
        view = page("source", text=["Order K-16 total 170"])
        step(c, run, "observe", 422, view=view, authorization="session")
        run = step(c, run, "observe", view=view)
        review = step(c, run, "observe", view=page("target", fields=[TARGET]))
        if stale:
            lab.table["rows"][0]["price"] += 1
        ready = step(c, review, "approve", authorization="session")
        step(c, review, "approve", 409, authorization="session")
        if stale:
            assert ready["receipt"]["status"] == "changed" and ready["receipt"]["done"] == 0
        else:
            assert ready["action"] == "apply"
            receipt = step(c, ready, "complete", done=1)["receipt"]
            assert receipt["status"] == "verified" and receipt["authorization"] == "session"


def test_reuse_verified_mapping_reads_new_data_and_is_scoped_to_grant_and_form(lab):
    c = client()
    agent = approved(c, lab)
    target = TARGET | {"line": 0, "row": []}
    for price, key, label, reuse in [(120, "a", "Difference", False), (80, "a", "Difference", True),
                                     (100, "b", "Difference", False), (90, "b", "New label", False)]:
        lab.table["rows"][0]["price"] = price
        run = launch(c, agent)
        lab.actions = [choice("read", indices=[1], quantity="170")]
        value = str(170 - price)
        if not reuse:
            lab.actions.append(choice("edit", edits=[dict(field=0, evidence=2, key="", value=value)]))
        source = page("source", text=["Order K-16 total 170"])
        step(c, run, "observe", 422, view=source, mapping=key * 64)
        run = step(c, run, "observe", view=source)
        view = page("target", fields=[target | {"label": label}])
        review = step(c, run, "observe", view=view, mapping=key * 64)
        assert not lab.actions and review["edits"][0]["value"] == value
        ready = step(c, review, "approve", authorization="session")
        assert step(c, ready, "complete", done=1)["receipt"]["status"] == "verified"


def test_form_group_is_bounded_target_context_only(lab, monkeypatch):
    c = client()
    run = launch(c, approved(c, lab))
    lab.actions = [choice("read", indices=[1], quantity="170")]
    source = page("source", text=["Order K-16 total 170"])
    step(c, run, "observe", 422, view=source | {"group": "New entry"})
    run = step(c, run, "observe", view=source)
    target = page("target", fields=[TARGET | {"line": 0, "row": []}])
    for bad in ("Pay", "password", "user@example.com", "https://example.test/", "x" * 81):
        step(c, run, "observe", 422, view=target | {"group": bad})

    def observe(context, deadline):
        assert context["page"]["group"] == "New entry"
        return choice("ambiguous")

    monkeypatch.setattr(automation.advisor, "observe", observe)
    receipt = step(c, run, "observe", view=target | {"group": "New entry"})["receipt"]
    assert receipt["status"] == "ambiguous" and receipt["done"] == 0


def test_changed_row_between_review_and_approval_stops_the_run(lab):
    c = client()
    run = launch(c, approved(c, lab))
    lab.actions = [choice("read", indices=[1], quantity="170"),
                   choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value="50")])]
    run = step(c, run, "observe", view=page("source", text=["Order K-16 total 170"]))
    run = step(c, run, "observe", view=page("target", fields=[TARGET]))
    lab.table["rows"][0]["price"] += 1
    denied = step(c, run, "approve")
    assert denied["receipt"]["status"] == "changed"
    step(c, run, "approve", 409)


def test_ambiguous_or_missing_values_stop_without_writing(lab):
    c = client()
    agent = approved(c, lab)
    for text, reason in [("K-16 and K-27 total 170", "ambiguous"), ("K-28 total 170", "missing")]:
        run = launch(c, agent)
        lab.actions = [choice("read", indices=[1], quantity="170")]
        stopped = step(c, run, "observe", view=page("source", text=[text]))
        assert stopped["receipt"]["status"] == reason
        assert stopped["receipt"]["done"] == 0


def test_repeated_reveal_is_repaired_once_and_never_loops(lab):
    c = client()
    run = launch(c, approved(c, lab))
    lab.actions = [choice("reveal", control=0)] * 3
    screen = page("source", buttons=["More"])
    for forged in (page("source", buttons=["Delete"]), page("source", text=["Secret 0912345678"]),
                   page("source", fields=[TARGET]), screen | {"script": "x"}):
        step(c, run, "observe", 422, view=forged)
    run = step(c, run, "observe", view=screen)
    assert run["action"] == "reveal"
    assert step(c, run, "observe", view=screen)["receipt"]["status"] == "teach"
    assert not lab.actions


def test_no_duplicate_approval_even_under_concurrent_requests(lab):
    c = client()
    run = launch(c, approved(c, lab))
    lab.actions = [choice("read", indices=[1], quantity="170"),
                   choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value="50")])]
    run = step(c, run, "observe", view=page("source", text=["Order K-16 total 170"]))
    run = step(c, run, "observe", view=page("target", fields=[TARGET]))

    def approve(_):
        return c.post(BASE + "execution/step", json={"run": run["run"], "seq": run["seq"], "action": "approve"})

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(approve, range(2)))
    assert sorted(x.status_code for x in results) == [200, 409]
    grant = next(x for x in results if x.status_code == 200).json()
    assert step(c, grant, "fail", reason="changed")["receipt"]["status"] == "changed"


def test_applied_recording_must_be_published_and_still_match(lab):
    c = client()
    lab.report["feasibility"] = dict(interaction="form")
    lab.plan = plan(read_tab=False, source_view="", target_view="", feed="", match="", columns=[],
                    left="", operator="", right="", result="", destination="recording", recording=1)
    skill = dict(fingerprint="f"*64, purpose="Weekly label", feed="fixed", schema_id="c"*64,
                 columns=[], actions=["fill"])
    device = lab.body["device"] = dict(protocol=2, recordings=[skill])
    agent = approved(c, lab)
    assert agent["recording"] == "Weekly label" and "browser.recorded" in agent["nodes"]
    assert skill["fingerprint"] not in str(lab.calls)
    body = dict(id=agent["id"], digest=agent["digest"], request=uid(), device=DEVICE)
    post(c, "execution/begin", body, 422)
    result = launch(c, agent, device)
    assert result["record"] == skill["fingerprint"] and result["action"] == "bind"
    step(c, result, "cancel")
    post(c, "execution/remove", dict(id=agent["id"], digest=agent["digest"]))
    post(c, "execution/begin", body | {"device": device}, 409)


def test_rerun_in_chat_rechecks_the_device_and_refuses_fabricated_inputs(lab, monkeypatch):
    c = client()
    agent = approved(c, lab)
    monkeypatch.setattr(conversation.model, "reply", lambda *_: "Run")
    audit = dict(intent="reuse", saved_slot=1, interaction="cross_page", lookup="")
    monkeypatch.setattr(assessments.model, "audit", lambda _: audit)
    msg = lab.body | {"message": "Run my saved task", "thread": uid()}
    assert post(c, "chat", msg)["resume"] == agent["id"]
    assert "resume" not in post(c, "chat", msg | {"browser": "busy"})
    assert "resume" not in post(c, "chat", msg | {"device": {}})
    audit["lookup"] = "K-27"
    assert "resume" not in post(c, "chat", msg)
    assert not executions.active


def test_clarification_choices_are_checked_even_without_a_model_question(lab, monkeypatch):
    c = client()
    lab.report["decisions"]["logic"] = dict(status="missing", quote="", detail="unknown")
    lab.report["feasibility"] = dict(interaction="none")
    lab.report["choices"] = ["Deliver this to the whole team"]
    calls = []

    def check(view):
        calls.append(view)
        return {"intent": "claim", "interaction": "none", "saved_slot": 0}
    monkeypatch.setattr(assessments.model, "audit", check)
    response = post(c, "chat", lab.body)
    assert calls[-1]["answers"] == lab.report["choices"]
    assert not response["discovery"]["choices"]
    assert "Deliver this" not in str(response)


def test_cannot_substitute_an_operand_for_a_derived_field(lab):
    c = client()
    run = launch(c, approved(c, lab))
    wrong = choice("edit", edits=[dict(field=0, evidence=1, key="K-16", value="170")])
    correct = choice("edit", edits=[dict(field=0, evidence=2, key="K-16", value="50")])
    lab.actions = [choice("read", indices=[1], quantity="170"), wrong, correct]
    run = step(c, run, "observe", view=page("source", text=["K-16 total 170"]))
    result = step(c, run, "observe", view=page("target", fields=[TARGET]))
    assert result["action"] == "review" and result["edits"][0]["value"] == "50"
    assert not lab.actions


def test_read_only_request_never_silently_becomes_an_edit(lab):
    c = client()
    lab.report["feasibility"] = {"interaction": "read_tab"}
    response = post(c, "chat", lab.body)
    assert response["discovery"]["stage"] == "clarify" and "id" not in response["assessment"]
    assert all(name != "review" for name, _ in lab.calls)


def test_assistant_and_planner_share_only_the_published_manifest(lab):
    from factory.domain.automation import Device
    from factory.application.services.skill_registry import capabilities
    published = dict(fingerprint="a"*64, purpose="Weekly label", feed="fixed", schema_id="c"*64,
                     columns=[], actions=["fill", "preview"])
    device = Device.model_validate(dict(protocol=2, recordings=[published]))
    catalog = learning.catalog()
    pip = capabilities(catalog, device=device)["recorded_skills"]
    planner = automation.catalog(uuid4(), catalog, device)["recordings"]
    assert pip == planner and len(pip) == 1
    assert pip[0]["purpose"] == published["purpose"]
    assert "fingerprint" not in pip[0] and "schema_id" not in pip[0]
    assert not capabilities(catalog)["recorded_skills"]


def test_unchanged_suggestion_reuses_checked_plan_only_in_its_scope(lab, monkeypatch):
    c = client()
    monkeypatch.setattr(assessments.model, "audit",
                        lambda _: dict(intent="request", interaction="cross_page", saved_slot=0))
    request = dict(language="en", brief=INSTRUCTION, description="Copy an order", device=DEVICE)
    assert post(c, "recommendation", request) == {"supported": True}
    assert post(c, "chat", lab.body)["discovery"]["stage"] == "ready"
    assert [item[0] for item in lab.calls] == ["plan", "review"]
    lab.verdict = "unsupported"
    assert post(client(), "chat", lab.body)["discovery"]["stage"] == "clarify"
    assert post(c, "chat", lab.body | {"message": INSTRUCTION + " Change the output."})["discovery"]["stage"] == "clarify"


def test_mirror_and_unsolicited_suggestions_cannot_bypass_factory(lab, monkeypatch):
    c = client()
    def gate(_):
        return dict(intent="request", interaction="cross_page", saved_slot=0)
    monkeypatch.setattr(assessments.model, "audit", gate)
    request = dict(language="en", brief=INSTRUCTION, description="Copy an order", device=DEVICE)
    assert post(c, "recommendation", request) == {"supported": True}
    assert not c.get(BASE + "execution").json()["agents"]
    lab.verdict = "unsupported"
    assert post(c, "recommendation", request) == {"supported": False, "ask": False, "reason": "unsupported"}
    monkeypatch.setattr(conversation.model, "reply", lambda *_: "I can send the result now.")
    response = post(c, "chat", lab.body)
    assert not response["discovery"]["brief"] and "id" not in response["assessment"]
    assert "send" not in response["reply"]
    monkeypatch.setattr(assessments.model, "audit", lambda _: gate(None) | {"intent": "claim"})
    assert "send" not in post(c, "chat", lab.body)["reply"]
    assert post(c, "recommendation", request) == {"supported": False, "ask": False, "reason": "mismatch"}


@pytest.mark.parametrize("proposal,verdict,reason,ask", [
    ("unsupported", "pass", "unsupported", False), ("teach", "pass", "teach", True), ("clarify", "pass", "details", True),
    (None, "unsupported", "unsupported", False), (None, "teach", "teach", True),
    (None, "source: wrong tab", "unverified", True)])
def test_browser_offer_says_whether_pip_can_still_settle_it(lab, monkeypatch, proposal, verdict, reason, ask):
    monkeypatch.setattr(assessments.model, "audit",
                        lambda _: dict(intent="request", interaction="cross_page", saved_slot=0))
    if proposal:
        lab.plan = proposal
    lab.verdict = verdict
    request = dict(language="en", brief=INSTRUCTION, description="Copy an order", device=DEVICE)
    assert post(client(), "recommendation", request) == {"supported": False, "ask": ask, "reason": reason}


def test_browser_offer_with_private_text_stays_hidden(lab, monkeypatch):
    from factory.application.services import automation as service
    monkeypatch.setattr(assessments.model, "audit",
                        lambda _: dict(intent="request", interaction="cross_page", saved_slot=0))
    monkeypatch.setattr(service, "safe", lambda *_: False)
    request = dict(language="en", brief=INSTRUCTION, description="Copy an order", device=DEVICE)
    assert post(client(), "recommendation", request) == {"supported": False, "ask": False, "reason": "unsafe"}
