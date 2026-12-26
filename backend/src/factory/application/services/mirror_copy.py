"""What Mirror says to the person. Every phrase describes coded evidence, never observed content."""

import re

# Vietnamese first, English second.
PLACES = {
    "mail": ("email", "email"), "sheet": ("bảng tính", "the spreadsheet"), "drive": ("Drive", "Drive"),
    "doc": ("tài liệu", "the document"), "issue": ("trang ticket", "the ticket page"), "crm": ("CRM", "the CRM"),
    "invoice": ("trang hóa đơn", "the invoice page"), "calendar": ("lịch", "the calendar"), "chat": ("chat", "chat"),
    "assistant": ("trợ lý AI", "the AI assistant"), "design": ("công cụ thiết kế", "the design tool"),
    "web": ("trang web", "the web page"), "excel": ("Excel", "Excel"), "word": ("Word", "Word"),
    "powerpoint": ("PowerPoint", "PowerPoint"), "outlook": ("Outlook", "Outlook"), "mailapp": ("Mail", "Mail"),
    "zalo": ("Zalo", "Zalo"), "teams": ("Teams", "Teams"), "slack": ("Slack", "Slack"),
    "telegram": ("Telegram", "Telegram"), "notion": ("Notion", "Notion"), "code": ("VS Code", "VS Code"),
    "files": ("thư mục", "the file manager"), "pdf": ("trình đọc PDF", "the PDF reader"),
    "notes": ("ghi chú", "notes"), "browser": ("trình duyệt", "the browser"), "other": ("ứng dụng khác", "another app"),
    "idle": ("lúc nghỉ", "idle time"),
}
FIELD_NAMES = {
    "amount": ("số tiền", "amount"), "due": ("hạn xử lý", "due date"), "date": ("ngày", "date"),
    "vendor": ("nhà cung cấp", "supplier"), "code": ("mã hồ sơ", "reference"), "status": ("trạng thái", "status"),
    "owner": ("người phụ trách", "owner"), "recipient": ("người nhận", "recipient"), "subject": ("chủ đề", "subject"),
    "attachment": ("tệp đính kèm", "attachment"), "note": ("ghi chú", "note"), "prompt": ("câu lệnh", "prompt"),
    "body": ("phần nội dung", "body text"), "cell": ("ô bảng tính", "cell"), "search": ("ô tìm kiếm", "search box"),
    "filter": ("bộ lọc", "filter"),
}
# One manual step as the person would explain it to a new colleague.
STEPS = {
    "visit": ("mở trang", "open the page"), "focus": ("quay lại tab đang mở", "return to the open tab"),
    "navigate": ("chuyển sang trang khác trong cùng công cụ", "move to another page in the same tool"),
    "search": ("tìm mục cần xử lý", "search for the item to work on"),
    "filter": ("lọc danh sách để còn đúng phần cần làm", "filter the list to what needs work"),
    "open": ("mở mục cần xử lý", "open the item to work on"),
    "edit": ("sửa nội dung trong ô", "edit the value in the field"), "create": ("tạo một mục mới", "create a new entry"),
    "select": ("chọn giá trị có sẵn", "choose one of the available values"),
    "sort": ("sắp xếp lại danh sách", "sort the list"),
    "copy": ("chọn phần cần dùng rồi sao chép", "select the part I need and copy it"),
    "paste": ("dán phần vừa sao chép vào", "paste what I copied"), "export": ("xuất dữ liệu ra file", "export the data to a file"),
    "download": ("tải file xuống máy", "download the file"), "upload": ("tải file lên", "upload the file"),
    "import": ("nhập file vừa có vào", "import the file"), "compose": ("soạn nội dung mới", "write a new message"),
    "reply": ("trả lời", "reply"), "send": ("gửi đi", "send it"), "save": ("lưu lại", "save"),
    "submit": ("nộp biểu mẫu", "submit the form"), "saved": ("đợi báo đã lưu", "wait for the saved confirmation"),
    "error": ("gặp lỗi và phải xử lý", "hit an error and deal with it"), "dialog": ("trả lời hộp thoại", "answer a dialog"),
    "click": ("bấm nút trên trang", "press a button on the page"),
}
COLUMNS = {
    "code": ("Mã", "Reference"), "subject": ("Chủ đề", "Subject"), "vendor": ("Nhà cung cấp", "Supplier"),
    "date": ("Ngày", "Date"), "amount": ("Số tiền", "Amount"), "owner": ("Người phụ trách", "Owner"),
    "due": ("Hạn xử lý", "Due date"), "status": ("Trạng thái", "Status"), "note": ("Ghi chú", "Notes"),
}
# What the agent reads, and one unit of it.
ITEMS = {
    "email": ("email", "emails"), "messages": ("tin nhắn", "messages"),
    "invoice": ("hóa đơn", "invoices"), "rows": ("dòng", "rows"), "records": ("nội dung", "entries"),
}

