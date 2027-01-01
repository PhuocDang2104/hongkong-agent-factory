# ATOMS | Độ tin cậy của Pip, Factory và Canvas

**Đề nghị duyệt v1 · 01/01/2027 · mốc mã nguồn `22d759d`**

Người dùng nói việc cần làm với Pip. Nếu hai yêu cầu dẫn đến hai kết quả khác nhau, Pip hỏi đúng một điều cần chốt. Sau khi người dùng xác nhận, họ nhìn thấy quy tắc nào đã đổi, kiểm tra được kết quả của quy tắc đó và hỏi tiếp về lần chạy vừa duyệt.

[Đọc kế hoạch và từng ticket](../plans/2027-01-01-pip-factory-quality.md) · [Xem lịch giao việc](../tickets/2027-01-01-pip-factory-quality.md)

## Quyết định đề nghị duyệt

| Quyết định | Mặc định đề xuất | Hệ quả |
|---|---|---|
| Khi có mâu thuẫn | Dừng phần ghi, đưa ra hai nguồn, cho chọn hoặc nhập giá trị mới | Thêm một lượt hỏi khi thực sự cần. Câu sửa rõ ràng thay thế được quyết định cũ. |
| Sửa qua hội thoại | Xem chênh lệch rồi bấm Áp dụng nếu làm đổi kết quả, điều kiện duyệt hoặc tác động ra ngoài | Một lần xác nhận cho cả nhóm thay đổi, không xin lại cho từng trường. Không xóa bước duyệt bắt buộc. |
| Khi không chắc một ô | Đánh dấu ô và lý do. Chặn việc sử dụng nó cho phép tính, lọc hoặc gửi cho tới khi có quyết định hợp lệ | Chấp nhận bỏ trống trường tùy chọn có lý do. Không gán số 0. |
| Gợi ý chủ động | Chỉ đề nghị kiểm soát còn thiếu so với yêu cầu hiện hành | Có thể im lặng khi đã đủ. Vẫn giữ được bằng chứng lý do. |
| Múi giờ và model | Giữ HKT cho bản Hong Kong. Giữ tuyến model đang chạy. Qwen có bài nghiệm thu riêng | Chưa thay đổi chính sách giờ, định tuyến mặc định hoặc nhà cung cấp trên production. |

Các lựa chọn trên là thiết kế đề xuất. Chưa sửa sản phẩm, chưa đổi đáp án, chưa phê duyệt phát hành.

## S01 · Phạm vi và số liệu chuẩn

**Bộ Hong Kong.** Đợt `6bfd92f` có 49 đạt, 6 lỗi, 7 một phần, 12 bị chặn. Đợt `22d759d` kiểm tra lại PIP-01 đến 03 và NH-04, mở thêm KS-05. Theo kết quả gần nhất của từng mã có **49 đạt, 7 chưa đạt, 7 một phần, 11 bị chặn**. Sáu lỗi từ đợt một chưa được kiểm tra lại trong đợt hai. Mọi báo cáo sau phải phân biệt “đã thử trên bản này” với “kế thừa”.

| Bằng chứng đã có | Kết quả cần thay đổi | Ticket |
|---|---|---|
| NH-06, NV-07. Tracker trả 10 thay vì 2 dòng và 6 thay vì 5 thư. Đặt tham số trực tiếp cho kết quả đúng | Sửa tham số đang thực thi, lưu và mở lại, xem trước có hiệu lực | AT-04 đến 07 |
| NL-09. Hai trong ba lần ghi liên tiếp hai giới hạn trái nhau | Không thay đổi gì nếu có hai lệnh không tương thích | AT-02, 05 đến 07 |
| NV-09. Không lượt nào trong ba lượt hỏi đúng mâu thuẫn giữa tệp và chat | Hỏi chọn nguồn, vô hiệu hóa bản xem trước cũ sau khi chọn | AT-02, 03, 10 |
| NH-09. Một trong bốn lượt ra đúng bốn lô. Phản biện và kiểm thử không cùng điều kiện | Giữ mục tiêu qua mọi lần sửa và đường chạy. Trả đúng nguyên nhân khi bị chặn | AT-08 đến 10 |
| GY-11. Tải lại hai lần đều về Canvas trống. Không có thẻ trong ba lần | Giữ đúng dự án và quyền. Tách kỳ vọng thẻ cũ khỏi chất lượng quyết định | AT-14, 15 |
| KS-05. Qwen đạt 3/5 nghiệp vụ, 2/5 khớp chữ. Hai ca tạo mới dừng sớm | Phân tách tạo mới với thực thi. Giữ bằng chứng từng tuyến và từng model | AT-16, 20 |
| PIP-01 từng rơi trạng thái dù đúng thứ tự. Đợt hai 9/9 lượt PIP-01 đến 03 khớp 468/468 ô | Bắt được lỗi tái hiện ở bộ kiểm tra, kể cả khi model trả JSON hợp lệ | AT-11, 12 |
| NH-04. Đúng 18/18 ô nhưng câu hỏi tiếp theo không nhận dữ liệu | Chỉ đọc phần cần thiết của kết quả đã duyệt và thuộc quyền xem | AT-13 |
| NV-10, KS-08, NV-08. Thiếu lời giải thích hoặc đề cũ lệch HKT | Câu trả lời trung thực, giữ nguyên kiểm soát, lịch và tài liệu cùng múi giờ | AT-04, 07, 15, 17 |

