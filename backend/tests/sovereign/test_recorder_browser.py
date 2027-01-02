import json
from io import BytesIO
from uuid import uuid4
from zipfile import ZipFile

import httpx
import pytest
from fastapi.testclient import TestClient

from factory.adapters.browser_package import FILES, extension_archive
from factory.adapters.browser_sources import HttpSources, endpoint, records
from factory.application.services.browser import BrowserAgents, checked_rows
from factory.domain.browser import Prepare
from factory.entrypoints import pa_graph, recorder
from factory.sovereign.browser import BrowserWorkshop
from factory.sovereign.recorder import Conflict


def test_loopback_preview_keeps_the_public_catalog_but_uses_local_extension(monkeypatch):
    monkeypatch.setattr(recorder, "PUBLIC", True)
    monkeypatch.setattr(recorder, "PREVIEW_HOSTS", {"127.0.0.1:8104"})
    client = TestClient(recorder.app)
    assert client.get("/extension.zip", headers={"host": "127.0.0.1:8104"}).content == extension_archive()
    assert client.get("/extension.zip", headers={"host": "127.0.0.1:1234"}).status_code == 403


def test_extension_download_is_reproducible_and_uses_explicit_tab_access():
    zipped = extension_archive()
    with ZipFile(BytesIO(zipped)) as z:
        assert z.testzip() is None
        assert tuple(z.namelist()) == FILES
        manifest = json.loads(z.read("manifest.json"))
        assert manifest["manifest_version"] == 3
        assert manifest["version"] == "2.5.0"
        assert {"watch.js", "fields.js"} <= set(z.namelist())
        assert {"consent.js", "settle.js", "accessibility.js", "surfaces.js", "frames.js", "mapping.js"} <= set(z.namelist())
        assert manifest["optional_host_permissions"] == ["https://*/*"]
        assert set(manifest["permissions"]) == {"storage", "activeTab", "scripting", "alarms", "debugger"}
        assert set(manifest["host_permissions"]) == {"http://127.0.0.1/*", "http://localhost/*"}
        assert b"keydown" not in z.read("page.js")
    extension_archive.cache_clear()
    assert zipped == extension_archive()


@pytest.mark.parametrize("host", ["studio.example.invalid", "alternate.example.invalid"])
def test_public_download_has_only_the_requesting_https_studio(monkeypatch, host):
    monkeypatch.setattr(recorder, "PUBLIC", True)
    response = TestClient(recorder.app).get("/extension.zip", headers={"host": host})
    assert response.status_code == 200
    assert response.content == extension_archive(host) != extension_archive()
    with ZipFile(BytesIO(response.content)) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        assert manifest["host_permissions"] == [f"https://{host}/*"]
        assert manifest["content_scripts"][0]["matches"] == manifest["host_permissions"]
        assert manifest["version"] == "2.5.0"
        assert manifest["permissions"] == ["activeTab", "scripting", "storage", "alarms", "debugger"]


def test_public_download_rejects_other_hosts(monkeypatch):
    monkeypatch.setattr(recorder, "PUBLIC", True)
    for host in ("localhost", "sheets.example.invalid", "studio.example.invalid.invalid"):
        assert TestClient(recorder.app).get("/extension.zip", headers={"host": host}).status_code == 403
        with pytest.raises(ValueError):
            extension_archive(host)


