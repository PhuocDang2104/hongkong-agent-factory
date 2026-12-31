"""Exercise isolated public Pip on the cloud VM. Emit only aggregate metadata and synthetic case graphs."""
import json
import sys
from time import monotonic
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from factory.entrypoints.recorder import app

PROMPTS = {
    "pulse": ("en", "Create Supplier Pulse. On manual run fetch synthetic supplier posts through three separate "
              "Apify feeds for X, Facebook and LinkedIn. Merge and remove duplicate posts. On the same set run "
              "AI Summary per post, AI Sentiment and source verification in parallel, then rank suppliers "
              "by smoothed sentiment with source links. Display the resulting ranking table directly. No delivery."),
    "calls": ("en", "Build Call Review on demand. Read my assigned training recordings, transcribe via AI "
              "Speech recognition, remove duplicates and in parallel check evidence, summarize with AI, classify "
              "sentiment and score acknowledgement, ownership, deadline and confirmation at 25 points each. "
              "Rank calls with practice suggestions and show the table directly. No additional approval or messages."),
    "recipe": ("vi", "Tạo agent chạy thủ công dùng RSS mẫu của Studio. Tạo một skill tái sử dụng tên Clean Feed "
               "để bỏ dấu #, chuyển chữ in hoa, loại dòng trùng và sắp xếp cả dòng theo alphabet. "
               "Tôi phải phê duyệt các dòng rồi mới hiện danh sách. Từ chối thì dừng để tôi sửa. Không gửi đi."),
    "natural": ("vi", "Tôi đang suy nghĩ thôi, không tạo agent. Nếu phản hồi tích cực mà nhân viên chưa hẹn "
                "giờ gọi lại thì hai kết quả ấy có mâu thuẫn không?"),
    "ambiguous": ("vi", "Tạo cho tôi một agent xử lý những việc bị chậm."),
    "strict_format": ("en", "I need an agent to review uploaded sample invoices and show invoice IDs in a table. "
                      "The file picker must reject all JPEGs and accept PNG only. This is a hard constraint. "
                      "Ask before relaxing it."),
    "parallel": ("en", "Build a manual workflow: read the sample RSS via Parse and sample Facebook via Extract "
                 "in separate branches. Combine both streams and deduplicate. Split the same result to AI "
                 "Sentiment and AI document summary. Pool these two lists, pause for my human approval, then "
                 "display the lines. If I decline, stop. No ranking, publishing or emails."),
}
usage = []
send = httpx.Client.send


def measured(client, request, **kwargs):
    response = send(client, request, **kwargs)
    if request.url.host in {"api.scnet.ai", "openrouter.ai"} and response.is_success:
        info = response.json()["usage"]
        usage.append([info["input_tokens"], info["output_tokens"]])
    return response


def trial(key):
    language, message = PROMPTS[key]
    usage.clear()
    start = monotonic()
    with TestClient(app, headers={"X-Recorder-Session": str(uuid4())}) as client:
        chat = client.post("/api/pa/learn/chat", json={"message": message, "locale": language, "input_reports": True,
                           "view": {"page": "assistant", "section": "New agent", "discovery": True}})
        data = chat.json()
        discovery = data.get("discovery") or {}
        stage = discovery.get("stage", "answer")
        result = dict(case=key, chat=chat.status_code, stage=stage, usage=usage)
        if stage == "ready" and key not in ("natural", "ambiguous", "strict_format"):
            brief = {"brief": discovery["brief"], "language": language, "input_reports": True}
            preview = client.post("/api/pa/learn/project/preview", json=brief | {
                "assessment": data["assessment"]["id"]})
            proposal = preview.json()
            if not proposal.get("ticket"):
                return result | {"status": preview.status_code, "issue": proposal.get("clarify", "preview failed")}
            if proposal.get("review", {}).get("generated"):
                return result | {"issue": "Unexpected generated transformation for a Studio brief"}
            response = client.post("/api/pa/learn/project", json=brief | {
                "project": str(uuid4()), "ticket": proposal["ticket"]})
            answer = response.json()
            if answer.get("factory", {}).get("id") != proposal["ticket"]:
                return result | {"status": response.status_code, "issue": "Checkpoint mismatch"}
            factory = answer.get("factory") or {}
            result.update(status=response.status_code, phase=factory.get("phase"), review=answer.get("review"),
                          graph=factory.get("graph"), issue=answer.get("clarify"),
                          created=len(answer.get("created_skills", [])))
        else:
            result.update(reply=data.get("reply", "")[:400])
    return result | {"seconds": round(monotonic() - start, 2)}


def edit_trial():
    usage.clear()
    with TestClient(app, headers={"X-Recorder-Session": str(uuid4())}) as client:
        body = dict(goal="Review RSS headlines", title="News Desk", lang="en", fields=["Title"],
                    proactive=True, canvas=dict(purpose="Daily news", source="RSS", output="Rows",
                                                ids=["rss", "output"], steps=["RSS", "Report"], links=[[1, 2]]))
        ask = "Explain the inputs to this agent. Just explain."
        url = "/api/pa/learn/project/chat"
        first = client.post(url, json=body | {"prompt": ask}).json()
        question = "Create a reusable custom skill called Clean Feed after RSS to uppercase and sort each list A-Z."
        second = client.post(url, json=body | {"prompt": question, "history": [
            {"role": "You", "text": ask}, {"role": "Query", "text": first.get("reply", "")[:48000]}]}).json()
        return {"case": "edit", "explanation": "rss" in first.get("reply", "").lower() and not first.get("edits"),
                "edits": second.get("edits"), "usage": usage}


def accepted(result):
    key = result["case"]
    if key == "edit":
        edits = result.get("edits") or []
        return (result["explanation"] and len(edits) == 1 and edits[0].get("after") == "rss"
                and [s["op"] for s in edits[0].get("recipe", {}).get("steps", [])] == ["upper", "sort"])
    if result["chat"] != 200:
        return False
    if key in {"natural", "ambiguous", "strict_format"}:
        return bool(result.get("reply")) and result["stage"] == ("answer" if key == "natural" else "clarify")
    if result.get("phase") != "TESTED" or result.get("status") != 200:
        return False
    graph = result["graph"]
    data = [n["data"] for n in graph["nodes"]]
    skills = [d["skill"] for d in data]
    values = {d.get("text") for d in data}
    if key == "pulse":
        return skills.count("apify") == 3 and {"x", "facebook", "linkedin", "@verify-posts", "@pulse"} <= values
    if key == "calls":
        return {"@verify-calls", "@library", "@call-rank", "@recordings", "@rubric"} <= values
    if key == "recipe":
        return (result["created"] == 1 and "hitl" in skills and
                [s["op"] for d in data for s in d.get("recipe", {}).get("steps", [])]
                == ["clean", "upper", "unique", "sort"])
    parents = {e["source"] for e in graph["edges"] if e["target"] in {"sentiment", "documentSummary"}}
    return ({"rss", "facebook", "extract", "parse", "hitl", "sentiment", "documentSummary"} <= set(skills)
            and skills.count("merge") >= 2 and parents == {"unique"})


if __name__ == "__main__":
    httpx.Client.send = measured
    failed = []
    for key in sys.argv[1:] or [*PROMPTS, "edit"]:
        result = edit_trial() if key == "edit" else trial(key)
        result["passed"] = accepted(result)
        if not result["passed"]:
            failed.append(key)
        print(json.dumps(result, ensure_ascii=False), flush=True)
    if failed:
        sys.exit("Failed cases: " + ", ".join(failed))