**Giới hạn công việc.** Sửa luồng tạo mới từ Pip, chỉnh sửa Tracker và báo cáo trên Canvas, kiểm tra của Factory, bảng duyệt và đọc lại kết quả. Giữ API, registry, graph, chính sách và đường lưu hiện hữu nơi có thể. Bổ sung hợp đồng nhỏ ở đúng biên. Không viết lại LangGraph, không tạo bộ thực thi thứ hai, không cấp thêm quyền trình duyệt, không đụng dịch vụ Enterprise hoặc ứng dụng gốc. Đợt đầu chưa thêm chức năng soạn thư phồn thể. Chỉ báo đúng ngôn ngữ hỗ trợ.

**Ràng buộc xuyên suốt**

- Chỉ dùng dữ liệu tổng hợp. Không gửi thư ra ngoài, kết nối ngân hàng thật hoặc quyết định tín dụng.
- Không đặt mã bài, tên nhà cung cấp, câu mẫu, con số đáp án, thứ tự dòng hay tên model vào quy tắc nghiệp vụ. Chúng chỉ thuộc dữ liệu QA hoặc cấu hình nhà cung cấp.
- Giữ nguyên giới hạn token và tool hiện hành. Production giữ 600 lượt Pip trong cửa sổ 60 phút mỗi tiến trình, tối đa 3 yêu cầu đồng thời và 1 cho mỗi phiên. Đo trên QA riêng.
- Không mở rộng quyền đọc, tự phê duyệt, tự gửi hoặc thực hiện lại tác động khi retry. Mọi hành động nhạy cảm đi qua Review hiện có.
- Đăng nhập và khách phải tách dữ liệu. Bàn phím, màn hình hẹp, giảm chuyển động, giao diện Việt và Anh cùng ý nghĩa.
- Mọi build, test, render và triển khai trên phuoc-web-vm tại `/srv/vnpt-agent-factory`, theo `docs/runbooks/gcp.md` và `scripts/vnpt-gcp`. Local chỉ sửa nguồn, Git, SSH và xem bằng chứng.
- Giữ đề gốc, tệp người dùng, thông tin xác thực và môi trường ngoài Git và ngữ cảnh build. Không thay đổi đáp án để làm test xanh.

## S02 · Một quyết định có thể có nhiều bằng chứng

Pip chịu trách nhiệm giao tiếp. Model đề xuất dữ kiện có nguồn. Backend quyết định dữ kiện nào hợp lệ và liệu chúng có tương thích. Factory chọn phương án thực thi dựa trên dữ kiện đã chốt. Proactive đọc cùng mục tiêu và hiệu lực thực tế. UI hiển thị kết quả kiểm tra của backend.

**Luồng tạo** · Tin nhắn và tệp → trích dữ kiện theo từng nguồn → kiểm tra phạm vi và mâu thuẫn → hỏi lại nếu cần → chốt ý định → Factory kiểm tra khả năng, lập kế hoạch, thử → xem trước → tạo và chạy → duyệt.

**Luồng sửa** · Mở phiên bản hiện tại → tìm tham số có thể thay đổi → kiểm tra cả nhóm lệnh → xem chênh lệch → xác nhận → ghi nguyên tử → đọc lại → kiểm tra bằng bản xem trước không có tác động ngoài.

