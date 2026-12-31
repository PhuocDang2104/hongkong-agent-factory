# ATOMS • Hợp đồng thực thi và kiểm tra quyết định

Tài liệu dành cho kỹ sư triển khai và chuyên viên kiểm tra bản phát hành trên môi trường thử biệt lập. Các mã hồ sơ, website và thông tin liên hệ dưới đây là dữ liệu giả lập. Đồng hồ nghiệp vụ cố định ở 08:00 ngày 14/01/2026, UTC+7. Bộ lập lịch và thời hạn phiếu duyệt dùng đồng hồ máy chủ.

## Từ yêu cầu tới kết quả

1. Bộ phân loại từ khóa song ngữ trong [decision.py](../backend/src/factory/sovereign/decision.py) chuẩn hóa dấu, ghép cụm từ và chọn nhóm có điểm cao nhất. Nếu không tìm được nhóm duy nhất, Query trả `REVIEW` để người dùng chọn.
2. [compiler.py](../backend/src/factory/sovereign/compiler.py) kiểm tra định danh, tham số, cổng và đường nối. Workflow có tối đa 32 nút và 64 cạnh, một đầu ra, không chu trình. Bộ biên dịch kiểm tra giới hạn cả trước và sau khi chèn các bước kiểm soát.
3. Mỗi nhánh soạn nháp có đường đi riêng qua duyệt, kiểm tra lại và hàng đợi. Giả lập biểu diễn các bước này bằng trạng thái chờ. Chỉ dịch vụ phiếu duyệt mới được tạo lệnh gửi nội bộ sau khi người có quyền xác nhận.
4. [execution.py](../backend/src/factory/sovereign/execution.py) dùng chung các hàm xử lý nút giữa sandbox và Runtime Graph. Mỗi nút chỉ đọc các đầu vào từ những cạnh đi tới chính nó. Các nhánh chứng từ không khớp điều kiện được đánh dấu `SKIPPED`. Khi gộp kết quả, hai bản ghi cùng khóa mà khác nội dung gây lỗi.
5. Mỗi bản biên dịch ghim mã băm, thứ tự thực thi, quyền, phiên bản chính sách, mô hình quyết định và danh sách SkillLock. Mỗi khóa lưu phiên bản skill, tool, schema đầu vào và đầu ra, nhà cung cấp, chế độ xử lý, mô hình, phụ thuộc và phương án dự phòng. Cấu hình cấm LLM được áp dụng khi kiểm tra từng khóa, cả nhánh dự phòng và bàn tiếp theo.
6. Báo cáo thử ghi kết luận từng tình huống, số bản nháp và kết quả chạy xem trước. Bản thử luôn có số lượt gửi bằng 0. Runtime ghim lại bản phát hành, kiểm tra quyền và nguồn trước khi kích hoạt tác động.

## Đọc một kết luận

Mỗi kết luận gồm bốn trường bắt buộc. Ví dụ sau dùng hồ sơ chờ đánh giá của nhà cung cấp.

```json
{
  "decision": "WAITING",
  "reason_code": "RISK_GATE_OPEN",
  "evidence_refs": ["CW-024@2", "RA-024@5", "S-24@1", "TH-024@1"],
  "model_version": "supplier.status@3"
}
```

Mã nguồn bằng chứng ghép khóa bản ghi với phiên bản. Khi xem kết quả, dùng danh sách evidence của cùng lượt chạy để xác định hệ thống nguồn, vị trí, thời điểm quan sát, hạn hiệu lực và quyền lưu trích đoạn. Một nguồn chỉ được tham chiếu sẽ có trích đoạn rỗng. Mọi bảng quyết định yêu cầu ít nhất một bằng chứng. Quy tắc nghiệp vụ kiểm tra riêng tính đầy đủ của từng nguồn thiết yếu trước khi công nhận kết luận.

| Mô hình | Chức năng | Tình huống cần chuyên viên kiểm tra |
| --- | --- | --- |
| intent.lexical@1 | Phân loại yêu cầu trên máy | Không khớp hoặc đồng điểm |
| article.change@2 | So sánh bản tin và đối chiếu sự kiện | Mâu thuẫn, thiếu dữ liệu, nguồn không đủ tin cậy |
| supplier.status@3 | Đối chiếu hồ sơ nhà cung cấp | Cổng không rõ kết quả, sai pháp nhân, hết hạn, chưa xác nhận quy trình |
| reminder.eligibility@2 | Kiểm tra ngưỡng ngày làm việc và lịch sử nhắc | Bàn giao thay đổi, thiếu lịch, không xác minh được người nhận hoặc email |
| document.checklist@1 | Đối chiếu bộ chứng từ mẫu | Thiếu dữ liệu nguồn hoặc nhận dạng không đủ tin cậy |

