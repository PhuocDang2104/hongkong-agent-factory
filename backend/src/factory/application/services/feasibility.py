"""Read-only Factory checks for the scope choices in a Pip interview."""
import re

from .automation import INTERACTIVE
from .factory_context import protect
from .studio_dag import compile_plan
from .teaching import Busy, Unavailable, training_message


PATHS = {"register": ("operation", "output"),
         "text": ("textInput", "tableReport", "output"),
         "image": ("imageInput", "tableReport", "output"),
         "document": ("documentInput", "tableReport", "output")}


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


def policy(capabilities, extensions, browser, protocol=0, shared=0):
    return {"modes": capabilities["modes"],
            "external_write": False, "live_monitoring": False, "scheduling": False,
            "browser": browser, "protocol": protocol, "published_skills": shared,
            "browser_guards": "Stop on missing or ambiguous key. Require trusted extension consent. "
                              "Version 2.1 can remember consent for one saved agent and its selected tabs "
                              "for this session. Each run is user-started. Per-edit review remains optional.",
            "recorder": "Extension 2.x: reusable supervised tasks with a connector or a published recording, "
                        "DOM navigation and approval. No recording required for a supported web form. "
                        "Older versions support one-off, approved edits from a literal request or "
                        "visible text in another user-selected tab without a recording. Synthetic data "
                        "only. No unattended monitoring, native files, canvas-only apps or submission.",
            "generated_column": bool(extensions),
            "limits": "Register = type each field, separate CSV export. Manual Run summarizes or flags/filters "
                      "up to 500 rows by numeric threshold, keeping incomplete rows separate. No sending. "
                      "text/image/document = review input, "
                      "extract literal values and display rows. No access to the original app or workbook."}


# A business parameter can be accepted without designing a workflow. Tool or access claims
# must use one of the verified scope paths instead, even if a model mislabeled them.
ACTION = re.compile(
    r"\b(?:import|export|paste|upload|monitor|sync|"
    r"write|save|send|generate|create|automatically|automatic|extract|automation|trigger|schedule|"
    r"tạo|tự động|tự ghi|ghi vào|gửi|theo dõi|dán|tải lên|trích xuất|đồng bộ|kết nối|cập nhật|phát hành)\b", re.I)
PRIVATE = re.compile(r"https?://|\btoken\s*[:=]|\[(?:masked|email|secret|[A-Z]+_[A-Z]{12})\]", re.I)


def browser_handoff(interaction, browser, t):
    # Availability is only a hint. The extension re-checks origin, route, controls and
    # a real toolbar confirmation on the destination tab. No model action can queue a run.
    if interaction in {"form", "cross_page", "read_tab"}:
        if browser == "busy":
            return None, t("Tiện ích đang có một phiên khác. Hãy quay lại tab đang dùng tiện ích để hoàn tất.",
                           "The extension is busy. Finish the active session in its original tab.")
        if interaction == "read_tab":
            return "setup", t("Cập nhật tiện ích để đọc văn bản mẫu từ tab bạn chọn.",
                              "Update the extension to read sample text in a tab you select.")
        if interaction == "cross_page":
            handoff = "setup" if browser == "unknown" else "direct"
            return handoff, t(
                "Bạn có thể dùng tiện ích ATOMS để đọc và điền ô trên hai tab mẫu mà không cần ghi mẫu. "
                "Từ bản 2.1, có thể cấp quyền một lần trong phiên cho agent đã lưu trên cùng các tab. "
                "Chỉ chạy từng lượt, không theo dõi nền hay điều khiển ứng dụng máy tính. "
                "Nếu bảng chỉ hiển thị bằng hình ảnh, agent sẽ dừng.",
                "Allow the ATOMS Skill Recorder extension to read visible text and fill editable fields on two sample tabs "
                "without a recording. From version 2.1, grant session access once per saved agent and tab set. "
                "Start each run yourself. Background monitoring, "
                "desktop apps and canvas-only grids are unsupported.")
        if browser == "recorded":
            return "review", t("Bạn có thể dùng agent trình duyệt đã lưu nếu biểu mẫu khớp. "
                               "Kiểm tra các ô rồi xác nhận trên tab đích trước khi chạy.",
                               "You can use a saved browser agent if the form matches. "
                               "Review the fields and confirm in the destination tab.")
        if browser == "connected":
            return "direct", t("Agent có thể tìm ô trên biểu mẫu và điền sau khi bạn duyệt. "
                               "Nếu muốn phát lại cả chuỗi thao tác, bạn có thể ghi mẫu.",
                               "The agent can find and fill form fields after you review the changes. "
                               "You can also record a sequence to replay later.")
        return "setup", t("Kết nối tiện ích Skill Recorder để điền các ô trên web sau khi duyệt "
                          "hoặc ghi một chuỗi thao tác để dùng lại.",
                          "Connect Skill Recorder to fill web fields after review or record a sequence to reuse.")
    if interaction == "observe":
        return "screen", t("Bạn có thể chia sẻ màn hình hoặc tải video mẫu lên Skill Recorder để mình xem các bước.",
                           "Share your screen or upload a sample video to Skill Recorder to show me the steps.")
    if interaction == "restricted":
        return None, t("Thao tác này cần bạn tự thực hiện. Không ghi hoặc chia sẻ thông tin nhạy cảm.",
                       "You’ll need to handle this step yourself. Don’t record or share sensitive information.")
    return None, ""


