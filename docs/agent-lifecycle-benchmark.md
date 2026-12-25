# ATOMS · Từ New Agent đến lần chạy đầu tiên

Ngày 25–26/12/2026 · [Mở ba agent Procurement](https://atoms-vnpt.duckdns.org/?view=agents&mode=2d&lang=en) · Google Cloud `phuoc-web-vm` · Dữ liệu tổng hợp

Trên bộ yêu cầu tiếng Việt và tiếng Anh, một lần tạo agent đến `TESTED` dùng trung bình **5.294 token OpenAI**. Một yêu cầu sửa dùng **1.571 token**. Một yêu cầu nâng cấp tiếp theo dùng **1.627 token**. Khi chạy, mức tiêu thụ phụ thuộc vào loại tác vụ và việc có thể dùng lại kết quả cũ.

## 1. Số đo

[Tải số liệu của 45 lượt dưới dạng CSV](agent-lifecycle-usage.csv). Cột `measurement` phân biệt token do nhà cung cấp trả về, lượt dùng cache ứng dụng và lượt chạy VNPT cục bộ.

| Đơn vị đo | Số lượt | Input | Output | Tổng token | TB mỗi lượt | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Tạo mới, từ Pip đến TESTED | 12 | 59.853 | 3.674 | 63.527 | 5.293,92 | 5.029 | 8.284 |
| Sửa lần đầu qua Query | 9 | 13.816 | 319 | 14.135 | 1.570,56 | 1.458 | 2.083 |
| Nâng cấp tiếp trên cùng ngữ cảnh | 9 | 14.322 | 320 | 14.642 | 1.626,89 | 1.523 | 2.123 |
| Chạy ba agent trong workspace, mỗi agent 3 lượt | 9 | 637 | 371 | 1.008 | 112,00 | 0 | 1.008 |
| Chạy báo cáo văn bản có gọi mô hình | 6 | 1.710 | 389 | 2.099 | 349,83 | 350,5 | 368 |
| **Gộp hai nhóm chạy ở trên** | **15** | **2.347** | **760** | **3.107** | **207,13** | **0** | **1.008** |

Dấu chấm phân tách hàng nghìn. Ba cột Input, Output và Tổng token là tổng của từng nhóm. p50 là trung vị và p95 lấy mẫu thứ `ceil(0,95 × n)` sau khi sắp xếp. Với các nhóm nhỏ này, p95 chính là giá trị lớn nhất. Không suy rộng thành độ trễ hay chi phí của toàn bộ người dùng.

### Vì sao có lượt chạy bằng 0?

| Tác vụ | Cách đo | Token từng lượt |
| --- | --- | --- |
| Supplier Pulse | Chạy từ danh sách qua HTTPS. Apify lấy bài từ trang huấn luyện. Hai skill VNPT xử lý tại trình duyệt. | 0, 0, 0 |
| Call Review | Chạy từ danh sách qua HTTPS. PostgreSQL trả transcript ứng với WAV. SmartVoice và phân tích dùng bộ mô phỏng. | 0, 0, 0 |
| Supplier Status Tracker | Đo phần tóm tắt của `OpenAISupplier` với cả hai nhánh bật, cùng dữ liệu trên cùng tiến trình. Lần đầu gọi `gpt-6-luna`, hai lần sau dùng cache. | 1.008, 0, 0 |
| Báo cáo theo văn bản | Gọi `prepare_report` và `WorkflowAdvisor.report` với `gpt-6.1-terra`. Hóa đơn, báo giá, phiếu hỗ trợ, tồn kho, tài sản, hợp đồng. | 357, 344, 368, 367, 320, 343 |

Nếu mỗi agent mẫu chạy đúng một lần và cache ban đầu trống thì trung bình của ba lượt là **336 token**. Mức **112** ở bảng chính có hai lượt dùng lại kết quả Tracker. Mức **207,13** phản ánh tỷ lệ 9 lượt mẫu và 6 lượt lập báo cáo. Thay đổi cơ cấu tác vụ, kích thước nguồn, model, cách dùng cache hoặc bật VNPT thật sẽ làm thay đổi chi phí.

Chỉ cộng trường `usage` của các phản hồi OpenAI. Khi xử lý cục bộ, số token bằng 0 được xác định từ đường thực thi. Phí Actor Apify, lưu trữ, xử lý âm thanh, gợi ý nền và các câu hỏi ngoài kịch bản nằm ngoài phạm vi đo. Lượt Tracker đo riêng thành phần phát sinh token. Kiểm thử nút Run trên trình duyệt xác nhận việc mở bản xem trước và quay lại lần duyệt đang chờ.

## 2. Tình huống và tiêu chí nghiệm thu

### Tạo mới

[Kịch bản New Agent](../scripts/benchmark-new-agent.py) gọi luồng Pip và Factory với phiên thử riêng, đo từ câu đầu tiên đến bản nháp `TESTED`. Có 25 lần gọi `gpt-6.2-sol` gồm 42.647 token hội thoại và 20.880 token dựng agent. Trong 59.853 token đầu vào có 14.278 token đã được nhà cung cấp đánh dấu cache. Các token ấy đã nằm trong tổng. Thời gian trung bình 5,74 giây, trung vị 5,83 giây và p95 6,86 giây, chưa cộng thời gian người dùng đọc hoặc thao tác.

| Nhu cầu | Token hội thoại | Token dựng | Tổng |
| --- | ---: | ---: | ---: |
| Theo dõi báo giá sắp hết hạn | 3.293 | 1.739 | 5.032 |
| Sổ chi phí VND | 3.243 | 1.707 | 4.950 |
| Nhận ảnh hóa đơn và trích trường | 3.327 | 1.811 | 5.138 |
| Bảng xử lý phiếu hỗ trợ | 3.231 | 1.672 | 4.903 |
| Biên lai dạng ảnh hoặc chữ | 3.258 | 1.768 | 5.026 |
| Lọc gói thầu Apify theo hạn | 3.256 | 1.711 | 4.967 |
| Lọc trùng và phân loại cảm xúc cuộc gọi | 3.296 | 1.770 | 5.066 |
| Đọc CSV hàng hoàn kho | 3.241 | 1.687 | 4.928 |
| Bản tin RSS, thêm một lượt làm rõ | 6.587 | 1.697 | 8.284 |
| Bàn giao ca | 3.319 | 1.782 | 5.101 |
| Bảng hóa đơn có bước duyệt | 3.277 | 1.710 | 4.987 |
| Tóm tắt hội thoại | 3.319 | 1.826 | 5.145 |

Cả 12 bản nháp đạt trạng thái yêu cầu và đủ tập skill bắt buộc. Cả 12 lần gửi lặp lại cùng project trả đúng bản cũ mà không gọi model thêm. Việc đạt `TESTED` chỉ chứng minh đúng điều kiện xây dựng trong bài đo, chưa chứng minh chất lượng của mọi dòng dữ liệu đầu ra.

### Chỉnh sửa và nâng cấp

[Kịch bản hai lượt](../scripts/benchmark-agent-lifecycle.py) giữ lịch sử và trạng thái của lượt trước. Sáu bài dùng API `/api/pa/learn/project/chat` qua TestClient và ba bài dùng trực tiếp `WorkflowAdvisor` với mô tả Canvas của ba mẫu. Tiêu chí đạt là model trả đúng thao tác, đúng node và đúng tham số. [Kiểm thử trình biên dịch Canvas](../frontend/tests/procurement-agents.test.ts) kiểm tra riêng khả năng áp dụng các thay đổi. Mỗi ô số tính cho chính lượt Query đó.

| Ngữ cảnh | Sửa lần đầu | Token | Yêu cầu tiếp theo | Token |
| --- | --- | ---: | --- | ---: |
| RSS | Loại bài trùng | 1.451 | Duyệt sau khi lọc trùng | 1.513 |
| SmartVoice | Thêm phân tích cảm xúc | 1.463 | Duyệt kết quả phân tích | 1.533 |
| Facebook | Trích chữ, bỏ hashtag | 1.445 | Phân tích cảm xúc trên nội dung đã trích | 1.499 |
| X | Loại trùng | 1.445 | Phân tích cảm xúc bài còn lại | 1.513 |
| Apify | Thêm VNPT Sentiment | 1.458 | Gắn bước duyệt vào node vừa thêm | 1.523 |
| Văn bản | Loại dòng trùng | 1.445 | Tóm tắt tài liệu VNPT | 1.513 |
| Supplier Pulse | Đổi riêng Facebook sang LinkedIn | 1.693 | Yêu cầu duyệt điểm nhà cung cấp | 1.735 |
| Call Review | Dịch VNPT Summary lên trên | 1.652 | Yêu cầu duyệt tại Score calls | 1.690 |
| Supplier Status Tracker | Dịch Gmail drafts sang phải | 2.083 | Giữ bố cục, thêm duyệt tại Send | 2.123 |

Ở lượt chẩn đoán, hai bài trong nhóm sáu luồng nhỏ bị lỗi vì mô hình đề xuất thêm dây nối mà thao tác chèn node đã tạo. Đã chỉnh hướng dẫn và chuẩn hóa thao tác nối trùng. Bộ nghiệm thu sau sửa trả đúng **9/9** lượt đầu và **9/9** lượt sau. Bảng trên chỉ cộng lượt nghiệm thu, không cộng lần điều tra lỗi. Các bài báo cáo kiểm tra kết quả trả về và số dòng trên 6/6 đầu vào ngắn. Chưa đo độ chính xác trích xuất từng trường trên tài liệu ngân hàng.

## 3. Dùng thử trên Canvas

Trong tài khoản Procurement, mở **Agents → 2D → Run**. Bấm nhãn **Sheet** hoặc **Document** cạnh node cuối để đọc kết quả. Bấm một node đã chạy để xem riêng dữ liệu của bước đó. Phím Esc đóng cửa sổ. Query luôn bật Proactive, giữ chức năng dừng thao tác, hoàn tác và duyệt của người dùng. Mở Query để sửa quy trình hoặc hỏi về logic, không cần mở Query để xem kết quả chạy.

### Supplier Pulse

```mermaid
flowchart LR
    X["Apify · X"] --> M["Gộp nguồn"]
    F["Apify · Facebook"] --> M
    L["Apify · LinkedIn"] --> M
    M --> D["Loại bài trùng"]
    D --> S["VNPT Summary"]
    D --> T["VNPT Sentiment"]
    D --> R["Ghép theo bài<br/>Tính điểm theo nhà cung cấp"]
    S --> R
    T --> R
    R --> O[/"Sheet · CSV"/]
```

- Chuột phải vào node Apify để đặt nền tảng cho riêng nguồn đó. Có thể yêu cầu Pip đổi một node bằng lời. Ví dụ *Đổi riêng nguồn Facebook thành LinkedIn, giữ nguyên hai nguồn còn lại.*
- Actor Apify đọc [trang huấn luyện ATOMS](https://atoms-vnpt.duckdns.org/tenders.html#post-1) chứa bài mô phỏng từ ba kênh. Các node lọc trên cùng một bộ dữ liệu, dùng chung cache một giờ. Khi Actor chưa sẵn sàng, giao diện báo dùng nguồn dự phòng. Chưa thu thập trực tiếp từ tài khoản mạng xã hội.
- Từ 8 bài, hai nhánh VNPT tóm tắt và phân loại cảm xúc độc lập. Bước xếp hạng ghép lại theo khóa nguồn của từng bài để không lẫn kết quả khi thứ tự thay đổi. Hai nhánh chạy độc lập về logic trong đồ thị. Bộ mô phỏng trên trình duyệt duyệt các bước theo thứ tự phụ thuộc.
- Điểm là `round(50 + 50 × (số bài tích cực − số bài tiêu cực) / (tổng số bài + 2))`. Hai quan sát trung tính làm giảm ảnh hưởng của một bài đơn lẻ. Chọn **Pacific Secure** để đối chiếu hai ý kiến trái chiều và nhãn Mixed. Chọn **West Circuit** để thấy hai liên kết với cùng mã hồ sơ.
- Có **6 nhà cung cấp** trong bảng, **4** bên có ít nhất một phản ánh tiêu cực cần kiểm tra. Đổi nguồn Facebook sang X còn 4 nhà cung cấp do gộp các bài trùng. Điểm phản ánh tín hiệu từ vài bài đăng. Quyết định lựa chọn nhà cung cấp vẫn cần kiểm tra hồ sơ gốc.

### Call Review

```mermaid
flowchart LR
    C[("Kho ghi âm<br/>theo tài khoản")] --> V["VNPT SmartVoice"]
    V --> D["Loại cuộc gọi trùng"]
    D --> S["VNPT Summary"]
    D --> Q["4 tiêu chí xử lý"]
    D --> T["VNPT Sentiment"]
    S --> R["Ghép theo mã cuộc gọi<br/>Xếp hạng"]
    Q --> R
    T --> R
    R --> O[/"Bảng điểm · Nghe lại · Gợi ý"/]
```

- PostgreSQL lưu 8 bản ghi âm WAV tổng hợp cho tài khoản Procurement. Dịch vụ kiểm tra quyền khi liệt kê và khi tải từng clip. Chỉ yêu cầu âm thanh khi xem chi tiết. SmartVoice dùng transcript có sẵn khớp với clip. Chưa đo nhận dạng giọng nói trực tiếp từ sóng âm.
- Mỗi tiêu chí đạt được tính 25 điểm. Bốn tiêu chí là ghi nhận khó khăn, nhận trách nhiệm, hẹn giờ và xác nhận bước tiếp theo. Bộ chấm dùng mẫu câu tiếng Anh trên transcript huấn luyện. Cảm xúc của người gọi được hiển thị độc lập với điểm xử lý.
- Chọn **SR-118** để thấy cuộc gọi mang tín hiệu tiêu cực vẫn có thể đạt 100. Chọn **SR-120** để nghe lại và xem những bước còn thiếu. Bảng gợi ý cách nói cho bước đầu tiên cần cải thiện. Trong 8 cuộc, 4 cuộc thiếu xác nhận bước tiếp theo. Mục đích là luyện tập cá nhân.
- Agent thứ ba **Supplier Status Tracker** tiếp tục dùng quy trình duyệt bảng và từng thư nháp. Phạm vi nghiệm thu chỉ mở lại bản xem trước, không gửi thư hoặc phê duyệt thay người dùng.

## 4. Phạm vi kiểm thử và cách đo lại

- **Mã nguồn.** [Đồ thị mặc định](../frontend/src/features/studio/procurementWorkflows.ts), [logic ghép nhánh và tính điểm](../frontend/src/features/studio/ranking.ts), [bộ đọc Apify](../backend/src/factory/adapters/apify.py), [phân quyền kho âm thanh](../infra/deploy/gcp/studio.sql) và [công cụ tạo WAV cho bài tập](../scripts/seed-training-audio.py).
- **Đo token.** Chạy các lệnh dưới đây trong container QA của dịch vụ PA trên VM với thư viện kiểm thử, mã nguồn và cấu hình model đã được cấp qua tệp bí mật. Các lệnh phát sinh chi phí gọi model. Kịch bản thứ hai đo sáu cặp sửa, báo cáo và Tracker. Lệnh cuối đo ba cặp trên Canvas mẫu. Mỗi dòng JSON giữ số token từng lần gọi. Chạy lại có thể cho kết quả khác.
- **Nguồn số liệu.** Các bài đo model thực hiện trong quá trình phát triển trước khi hợp nhất PR Mirror. Báo cáo dùng kết quả sau sửa cho nhóm chỉnh sửa. Số liệu không phải thống kê truy cập sản xuất. Sáu lượt xử lý cục bộ được xác nhận bằng [Playwright trên ba agent](../tests/e2e/procurement-agents.spec.ts) và kiểm tra đường thực thi. Chúng có dòng riêng trong CSV để tính đúng mẫu số.

```bash
python scripts/benchmark-new-agent.py
python scripts/benchmark-agent-lifecycle.py
python scripts/benchmark-agent-lifecycle.py --presets
```

Xem [nhật ký nghiệm thu](acceptance.md) để đối chiếu bản phát hành trên cloud và các kiểm thử trình duyệt.
