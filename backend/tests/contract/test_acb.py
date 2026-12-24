from collections import Counter
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET

import pytest

from factory.acb import records
from factory.acb_publication import banking_rss, documents, signals_html
from factory.bfsi import LIBRARIES, projection, public_records


@pytest.mark.parametrize("role", LIBRARIES)
def test_linked_registers(role):
    rows = LIBRARIES[role]()
    keys = {r["code"] for group in rows.values() for r in group}
    assert len(keys) == sum(map(len, rows.values()))
    for items in rows.values():
        for row in items:
            for ref in ("policy", "terminal", "transaction", "finding", "action"):
                if ref in row:
                    assert row[ref] in keys
    assert len(projection(rows)["profile"]) == 1
    if role != "procurement":
        assert not projection(rows)["requests"]
    if role == "atm":
        dates = {r["code"]: r["date"] for r in rows["journals"]}
        assert all(dates[t["transaction"]] <= t["opened"] for t in rows["disputes"])


def test_role_edition_keys():
    grouped = public_records()
    assert len({p["code"] for k, rows in grouped.items() if k.endswith("_policies") for p in rows}) == 20
    assert len(grouped["atm_journals"]) == 120
    assert len(grouped["compliance_grants"]) == 32
    with pytest.raises(ValueError):
        projection({})


def test_rss_publication():
    rows = records()["feeds"]
    rows[0]["title"] = "Banking & finance <news>"
    items = ET.fromstring(banking_rss(rows)).findall("channel/item")
    assert len(items) == 11
    for item, record in zip(items, [r for r in rows if r["policy"] == "TT-07"], strict=True):
        assert item.findtext("guid") == record["code"]
        assert item.findtext("title") == record["title"]
        assert parsedate_to_datetime(item.findtext("pubDate")).date().isoformat() == record["date"]


def test_ai_publication_escapes_content_and_hides_other_channels():
    rows = records()["feeds"]
    rows[-1]["title"] = "</h2><script>private</script>"
    rows.append({**rows[-1], "channel": "Internal", "title": "Internal agenda"})
    page = signals_html(rows)
    assert page.count('<article ') == page.count('data-authorized="true"') == 10
    assert "NEWS-AI-01" in page and "NEWS-BANK-" not in page and "Internal agenda" not in page
    assert "<script>" not in page and "&lt;script&gt;" in page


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
    mismatches = [(r["code"], r["invoice"], r["amount"], r["billed"])
                  for r in data["orders"] if r["amount"] != r["billed"]]
    assert mismatches == [("PO-008", "HD-008", 240_000_000, 240_080_000)]


@pytest.mark.parametrize("row", [p for create in LIBRARIES.values() for p in create()["policies"]],
                         ids=lambda row: row["code"])
def test_documents_roundtrip(row):
    pdf, doc = documents(row)
    assert pdf[1].startswith(b"%PDF") and doc[1].startswith(b"PK")
    assert row["english"] in " ".join(pdf[2].split())
    assert row["rule"] in doc[2]
    assert all(row["code"] in d[2] for d in (pdf, doc))