NAMES = {
    "email": ("Lập bảng từ email", "Email to table"), "messages": ("Lập bảng từ tin nhắn", "Messages to table"),
    "invoice": ("Lập bảng từ hóa đơn", "Invoices to table"), "rows": ("Chuyển dữ liệu từ bảng tính", "Move spreadsheet data"),
    "records": ("Lập bảng từ nội dung đã chép", "Copied entries to table"),
    "tracker": ("Sổ theo dõi hồ sơ", "Record register"),
}

# {count} is always the recorded number. {route}, {move}, {item}, {place}, {a} and {b} are fixed names from above.
TITLES = {
    "email": [("Gom email về một bảng", "Collect emails in one table"),
              ("Để agent tách email thành từng dòng", "Let an agent split emails into rows"),
              ("Khỏi chép tay từng email nữa", "No more copying emails by hand"),
              ("Đọc email giúp bạn rồi xếp thành hàng", "Read the emails and line them up")],
    "messages": [("Để agent đọc tin nhắn rồi lập bảng", "Turn messages into a table"),
                 ("Rút tin nhắn thành từng dòng gọn gàng", "Sort messages into tidy rows"),
                 ("Bớt lục lại đoạn chat để chép", "Stop digging through the chat to copy"),
                 ("Chuyện trong nhóm chat, xếp lại một chỗ", "Chat updates, laid out in one place")],
    "invoice": [("Nhập hóa đơn mà không phải gõ lại", "Log invoices without retyping"),
                ("Lập bảng từ hóa đơn", "Build a table from invoices"),
                ("Giảm một lượt gõ hóa đơn", "One less round of typing invoices"),
                ("Hóa đơn điền sẵn, bạn chỉ dò lại", "Invoices filled in, ready for your check")],
    "rows": [("Soạn sẵn dữ liệu bảng tính để bạn dán", "Get spreadsheet rows ready to paste"),
             ("Giúp bạn chuyển dữ liệu bảng tính", "A hand with moving spreadsheet data"),
             ("Khâu chép dòng cứ để agent chuẩn bị", "Leave the row copying to an agent"),
             ("Đỡ cảnh chép qua chép lại", "Less back and forth between sheets")],
    "records": [("Sắp phần bạn hay chép cho ngăn nắp", "Tidy up what you keep copying"),
                ("Đỡ chép tay những đoạn quen thuộc", "Less copying of the same bits"),
                ("Nhặt sẵn những đoạn bạn cần", "Pick out the bits you need"),
                ("Giao cho agent phần chép đi chép lại", "Hand the repeat copying to an agent")],
    "tracker": [("Một sổ chung để biết hồ sơ tới đâu", "One register that shows where each record stands"),
                ("Theo dõi hồ sơ ở một chỗ", "Track every record in one place"),
                ("Nhìn qua là biết việc nào còn dở", "See at a glance what is still open"),
                ("Lập sổ riêng cho việc đang xử lý", "A register for the work in progress")],
    "wait": [("Kể thêm cho mình về việc này", "Tell me more about this one"),
             ("Việc này mình chưa hiểu rõ", "I don’t quite get this one yet"),
             ("Mình cần hỏi thêm một chút", "Just a question about this one"),
             ("Chỗ này mình chưa dám đoán", "Better to ask than to guess here")],
}
REASONS = {
    "extract": [
        ("Lúc nãy mình thấy bạn {move} {route} tới {count} lần. Khâu đó cứ để agent lo.",
         "You {move} {route} a lot, {count} times this session. An agent can take over that part."),
        ("Có phải cứ có {item} mới là bạn lại {move} {route}? Ca này đã {count} lượt, đủ đều để thử một agent.",
         "Do new {item} always mean you {move} {route}? It came up {count} times, steady enough to try an agent."),
        ("Bớt được phần {move} {route} thì bạn chỉ còn việc xem lại. Trong ca này, phần đó lặp {count} lần.",
         "Without the part where you {move} {route}, only the review is left. That part came up {count} times."),
        ("Khúc {move} {route} lần nào cũng giống nhau, ca này {count} lượt. Mình thử đỡ bạn khúc đó nhé?",
         "The stretch where you {move} {route} looks the same every time, {count} rounds so far. Shall I try taking it?"),
        ("Thử với một mẻ nhỏ trước nhé? {count} lần {move} {route} là đủ để agent làm theo cách của bạn.",
         "Want to try one small batch first? {count} rounds where you {move} {route} are enough for an agent to follow."),
        ("Mỗi ngày đỡ một việc lặt vặt cũng nhẹ đầu hơn. Việc {move} {route} đã quay lại {count} lần rồi.",
         "One small chore less makes the day lighter. The one where you {move} {route} came back {count} times."),
        ("Phần {move} {route} chiếm {count} lượt trong ca này. Agent soạn trước, bạn đọc lại là xong.",
         "{count} rounds went to one thing, where you {move} {route}. An agent drafts it and you read it over."),
        ("Giao thử cho agent khúc {move} {route} xem sao? Ca này bạn làm {count} lượt gần như y hệt.",
         "How about handing over the part where you {move} {route}? It ran {count} times, nearly identical each time."),
        ("Tay bạn vừa {move} {route} {count} lần rồi đó. Mẻ kế tiếp cứ thử để agent làm hộ.",
         "Your hands did this {count} times: {move} {route}. Let an agent try the next batch."),
    ],
    "tracker": [
        ("Muốn nhìn một chỗ là biết hồ sơ nào còn dở không? Bạn vừa cập nhật {place} {count} lần theo cùng một kiểu.",
         "Want one place that shows what is still open? You just updated {place} {count} times in the same way."),
        ("Mỗi lần cập nhật {place}, bạn đi đúng một trình tự, tổng cộng {count} lần. Có sổ riêng thì khỏi phải dò lại.",
         "Every update in {place} followed the same order, {count} times in all. A register saves the searching."),
        ("Hồ sơ trong {place} được sửa {count} lần theo cùng các bước. Một sổ gọn sẽ dễ tìm và dễ đếm hơn.",
         "Records in {place} were edited {count} times with the same steps. A small register is easier to search."),
        ("Tìm lại một dòng cũ có lâu không? {place} của bạn vừa được cập nhật {count} lần, gom về một sổ thì tra nhanh hơn.",
         "How long does it take to find an older row? You updated {place} {count} times, and a register makes looking it up easy."),
    ],
    "switch": [
        ("Nếu mấy lần qua lại giữa {a} và {b} là để nhập liệu thì phần đó giao cho agent được. "
         "Mình chỉ đếm được {count} lần chuyển, không biết bạn có chép gì sang không.",
         "If moving between {a} and {b} is data entry, an agent can take it. "
         "I only counted {count} switches and cannot tell whether you copied anything."),
        ("Bạn chuyển giữa {a} và {b} {count} lần. Mình không thấy nội dung nên chưa chắc có nhập tay, bạn xác nhận giúp nhé.",
         "You went between {a} and {b} {count} times. I cannot see the content, so please confirm whether you were retyping it."),
        ("{a} với {b} thay nhau lên màn hình {count} lần. Có phải lúc đó bạn đang nhập lại dữ liệu? Mình chỉ thấy tên ứng dụng.",
         "{a} and {b} took turns on screen {count} times. Were you retyping something? I only see the app names."),
        ("Đi qua đi lại {count} lần giữa {a} và {b}, chưa rõ có phải để chép tay. Nếu đúng thì agent đỡ được phần này.",
         "Back and forth {count} times between {a} and {b}, perhaps to copy by hand. If so, an agent can help."),
    ],
    "wait": [
        ("Chỗ này lặp {count} lần nhưng mình chưa rõ bạn cần ra kết quả gì. Kể thêm một chút thì mình gợi ý trúng hơn.",
         "This came up {count} times, but I cannot tell what result you need. A little more detail would help."),
        ("Mình đếm được {count} lần, còn mục đích thì chưa đoán được. Chưa nên tạo agent vội.",
         "I counted it {count} times without being able to tell the purpose. Better not to build an agent yet."),
        ("Có {count} lượt giống nhau ở đây, nhưng nhìn vào chưa thấy đầu ra. Bạn mô tả giúp mình một câu nhé?",
         "There are {count} similar rounds here, yet no clear output. Could you describe it in one sentence?"),
        ("Việc này quay lại {count} lần. Biết nó phục vụ ai và để làm gì thì mình mới đề xuất được.",
         "It came back {count} times. Knowing who it is for and why would let me suggest something useful."),
    ],
}
HUMANS = {
    "extract": [
        ("Dán nội dung vào, xem từng dòng rồi duyệt.", "Paste the content, check each row and approve."),
        ("Chọn nội dung đưa vào, tới cuối thì chốt bảng.", "Choose what goes in, then sign off the final table."),
        ("Đối chiếu với bản gốc, thấy đúng mới duyệt.", "Compare it with the original and approve only if it matches."),
        ("Chưa bấm duyệt thì bảng vẫn chỉ là bản nháp.", "Until you approve, the table is only a draft."),
        ("Ô nào nguồn không có thì agent để trống cho bạn điền.", "Blank cells are details the source left out. You fill those in."),
        ("Agent không tự gửi gì đi, có bảng rồi mới tới lượt bạn.", "The agent sends nothing by itself. You take over once the table is ready."),
        ("Phần còn lại chỉ là đọc lướt rồi xác nhận.", "What is left is a quick read and a yes or no."),
        ("Đọc qua một lượt, chỗ nào lệch thì sửa ngay trên bảng.", "Read it through once and fix anything off right in the table."),
        ("Lấy một mẻ nhỏ làm trước rồi so kết quả.", "Start with one small batch and compare the result."),
    ],
    "tracker": [
        ("Số liệu do bạn nhập, agent giữ sổ và đếm.", "You type the entries. The agent keeps the register and the count."),
        ("Nhập từng dòng và xem lại trước khi xuất file.", "Enter each row and review it before you export."),
        ("Cột nào cần có là do bạn chọn.", "Which columns it holds is up to you."),
        ("Dòng cũ lúc nào cũng sửa lại được.", "Older rows stay editable at any time."),
        ("Thỉnh thoảng lướt qua sổ, thấy dòng sai thì chỉnh.", "Skim the register now and then and correct what looks wrong."),
    ],
    "wait": [
        ("Cho mình biết đầu vào là gì và bạn cần ra kết quả nào.", "Tell me what goes in and what should come out."),
        ("Nói ngắn gọn việc này xong thì trông như thế nào.", "Say in a line what “done” looks like here."),
        ("Kể lại lần gần nhất bạn làm việc này, từ đầu tới cuối.", "Walk me through the last time you did it, start to finish."),
        ("Thêm một ví dụ đầu vào với kết quả mong muốn là đủ.", "One sample input and the result you want is enough."),
    ],
}


