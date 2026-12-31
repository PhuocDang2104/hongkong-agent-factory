"""Run inside the isolated public PA QA image with the synthetic catalog and model access."""
import json
import sys
import time
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from factory.entrypoints.recorder import app


CASES = [
    ("quotes", "vi", "Tạo agent theo dõi hạn báo giá. Tôi nhập tay mã NCC, báo giá, ngày hết hạn, trạng thái vào bảng, chạy thủ công và xuất CSV. Đã chốt, không gửi thư.", []),
    ("expenses", "en", "Create a manual expense register. I enter date, category, amount in VND and notes. I want a searchable table and CSV only.", []),
    ("invoice", "vi", "Tạo agent nhận ảnh PNG hóa đơn mẫu từ máy mỗi lần bấm Run. Tôi rà lại chữ rồi lấy số hóa đơn, tổng VND và ngày vào bảng, kèm nguồn.", ["imageInput","tableReport"]),
    ("tickets", "en", "Build a manual ticket board. Enter ticket ID, owner and status by hand. Use a board grouped by status.", []),
    ("receipts", "en", "Create an agent for sample receipts. On manual run I upload a JPEG or paste text, review it and extract merchant, amount and date into a table with evidence.", ["imageInput","textInput","tableReport"]),
    ("tenders", "en", "Create an agent using the Apify ATOMS training tender board. On demand keep rows labelled Due this week, then display their references, tasks and sources. No messages.", ["apify","filter"]),
    ("feedback", "vi", "Tạo agent chạy tay, lấy transcript mẫu từ AI Speech recognition, loại trùng, gắn nhãn cảm xúc từng dòng rồi xuất danh sách. Không gửi đi.", ["stt","unique","sentiment"]),
    ("returns", "en", "Build a manual agent to read my pasted CSV of returned stock, extract SKU, quantity and reason into a table. I will review the input first.", ["textInput","tableReport"]),
    ("rss", "en", "Build an agent to read the Studio sample RSS feed on demand. Remove duplicates, keep headlines containing Energy and show up to 3 matching items.", ["rss","unique","filter","limit"]),
    ("handover", "vi", "Tạo agent lập bảng bàn giao bằng cách nhập tay mã ca, người phụ trách, ngày và trạng thái. Tôi cần tìm kiếm và xuất CSV. Chỉ chạy thủ công.", []),
    ("review", "en", "Create an agent to extract invoice ID and amount from pasted text. I review the text first, then require a human approval before the final report. Trigger manually.", ["textInput","tableReport","hitl"]),
    ("summary", "vi", "Tạo agent dùng bản ghi âm mẫu Speech recognition, chuyển lời nói sang văn bản rồi tóm tắt hội thoại với AI. Tôi tự bấm chạy và xem kết quả, không gửi.", ["stt","conversationSummary"]),
]


FOLLOW_UP = {
    "invoice": "Chốt mỗi lần một ảnh mẫu, một dòng. Dùng OCR cục bộ, cho tôi soát lại, để trống ô thiếu, chỉ xuất bảng.",
    "rss": "Yes. Deduplicate full rows, search Energy across both topic and headline, then take up to three in feed order.",
    "quotes": "Tôi chỉ nhập dữ liệu bằng tay, chạy bảng và tự bấm xuất CSV. Không gửi, không tự sắp xếp.",
    "returns": "One row per returned item with those three fields. I paste and review the CSV at Run. No additional approval.",
    "review": "One row per invoice, as a table. I review the input and separately approve the extracted rows before release.",
}


# Observe provider usage in this process only. Never record payloads, credentials or outputs.
send = httpx.Client.send
usage = []


def measured(client, request, **kwargs):
    response = send(client, request, **kwargs)
    if request.url.host in {"api.scnet.ai", "openrouter.ai"} and response.is_success:
        data = response.json()
        info = data["usage"]
        usage.append({"model":data["model"], "input":info["input_tokens"], "output":info["output_tokens"],
                      "cached":info.get("input_tokens_details", {}).get("cached_tokens",0),
                      "total":info["total_tokens"]})
    return response


def trial(case, language, message, required):
    usage.clear()
    result = {"case":case,"calls":usage}
    start = time.monotonic()
    with TestClient(app, headers={"X-Recorder-Session":str(uuid4())}) as client:
        chat = client.post("/api/pa/learn/chat", json={"message":message, "locale":language,
            "view":{"page":"assistant","discovery":True,"role":"Infrastructure procurement",
                    "section":"Assistant home"}})
        proposal = chat.json().get("discovery") or {}
        if proposal.get("stage") == "clarify" and case in FOLLOW_UP:
            first = {"user":message, "assistant":chat.json()["reply"][:2400], "discovery":proposal}
            chat = client.post("/api/pa/learn/chat", json={
                "message":FOLLOW_UP[case],
                "locale":language, "history":[first],
                "view":{"page":"assistant","discovery":True,"role":"Infrastructure procurement",
                        "section":"Assistant home"}})
            proposal = chat.json().get("discovery") or {}
            result["followup"] = "chat"
        result.update(chat=chat.status_code, chat_calls=len(usage))
        result["stage"] = proposal.get("stage")
        if proposal.get("stage") == "ready":
            body = {"project":str(uuid4()),"language":language,"brief":proposal["brief"],"input_reports":True}
            build = client.post("/api/pa/learn/project", json=body)
            if build.json().get("clarify") and case in FOLLOW_UP and not result.get("followup"):
                body["brief"] += "\n" + FOLLOW_UP[case]
                build = client.post("/api/pa/learn/project", json=body)
                result["followup"] = "project"
            result["ms"] = round((time.monotonic()-start)*1000)
            answer = build.json()
            factory = answer.get("factory") or {}
            if not factory:
                result["clarify"] = bool(answer.get("clarify"))
            skills = [n["data"]["skill"] for n in factory.get("graph",{}).get("nodes",[])]
            name = answer.get("spec",{}).get("title","")
            expected = set(required or ["operation"]) | {"output"}
            result.update(status=build.status_code, phase=factory.get("phase"), skills=skills,
                          title=name, missing=sorted(expected-set(skills)))
            if factory.get("phase") == "TESTED":
                count = len(usage)
                repeat = client.post("/api/pa/learn/project", json=body)
                result["repeat"] = repeat.json() == answer and count == len(usage)
    result.setdefault("ms",round((time.monotonic()-start)*1000))
    return result


if __name__ == "__main__":
    httpx.Client.send = measured
    for case in CASES:
        if sys.argv[1:] and case[0] not in sys.argv[1:]:
            continue
        try:
            record = trial(*case)
        except Exception as exc:
            record = {"case":case[0], "error":type(exc).__name__, "calls":usage}
        print(json.dumps(record, ensure_ascii=False), flush=True)
