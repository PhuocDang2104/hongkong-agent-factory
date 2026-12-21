# ATOMS · LangGraph Factory

ATOMS tạo một workflow có phiên bản từ yêu cầu nghiệp vụ. Người dùng thử trên dữ liệu mẫu, duyệt bản phát hành rồi gắn vào một bàn làm việc. Mỗi lần chạy lưu phiên bản, quyết định và bằng chứng. Ví dụ, khi chuyên viên hỏi **“Hồ sơ nhà cung cấp nào đang chờ và vì sao?”**, Tracker đối chiếu bốn nguồn. Chỉ các dòng đang chờ được bàn giao cho Nudger để xét thời điểm nhắc.

[Hướng dẫn mở Studio](runbooks/sovereign.md) · [Nghiệm thu và ablation](acceptance.md) · [Quy tắc chi tiết](sovereign-execution.md) · [API](../contracts/sovereign.md)

## 1. Ba đồ thị và ranh giới trách nhiệm

```mermaid
flowchart LR
  Q[Query] --> F[Factory Graph]
  C[Canvas] -->|Sửa có phiên bản| F
  F -->|Thử và duyệt| R[Release]
  R -->|Apply| D[Desk]
  D -->|Run hoặc lịch| G[Runtime Graph]
  G --> E[Kết quả và bằng chứng]
  G -->|Bản nháp| H[Duyệt từng phiếu]
  H -->|Kiểm tra lại| O[Hàng đợi thử]
  F --> P[(PostgreSQL + pgvector)]
  E --> P
  P -->|Outbox| K[(Neo4j)]
  P -->|Phiên bản tệp| S[(S3)]
  K -->|Quan hệ đã đối chiếu| V[Knowledge Graph]
  P -->|Quyền và dữ liệu gốc| V
```

| Thành phần | Đầu vào → đầu ra | Điều kiện kiểm soát |
| --- | --- | --- |
| [Factory Graph](../backend/src/factory/sovereign/builder.py) | Query, persona, yêu cầu → bản biên dịch, báo cáo, manifest | `interrupt` tại CONFIRM, PROPOSE, BUILD và TESTED. Checkpoint PostgreSQL lưu cùng giao dịch nghiệp vụ. |
| [Runtime Graph](../backend/src/factory/sovereign/graphs.py) | Release, dữ liệu tại thời điểm chạy → dòng kết quả, bằng chứng, bản nháp | Đọc theo cạnh của DAG. Tracker dùng `Send` cho từng hồ sơ rồi gộp theo khóa. Phiếu duyệt có thread riêng. |
| [Knowledge Graph](../backend/src/factory/sovereign/knowledge_graph.py) | Quan hệ đã xác nhận → phụ thuộc, nguồn, ảnh hưởng khi thu hồi | PostgreSQL lọc theo tenant, nhóm, người dùng, vai trò và quyền. Neo4j phục vụ bản chiếu đúng revision. Khi còn outbox, sai cạnh hoặc mất kết nối, Graph chuyển sang PostgreSQL. |

## 2. Từ Query tới bàn làm việc

1. **Learn và Confirm.** Bộ phân loại song ngữ chọn một trong bốn họ workflow. Khi mơ hồ, Query yêu cầu chọn lại. Iris ghi yêu cầu, Ava xác định ca thử. Người dùng xác nhận persona.
2. **Propose.** Owen chốt khóa ghép, nguồn, trường và hiệu lực. Atlas đối chiếu quyền, phiên bản và các release để chọn dùng lại, cấu hình, ghép skill hoặc chặn. Skill mới cần đăng ký schema, quyền và ví dụ.
3. **Build.** Mia, Kai và Nova chạy song song để tạo đặc tả giao diện, khóa công cụ và workflow. [Compiler](../backend/src/factory/sovereign/compiler.py) kiểm tra cổng, cấu hình, chu trình, một đầu ra, tối đa 32 nút và 64 cạnh. Mỗi nhánh tạo nháp đi qua duyệt, kiểm tra lại và hàng đợi.
4. **Test và Approve.** Theo chạy sandbox, Zara kiểm chính sách. Jude chỉ đóng gói khi quyết định duyệt khớp mã băm. Query và Canvas sửa chung bản nháp qua `If-Match`. Phiên bản cũ trả HTTP 412. Sau chỉnh sửa phải thử và duyệt lại.
5. **Apply và Run.** Bàn trỏ đến `active_release_id`. Mỗi run ghim release và thế hệ kích hoạt. [Runtime](../backend/src/factory/sovereign/runtime.py) kiểm lại nguồn, quyền, đích và nội dung trước khi duyệt và giao. Mất xác nhận giữ `DELIVERY_UNKNOWN` để đối soát.

