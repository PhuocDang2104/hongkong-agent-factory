# ATOMS | Bảng giao việc và quyết định

**Bản đề nghị duyệt · 01/01/2027** · [Spec](../specs/2027-01-01-pip-factory-quality.md) · [Kế hoạch chi tiết](../plans/2027-01-01-pip-factory-quality.md)

## Chốt phạm vi

**Đề nghị ưu tiên P0.** Giữ nguyên quy trình nếu yêu cầu chưa rõ. Từ chối đề xuất không có thao tác thật. So đầu ra theo tiêu chí đã chốt trước khi tin thông báo thành công. Xử lý sớm lỗi mở Canvas trên nhánh độc lập, chờ mốc tích hợp P1 để không lẫn các bản đang duyệt.

| Mốc | Khối lượng | Đầu ra để review |
|---|---|---|
| P0 | 14 ticket, 34 ngày công | Kiểm tra cùng nguồn, chỉnh sửa có hiệu lực, kiểm thử nghiệp vụ và tính đầy đủ từng ô. Nghiệm thu ở AT-19. |
| P1 | 6 ticket, 13 ngày công | Đọc lại kết quả, khôi phục Canvas, Proactive, múi giờ và quyết định model riêng. Nghiệm thu ở AT-20. |
| Tổng | 20 ticket, 47 ngày công trực tiếp | Hai ứng viên tách biệt. Chưa tính tuyển người thử, chờ dữ liệu, phê duyệt hoặc sự cố nhà cung cấp. |

**Giả định ước lượng.** Đây là ngày làm việc, D1 là ngày bắt đầu sau khi duyệt. Bốn vai trò có thể làm độc lập và review chéo. 17 ngày là lịch sớm nhất theo phân công bên dưới. Cộng dự phòng tích hợp và review 20–30% cho toàn bộ 47 ngày công, nên dự trù khoảng 57–62 ngày công, 21–23 ngày làm việc với đủ bốn vai trò. Với hai người, riêng tải công việc đã cần khoảng 29–31 ngày làm việc, chưa kể phụ thuộc. Cần ước lượng lại sau D2 và sau khi AT-11 xác nhận độ khó của kiểm tra ô.

| Vai trò đề nghị | Phụ trách | Tải trực tiếp |
|---|---|---|
| A | Backend Pip, quyết định, xác thực, giao dịch và dữ liệu kết quả | 12 ngày |
| B | LangGraph Factory, bài kiểm thử nghiệp vụ, lựa chọn model và Proactive | 12 ngày |
| C | Studio full-stack, kiểu tham số, UX xác nhận, phục hồi và lịch | 11 ngày |
| D | Kỹ sư backend chất lượng dữ liệu, kiểm thử tự động, đo đạc, phát hành | 12 ngày |

## Lịch đề xuất

| Khoảng | Việc song song | Điều kiện đi tiếp |
|---|---|---|
| D1–2 | A làm 02, C làm 04, D làm 01. B review kiểu dữ liệu và ranh giới. | Chốt nguồn, cách nhận biết xung đột, định danh trường, quyền và cách chấm. |
| D3–5 | A làm 03. B làm 08. C làm 05 và 14. D làm 11. | Trình diễn bằng test thất bại trước sửa. Chứng minh không cấp preview khi còn mâu thuẫn. |
| D6–8 | A làm 06. B làm 09. C làm 12, 17. D làm 18. | Ghi nguyên tử, có cảnh báo ô và trace từng lần thử. P1 giữ nhánh riêng. |
| D9–11 | C làm 07. B làm 10 rồi bắt đầu 15. A bắt đầu 13. | Ghép ứng viên P0 gồm AT-01..12 và 18. Không lấy các nhánh 13–17. |
| D12–13 | D làm 19. A kết thúc 13. B kết thúc 15 và bắt đầu 16. | Chốt biên bản P0 độc lập. Lỗi chặn phát hành quay về ticket sở hữu. |
| D14–15 | B hoàn tất 16. Nhóm so ảnh, API, kết quả và lý do từ chối. | Chốt tập ứng viên P1, giữ nguyên model mặc định. |
| D16–17 | D làm 20. A, B, C review chéo và ưu tiên sửa sai lệch. | Bảng 74 mã, biên bản đề nghị hoặc từ chối phát hành P1, quyết định provider riêng. |