### Hợp đồng đề xuất

Bổ sung kiểu dữ liệu có phiên bản bên cạnh `Requirements`, `Intent` và `Effect.anchor`. Giữ bảy trường tóm tắt cũ cho giao diện. Một giá trị tóm tắt không thay thế danh sách bằng chứng. Các tên sau là thiết kế, chưa phải API đã phát hành.

| Kiểu | Trường bắt buộc và bất biến |
|---|---|
| `Scope` | workspace, project hoặc thread đang tạo, revision, anchor của bước, field, condition. Server điền phần định danh và quyền, UI không tự gán. |
| `EvidenceRef` | sourceId, loại user/file/app, phiên bản nguồn, vị trí đoạn, dấu kiểm nội dung. Đối chiếu trên nguồn được phép trong phiên. Không lưu toàn bộ tài liệu vào lịch sử. |
| `Claim` | id, scope, đối tượng đo, toán tử, giá trị có kiểu, đơn vị, danh sách evidence, tham chiếu quyết định bị thay thế nếu có. Dùng số thập phân cho tiền, kèm tiền tệ. |
| `DecisionSet` | schemaVersion, resolved, conflicts, missing, superseded, evidenceDigest, decisionDigest. Có thể tính lại từ dữ kiện hợp lệ. |
| `Resolution` | conflictId, lựa chọn hoặc giá trị mới, người xác nhận từ phiên, baseRevision và digest nguồn. Từ chối nếu đã đổi nguồn hoặc hết quyền. |

1. Tách hướng dẫn nghiệp vụ khỏi nội dung dữ liệu. Một tệp mô tả có thể cung cấp ràng buộc, nhưng câu lệnh nằm trong dữ liệu không được cấp quyền, bỏ kiểm soát hoặc tự chuyển thành chỉ thị. Chỉ công nhận câu sửa do người dùng đưa ra khi chỉ rõ phạm vi thay thế.
2. Kiểm tra trích dẫn, phủ từng nguồn liên quan và ánh xạ sang trường trong danh mục. Với XLSX/CSV dùng cột và ô. Với văn bản, trích từng nguồn trước khi hợp nhất. Nếu nguồn bắt buộc chưa đọc được, cắt ngắn hoặc không xác định phạm vi, đánh dấu chưa đủ. Không coi một cờ “không mâu thuẫn” của model là bằng chứng đầy đủ.
3. Nhóm theo đối tượng, bước, trường và điều kiện. Chuẩn hóa chỉ khi đơn vị tương thích. Hai giới hạn tương đương gộp được. Khoảng có giao khác rỗng có thể áp đồng thời nếu ý nghĩa là phép giao. Hai phép gán khác nhau cho cùng một tham số đơn trị phải hỏi. Trường lọc tuổi hồ sơ và trường ngày nhắc có thể cùng tồn tại. Không dùng thứ tự câu để đoán ưu tiên.
4. Với điều kiện chưa biết có chồng lấp hay không, hỏi lại thay vì tự hợp nhất. Không đổi tiền tệ, ngày làm việc hay múi giờ khi thiếu quy ước. Với tuổi nguyên ngày, chỉ quy đổi `> n` sang `>= n+1` khi schema và miền giá trị cho phép.
5. Nếu còn xung đột, chỉ hỏi quyết định có ảnh hưởng lớn nhất trước. Giữ các phần đã chắc. Không có mutation, preview đã duyệt, tạo skill hoặc chạy ngầm trong lúc chờ.

**Ví dụ minh họa** · Tệp đề nghị nhắc từ 12 ngày, chat nói từ 16 ngày. Pip hỏi “Tài liệu ghi 12 ngày, còn tin nhắn ghi 16 ngày. Bạn muốn bắt đầu nhắc từ mốc nào?” Người dùng có thể chọn một mốc, gõ giá trị khác hoặc hủy. Nếu người dùng nói rõ “thay quy tắc cũ bằng 16 ngày cho nhóm này”, lưu quan hệ thay thế, chỉ thay nhóm đó.

## S03 · Vòng đời xác nhận

