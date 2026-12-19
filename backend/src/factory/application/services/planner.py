import re
from factory.domain.workflow import template
from factory.domain.agents import TEAM
from factory.domain.errors import require


def propose(data, intent):
    text = data["prompt"].lower()
    dataset = data.get("template_id") or intent.get("dataset")
    if not dataset:
        if re.search("overdue|past due|quá hạn|逾期", text):
            dataset = "invoices"
        elif re.search("loan|vay|貸款", text):
            dataset = "loans"
        elif re.search("import|trade|documents|nhập khẩu|進口", text):
            dataset = "trade_hk"
    if dataset not in {"trade_hk", "loans", "invoices"} or not data.get("confirmed"):
        return {
            "question": "Confirm the dataset, Trade Operations team, 09:00 HKT business days and independent checkers.",
            "template_id": dataset,
        }
    days = re.search(r"(\d{1,3})\s*(days?|ngày|天)", text)
    brief = bool(re.search("brief|summary|tóm tắt|摘要", text) or intent.get("brief"))
    graph = template(dataset, int(days[1]) if days else intent.get("days") or 9, brief)
    return {
        "graph": graph,
        "agents": [v[0] for v in TEAM.values()],
        "offers": [],
        "diff": [n["kind"] for n in graph["nodes"]],
        "permissions": ["case:read", "task:create"]
        + ([] if dataset == "invoices" else ["draft:create", "human:review"]),
        "cost": "No model calls during execution",
    }


def answer(db, data):
    ref = data["scope_ref"]
    ids = re.findall(r"\b[A-Za-z]{2,6}-\d{3,8}\b", data["text"])
    if ids and ref in ("team", "cam", "muc", "bong", "com"):
        ref = ids[0].upper()
    cr = db.find("case_runs", run_id=data["run_id"], case_id=ref)
    if not cr:
        return {
            "answer": "Select a case to check its evidence.",
            "citations": [],
            "allowed_actions": ["queue"],
        }
    case = db.get("cases", ref)
    require(not data.get("case_version") or case["version"] == data["case_version"], "STALE_CASE", 409)
    docs = db.rows("documents", case_id=ref)
    citations = [{"label": d["kind"] + " · page 1", "url": "/documents/" + d["id"]} for d in docs]
    if cr["checklist_id"]:
        citations.append({"label": "Document checklist", "url": "/artifacts/" + cr["checklist_id"]})
    require(
        set(data["artifact_refs"]).issubset({c["url"].split("/")[-1] for c in citations}), "OUT_OF_SCOPE"
    )
    zh = data.get("locale") == "zh-Hant-HK"
    if re.search(r"send all|approve all|全部|gửi tất", data["text"].lower()):
        result = "請逐一檢閱。" if zh else "Each draft needs an independent review. Open the queue."
        actions = ["queue"]
    elif cr["state"] == "WAITING_APPROVAL":
        checklist = db.get("artifacts", cr["checklist_id"])["content"].decode()
        missing = [s.split(" · ")[0] for s in checklist.splitlines() if s.endswith("missing")]
        labels = {
            "invoice": ("commercial invoice", "商業發票"),
            "transport": ("transport document", "運輸單據"),
            "statement": ("bank statement", "銀行月結單"),
            "application": ("loan application", "貸款申請"),
        }
        required = ", ".join(labels[k][int(zh)] for k in missing)
        number = case["invoice_id"] if any(d["kind"] == "invoice" for d in docs) else None
        intro = (f"已收到發票 {number}。" if zh else f"Invoice {number} is on file. ") if number else ""
        result = intro + (
            f"仍欠{required}。Bông 已草擬提示，等待您覆核。"
            if zh
            else f"The {required} is still missing. Bông prepared a reminder for your review."
        )
        actions = ["review"]
    else:
        result = f"{ref} · v{case['version']} · {cr['state']} · {cr['reason'] or ''}"
        actions = ["queue"]
    return {
        "answer": result,
        "citations": citations,
        "allowed_actions": actions,
        "case_ref": ref,
        "case_version": case["version"],
        "approval_id": cr["approval_id"],
    }
