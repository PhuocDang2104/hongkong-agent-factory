"""Parity between job artifacts, exported graphs and replay on new data."""
import json
from copy import deepcopy
from importlib.resources import files

import pytest

from factory.sovereign import builder, workspace


def catalogue():
    return json.loads(files("factory.sovereign").joinpath("workspace_releases.json").read_text("utf-8"))


@pytest.mark.parametrize("reverse", [False, True])
def test_query_recompiles_export_and_rebinds_new_data(reverse):
    exported = catalogue()[int(reverse)]
    meta, graph = workspace.resolve(exported["query"])
    assert meta["digest"] == exported["digest"]
    assert meta["release"] == exported["id"]
    assert meta["skills"] == ["message@1", "deduplicate@1", "lookup.po@1", "subtract@1", "ledger.row@1", "output@1"]
    for amount in (0, 154093, 154122, 154207, 999_999_999_999):
        message = {"invoice": "NEW-371", "code": "PO-412", "billed": 154122}
        order = {"code": "PO-412", "amount": amount}
        orders = [{"code": "PO-413", "amount": 1}, order]
        out = workspace.run_invoice(graph, meta, message, orders, [], "test")
        expected = (amount - 154122) if reverse else (154122 - amount)
        assert out["updates"]["row"] == message | {"amount": amount, "delta": expected}
        assert out["rows"][0]["decision"] == ("MATCH" if amount == 154122 else "REVIEW")
        for source, seen in [([], []), (orders + [order], []), (orders, ["NEW-371"])]:
            stop = workspace.run_invoice(graph, meta, message, source, seen, "no-write")
            assert "row" not in stop["updates"] and not stop["drafts"]


def test_untrusted_manifest_or_graph_cannot_be_substituted():
    export = catalogue()[0]
    for key in ("id", "query", "workflow", "manifest", "digest", "tested"):
        changed = deepcopy(export)
        changed[key] = None
        with pytest.raises(ValueError, match="UNTRUSTED_EXPORT"):
            workspace.verify_export(changed)
    assert builder.query_design("Read invoice with OCR")[2] == "documents"
    with pytest.raises(ValueError, match="UNSUPPORTED_RECORDING"):
        workspace.resolve("Read invoice with OCR")