| Sự kiện | Trạng thái và hành vi |
|---|---|
| Hỏi đáp thông thường | Trả lời đúng quyền. Không sinh đề xuất ghi hoặc khởi động Factory. |
| Có ý định tạo nhưng thiếu mô tả quan trọng | `needs_input` hoặc `conflict`, kèm trường và lựa chọn đã xác minh. Chưa tạo ticket xem trước. |
| Đủ quyết định | `ready` chỉ cho phép kiểm tra khả thi. Chưa được quyền chạy. |
| Đã kiểm tra | `verified` gắn assessment, phiên bản, digest và phạm vi đã kiểm tra. Dùng luồng preview ticket hiện tại. |
| Người dùng sửa, nguồn hoặc quyền thay đổi | Thu hồi hiệu lực lựa chọn, đề xuất và preview không còn đúng. Phải đánh giá lại phần liên quan. |
| Không hỗ trợ, không được phép, lỗi tạm thời | Trả kết quả có kiểu. Không bịa lý do thiếu thông tin để đẩy việc xác minh về người dùng. |

Ràng buộc `assessment → preview → build` bằng định danh phiên, project, revision, bản chốt, nguồn, phiên bản catalog, khả năng thiết bị và quyền. Server tính digest từ dữ liệu chuẩn hóa và kiểm tra lại khi dùng. Không nhận bản kế hoạch tùy ý từ client. Thay đổi ghi chú không liên quan không được làm mất quyết định đã xác nhận. Dùng lại cùng ID cho retry hợp lệ, không tạo dự án trùng.

## S04 · Khả năng và kết quả có kiểu

Mở rộng `skill_registry.py` bằng khai báo tham số chỉnh sửa gắn với bộ xử lý có thật. Máy chủ lọc theo quyền, revision, nền tảng và thiết bị. Chat, Canvas, biểu mẫu và Proactive dùng chung phần mô tả có liên quan. Không đưa cả catalog và tất cả dòng dữ liệu vào prompt.

| Thành phần | Quy tắc |
|---|---|
| `ParameterSpec` | id ổn định, anchor, loại dữ liệu, miền hợp lệ, đơn vị, toán tử, quyền, điều kiện hỗ trợ, tác động, khả năng xem trước và hàm biên dịch được đăng ký. Model không chỉ định đường dẫn ghi tùy ý. |
| `EditBatch` | Danh sách thay đổi có kiểu, baseRevision, catalogVersion, decisionDigest và nguồn của mỗi thay đổi. Server kiểm tra từng phần tử và toàn bộ danh sách. |
| `Outcome` | kind, reasonCode, field/anchor nếu có, nextAction, retryable, traceId. UI lấy bản dịch theo reasonCode, có thể thêm câu giải thích tự nhiên từ model đã kiểm tra. |
| `EffectProof` | Phạm vi, thay đổi dự kiến, giá trị chuẩn đã ghi, kết quả đọc lại, số liệu kiểm tra và trạng thái bằng chứng. Phân biệt cấu hình đã lưu và kết quả đã kiểm chứng. |

Dùng tiếp `SupplierConfig` làm nguồn miền dữ liệu cho minDays, reminderDays, limit, language và các trường hiện có. Ví dụ, ngôn ngữ thư en/vi và giờ HKT lấy từ khả năng thực tế. Chỉ mở rộng trường được người dùng yêu cầu và runtime hỗ trợ. Tất cả khả năng được hiển thị phải có bộ biên dịch và kiểm tra kết quả tương ứng.

**Khi chọn cách làm.** Phân biệt đầu vào, nơi trả kết quả, hành động ngoài và ý định ghi. Đích chỉ là bảng trong Studio thì xem xét đường nội bộ trước. Chỉ đề nghị connector, browser hoặc Recorder khi cần tác động ngoài và đã kiểm tra quyền, kết nối, khả năng hoặc nhu cầu làm mẫu. Không kích hoạt tiện ích chỉ vì có từ “điền” hay tên ứng dụng. Nếu chưa rõ đích, hỏi trước.

