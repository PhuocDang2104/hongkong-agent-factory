"""Run with benchmark-new-agent.py inside the cloud QA image. Only synthetic inputs."""
import json
from pathlib import Path
import runpy
import time
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from factory.adapters.models.supplier import OpenAISupplier
from factory.adapters.models.workflow_assistant import WorkflowAdvisor
from factory.application.services.input_report import ReportRequest, prepare_report
from factory.entrypoints.recorder import app

harness = runpy.run_path(str(Path(__file__).with_name("benchmark-new-agent.py")))
httpx.Client.send = harness["measured"]
usage = harness["usage"]


def record(group, name, fn):
    usage.clear()
    start = time.monotonic()
    try:
        result = fn()
    except Exception as exc:
        result = {"ok": False, "error": type(exc).__name__}
    print(json.dumps(dict(group=group, case=name, calls=usage, ms=round((time.monotonic()-start)*1000), **result)),
          flush=True)
    return result


# Two turns per draft. Only advance with the specific requested first change actually proposed.
pairs = [
    ("en", "rss", "RSS feed", "The same article appears twice. Insert deduplication after RSS feed.",
     "unique", "Before publishing the deduplicated feed, require human review on the deduplication step.", "hitl"),
    ("vi", "stt", "VNPT SmartVoice", "Thêm bước phân tích cảm xúc ngay sau SmartVoice giúp tôi.",
     "sentiment", "Để an toàn, yêu cầu người duyệt ngay tại bước phân tích cảm xúc vừa thêm.", "hitl"),
    ("en", "facebook", "Facebook", "Please add the extract text step after Facebook to clean hashtags.",
     "extract", "Now add sentiment analysis immediately after Extract text.", "sentiment"),
    ("vi", "x", "X", "Giúp tôi thêm bước loại trùng sau X nhé.",
     "unique", "Đọc các bài còn lại sau khi loại trùng và thêm node VNPT Sentiment vào sau bước đó.", "sentiment"),
    ("en", "apify", "Apify", "Add VNPT sentiment analysis just after Apify so I can review negative supplier mentions.",
     "sentiment", "Also attach an approval gate to that sentiment node before its results go out.", "hitl"),
    ("vi", "input", "Input", "Giúp tôi thêm bước loại trùng ngay sau Input.",
     "unique", "Tôi muốn đọc nhanh hơn, thêm bước tóm tắt tài liệu VNPT ngay sau loại trùng.", "documentSummary"),
]
for lang, key, label, first, middle, second, added in pairs:
    ids, steps, history = [key, "output"], [label, "Report"], []
    with TestClient(app, headers={"X-Recorder-Session": str(uuid4())}) as client:
        for group, prompt, expected in [("edit", first, middle), ("upgrade", second, added)]:
            def chat():
                goal = "Prepare a report from " + label + " on demand. No delivery."
                view = dict(goal=goal, title="Daily review", lang=lang, fields=["Source", "Summary"],
                            history=history, prompt=prompt, proactive=True,
                            canvas=dict(purpose=goal, source=label, output="Report", steps=steps, ids=ids,
                                        links=[[i, i+1] for i in range(1, len(ids))]))
                res = client.post("/api/pa/learn/project/chat", json=view)
                res.raise_for_status()
                edits = res.json().get("edits", [])
                targets = [e for e in edits if e["op"] != "focus_step"]
                ok = len(targets) == 1 and (targets[0]["op"] == "add_review" and targets[0]["target"] == middle
                     if expected == "hitl" else targets[0]["op"] == "add_step" and targets[0]["target"] == expected
                     and targets[0].get("after", "") in ["", ids[-2]])
                return dict(ok=ok, source=key, steps=ids[:], expected=expected, edits=edits)

            result = record(group, key, chat)
            if not result["ok"]:
                break
            ids.insert(-1, middle)
            steps.insert(-1, {"unique": "Deduplicate", "sentiment": "VNPT Sentiment", "extract": "Extract text"}[middle])
            history.extend([dict(role="You", text=prompt), dict(role="Query", text="Added "+steps[-2]+".")])

model = WorkflowAdvisor()
for name, cols, lines in [
    ("invoice", ["Invoice", "Total"], "Invoice INV-11 | Total 45 VND"),
    ("quote", ["Vendor", "Days"], "Vendor: Pine | Days: 5"),
    ("cases", ["ID", "Owner"], "ID,Owner\nSR-108,Team A\nSR-120,Team B"),
    ("stock", ["SKU", "Quantity"], "SKU,Quantity\nX-10,20\nY-11,14\nZ-01,6"),
    ("asset", ["Device", "Status"], "Device: Router | Status: Pending"),
    ("contract", ["Contract", "Date"], "Contract: AR-205 | Date: 2026-12-01"),
]:
    def report():
        version = dict(checkpoints=list(range(10)), request="Extract a table with source evidence.",
                       spec={"fields": [{"name": col} for col in cols]})
        data = {"session:report": dict(versions=[version], skills=["textInput", "tableReport"])}
        body = ReportRequest(desk="report", version=1, lang="en", reviewed=True, text=lines)
        table = model.report(prepare_report(data, body))
        return {"ok": bool(table and len(table.rows) == max(1, lines.count("\n")))}
    record("report", name, report)

supplier = OpenAISupplier()
for index in range(3):
    record("tracker", str(index+1), lambda: {"ok": bool(supplier.summarize(True, True))})