# Phrases the model falls back on for almost any task. One is fine. The next one is an echo.
WORN = ["bạn vẫn", "thuộc về bạn", "phần của bạn", "mình hỏi vì", "việc của bạn là",
        "you still", "still yours", "stays with you", "stay with you", "i ask because"]


def words(text: str) -> list[str]:
    return re.findall(r"\w+", text.casefold())


def alike(one: str, two: str) -> bool:
    """Two suggestions sound the same if they open or close alike, or share a third of their three-word runs."""
    a, b = words(one), words(two)
    return a[:1] == b[:1] or repeats(one, two)


def repeats(one: str, two: str) -> bool:
    """The looser check for wording from an earlier analysis. Two days may well open with the same word."""
    a, b = words(one), words(two)
    if a[:3] == b[:3] or a[-2:] == b[-2:]:
        return True
    if any(f" {phrase} " in f" {' '.join(a)} " and f" {phrase} " in f" {' '.join(b)} " for phrase in WORN):
        return True

    def runs(w):
        return {tuple(w[i:i + 3]) for i in range(len(w) - 2)}
    x, y = runs(a), runs(b)
    return len(x & y) * 3 > max(1, min(len(x), len(y)))


def fresh(candidates: list[str], used: list[str], turn: int = 0, earlier: list[str] = ()) -> str:
    """First candidate that does not echo this reply, nor as many earlier ones, newest first, as the copy allows.
    Each turn starts at a different candidate."""
    order = [candidates[(turn + i) % len(candidates)] for i in range(len(candidates))]
    new = [text for text in order if not any(alike(text, old) for old in used)] or order
    new = [text for text in new if text not in earlier] or new
    for keep in range(len(earlier), 0, -1):
        for text in new:
            if not any(repeats(text, old) for old in earlier[:keep]):
                return text
    return new[0]