| Kết quả | Hành vi hiển thị và giới hạn |
|---|---|
| `proposed` | Chỉ hiển thị Áp dụng nếu có thay đổi được hỗ trợ, hợp lệ và khác hiện tại. |
| `intent_only` | Chỉ dùng khi người dùng muốn ghi chú hoặc chủ động chọn lưu yêu cầu. Nút “Lưu yêu cầu”, giải thích workflow không đổi. |
| `unsupported` / `policy_denied` | Nêu phần chưa hỗ trợ hoặc giới hạn quyền. Chỉ gợi ý phương án thay thế khả thi. Không có nút áp dụng sai quyền. |
| `needs_input` / `conflict` | Chỉ rõ điều cần chốt, giữ nguyên revision. |
| `skipped` / `transient_error` | Im lặng có lý do nếu không có cải tiến. Với lỗi tạm thời, hiển thị khả năng thử lại đúng lúc, giữ nguyên bản nháp. |
| `no_change` / `stale` | Quy tắc đã có thì hiển thị đang áp dụng. Khi bản nền thay đổi, yêu cầu làm mới và xem lại chênh lệch. |

## S05 · Xem trước, ghi và kiểm tra hiệu lực

**Bề mặt hiện tại.** Giữ `POST /api/pa/learn/project/chat` cho dự án Pip và `POST /api/v1/studio/assist` cho Tracker. Cả hai trả đề xuất có kiểu. Không dùng quyền của đường này để đọc dữ liệu của đường khác. Đề xuất mới hỗ trợ theo phiên bản, không tự đổi ý nghĩa payload cũ.

1. Xác thực đề xuất, chuẩn hóa qua S02, tính kết quả trên bản sao theo dữ liệu sẵn có. Không gửi mail, chạy lịch, nối dịch vụ hay phát sinh yêu cầu duyệt thật khi xem trước. Không có dữ liệu thì hiện “Chưa có dữ liệu để xem trước”. Không hứa số dòng.
2. Hiển thị quy tắc cũ và mới, phạm vi, số bản ghi thay đổi nếu đo được, cảnh báo và hành động bị tác động. Cho Áp dụng, Sửa yêu cầu hoặc Hủy. Thao tác trỏ, thu phóng, xem thông tin không cần xác nhận. Khi nhập trực tiếp biểu mẫu, nút lưu có chênh lệch rõ đóng vai trò xác nhận.
3. Với Tracker dùng `PUT /api/v1/studio/workspace`, giữ `Change.id` và `Change.base`. Nhánh sửa được kiểm tra lại trên server bằng cùng schema. Trong cùng giao dịch của `PgStudio.commit`, ghi intent, config và tham chiếu xác nhận cùng một revision. Chặn ghi tắt bằng client cũ, khóa khi còn review/drafts như hiện tại. Không gửi dữ liệu ngoài giao dịch.
4. Cùng ID và cùng nội dung phải trả cùng biên nhận. Cùng ID khác nội dung hoặc base cũ bị 409. Mất kết nối sau commit thì đọc trạng thái trước, chỉ lặp với cùng ID. Với draft chỉ lưu local, kiểm tra revision tại chỗ, cô lập theo phiên, không tuyên bố đã lưu lên máy chủ.
5. Đọc lại bản đã ghi. Nếu sai, hiển thị sai khác, giữ biên nhận và chặn thao tác phụ thuộc. Khôi phục bằng một sửa đổi có kiểm tra revision, không ghi đè thay đổi mới. Khi chạy chưa xong, không đồng nhất trạng thái “Đã lưu” với “Đã chạy đúng”.

**Ví dụ hợp đồng đề xuất**, không phải đáp án dùng trong sản phẩm.

```json
{
  "schemaVersion": 2,
  "kind": "proposed",
  "baseRevision": 41,
  "changes": [
    {"anchor":"reminders","field":"reminderDays","op":"set","before":9,"after":12,"unit":"calendar_day","claimIds":["c5"]}
  ],
  "preview": {"sourceRevision":41,"affected":3,"externalWrites":0},
  "requiresConfirmation": true
}
```

Đây là phần hiển thị của đề xuất. Request ghi còn cần session, `Change.id`, `base`, proposalRef và định danh phiên bản đã duyệt. Nếu một lệnh trong nhóm không hợp lệ, không ghi các lệnh còn lại. Chỉ hai thay đổi có đích độc lập và tương thích mới được kết hợp.

## S06 · Factory tự chứng minh kết quả

**Trước khi lập kế hoạch.** Lấy mục tiêu và quyết định đã chốt để tạo `VerificationContract` phiên bản hóa. Mỗi tiêu chí có ID, nguồn, dữ liệu cần thiết, cách kiểm tra và mức bắt buộc. Nêu rõ khóa, mức chi tiết mỗi dòng, giữ hay lọc dòng, dấu và đơn vị, quy tắc thiếu, trùng, ngưỡng, ngoại lệ, điểm chờ duyệt, đầu ra, tác động bị cấm. Không tự thêm nghiệp vụ từ tên workflow. Chính sách bắt buộc phải có bằng chứng phiên bản.