@pytest.mark.parametrize("kind", ["rest", "sheets", "excel"])
def test_real_provider_adapters_with_synthetic_responses_and_refresh(tmp_path, kind):
    settings = tmp_path / "config.json"
    settings.write_text(json.dumps({kind: {"sheet": "Line Items", "range": "A1:B2", "document": "d",
                                         "url": "https://example.test/items", "bearer": "synthetic"}}))
    value = [23]

    def answer(request):
        assert request.method == "GET" and request.headers["authorization"] == "Bearer synthetic"
        if kind == "rest":
            assert request.url.host == "example.test"
            return httpx.Response(200, json={"items": [{"code": "A", "qty": value[0]}]})
        if kind == "sheets":
            assert request.url.host == "sheets.googleapis.com" and "/values/" in request.url.path
        else:
            assert request.url.host == "graph.microsoft.com" and "range(address=" in request.url.path
        return httpx.Response(200, json={"values": [["code", "qty"], ["A", value[0]]]})

    service = BrowserAgents(HttpSources(settings, httpx.MockTransport(answer)), BrowserWorkshop(), None)
    sid = uuid4()
    preview = service.source(sid, kind)
    assert preview["rows"] == [{"code": "A", "qty": 23}] and not preview["sample"]
    recipe = {"recording": str(uuid4()), "source": kind, "schema_id": preview["schema_id"],
              "steps": [{"kind": "fill", "column": "qty"}, {"kind": "click"}]}
    action = Prepare(recipe=recipe, snapshot=preview["snapshot"], row=0)
    output = service.prepare(sid, action)
    assert output["values"] == ["23", None]
    assert "synthetic" not in str(output)
    value[0] = 42
    with pytest.raises(Conflict):
        service.prepare(sid, action)
    for bad in ({"kind": "click", "column": "qty"}, {"kind": "script"}, {"kind": "fill", "selector": "*"}):
        with pytest.raises(ValueError):
            Prepare(recipe=recipe | {"steps": [bad]}, snapshot=preview["snapshot"], row=0)


@pytest.mark.parametrize(("kind", "table"), [("sheets", "orders"), ("excel", "batches")])
def test_sample_currency_uses_explicit_units_without_relaxing_sensitive_cell_filters(monkeypatch, kind, table):
    row = {"code": "A", "vendor": "SUP-1", "invoice": "HD-3", "rows": 10, "expectedRows": 10,
           "amount": 319999999, "billed": 240000001, "declared": 320000000}
    monkeypatch.setattr(pa_graph, "catalog", lambda: {"tables": {table: {"rows": [row]}}})
    data = records(kind, pa_graph.sample(kind))
    assert "amount_kVND" in checked_rows(data, sample_currency=True)
    assert data[0]["amount_kVND"] == 319999.999
    if kind == "excel":
        assert data[0]["declared_kVND"] == 320000
    else:
        assert data[0]["billed_kVND"] == 240000.001
    with pytest.raises(ValueError):
        checked_rows(data)
    for bad in ({"customer": "123456789"}, {"amount_kVND": "319999.999"}, {"billed_kVND": 123456789}):
        with pytest.raises(ValueError):
            checked_rows([bad], sample_currency=True)


def test_bad_sources_and_ambiguous_cells():
    for rows in ([], [{"token": "secret"}], [{"a": 1}, {"b": 2}], [{"a": {"nested": 1}}], [{"a": 0}] * 51):
        with pytest.raises(ValueError):
            checked_rows(rows)
    with pytest.raises(ValueError):
        endpoint("rest", {"url": "http://localhost/something"})
    with pytest.raises(ValueError):
        records("sheets", {"values": [["same", "same"], [1, 2]]})
    assert records("excel", {"values": [["a", "b"], [1]]}) == [{"a": 1, "b": ""}]


def test_factory_connector_is_session_bound_and_requires_a_committed_run():
    user = uuid4()
    job = {"phase": "TESTED", "result": {"rows": [{"code": "A"}]}, "spec": {"digest": "mock"}}

    class Approved:
        def context(self, session):
            return {"job": job if session == user else None}

    browser = BrowserAgents(None, BrowserWorkshop(), Approved())
    with pytest.raises(Conflict):
        browser.source(user, "factory")
    job["phase"] = "APPLIED"
    with pytest.raises(Conflict):
        browser.source(user, "factory")
    job["result"]["receipt"] = "mock-receipt"
    assert browser.source(user, "factory")["rows"] == [{"code": "A"}]
    with pytest.raises(Conflict):
        browser.source(uuid4(), "factory")
