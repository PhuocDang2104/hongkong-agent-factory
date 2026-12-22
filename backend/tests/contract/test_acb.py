from collections import Counter

import pytest

from factory.acb import records
from factory.acb_publication import documents


def test_references_and_totals():
    data = records()
    codes = [row["code"] for rows in data.values() for row in rows]
    assert len(set(codes)) == len(codes)
    for rows in data.values():
        for row in rows:
            for key in ("service", "vendor", "policy", "request"):
                if key in row:
                    assert row[key] in codes
    assert {r["currency"] for r in data["requests"]} == {"VND"}
    assert len(data["requests"]) == 16
    assert len(set(r["vendor"] for r in data["quotes"] if r["request"] == "PR-26-003")) == 2
    assert max(Counter((r["vendor"], r["invoice"]) for r in data["orders"]).values()) == 2
    assert sum(r["amount"] != r["billed"] for r in data["orders"]) == 1


@pytest.mark.parametrize("row", records()["policies"], ids=lambda row: row["code"])
def test_documents_roundtrip(row):
    pdf, doc = documents(row)
    assert pdf[1].startswith(b"%PDF") and doc[1].startswith(b"PK")
    assert row["english"] in " ".join(pdf[2].split())
    assert row["rule"] in doc[2]
    assert all(row["code"] in d[2] for d in (pdf, doc))