Các hàm quyết định chỉ đọc dữ liệu có cấu trúc. Chúng không nhập SDK sinh nội dung và không thực hiện I/O. Kiểm thử chặn HTTP và kết nối socket xuyên suốt các ca sandbox chạy ngoại tuyến. Quyền dùng gateway sinh nội dung được xét độc lập ở Factory.

## Web Knowledge Monitor

Bộ đọc [web_monitor.py](../backend/src/factory/sovereign/web_monitor.py) mô phỏng RSS, API và HTML. Dữ liệu thử chứa địa chỉ trước và sau chuyển hướng, điều kiện thu thập, dung lượng, ETag và nội dung được phép dùng. Các tên miền kết thúc bằng .example. Không truy cập mạng trong bước đọc này.

| Ca | Cách đối chiếu |
| --- | --- |
| Lần chạy mặc định | A-41 là tin mới. B-18 có hai phiên bản, ngày 10/01 đổi thành 17/01. C-09 đăng lại A-41. Mỗi kênh nhận hai mục tin có dẫn nguồn. |
| Chạy lại sau khi đã lưu | Không tạo nháp nếu nội dung không thay đổi. |
| B mất kết nối hoặc lưu lỗi | Trạng thái PARTIAL. B giữ nguyên mốc cũ, A và C có thể cập nhật. |
| C công bố ngày khác B | Giữ hai nguồn đối chiếu và đưa hai dòng vào REVIEW. Không dùng kết luận đang tranh chấp để soạn tin. |
| Chỉ giữ nguồn đại học, bỏ Telegram | Chỉ còn nguồn B và nháp Gmail. Quyền gửi phải được kiểm tra lại theo bản phát hành mới. |

Mốc so sánh nằm trong trường updates.baseline của kết quả. Mốc mới và bằng chứng được ghi trong cùng giao dịch. Khi kiểm tra lại một phiếu, dùng mốc so sánh của lần tạo phiếu và dữ liệu nguồn hiện hành.

## Supplier Status Tracker và Next-Step Nudger

[procurement.py](../backend/src/factory/sovereign/procurement.py) nối hồ sơ theo đơn vị, pháp nhân, mã workspace, mã nhà cung cấp, phiên bản hợp đồng và phạm vi Risk. Trạng thái đã ký hoặc hủy dừng quy trình. Lệnh giữ, từ chối hoặc nhà cung cấp ngừng hoạt động đã xác minh sẽ chặn hồ sơ. Trường hợp đủ điều kiện trình ký chỉ là gợi ý để chuyên viên kiểm tra trong hệ thống gốc.

| Hồ sơ | Kết quả chuẩn | Căn cứ |
| --- | --- | --- |
| P-017 | READY_TO_SIGN | Hợp đồng chờ ký, nhà cung cấp hoạt động và cả ba cổng đạt |
| P-024 | WAITING | RA-024@5 còn cổng cuối, đã chờ 8 ngày làm việc |
| P-031 | BLOCKED | Nhà cung cấp ngừng hoạt động |
| P-046 | REVIEW | Nguồn ghi đã hoàn tất nhưng thiếu kết luận đạt |

Tracker chỉ bàn giao năm trường `case_ref`, `step_id`, `owner_ref`, `revision`, `evidence_refs`. Nudger xác minh lại bản bàn giao, lịch, người nhận nội bộ, phản hồi và thời gian kể từ lần nhắc cuối. Mốc mặc định là ít nhất 5 ngày chờ và ít nhất 3 ngày kể từ lần nhắc trước. Dữ liệu liên hệ bị thiếu sẽ chặn việc nhắc.

Khi Risk đổi thành RA-024@6 lúc 08:07, phiếu đang mở dùng bản 5 sẽ bị từ chối với mã STALE_ACTION. Chỉ khi hợp đồng và các nguồn còn lại đều hợp lệ mới có thể hiện nhãn READY_TO_SIGN. Việc thu hồi risk.read@2 chặn luồng phụ thuộc. Web Knowledge Monitor vẫn hoạt động độc lập.

### Kiểm tra ngưỡng thời gian

