"""Read-only Factory checks for the scope choices in a Pip interview."""
import re

from .factory_context import protect
from .studio_dag import compile_plan
from .teaching import training_message


PATHS = {"register": ("operation", "output"),
         "text": ("textInput", "tableReport", "output"),
         "image": ("imageInput", "tableReport", "output")}


def checked_modes(available):
    # Use the actual compiler, including source, dependency and output rules.
    supported = []
    for name, path in PATHS.items():
        steps = [dict(id=key, skill=key, label="", parents=[path[i - 1]] if i else [], parameter="", rules=[])
                 for i, key in enumerate(path)]
        try:
            compile_plan(steps, {"available_skills": available, "library": {}})
        except ValueError:
            continue
        supported.append(name)
    return supported


def policy(capabilities, extensions, browser):
    return {"modes": capabilities["modes"],
            "external_write": False, "live_monitoring": False, "scheduling": False,
            "browser": browser,
            "recorder": "Teach using a screen recording with synthetic data. With the extension: "
                        "replay supported form controls on the same site and route by explicit user action. "
                        "No background monitoring or cross-site replay.",
            "generated_column": bool(extensions),
            "limits": "Register = type each field, separate CSV export. text/image = review input, "
                      "extract literal values and display rows. No access to the original app or workbook."}


# A business parameter can be accepted without designing a workflow. Tool or access claims
# must use one of the verified scope paths instead, even if a model mislabeled them.
ACTION = re.compile(
    r"\b(?:import|export|paste|upload|monitor|sync|"
    r"write|save|send|generate|create|automatically|automatic|extract|automation|trigger|schedule|"
    r"tạo|tự động|tự ghi|ghi vào|gửi|theo dõi|dán|tải lên|trích xuất|đồng bộ|kết nối|cập nhật|phát hành)\b", re.I)
PRIVATE = re.compile(r"https?://|\btoken\s*[:=]|\[masked\]", re.I)


def browser_handoff(interaction, browser, t):
    # Availability is only a hint. The extension re-checks origin, route, controls and
    # a real toolbar confirmation on the destination tab. No model action can queue a run.
    if interaction == "form":
        if browser == "busy":
            return None, t("Tiện ích đang có một phiên khác. Hãy quay lại tab đang dùng tiện ích để hoàn tất.",
                           "The extension is busy. Finish the active session in its original tab.")
        if browser == "recorded":
            return "review", t("Bạn có thể dùng agent trình duyệt đã lưu nếu biểu mẫu khớp. "
                               "Kiểm tra các ô rồi xác nhận trên tab đích trước khi chạy.",
                               "You can use a saved browser agent if the form matches. "
                               "Review the fields and confirm in the destination tab.")
        if browser == "connected":
            return "record", t("Bạn có thể làm mẫu trên một biểu mẫu web. Tiện ích sẽ ghi các bước "
                               "để bạn phát lại trên cùng trang ở tab khác sau khi xác nhận.",
                               "Demonstrate one web form. The extension can replay the recorded steps "
                               "on the same page in another tab after you confirm.")
        return "setup", t("Bạn có thể dạy agent điền biểu mẫu web bằng tiện ích Skill Recorder. "
                          "Mở tiện ích để kiểm tra kết nối và ghi các ô được hỗ trợ.",
                          "Teach a web form with the Skill Recorder extension. "
                          "Check the connection and record the supported fields.")
    if interaction == "observe":
        return "screen", t("Bạn có thể chia sẻ màn hình hoặc tải video mẫu lên Skill Recorder để mình xem các bước.",
                           "Share your screen or upload a sample video to Skill Recorder to show me the steps.")
    if interaction == "cross_page":
        return "screen", t("Bạn có thể ghi mẫu bằng Skill Recorder để mình học các bước. "
                           "Tiện ích chỉ phát lại thao tác đã duyệt trên một trang tương thích. "
                           "Studio chưa thể tự theo dõi một ứng dụng rồi ghi sang ứng dụng khác.",
                           "You can teach me the steps with Skill Recorder. The extension can replay "
                           "approved actions on one compatible page. Studio can’t monitor one app "
                           "and automatically write to another.")
    if interaction == "restricted":
        return None, t("Thao tác này cần bạn tự thực hiện. Không ghi hoặc chia sẻ thông tin nhạy cảm.",
                       "You’ll need to handle this step yourself. Don’t record or share sensitive information.")
    return None, ""