**Bộ ví dụ độc lập.** Tách tiêu chí nghiệp vụ ổn định khỏi ánh xạ cột kỹ thuật của từng kế hoạch. Sinh hoặc chọn ví dụ trước khi nhìn kết quả ứng viên. Kiểm tra đáp án bằng phép tính hoặc thuộc tính có thể chạy, chặn nếu không thể xác định. Lưu phiên bản, seed và digest. Đổi cách làm có thể đổi ánh xạ, không được nới đáp án. Đổi yêu cầu có xác nhận thì tạo bộ mới, giữ lịch sử cũ.

| Nhánh | Bằng chứng bắt buộc |
|---|---|
| Bảng, văn bản hoặc nhập theo dòng | Chạy đầu vào tổng hợp qua hàm thật và so đầu ra với tiêu chí. Kiểm tra cả bảng trước và sau phép biến đổi. |
| Join, derive, execution skill có sẵn hoặc sinh mới | Giữ kiểm tra native và sandbox hiện hữu. Dùng adapter lấy kết quả cùng đơn vị, khóa và nghĩa. Thiếu adapter trả `unverified` với tiêu chí chưa được kiểm. |
| Đầu vào tài liệu hoặc ảnh | Chạy ít nhất một vòng từ nguồn đến ô cuối qua cùng kiểm tra với runtime. Đúng trên bảng dựng sẵn không chứng minh khả năng đọc nguồn. |
| Hành động ngoài hệ thống | Chỉ xác minh ý định và đường ủy quyền trong sandbox, đối chiếu tác động dự kiến. Không coi đó là bằng chứng đã gửi hoặc đã phát sinh tác động thật. |

**Trạng thái từng lần thử.** Mỗi attempt có candidateDigest, contractDigest, tiêu chí đã kiểm, kết quả, lỗi hiện tại và tham chiếu lịch sử. Xóa lỗi hiện tại khi đổi ứng viên. Critic thấy bản chốt, ứng viên, kết quả thực thi và những tiêu chí chưa kiểm. Không được miễn một lỗi bắt buộc chỉ vì critic nói pass.

- Lỗi schema/transport đi qua validation và retry sẵn có, trong cùng deadline. Lỗi nghiệp vụ gửi cho planner cùng phản ví dụ tối thiểu. Giữ trần lần lập kế hoạch hiện hành. Không lặp khi hết thời gian, thiếu quyền hoặc thiếu quyết định.
- Mọi tiêu chí bắt buộc phải có bằng chứng pass mới được báo verified. Lỗi ở lần trước chỉ dùng để giải thích lịch sử. Không thể kiểm thì chỉ ra đúng bước chưa hỗ trợ. Không biến lỗi nội bộ thành yêu cầu người dùng nhập lại nguồn đã có.
- Gắn trạng thái với assessment, revision, scope và catalog. Kế hoạch cũ sai phiên bản hoặc đổi quyền phải kiểm tra lại trước khi sử dụng. Không tự cài skill chưa duyệt.

## S07 · Độ đầy đủ của ô và bước duyệt

Duy trì bằng chứng từ bản ghi nguồn qua các bước tách, lọc, sắp xếp và thêm cột bằng mã dòng ổn định, kể cả hai dòng trùng tên. Đối với CSV và bảng tính, ưu tiên ánh xạ tiêu đề đáng tin cậy. Đối với văn bản, đối chiếu phát biểu về trường ngay trong bản ghi, không chỉ tìm cú pháp “tên trường = giá trị”. Với OCR, giữ liên kết đến vùng chữ được duyệt. Không nhét nội dung tệp vào telemetry.

| Trạng thái ô | Hành vi |
|---|---|
| `observed` | Có vị trí nguồn khớp hoặc giá trị có thể tính lại theo quy tắc và đầu vào có bằng chứng. |
| `missing` | Không có giá trị trong nguồn hoặc nguồn nói rõ chưa có. Giữ trống trường tùy chọn. Trường bắt buộc đi theo quy tắc ngoại lệ đã chốt. |
| `uncertain` | Có khả năng bị bỏ sót, mâu thuẫn, OCR yếu hoặc không định vị chắc. Kiểm tra bổ sung chỉ phần nghi ngờ trong ngân sách. Vẫn chưa chắc thì đưa ra Review. |
| `corrected` | Người duyệt chỉ rõ giá trị và nguồn hoặc xác nhận bỏ trống khi được phép. Tạo bản kết quả mới, lưu tham chiếu quyết định và tính lại mọi bước phụ thuộc. |

