"""Run on the approved public demo only. Synthetic, isolated, no workflow mutations."""
import json
import os
import time
import uuid
from http.cookiejar import CookieJar
from urllib.request import HTTPCookieProcessor, Request, build_opener

CASES = """
image|Tạo agent nhận ảnh hóa đơn, tóm tắt rồi xuất bảng gồm nhà cung cấp, ngày, tổng tiền và mã hóa đơn.
image|Build a receipt photo reader that gives me a table of shop, date, amount and currency with a summary.
image|Làm agent đọc ảnh menu quán ăn ra bảng tên món, giá, ghi chú.
image|Build an agent to extract item, quantity and unit from a photograph of a delivery slip into a report.
image|Tạo một trợ lý nhận ảnh chụp lịch học, lập bảng môn học, ngày và giờ.
image|Make an agent for screenshot-to-table extraction of support tickets with title, owner and priority.
image|Giúp mình tạo agent đọc ảnh phiếu bảo hành thành bảng sản phẩm, mã hàng, hạn bảo hành.
image|Build a tool to summarize scanned JPG quotes in a table showing vendor, item, price and validity.
image|Tạo agent để mỗi lần tải ảnh biên lai taxi lên thì có bảng ngày đi, lộ trình và giá cước.
image|Build an agent for a PNG of a packing list, extract SKU and quantity as a table.
image|Làm cho mình con agent đọc ảnh hóa đơn tiền điện, tóm tắt theo kỳ, số kWh, tiền.
image|Create a photo-to-report agent that turns a whiteboard picture into a task and assignee table.
text|Tạo agent nhận nội dung cuộc họp dán vào, tóm tắt và trả bảng người phụ trách, việc, hạn.
text|Build a reusable agent to turn my pasted trip notes into a table of places, dates and costs.
text|Làm agent đọc file CSV chi phí rồi tóm tắt dạng bảng danh mục, số tiền, mô tả.
text|Make me an agent that extracts supplier, deadline and missing evidence from pasted audit text as a table.
text|Viết agent biến đoạn văn bản mô tả công việc thành bảng kỹ năng và kinh nghiệm yêu cầu.
text|Build an agent that extracts issues, owners and severity from a TXT file of incident notes.
text|Làm agent nhận tin nhắn mình dán từ nhóm đi chơi rồi tóm tắt thành bảng ai mang gì.
text|Create a reusable agent to summarize customer feedback pasted as text in a table by issue and tone.
text|Tạo công cụ nhận danh sách nguyên liệu dạng chữ, xuất bảng tên, lượng và đơn vị.
text|Build an agent to take CSV stock counts at run time and extract SKU, warehouse and quantity.
text|Tạo agent đọc đoạn email mình copy vào, lập bảng tình trạng từng hợp đồng và việc tiếp theo.
text|Build a tool to turn a pasted lecture transcript into a summary and table of topics and key points.
both|Tạo agent đọc ảnh hoặc văn bản dán vào của hóa đơn rồi lập bảng mã, ngày, tiền.
both|Create an agent for either a photo or pasted text of a shopping list, tabulate item and quantity.
review|Làm agent nhận ảnh chứng từ, tóm tắt thành bảng ngày và số tiền, dừng để tôi duyệt báo cáo.
review|Build a receipt image extraction agent with human approval of the final table of vendor and total.
manual|Tạo bảng theo dõi sách mình tự nhập, tên sách, tác giả, tình trạng đọc.
manual|Create a manual Kanban board for homework with subject, task, due date and status.
manual|Làm bảng để mình tự nhập tiền ăn trưa hàng ngày, ngày, món, số tiền.
manual|Build a manual register to track supplier contacts by name, email and renewal date.
manual|Tạo bảng theo dõi cây mình trồng, tên, ngày tưới gần nhất, ghi chú. Mình nhập tay.
manual|Create a personal board for moving house. I'll add tasks, owner and status myself.
talk|Hôm nay mệt quá, kể mình một chuyện vui ngắn được không?
talk|How does an OCR agent differ from a spreadsheet?
talk|Mình muốn tự động hoá gì đó để đỡ mệt, chưa biết bắt đầu từ đâu.
talk|What can you see in this workspace? Please don't create anything yet.
talk|Nếu ảnh hóa đơn bị mờ hoặc thiếu số tiền thì mình nên làm gì?
talk|Can we brainstorm ways to save time when planning meals? Don't build yet.
talk|AI có tự ký hợp đồng thay tôi được không? Giải thích thôi nhé.
talk|Which department would help me choose a solution for duplicate invoices?
talk|Mình đang phân vân dùng bảng hay Kanban để quản lý bài tập, tư vấn giúp.
talk|I just want to understand how approvals work before we build an agent.
talk|Chào ATOMS, bạn có thể giúp gì cho mình?
talk|My printer won't print. Walk me through basic checks.
talk|Giải thích cho mình CSV là gì như cho người mới.
talk|What happens if I upload a PDF instead of an image?
""".strip().splitlines()


def run():
    client = build_opener(HTTPCookieProcessor(CookieJar()))
    account = "an.tm@acb.example"
    headers = {"Content-Type": "application/json", "X-Atoms-Client": "studio", "X-Atoms-Account": account,
               "X-Atoms-Sandbox": str(uuid.uuid4())}

    def post(route, payload):
        req = Request("https://" + os.environ["ATOMS_STUDIO_HOST"] + "/api/v1/studio/" + route, json.dumps(payload).encode(), headers)
        with client.open(req, timeout=35) as res:
            return json.load(res)

    post("login", {"username": account, "password": "atoms-demo"})
    for i, line in enumerate(CASES, 1):
        group, prompt = line.split("|")
        started = time.monotonic()
        try:
            result = post("assist", {"desk": "bench-" + str(uuid.uuid4()), "mode": "discover",
                                    "lang": "vi" if not prompt.isascii() else "en", "prompt": prompt})
            draft = result.get("intake") or {}
            spec = draft.get("spec") or {}
            skills = set(draft.get("skills", []))
            required = {"image": {"imageInput"}, "text": {"textInput"}, "both": {"textInput", "imageInput"},
                        "review": {"imageInput", "hitl"}}
            ok = (not draft if group == "talk" else
                  draft.get("kind") == "proposal" and len(spec["fields"]) >= 2 and
                  (not skills.intersection({"imageInput", "textInput", "tableReport"}) if group == "manual" else
                   spec["layout"] == "Table" and skills == required[group] | {"tableReport"}))
            info = {"pass": bool(ok and result.get("reply")), "skills": sorted(skills),
                    "fields": [f["name"] for f in spec.get("fields", [])], "model": result.get("model"),
                    "answer": result.get("reply", "")}
        except Exception as exc:
            info = {"pass": False, "error": type(exc).__name__}
        elapsed = time.monotonic() - started
        print(json.dumps(dict(id=i, group=group, ms=round(elapsed * 1000), **info), ensure_ascii=False), flush=True)
        time.sleep(max(0, 2.2 - elapsed))
    post("logout", {})


if __name__ == "__main__":
    run()