def check_feasibility(report, discovery, question, facts, data, catalog, vi, check_alternative):
    """Resolve unsupported goals before authorization. Suggestions carry no build ticket."""
    request = report.feasibility
    modes = data["capabilities"]["feasibility"]["modes"]
    reason = request.constraint
    interaction = request.interaction
    if interaction != "none":
        reason = "unavailable"
    elif reason == "live_access":
        interaction = "cross_page"
    if reason == "report_input" and "text" in modes:
        reason = "none"
    if reason == "none" and discovery["stage"] == "clarify":
        # A question like "grant access or write automatically?" must also be replaced.
        if any(ACTION.search(s) for s in discovery["choices"]):
            reason = "choose_input" if request.columns else "unavailable"
    if reason == "none":
        return discovery, question, {}

    def t(vn, en):
        return vn if vi else en

    browser = data["capabilities"]["feasibility"]["browser"]
    handoff, explanation = browser_handoff(interaction, browser, t)
    if interaction != "none":
        facts["recorder"] = handoff or "blocked"
    columns = []
    for field in request.columns:
        name = training_message(field.strip(), catalog)
        if (not re.fullmatch(r"[\w .()/&%-]{1,38}", name) or name.casefold() in {s.casefold() for s in columns}):
            continue
        columns.append(name)
    fields = ", ".join(columns)
    messages = {
        "live_access": explanation,
        "report_input": t("Phiên này chưa hỗ trợ trích dữ liệu từ văn bản hoặc ảnh thành bảng khi chạy.",
                          "This session can’t extract a table from text or images at run time."),
        "unavailable": t("Studio chưa hỗ trợ đầy đủ thao tác này.", "Studio can’t perform that operation yet."),
        "choose_input": t("Bạn muốn nhập dữ liệu bằng cách nào?", "How would you like to enter the data?"),
    }
    message = explanation or messages[reason]
    limitation = message
    offers = []
    facts["decisions"]["input"] = {"status": "missing", "detail": limitation}
    if "input" not in facts["blockers"]:
        facts["blockers"].insert(0, "input")
    if interaction in {"restricted", "observe", "form"}:
        return {"stage": "clarify", "brief": "", "choices": []}, message, {}
    if columns:
        message += t(f" Mình có thể giúp bạn chuẩn bị bảng gồm {fields}. Bạn tự cập nhật ở ứng dụng gốc.",
                     f" I can help prepare a table with {fields}. You update the original app yourself.")
        if "text" in modes:
            offers.append(("text", t("Dán văn bản mẫu, kiểm tra rồi trích các cột vào bảng đề xuất.",
                     "Paste sample text, review it and extract the fields into a suggested table."), t(
                f"Tạo agent chạy thủ công. Tôi dán văn bản mẫu và kiểm tra trước khi trích nguyên văn các cột {fields}. "
                "Thiếu thông tin thì để trống. Hiện bảng kèm tóm tắt và dẫn chứng trong Studio. "
                "Tôi tự cập nhật ứng dụng gốc.",
                f"Create a manual agent. I paste and review sample text. Extract verbatim fields {fields}. "
                "Leave missing cells empty. Display the table, summary and evidence in Studio. "
                "I update the source app manually.")))
        if "register" in modes:
            offers.append(("register", t("Tạo sổ nhập tay từng trường trong Studio, có nút xuất CSV.",
                     "Create a Studio register with manual fields and a CSV export button."), t(
                f"Tạo sổ trong Studio, tôi tự nhập từng trường {fields} dưới dạng văn bản tự do. Chạy thủ công để đếm dòng. "
                "Có nút xuất CSV riêng. Tôi tự cập nhật ứng dụng gốc.",
                f"Create a Studio register. I enter each field myself as free text: {fields}. Run manually to count rows. "
                "Separate CSV export button. I update the source app manually.")))
    elif request.alternative:
        brief = training_message(request.alternative.strip(), catalog)
        if brief and not PRIVATE.search(brief) and protect(brief) == brief:
            offers.append((None, t("Dùng phương án này để kiểm thử.", "Test this alternative."), brief))

    # Inspect each concrete offer with the actual planner and critic. The caller keeps
    # the approved candidates server-side only. Suppress proposals we couldn't verify.
    verified = {}
    for mode, label, brief in offers:
        candidate = check_alternative(brief, catalog) if check_alternative else None
        if not candidate:
            continue
        if mode:
            if sorted(s["skill"] for s in candidate.get("steps", [])) != sorted(PATHS[mode]):
                continue
            if mode == "register" and not candidate["spec"]["csv"]:
                continue
        else:
            message += "\n\n" + brief
            if "contract" in candidate:
                message += t(" Cần tạo và thử kỹ năng mới trước khi bạn duyệt.",
                             " A new skill needs testing and your approval.")
        verified[label] = (brief, candidate)
    if not verified:
        message = limitation + t(" Bạn muốn thay đổi yêu cầu nào?", " What would you like to change?")
    else:
        verified[t("Giữ yêu cầu ban đầu, tạm dừng tạo agent.", "Keep my original request and pause.")] = ("", None)
    return {"stage": "clarify", "brief": "", "choices": list(verified)}, message, verified