**Đường găng.** Với bốn vai trò trên, AT-02 → 03 → 06 → 07 → 19 và AT-01 → 11 → 18 → 07 → 19 cùng kết thúc sớm nhất cuối D13. Nhánh dài nhất đến D17 là AT-01 → 11 → 09 → 10 → 15 → 16 → 20. Phải chờ đủ các phụ thuộc còn lại trong bảng. Một ticket trễ có thể làm đổi lịch ngay cả khi tổng ngày công không đổi.

## Quy tắc phối hợp

- Mỗi AT có nhánh riêng từ revision tích hợp đã chứa đủ đầu vào. Không merge trực tiếp vào main khi còn đánh giá. Tạo tập P0 và P1 riêng, cùng một người điều phối xếp thứ tự đưa lên 8104.
- Kết thúc D2, A và C công bố kiểu và ví dụ tương thích. B chỉ nhập kiểu đã thống nhất. D giữ đáp án độc lập với tác giả chức năng.
- Ghép theo thứ tự phụ thuộc. Ưu tiên hợp đồng và test trước producer, sau đó consumer. Khi có thay đổi liên quan cùng file, chủ file hiện hành ghép sau khi đọc diff hành vi. Nếu có xung đột đưa ra review trước khi xử lý.
- Đặc biệt lưu ý `entrypoints/shared.py` và `adapters/sql/studio.py` đi qua 11 → 06 → 13, `frontend/src/features/studio/shared.ts` qua 04 → 12 → 07, `pip_factory.py` qua 08 → 09 → 10. Đối chiếu cả thay đổi không xung đột ở UI, capability, schema, route, retry và feature flag.
- Mỗi PR có một reviewer khác tác giả. A review quyền và tính nguyên tử, B review ý nghĩa tiêu chí, C review UX và tương thích, D review dữ liệu và thang điểm. Người chịu trách nhiệm sản phẩm duyệt riêng thay đổi tiêu chí cũ và quyết định phát hành.

## Danh sách ticket