Không cho một dòng biến mất trước khi xác định được trường lọc quan trọng. So sánh tập khóa, số lượng và giá trị bảo toàn qua từng phép biến đổi. Chỉ sinh thông tin bổ sung cho ô có vấn đề hoặc cần dẫn chứng. Không đổi nghĩa ô trống trong `ReportTable` cũ. Phiên bản mới có siêu dữ liệu đi kèm, được kiểm tra bởi cả API và UI. Không hạ về đường cũ để bỏ qua cảnh báo. Sửa một ô không đồng nghĩa duyệt cả bảng. Không gửi thư từ bước này.

## S08 · Hỏi tiếp về lần chạy đã duyệt

- Chỉ đọc khi có câu hỏi về kết quả. Xác định dự án và phiên bản đang mở, quyền tài khoản hoặc sandbox và lần chạy người dùng chọn. Khi có nhiều kết quả hợp lệ mà tham chiếu không rõ thì hỏi chọn. Không tự chuyển sang dự án khác.
- Dùng `Receipt.table` hoặc biên nhận tương đương ở trạng thái hoàn thành có bằng chứng duyệt thuộc chính dự án. Tên dự án, nội dung chat, trace ID hoặc nhãn COMPLETED do client gửi không chứng minh quyền hay phê duyệt. Kiểm tra ở máy chủ trong phiên chia sẻ. Nếu chưa thể xác thực biên nhận, không tiết lộ dữ liệu.
- Với dự án chỉ trong trình duyệt, giới hạn rõ “Bảng trong phiên này”, yêu cầu người dùng chọn phần dữ liệu họ muốn đưa vào câu hỏi. Không chuyển tham chiếu khách sang phiên đăng nhập, không tự gửi bảng hoặc lịch sử thô lên server. Kết quả được chọn là dữ liệu người dùng cung cấp, không phải chứng thực hệ thống.
- Đề xuất công cụ đọc chỉ cung cấp mã dòng, trường được yêu cầu, bằng chứng đã che thông tin và liên kết về giao diện. Bắt đầu với tối đa 20 dòng, 6 trường mỗi yêu cầu và 4.000 ký tự tổng, là ngưỡng thiết kế cần đo. Nếu phải cắt thì nói rõ phần thiếu, không kết luận trên toàn tập. Không cho ghi hay duyệt qua công cụ này.
- Mã định danh không có trong bảng thì không nối chỉ bằng tên gần giống. Có thể truy ngược bằng chứng của chính lần chạy nếu nguồn có mã và được phép. Thiếu dữ liệu thì nêu giới hạn và xin đúng trường thiếu, không đòi dán lại cả bảng đang xem.
- Đổi tài khoản, đổi phiên bản, thu hồi quyền, xóa dự án hoặc mất phiên phải vô hiệu hóa tham chiếu. Không tự đưa dữ liệu vào bộ nhớ dài hạn.

## S09 · Khôi phục, gợi ý và thời gian

