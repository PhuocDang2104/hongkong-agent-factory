import pytest


@pytest.fixture
def neutral_review(monkeypatch):
    """Provide the independent wording check to tests whose model data is synthetic."""
    from factory.entrypoints.recorder import assessments
    from factory.adapters.models.examples import ExampleAuthor

    def examples(_, context, deadline):
        # Offline test data for the existing register, extraction and sheet interviews.
        # Only replace inference. The compiled runtime still executes and compares every row.
        b = context["boundary"]
        if b["kind"] == "sheet":
            if b["source"] == "orders":
                return {"cases": [
                    dict(inputs=[["A", "T", "V", "I", "5", "0"], ["B", "T", "V", "J", "1", "1"]],
                         expected=[["A", "I", "0", "5", "-5"]], exceptions=[]),
                    dict(inputs=[["C", "T", "V", "K", "5", ""]], expected=[], exceptions=[0])]}
            if b["outputs"] == ["code"]:
                return {"cases": [dict(inputs=[[k, "QA", "low", "11"]], expected=[[k]], exceptions=[])
                                  for k in ("S1", "S2")]}
            return {"cases": [dict(inputs=[["S1", "QA", "low", "16"]], expected=[["S1", "16"]], exceptions=[]),
                              dict(inputs=[["S2", "QA", "low", "15"]], expected=[], exceptions=[])]}
        return {"cases": [dict(inputs=rows, expected=rows, reviews=[]) for rows in (["A"], ["B", "C"])]}

    monkeypatch.setattr(ExampleAuthor, "__call__", examples)
    monkeypatch.setattr(assessments.model, "audit", lambda _: {"intent": "dialogue", "interaction": "none",
                                                             "saved_slot": 0})


@pytest.fixture
def assessed(monkeypatch, neutral_review):
    """Stub only the independent model call in existing Studio integration tests."""
    from factory.domain.requirements import FIELDS
    from factory.entrypoints.recorder import assessments, conversation

    def settled(data, candidate):
        quote = data["latest_user_message"][:40]
        decisions = {name: dict(status="user", quote=quote, detail=name) for name in FIELDS}
        if candidate["stage"] == "clarify":
            decisions["input"] = dict(status="missing", quote="", detail="Need source")
        return dict(creating=True, decisions=decisions, question="Which source?", choices=candidate["choices"],
                    brief="$candidate")

    monkeypatch.setattr(assessments.model, "assess", settled)

    def ready(client, message, *, blocked=False):
        def reply(data, invoke):
            return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Ready", choices=[]))["reply"]
        monkeypatch.setattr(conversation.model, "reply", reply)
        response = client.post("/api/pa/learn/chat", json={"message": message, "locale": "en",
                               "view": {"page": "assistant", "discovery": True}})
        response.raise_for_status()
        reply = response.json()
        if blocked:
            assert reply["discovery"] == {"stage": "clarify", "choices": [], "brief": ""}
            assert "id" not in reply["assessment"] and reply["assessment"]["blockers"]
            return reply["reply"]
        return reply["assessment"]["id"]

    return ready