def check_feasibility(report, discovery, question, facts, data, catalog, vi, check_alternative):
    """Resolve unsupported goals before authorization. Suggestions carry no build ticket."""
    def optional_check(*args):
        # A failed alternative must not erase the original explanation or a verified choice.
        try:
            return check_alternative(*args) if check_alternative else None
        except (Busy, Unavailable):
            return None

    request = report.feasibility
    modes = data["capabilities"]["feasibility"]["modes"]
    reason = request.constraint
    interaction = request.interaction
    device = data["capabilities"]["feasibility"]
    can_run = interaction == "connector" or (device["protocol"] == 2 and device["browser"] in {"connected", "recorded"})
    if reason == "none" and interaction in INTERACTIVE and can_run:
        # The browser is an execution option. Factory still needs a checked plan and complete brief.
        return discovery, question, {}
    if interaction != "none" and reason not in ("live_access", "continuous"):
        reason = "unavailable"
    elif reason == "live_access" and interaction == "none":
        interaction = "cross_page"
    if reason == "report_input" and "text" in modes:
        reason = "none"
    if (reason == "choose_input" and not request.columns and not request.alternative
            and discovery["stage"] == "clarify"):
        # An open question about the source has no concrete ingestion option to check.
        reason = "none"
    if reason == "none" and discovery["stage"] == "clarify":
        # A proposed input method needs verification even if phrased without an action verb.
        action = any(ACTION.search(s) for s in discovery["choices"])
        input_offer = (facts["decisions"]["input"]["status"] == "missing"
                       and (request.alternative or discovery["choices"]))
        conflict = any(d["status"] == "conflict" for d in facts["decisions"].values())
        if request.columns and not conflict and (input_offer or action):
            reason = "choose_input"
        elif action:
            # Withhold the choices. The independent wording check still reviews the question.
            discovery["choices"] = []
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
        "report_input": t("Phiên này chưa hỗ trợ trích bảng từ văn bản, ảnh hoặc tài liệu khi chạy.",
                          "This session can’t extract a table from text, images or documents at run time."),
        "unavailable": t("Studio chưa hỗ trợ đầy đủ thao tác này.", "Studio can’t perform that operation yet."),
        "choose_input": t("Bạn muốn nhập dữ liệu bằng cách nào?", "How would you like to enter the data?"),
    }
    if reason == "continuous":
        message = t("Mình chưa thể theo dõi nền hoặc hẹn lịch cho tác vụ này.",
                    "Background monitoring and scheduled runs are unavailable for this task.")
        if interaction == "restricted":
            message += " " + explanation
    elif reason == "live_access" and interaction != "none":
        message = t("Mình chưa có quyền thực hiện thao tác đó trên hệ thống thật. ",
                    "I don’t have access for that operation on the live system. ") + explanation
    else:
        message = explanation or messages.get(reason, messages["unavailable"])
    limitation = message
    offers = []
    facts["decisions"]["input"] = {"status": "missing", "detail": limitation}
    if "input" not in facts["blockers"]:
        facts["blockers"].insert(0, "input")
    if interaction in {"restricted", "observe"} or (interaction == "form" and reason != "continuous"):
        return {"stage": "clarify", "brief": "", "choices": []}, message, {}
    if (reason == "continuous" and can_run and interaction in INTERACTIVE and request.alternative
            and check_alternative):
        alternative = training_message(request.alternative.strip(), catalog)
        if alternative and not PRIVATE.search(alternative) and protect(alternative) == alternative:
            checked = optional_check(alternative, catalog, interaction)
            if checked and "binding" in checked:
                label = t("Chạy từng lượt khi tôi yêu cầu, dùng quyền tôi cấp trong tiện ích.",
                          "Run on request with the access I grant in the extension.")
                pause = t("Giữ yêu cầu ban đầu, tạm dừng tạo agent.", "Keep my original request and pause.")
                choices = [label, pause]
                facts.pop("recorder", None)
                return ({"stage": "clarify", "brief": "", "choices": choices}, message + "\n\n" + alternative,
                        {label: (alternative, checked), pause: ("", None)})
    if columns:
        message += t(f" Mình có thể giúp bạn chuẩn bị bảng gồm {fields}. Bạn tự cập nhật ở ứng dụng gốc.",
                     f" I can help prepare a table with {fields}. You update the original app yourself.")
        if "text" in modes:
            offers.append(("text", t("Dán văn bản mẫu, kiểm tra rồi chạy thủ công. Thiếu thông tin thì để trống.",
                     "Paste sample text, review it and run manually. Leave missing cells empty."), t(
                f"Tạo agent chạy thủ công. Tôi dán văn bản mẫu và kiểm tra trước khi trích nguyên văn các cột {fields}. "
                "Thiếu thông tin thì để trống. Hiện bảng kèm tóm tắt và dẫn chứng trong Studio. "
                "Tôi tự cập nhật ứng dụng gốc.",
                f"Create a manual agent. I paste and review sample text. Extract verbatim fields {fields}. "
                "Leave missing cells empty. Display the table, summary and evidence in Studio. "
                "I update the source app manually.")))
        if "register" in modes:
            offers.append(("register", t("Tạo sổ nhập tay từng trường. Chạy thủ công để đếm dòng. Có nút xuất CSV riêng.",
                     "Create a manual register. Run manually to count rows. Separate CSV export button."), t(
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
        candidate = optional_check(brief, catalog)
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
        message = limitation if interaction != "none" else limitation + t(
            " Bạn muốn thay đổi yêu cầu nào?", " What would you like to change?")
    else:
        verified[t("Giữ yêu cầu ban đầu, tạm dừng tạo agent.", "Keep my original request and pause.")] = ("", None)
    return {"stage": "clarify", "brief": "", "choices": list(verified)}, message, verified
