import pytest


@pytest.fixture
def neutral_review(monkeypatch):
    """Provide the independent wording check to tests whose model data is synthetic."""
    from factory.entrypoints.recorder import assessments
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