**Cách đọc Canvas.** Ô vuông là skill, tên và mô tả nằm dưới biểu tượng. Khối dài hiển thị agent. Nút tròn nối nét đứt là phiên bản Decision Model do Kai ghim. Chọn nút này để xem bước tương ứng. Nút và cạnh nét đứt chỉ mô tả phụ thuộc, không tính vào số bước thực thi.

**Danh sách Agents.** [Menu cạnh tiêu đề Agents](images/agent-views/header-menu.png) có ba chế độ. **Cards** mặc định và **Table** dùng chung bộ lọc và lịch sử chạy. Chọn tên agent trong thẻ hoặc bảng để mở [Canvas của agent](images/agent-views/workflow.png).

**Graph** chỉ xuất hiện trong danh sách tổng. Trên Enterprise, đây là góc nhìn vào Knowledge Graph theo quyền của người dùng. Kéo để sắp xếp, chọn nút để xem quan hệ, dùng Local Graph để giới hạn độ sâu. Các thao tác này chỉ thay đổi cách xem. Canvas của từng agent vẫn dùng workflow của phiên bản đã chọn.

## 3. Quyết định có thể truy nguyên

[Decision Model](../backend/src/factory/sovereign/decision.py) xét quy tắc theo thứ tự, nhận điều kiện đầu tiên đúng và trả `decision`, `reason_code`, `evidence_refs`, `model_version`. Khi thiếu bằng chứng, mặc định là `REVIEW`. SkillLock ghim skill, tool, schema, provider, model, quyền và phụ thuộc. Chế độ cấm LLM áp dụng cả cho nhánh con, phương án dự phòng và bàn nhận.

| Workflow | Model | Diễn giải kết quả mẫu |
| --- | --- | --- |
| Document Checklist | `document.checklist@1` | TF-1041 thiếu vận đơn tạo yêu cầu bổ sung. Đủ hồ sơ chuyển chuyên viên. OCR chưa xác minh chuyển REVIEW. |
| Web Knowledge Monitor | `article.change@2` | B-18 đổi ngày, trích cả hai phiên bản. Nguồn mâu thuẫn chuyển REVIEW. |
| Supplier Status Tracker | `supplier.status@3` | P-024 ở WAITING vì cổng rủi ro còn mở. Đối chiếu CW-024@2, RA-024@5, S-24@1 và TH-024@1. |
| Next-Step Nudger | `reminder.eligibility@2` | Đọc bàn giao, lịch, chủ sở hữu và liên hệ. Đã trả lời hoặc chưa đủ ngày thì SKIP. Sai phiên bản bàn giao thì REVIEW. |

## 4. Truy xuất và cách đo

`GET /api/v1/knowledge` nhận `q` và `mode`. [Bộ tìm kiếm](../backend/src/factory/sovereign/knowledge_search.py) tính tập ID được phép một lần cho các bảng xếp hạng và kiểm tra lại khi đọc kết quả. `GET /api/v1/graph` cung cấp đồ thị đã lọc.

| Mode | Phần bổ sung |
| --- | --- |
| `keyword` | Khớp chính xác và xếp hạng toàn văn PostgreSQL. |
| `hybrid` | Hợp nhất thứ hạng với cosine pgvector, đặc trưng từ và trigram cục bộ 256 chiều. |
| `kg` | Từ hai kết quả đầu, đi tối đa hai cạnh phụ thuộc. Tăng điểm cho tool duy nhất mà skill yêu cầu khi cả hai cùng khớp. |
| `graphrag` | Mở rộng thêm quan hệ bằng chứng, phiên bản trước, trùng lặp và xung đột. Bản này dùng truy xuất theo quan hệ, không sinh câu trả lời bằng LLM. |

Atlas hiện tìm ba tham chiếu bằng `hybrid` theo tiêu đề. [Ablation](../backend/tests/sovereign/test_ablation.py) dùng nguyên văn câu hỏi, giới hạn năm kết quả và yêu cầu tìm đủ tool trước khi chấm workflow. Tách riêng phép đo này khỏi E2E trình duyệt và kiểm thử trực tiếp 40 workflow. Xem [số liệu và giới hạn](acceptance.md).

**Kết quả bản 1e7d403.** Trên 32 câu đã dùng để điều chỉnh truy xuất, số câu tìm đủ tool lần lượt là 25, 30, 32 và 32. Trên 8 câu mới cần hai tool, kết quả là 3, 5, 5 và 5. Xem [từng tình huống](benchmarks/ablation.md), gồm các câu còn thiếu OCR, Gmail hoặc kiểm tra rủi ro.

**Phạm vi triển khai.** Kiến trúc hướng đến VPC riêng hoặc on-premises. Staging dùng một tài khoản demo qua SSH. Hai nhóm quyền trong benchmark được tạo riêng bằng dữ liệu giả lập. Kênh gửi, OCR và dữ liệu nghiệp vụ đều ở chế độ thử. Chưa xác nhận triển khai tại ngân hàng, kết nối hệ thống thật hoặc khả năng chịu tải đồng thời.
