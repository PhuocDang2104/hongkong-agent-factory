import pytest


@pytest.fixture
def assessed(monkeypatch):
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

    def ready(client, message):
        def reply(data, invoke):
            return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Ready", choices=[]))["reply"]
        monkeypatch.setattr(conversation.model, "reply", reply)
        response = client.post("/api/pa/learn/chat", json={"message": message, "locale": "en",
                               "view": {"page": "assistant", "discovery": True}})
        response.raise_for_status()
        return response.json()["assessment"]["id"]

    return ready