Ngày bắt đầu không tính vào số ngày đã chờ. Ngày kết thúc được tính nếu đó là ngày làm việc. Lịch thử loại thứ Bảy, Chủ nhật và ngày nghỉ do đơn vị cung cấp. Mỗi tham số chờ hoặc nhắc lại nhận số nguyên từ 1 đến 365. Dữ liệu lịch thiếu, ngày sai định dạng hoặc lần liên hệ nằm trong tương lai dẫn tới REVIEW.

| Ca giả lập | Tham số chờ / nhắc lại | Kết quả | Lý do |
| --- | --- | --- | --- |
| Chờ 4 ngày | 5 / 3 | SKIP | Chưa đủ thời gian chờ |
| Chờ 5 ngày | 5 / 3 | DRAFT | Đúng mốc cho phép và chưa có lần nhắc |
| Chờ 5 ngày, thêm một ngày nghỉ | 5 / 3 | SKIP | Chỉ tích lũy được 4 ngày làm việc |
| Chờ 8 ngày, đã nhắc cách đây 2 ngày | 5 / 3 | SKIP | Chưa hết khoảng nghỉ giữa hai lần nhắc |
| Chờ 8 ngày, đã nhắc cách đây 3 ngày | 5 / 3 | DRAFT | Đã đủ thời gian |
| Chờ 8 ngày, đã nhắc cách đây 3 ngày | 5 / 4 | SKIP | Bản cấu hình mới yêu cầu 4 ngày |
| Đã có trả lời mới | 5 / 3 | SKIP | Dừng nhắc ngay cả khi đã đủ thời gian |

Có thể thay ngưỡng trong cấu hình eligibility@2. Hãy kiểm tra lại cả hai phía của từng mốc trước khi duyệt bản phát hành. Khi không xác minh được nguồn, kết luận REVIEW có ưu tiên cao hơn việc đã đến lịch nhắc.

## Chứng từ và danh mục AI

Bộ chứng từ giả lập TF-1041 dùng checklist hiện có của hệ thống. Bốn kết quả được kiểm thử gồm chỉ đọc, cần bổ sung chứng từ vận tải, chuyển chuyên viên và yêu cầu kiểm tra nguồn.

[catalog.py](../backend/src/factory/sovereign/catalog.py) mô tả 12 giao diện logic. Mười một thao tác có dữ liệu xem trước tại giao diện cũ. Messaging Intent yêu cầu đồng ý và nhãn có cấu trúc của cầu nối riêng. Danh mục thử không cấp hạn mức gọi dịch vụ ngoài. Gateway riêng hiện có quản lý trạng thái thực của STT, OCR và Messaging Intent. Các nháp Reply và Notify không có quyền gửi tới kênh khách hàng.

Bản sao cấu hình chỉ lưu tham số đã đăng ký. Không thể thêm URL, mã lệnh, SQL, khóa dịch vụ hoặc điểm nhận tùy ý. Muốn áp dụng tham số vào một release cần biên dịch, thử và duyệt lại workflow.

## Kiểm thử trên môi trường tách biệt

Các tệp sau thuộc [backend/tests/sovereign](../backend/tests/sovereign). Chạy trên máy chủ thử theo [runbook Studio Enterprise](runbooks/sovereign.md). Đối chiếu kết quả theo revision trong [biên bản nghiệm thu](acceptance.md).

| Tệp | Nội dung |
| --- | --- |
| test_decision_compiler.py | Bảng quyết định, khóa phụ thuộc, cổng sai kiểu, cấm LLM, ngăn bỏ qua duyệt |
| test_execution.py | Chạy từng nút, đối chiếu nguồn, chỉ thị nhúng, thời gian chờ và phân nhánh chứng từ |
| test_factory.py | Phiên bản, checkpoint, RLS, API, sửa đồng thời, rollback và hiệu lực phiếu cũ |
| test_knowledge.py | PostgreSQL, vector, Neo4j, S3, phân trang, thu hồi, mất kết nối và bằng chứng |
| test_catalog.py | Danh mục giao diện và quyền tạo bản sao cấu hình |
| test_runtime.py | Tenant giả lập riêng, PostgreSQL và LangGraph, thu hồi, kiểm tra trước gửi, lịch và chống xử lý trùng |

Ca tích hợp cần biến ATOMS_TEST_DSN_FILE trỏ tới tệp bí mật trong môi trường thử. Các phép thử không gọi tài khoản ngân hàng hoặc gửi tới dịch vụ ngoài.