| Mã | Ưu tiên | Vai trò | Dự kiến | Công | Phụ thuộc trực tiếp | Kết quả | Ca |
|---|---|---|---|---:|---|---|---|
| [AT-01](../plans/2027-01-01-pip-factory-quality.md#at-01) | P0 | D | D1–2 | 2 | Không | Khóa bộ đáp án và đường chạy đối chứng | 74 ca |
| [AT-02](../plans/2027-01-01-pip-factory-quality.md#at-02) | P0 | A | D1–2 | 2 | Không | Đối chiếu quyết định theo nguồn và phạm vi | NL-09 NV-09 |
| [AT-03](../plans/2027-01-01-pip-factory-quality.md#at-03) | P0 | A | D3–5 | 3 | 01, 02 | Chặn tạo agent khi chat và tệp mâu thuẫn | NV-09 |
| [AT-04](../plans/2027-01-01-pip-factory-quality.md#at-04) | P0 | C | D1–2 | 2 | Không | Công bố các thao tác thực sự chỉnh được | NH-06 NV-07 NV-10 KS-08 |
| [AT-05](../plans/2027-01-01-pip-factory-quality.md#at-05) | P0 | C | D3–4 | 2 | 01, 02, 04 | Kiểm tra toàn bộ đề xuất trước khi sửa | NL-09 NH-06 NV-07 |
| [AT-06](../plans/2027-01-01-pip-factory-quality.md#at-06) | P0 | A | D6–8 | 3 | 03, 05, 11 | Ghi cấu hình và ý định trong cùng giao dịch | NH-06 NV-07 NL-09 |
| [AT-07](../plans/2027-01-01-pip-factory-quality.md#at-07) | P0 | C | D9–11 | 3 | 05, 06, 12, 18 | Hiện thay đổi, xác nhận và đọc lại kết quả | NH-06 NV-07 NL-09 NV-10 KS-08 |
| [AT-08](../plans/2027-01-01-pip-factory-quality.md#at-08) | P0 | B | D3–4 | 2 | 01, 02, 04 | Chốt tiêu chí nghiệp vụ trước khi lập kế hoạch | NH-09 |
| [AT-09](../plans/2027-01-01-pip-factory-quality.md#at-09) | P0 | B | D6–8 | 3 | 08, 11 | Kiểm tra cùng tiêu chí ở mọi đường chạy | NH-09 NH-10 |
| [AT-10](../plans/2027-01-01-pip-factory-quality.md#at-10) | P0 | B | D9–10 | 2 | 08, 09 | Tách lỗi từng lần thử và giữ câu hỏi cụ thể | NH-09 NV-09 |
| [AT-11](../plans/2027-01-01-pip-factory-quality.md#at-11) | P0 | D | D3–5 | 3 | 01, 04 | Phát hiện ô bị bỏ sót trước khi lọc và sắp xếp | PIP-01 TG-02 TG-04 NL-03 NL-07 |
| [AT-12](../plans/2027-01-01-pip-factory-quality.md#at-12) | P0 | C | D6–7 | 2 | 11 | Đưa ô chưa chắc chắn đến đúng bước duyệt | PIP-01 PIP-08 KS-01 |
| [AT-13](../plans/2027-01-01-pip-factory-quality.md#at-13) | P1 | A | D9–12 | 4 | 06, 12 | Cho Pip đọc đúng kết quả đã duyệt | NH-04 KS-04 |
| [AT-14](../plans/2027-01-01-pip-factory-quality.md#at-14) | P1 | C | D5 | 1 | 01 | Mở đúng agent khi tải lại Canvas | GY-11 KS-04 |
| [AT-15](../plans/2027-01-01-pip-factory-quality.md#at-15) | P1 | B | D11–12 | 2 | 04, 06, 10, 14, 18 | Phân biệt bỏ qua hợp lệ với lỗi Proactive | GY-11 KS-08 |
| [AT-16](../plans/2027-01-01-pip-factory-quality.md#at-16) | P1 | B | D13–15 | 3 | 03, 04, 10, 15, 18 | Kiểm chứng đích thao tác và chấm Qwen riêng | KS-05 BT-02 BT-07 |
| [AT-17](../plans/2027-01-01-pip-factory-quality.md#at-17) | P1 | C | D8 | 1 | 01 | Thống nhất giờ hẹn và kiểm tra qua ranh giới ngày | NV-08 |
| [AT-18](../plans/2027-01-01-pip-factory-quality.md#at-18) | P0 | D | D6–8 | 3 | 01, 03, 04, 05, 08, 11 | Theo dõi lý do, chi phí và thời gian từng bước | Toàn luồng |
| [AT-19](../plans/2027-01-01-pip-factory-quality.md#at-19) | P0 | D | D12–13 | 2 | 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 18 | Nghiệm thu P0 và diễn tập khôi phục | P0 |
| [AT-20](../plans/2027-01-01-pip-factory-quality.md#at-20) | P1 | D | D16–17 | 2 | 13, 14, 15, 16, 17, 19 | Nghiệm thu P1 và bàn giao sổ kết quả | P1 và phần chờ |

Mã phụ thuộc dùng phần số sau AT. Các bước, hợp đồng, file, lệnh chạy và ba điều kiện đóng của từng ticket có trong kế hoạch. Phần chờ dữ liệu do D theo dõi tại AT-20, không gộp với điểm đã đo. Tất cả ticket là bản nháp, chưa tạo Issue hoặc gán cho tài khoản thật.