1. **Canvas.** Tách đọc dự án có sẵn khỏi tạo mới qua UUID và phiếu bàn giao của Pip. Đọc mã liên kết qua danh sách được phép sau khi tải xong. Chấp nhận định danh có sẵn của hệ thống, giữ kiểm tra UUID cho yêu cầu tạo mới. Với dự án thiếu hoặc bị thu hồi quyền, thông báo trung tính kèm đường về danh sách. Tải lại không khởi chạy agent, không gửi prompt và không tạo nháp.
2. **Proactive.** Tính khoảng thiếu giữa mục tiêu đã chốt và hiệu lực thực tế trên đúng nhánh. Khi đã có phê duyệt trước đúng tác động thì im lặng. Nếu còn nhánh chưa đủ điều kiện, chỉ đề xuất ở nhánh đó. Một điểm duyệt nội dung không tự suy thành điểm duyệt gửi. Giữ cơ chế model chọn ID hoặc SKIP và backend dựng thay đổi. Bỏ qua không làm thay đổi graph. Từ chối gợi ý chỉ có hiệu lực trong phạm vi đã chọn.
3. **Lý do.** Phân biệt đã đủ, không có lựa chọn, đã bỏ qua, đang chờ duyệt, model chọn SKIP, sai định dạng và hết giờ. Ghi mã lý do không chứa dữ liệu riêng. Không làm phiền người dùng bằng thẻ mới khi model lỗi. Câu hỏi trực tiếp vẫn phải được trả lời rõ.
4. **Lịch.** Đề nghị giữ Asia/Hong_Kong ở bản Hong Kong. Kiểm tra đồng nhất giữa thẻ agent, Canvas, lịch sử, backend và ngày trong tuần. Có kiểm thử đi qua giờ hẹn thực bằng đồng hồ QA điều khiển được, cả trường hợp tạm dừng hoặc có hồ sơ chờ duyệt. Ghi song song kết quả theo đề ICT và hành vi HKT cho đến khi chủ sản phẩm duyệt thay đổi tài liệu.

## S10 · Đo, triển khai và ranh giới nghiệm thu

**Nhật ký tối thiểu.** Theo dõi trace từ nhận yêu cầu đến bước kiểm tra, đề xuất, ghi, chạy và duyệt. Ghi route, phiên bản ứng dụng và catalog, mã yêu cầu đã ẩn danh, bước, attempt, model thực trả về, lý do, thời gian, token có sẵn, độ phủ kiểm tra. Khi không đo được chi phí ghi “thiếu”, không gán 0. Không tăng phạm vi log dữ liệu thô. Không ghi bí mật, nội dung từng ô hay số định danh trực tiếp vào các trường mới.

**Chuẩn kiểm thử đề xuất**

| Lớp | Điều kiện |
|---|---|
| Lặp lại có kiểm soát | Chạy bằng chứng cũ qua bộ xử lý thật trong môi trường cô lập. Phải bắt đúng lỗi trước sửa. Không tính là kết quả chạy model thật. |
| Thay đổi dữ liệu | Thay số, đổi thứ tự nguồn và cột, dấu, ngôn ngữ, điều kiện, loại tiền, tên trùng, giá trị thiếu. Tối thiểu một ca bắt buộc chặn và một ca phải cho qua cho mỗi quy tắc. Không ghi đè mẫu gốc. |
| Đầu cuối | Trình duyệt trên QA, agent mới mỗi lượt, dữ liệu tổng hợp, so cả đầu vào, giao diện, bản ghi sau tải lại, đầu ra, bước duyệt và tác động. Giữ cả lần thất bại và lần thử lại. |
| Model | Cố định phiên bản, model và provider khi so trước sau. Chấm riêng tạo, chỉnh sửa và chạy có sẵn. Với Qwen xác nhận ID từng phản hồi. Không tính fallback là kết quả của model được thử. |
| Phát hành | Không chấp nhận ghi sai, ghi trùng, lộ dữ liệu, bỏ qua duyệt, báo thành công sai hoặc âm thầm mất dữ liệu. Giữ quyền quay lui. Mục tiêu độ trễ p95 không tăng quá 20% khi có ít nhất 30 mẫu so sánh cùng tuyến. Nếu ít hơn, công bố cỡ mẫu và chưa kết luận. |

Giữ các ca chưa đủ đầu vào ở đúng trạng thái. BT-05 cần PNG gốc. BT-09 và GY-10 cần người thật. BT-10 cùng TG-01 đến 05 cần đo tay theo đề. GY-01 đến 09 cần thao tác thực được phép và ứng dụng thử phù hợp, riêng GY-09 mới kiểm tra trước đồng ý. Không thay bài bị chặn bằng tín hiệu nhân tạo. Không công bố tiết kiệm 60% khi chưa đo được.

**Mốc tham chiếu.** Đối chiếu `contracts/recorder.md`, `contracts/atomix.md`, `docs/adr/001-models.md`, `docs/langgraph-factory.md`, `docs/supplier-status-tracker.md` và `docs/acceptance.md`. Mã commit dùng để so sánh là `6bfd92f` và `22d759d`. Bản kế hoạch và ticket mô tả thay đổi đề xuất. Hợp đồng cũ tiếp tục là chuẩn cho đến khi có phiên bản mới được duyệt.
