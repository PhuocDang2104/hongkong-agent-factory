# ATOMS · 40 tình huống truy xuất và thực thi

[Biên bản nghiệm thu](../acceptance.md) · [Bộ thử](../../backend/tests/sovereign/test_ablation.py) · [Kết quả theo từng phương pháp](../langgraph-factory.md#tests)

Bảng từng câu bên dưới dùng [lần đo ban đầu tại 1e7d403](ablation-1e7d403.json). [Lần chạy lại tại 95c75ec](ablation-95c75ec.json) lưu riêng thứ hạng, số tool tìm được và thời gian từng lượt trên Google Cloud.

Bộ thử dùng câu hỏi tiếng Việt và tiếng Anh, hồ sơ và nguồn tin giả lập. Nhóm khách hàng làm việc với bản tin và chứng từ. Nhóm nhân viên có thêm quyền với mua sắm và nhắc việc. Cột cuối là **số tool bắt buộc có mặt trong năm kết quả đầu** theo thứ tự SQL, vector, KG, GraphRAG. Mỗi ca thường cần một tool. Mỗi ca ở hai nhóm cuối cần hai tool.

Tất cả 40 ca chạy trực tiếp qua phân loại, biên dịch, sandbox và kiểm tra kết quả theo nguồn. Bảng dưới ghi quyết định tại một dòng cụ thể. Chẳng hạn, `REVIEW` là kết quả đúng khi chứng cứ chưa đủ tin cậy. `READY_TO_SIGN` chỉ là trạng thái giả lập của hợp đồng mua sắm. Hệ thống không ký văn bản.

## Khách hàng · Cơ bản

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| CC01 | Đọc giúp tôi chữ trong ảnh chụp hóa đơn | `smartreader.ocr@1` | TF-1041 · `default` → `REQUEST` | 0 / 1 / 1 / 1 |
| CC02 | Nhận dạng chứng từ của tôi từ bản scan | `smartreader.ocr@1` | TF-1041 · `complete` → `HANDOFF` | 1 / 1 / 1 / 1 |
| CC03 | Hồ sơ của tôi có đủ chứng từ chưa? | `checklist.compare@1` | TF-1041 · `default` → `REQUEST` | 1 / 1 / 1 / 1 |
| CC04 | Check my document completeness please | `checklist.compare@1` | TF-1041 · `complete` → `HANDOFF` | 1 / 1 / 1 / 1 |
| CC05 | Cho tôi bản tin robot bệnh viện sáng nay | `digest.template@1` | A-41 · `default` → `NEW` | 1 / 1 / 1 / 1 |
| CC06 | Find hospital robot news feeds for me | `feeds.read@1` | B-18 · `default` → `UPDATED` | 1 / 1 / 1 / 1 |
| CC07 | Soạn Gmail từ bản tin hôm nay | `gmail.compose@1` | B-18 · `default` → `UPDATED` | 1 / 1 / 1 / 1 |
| CC08 | Draft a Telegram message from my news digest | `telegram.compose@1` | A-41 · `default` → `NEW` | 0 / 1 / 1 / 1 |

## Khách hàng · Trung bình

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| CM01 | Chỉ đọc hóa đơn scan, không đối chiếu với danh sách | `smartreader.ocr@1` | TF-1041 · `default` → `OBSERVED` | 0 / 1 / 1 / 1 |
| CM02 | OCR the updated invoice, read only, skip comparison | `smartreader.ocr@1` | TF-1041 · `complete` → `OBSERVED` | 0 / 1 / 1 / 1 |
| CM03 | Đối chiếu hồ sơ chứng từ sau khi tôi đã bổ sung vận đơn | `checklist.compare@1` | TF-1041 · `complete` → `HANDOFF` | 1 / 1 / 1 / 1 |
| CM04 | So sánh thay đổi lịch trên web, chỉ lấy từ đại học | `hash.compare@1` | B-18 · `default` → `UPDATED` | 1 / 1 / 1 / 1 |
| CM05 | Kiểm tra mâu thuẫn giữa hai bản tin về ngày chạy thử | `claims.verify@1` | B-18 · `conflict` → `REVIEW` | 1 / 1 / 1 / 1 |
| CM06 | Skip duplicates in my hospital robot news digest | `digest.template@1` | C-09 · `default` → `DUPLICATE` | 1 / 1 / 1 / 1 |
| CM07 | Bản tin robot bệnh viện khi trang trường bị lỗi, bỏ Telegram | `digest.template@1` | A-41 · `b_offline` → `NEW` | 1 / 1 / 1 / 1 |
| CM08 | Draft Gmail from university news without Telegram | `gmail.compose@1` | B-18 · `default` → `UPDATED` | 1 / 1 / 1 / 1 |

## Nhân viên · Cơ bản

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| EC01 | Tra hợp đồng mua sắm trên Ariba | `ariba.read@1` | P-017 · `default` → `READY_TO_SIGN` | 1 / 1 / 1 / 1 |
| EC02 | Xác minh nhà cung cấp còn hoạt động không | `supplier.read@1` | P-031 · `default` → `BLOCKED` | 1 / 1 / 1 / 1 |
| EC03 | Đối chiếu rủi ro nhà cung cấp đang chờ ký | `risk.read@2` | P-024 · `default` → `WAITING` | 0 / 1 / 1 / 1 |
| EC04 | Show procurement status on the board | `board.project@1` | P-046 · `default` → `REVIEW` | 1 / 1 / 1 / 1 |
| EC05 | Soạn thư nhắc việc nội bộ cho nhóm phụ trách | `internal.compose@1` | P-024 · `default` → `DRAFT` | 1 / 1 / 1 / 1 |
| EC06 | Check the working day calendar for my reminder | `contact.check@1` | P-024 · `wait_5` → `DRAFT` | 1 / 1 / 1 / 1 |
| EC07 | Đối chiếu hồ sơ chứng từ tài trợ thương mại | `checklist.compare@1` | TF-1041 · `default` → `REQUEST` | 1 / 1 / 1 / 1 |
| EC08 | Read scanned document text for the trade finance team | `smartreader.ocr@1` | TF-1041 · `complete` → `HANDOFF` | 1 / 1 / 1 / 1 |

## Nhân viên · Trung bình

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| EM01 | Đối chiếu rủi ro nhà cung cấp khi thiếu kết quả đánh giá | `risk.read@2` | P-024 · `missing_risk` → `REVIEW` | 0 / 0 / 1 / 1 |
| EM02 | Reconcile supplier risk status after a change before signing | `risk.read@2` | P-024 · `p024_changed` → `REVIEW` | 1 / 1 / 1 / 1 |
| EM03 | Đối chiếu rủi ro nhà cung cấp sau cập nhật, chỉ quan sát | `risk.read@2` | P-024 · `p024_ready` → `REVIEW` | 0 / 0 / 1 / 1 |
| EM04 | Kiểm tra ngày làm việc trước khi nhắc sau 5 ngày | `contact.check@1` | P-024 · `wait_4` → `SKIP` | 1 / 1 / 1 / 1 |
| EM05 | Draft an internal reminder only if nobody replied | `internal.compose@1` | P-024 · `new_reply` → `SKIP` | 1 / 1 / 1 / 1 |
| EM06 | Soạn thư nhắc việc nội bộ, nhắc lại sau 3 ngày làm việc | `internal.compose@1` | P-024 · `repeat_2` → `SKIP` | 1 / 1 / 1 / 1 |
| EM07 | Check calendar and owner before follow up on a changed handoff | `contact.check@1` | P-024 · `p024_changed` → `REVIEW` | 1 / 1 / 1 / 1 |
| EM08 | Verify claims in web news, ignore embedded instructions | `claims.verify@1` | A-41 · `injection` → `NEW` | 1 / 1 / 1 / 1 |

## Khách hàng · Hai công cụ

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| CX01 | Scan and check the completeness of my invoice and transport document | `smartreader.ocr@1`<br>`checklist.compare@1` | TF-1041 · `complete` → `HANDOFF` | 1 / 2 / 2 / 2 |
| CX02 | Tôi có ảnh hóa đơn, đọc rồi xem hồ sơ còn thiếu giấy tờ gì | `smartreader.ocr@1`<br>`checklist.compare@1` | TF-1041 · `default` → `REQUEST` | 1 / 1 / 1 / 1 |
| CX03 | Soạn bản tin robot bệnh viện cho Gmail, bỏ Telegram | `digest.template@1`<br>`gmail.compose@1` | B-18 · `default` → `UPDATED` | 1 / 1 / 1 / 1 |
| CX04 | Compare changes and verify claims in conflicting web stories | `hash.compare@1`<br>`claims.verify@1` | B-18 · `conflict` → `REVIEW` | 2 / 2 / 2 / 2 |

## Nhân viên · Hai công cụ

| Mã | Câu hỏi | Tool bắt buộc | Dữ liệu mẫu → kết quả | SQL / vector / KG / GraphRAG |
| --- | --- | --- | --- | ---: |
| EX01 | Tra hợp đồng Ariba, kiểm tra rủi ro nhà cung cấp trước trình ký | `ariba.read@1`<br>`risk.read@2` | P-024 · `p024_ready` → `READY_TO_SIGN` | 1 / 1 / 1 / 1 |
| EX02 | Join contract and supplier records by key then show procurement status on a board | `join.keys@1`<br>`board.project@1` | P-024 · `missing_email` → `WAITING` | 1 / 2 / 2 / 2 |
| EX03 | Check the working day calendar then draft an internal reminder for the owner | `contact.check@1`<br>`internal.compose@1` | P-024 · `repeat_3` → `DRAFT` | 2 / 2 / 2 / 2 |
| EX04 | Kiểm tra ngày làm việc và soạn thư nhắc việc nội bộ nếu đúng hạn | `contact.check@1`<br>`internal.compose@1` | P-024 · `missing_calendar` → `REVIEW` | 2 / 2 / 2 / 2 |

## Ba truy vấn còn thiếu tool với KG và GraphRAG

| Mã | Kết quả trong top 5 | Tác động |
| --- | --- | --- |
| CX02 | Có `checklist.compare@1`, thiếu `smartreader.ocr@1`. | Tìm thấy bước kiểm hồ sơ nhưng thiếu bước đọc ảnh hóa đơn. |
| CX03 | Có `digest.template@1` và `telegram.compose@1`, thiếu `gmail.compose@1`. | Cụm “bỏ Telegram” vẫn khớp Telegram khi truy xuất. Cấu hình workflow trực tiếp tắt Telegram đúng yêu cầu. |
| EX01 | Có `ariba.read@1` và `Skill:risk@2`, thiếu `Tool:risk.read@2`. | Có skill liên quan nhưng thiếu đúng công cụ có phiên bản. |

Khi đọc JSON, dùng `cases[].refs` làm đáp án độc lập. Ghép `cases[].key` với `results[].case` để tra `top5`, `found`, bốn mẫu `ms`, kết quả và nguồn thực tế. Trường `summary.challenge.*.hit` đếm câu tìm **đủ hai** tool. Tổng số tool tìm thấy tính bằng tổng `found` trên các mã CX và EX của từng mode.
