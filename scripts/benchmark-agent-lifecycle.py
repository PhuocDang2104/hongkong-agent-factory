"""Run with benchmark-new-agent.py inside the cloud QA image. Only synthetic inputs."""
import json
from pathlib import Path
import runpy
import sys
import time
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from factory.adapters.models.supplier import SupplierModel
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


def preset_turns():
    from factory.application.services.discovery import TEMPLATES
    from factory.application.services.workflow_assistant import Question, context

    advisor = WorkflowAdvisor()
    examples = [
        ("acb-tenders", ["apify", "feed-b", "feed-c", "merge", "unique", "documentSummary",
                         "sentiment", "ranking", "output"],
         ["Apify X", "Apify Facebook", "Apify LinkedIn", "Pool mentions", "Unique posts", "AI Summary",
          "AI Sentiment", "Rank suppliers", "Supplier ranking"],
         [[1,4],[2,4],[3,4],[4,5],[5,6],[6,8],[5,7],[7,8],[5,8],[8,9]],
         ("Change just the Facebook source to LinkedIn and keep both other sources.", "set_platform", "feed-b", "linkedin"),
         ("I want to verify the supplier scores myself. Attach approval to Rank suppliers.", "add_review", "ranking", "")),
        ("acb-calls", ["operation","stt","unique","conversationSummary","merge","sentiment","ranking","output"],
         ["My recordings","AI Speech recognition","Unique calls","AI Summary","Coaching checks",
          "AI Sentiment","Score calls","Coaching report"],
         [[1,2],[2,3],[3,4],[4,7],[3,5],[5,7],[3,6],[6,7],[7,8]],
         ("Move the AI Summary node upwards so the chart is easier to read.", "position","conversationSummary","up"),
         ("Pause for human review at Score calls before creating the report.", "add_review","ranking","")),
        ("acb-supplier", [], [], [],
         ("Please shift Gmail drafts a little to the right, without changing the process.", "position","gmail","right"),
         ("Keep that layout. Add a human approval to Send as well.", "add_review","send","")),
    ]
    for desk, ids, labels, links, first, second in examples:
        title, brief = TEMPLATES[desk].split(": ", 1)
        history = [{"role":"You", "text":brief}, {"role":"Query", "text":"Version 1 is ready."}]
        items = {"session:"+desk: {"messages": history, "versions":[{"request":brief,
                 "spec":{"title":title, "fields":[{"name":"Name"}, {"name":"Status"}]}}]}}
        for phase, (prompt, op, target, after) in [("edit",first), ("upgrade",second)]:
            def turn():
                canvas = dict(ids=ids, steps=labels, links=links, source=", ".join(labels[:3]),
                              purpose=brief, output=labels[-1]) if ids else None
                question = Question(desk=desk, lang="en", prompt=prompt, canvas=canvas)
                reply = advisor.answer(context(question, "procurement", items), False)
                edits = (reply or {}).get("edits", [])
                return dict(ok=edits==[dict(op=op,target=target,after=after)], edits=edits)
            if not record(phase, desk, turn)["ok"]:
                break
            if op=="set_platform":
                labels[1]="Apify LinkedIn"
            history.extend([{"role":"You","text":prompt},{"role":"Query","text":"Updated the draft."}])


if "--presets" in sys.argv:
    preset_turns()
    sys.exit()


# Two turns per draft. Only advance with the specific requested first change actually proposed.
pairs = [
    ("en", "rss", "RSS feed", "The same article appears twice. Insert deduplication after RSS feed.",
     "unique", "Before publishing the deduplicated feed, require human review on the deduplication step.", "hitl"),
    ("vi", "stt", "AI Speech recognition", "Thêm bước phân tích cảm xúc ngay sau Speech recognition giúp tôi.",
     "sentiment", "Để an toàn, yêu cầu người duyệt ngay tại bước phân tích cảm xúc vừa thêm.", "hitl"),
    ("en", "facebook", "Facebook", "Please add the extract text step after Facebook to clean hashtags.",
     "extract", "Now add sentiment analysis immediately after Extract text.", "sentiment"),
    ("vi", "x", "X", "Giúp tôi thêm bước loại trùng sau X nhé.",
     "unique", "Đọc các bài còn lại sau khi loại trùng và thêm node AI Sentiment vào sau bước đó.", "sentiment"),
    ("en", "apify", "Apify", "Add AI sentiment analysis just after Apify so I can review negative supplier mentions.",
     "sentiment", "Also attach an approval gate to that sentiment node before its results go out.", "hitl"),
    ("vi", "input", "Input", "Giúp tôi thêm bước loại trùng ngay sau Input.",
     "unique", "Tôi muốn đọc nhanh hơn, thêm bước tóm tắt tài liệu AI ngay sau loại trùng.", "documentSummary"),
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
            steps.insert(-1, {"unique": "Deduplicate", "sentiment": "AI Sentiment", "extract": "Extract text"}[middle])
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

supplier = SupplierModel()
for index in range(3):
    record("tracker", str(index+1), lambda: {"ok": bool(supplier.summarize(True, True))})
