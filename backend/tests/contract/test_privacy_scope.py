"""Synthetic privacy invariants across users, tools, retry contexts and column interpretation."""
from dataclasses import replace
from io import BytesIO
from types import SimpleNamespace
from uuid import uuid4

import pytest
from reportlab.pdfgen.canvas import Canvas

from factory.adapters.media_privacy import verify_media
from factory.application import telemetry
from factory.application.services.privacy import (
    Chats, Grant, Principal, Vault, private_rows, protect_text, scope, trusted_lookup,
)
from factory.application.services.privacy_intake import ColumnReview, protected_chat
from factory.application.services.private_table import summary_answer
from factory.application.services.pip_projects import PipChat
from factory.application.services.supplier import protect
from factory.domain.privacy import protect_text as erase


def test_join_alias_is_local_survives_worker_and_is_irreversible_in_chat():
    chats = Chats()
    thread = str(uuid4())
    vault = chats.get("user-a", thread)
    with scope(vault):
        first = protect_text("HKID: QC 381756 A").split()[-1]
        assert first.startswith("[HKID_")
        assert telemetry.isolated(protect_text)("QC381756(A)") == first
        assert protect_text("QC381757(A)") != first
        assert protect_text("password: word") == "password: [masked]"
        assert not vault._cells
    for session, other, same in [("user-a", thread, True), ("user-b", thread, False),
                                 ("user-a", str(uuid4()), False)]:
        with scope(chats.get(session, other)):
            assert (protect_text("QC381756(A)") == first) is same
    assert protect_text("QC381756(A)") == "[masked]"


def test_connector_grant_rejects_wrong_user_tool_flow_run_column_replay_and_token_injection():
    subject = Principal("account", "workflow:v3", "run")
    grant = Grant(subject, "sheet.lookup", "email")
    plan = SimpleNamespace(match="email", position=0)
    vault = Vault(subject, grant)
    value = "synthetic@example.test"
    token = vault.seal("email", value)
    assert value not in token
    for other in [replace(grant, principal=replace(subject, **{key: "different"}))
                  for key in ("owner", "workflow", "run")] + [
            replace(grant, tool="browser.send"), replace(grant, column="secondary")]:
        with pytest.raises(PermissionError):
            vault.consume(other, "email", token, 0)
        with pytest.raises(ValueError):
            trusted_lookup(subject, other, plan, [{"email": value}], "", value)
    assert vault.consume(grant, "email", token, 0) == value
    with pytest.raises(PermissionError):
        vault.consume(grant, "email", token, 0)
    assert trusted_lookup(subject, grant, plan, [{"email": value}], "", value) == 0
    with pytest.raises(ValueError):
        trusted_lookup(subject, grant, plan, [{"email": token}], "", token)
    vault.close()
    with pytest.raises(ValueError):
        vault.alias("PERSON", "Nora Person")


def test_generated_transform_only_sees_private_projection_and_money_remains_numeric():
    rows = [{"name": "Taylor Example", "phone": "5555-4545", "amount": 12345678,
             "customer_id": "HX123456(1)", "otp": "451022"}]
    clean = private_rows(rows * 2)
    assert clean[0] == clean[1]
    assert clean[0]["amount"] == 12345678
    assert not any(x in str(clean) for x in ("Taylor", "5555", "HX123456", "451022"))
    assert rows[0]["name"] == "Taylor Example"
    assert private_rows(rows)[0]["phone"] != clean[0]["phone"]


def _chat(thread, message, text, history=None):
    return PipChat.model_validate({
        "thread": thread, "view": {"page": "assistant", "discovery": True}, "locale": "en",
        "message": message, "references": [{"name": "demo.csv", "text": text}], "history": history or [],
    })


def test_review_applies_only_to_scoped_ambiguous_column_and_never_releases_original():
    review = ColumnReview()
    thread = str(uuid4())
    data = "[1] Value | Code\n[2] 19876543 | C1\n[3] 29654281 | C2"
    with scope():
        def ask(goal, text=data, history=None, session="person"):
            body = protected_chat(_chat(thread, goal, text, history))
            return review.check(session, body)
        _, question = ask("Count the rows")
        assert question is None
        assert ask("Report the total number of rows")[1] is None
        goal = "Find the sum of Value"
        safe, question = ask(goal)
        review.statistics.inspect("person", thread, data, safe.references[0].text)
        assert "19876543" not in str(safe) + str(question)
        assert question["discovery"]["stage"] == "clarify"
        history = [{"user": goal, "assistant": question["reply"]}]
        resolved, pending = ask("Amount", history=history)
        assert pending is None and "Value = Amount" in resolved.message and goal in resolved.message
        assert "19876543" not in str(resolved)
        assert resolved._statistics[0]["sum"] == "49,530,824"
        assert "49,530,824" in summary_answer(resolved)
        assert "24,765,412" in summary_answer(ask("Find the mean of Value")[0])
        assert not summary_answer(ask("Find the sum of Value where Code = C1")[0])
        assert "_statistics" not in resolved.model_dump()
        assert not ask(goal, session="another")[0]._statistics
        assert ask(goal)[1] is None
        assert ask(goal, session="another")[1]
        assert ask(goal, data.replace("19876543", "39651234"))[1]
        assert ask("Sum Amount", data.replace("Value", "Amount"))[1] is None


@pytest.mark.parametrize("source", ["HKID is D8942137", "HKID：NZ045673(A)", "Phone: 12345678"])
def test_untrusted_sources_are_protected_across_boundaries(source):
    assert all(fn(source) != source for fn in [protect, erase, protect_text])
    assert protect("Total 12345678 VND") == "Total 12345678 VND"


def test_document_preflight_rejects_unreadable_and_private_pdf():
    def sample(text):
        stream = BytesIO()
        canvas = Canvas(stream)
        canvas.drawString(50, 50, text)
        canvas.save()
        return stream.getvalue()
    verify_media("pdf", sample("Invoice P290. Total 4380 USD"))
    for value in (sample("HKID: AB666652(0)"), sample("Email: test@example.test"), b"%PDF-1.4\n"):
        with pytest.raises(ValueError):
            verify_media("pdf", value)
