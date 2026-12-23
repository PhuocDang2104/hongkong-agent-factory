# ATOMS · Ba vị trí nghiệp vụ ACB

[Hồ sơ mua sắm](https://atoms-vnpt.duckdns.org/login?lang=vi&role=procurement) · [Vận hành ATM](https://atoms-vnpt.duckdns.org/login?lang=vi&role=atm) · [Giám sát tuân thủ](https://atoms-vnpt.duckdns.org/login?lang=vi&role=compliance) · [Nghiệm thu](acceptance.md) · [Vận hành CI/CD](runbooks/gcp.md)

## Cách trình diễn

Trang đăng nhập điền sẵn tài khoản mua sắm. Hai liên kết ATM và tuân thủ ở trên mở tài khoản dành cho kiểm thử. Đăng xuất trước khi đổi tài khoản. Mỗi vị trí có ba agent dựng sẵn. Sau khi vào tầng Agents, chọn **2D → Chạy** để xem tóm tắt và **Xem lịch sử** để đọc kết quả. Mở **Cơ sở dữ liệu và hạ tầng** để chọn nhóm hồ sơ, tìm mã chứng từ và tải PDF tiếng Anh hoặc DOCX tiếng Việt.

| Vị trí | Nhân sự diễn tập | Đăng nhập | Hồ sơ nghiệp vụ |
| --- | --- | --- | ---: |
| Mua sắm hạ tầng | Trần Minh An · IT-042 | `an.tm@acb.example` | 115 |
| Vận hành ATM | Nguyễn Ngọc Linh · ATM-021 | `linh.nn@acb.example` | 185 |
| Giám sát tuân thủ | Lê Thanh Vy · CMP-008 | `vy.lt@acb.example` | 105 |

Với hai vị trí mới, chọn **Tạo agent** để thử bài nâng cao. Gửi câu mẫu trong bảng bên dưới, đợi hoàn tất và mở Agent để chạy bàn mới. Cùng một tài khoản thấy chung agent, Query và lịch sử chạy trên các máy. [Hướng dẫn chuyển dữ liệu cũ](acb-workspace.md#cộng-tác-bằng-tài-khoản-diễn-tập). Bộ kiểm thử dùng vùng dữ liệu tạm riêng.

## Vì sao chọn hai vị trí này

[ACB mô tả công việc quản lý kết quả hoạt động ATM](https://www.acbjobs.com.vn/job/ho-nhan-vienchuyen-vien-quan-ly-so-lieu-hoat-dong-atm-24656) với các nhiệm vụ kiểm tra số liệu, xem xét chênh lệch tiền và đối chiếu nhật ký. Đây là nhóm việc có thể so từng đồng giữa nhiều nguồn. [Mô tả vị trí giám sát tuân thủ của ACB](https://www.acbjobs.com.vn/job/ho-chuyen-vien-giam-sat-tuan-thu-56081) đề cập đến tổng hợp phát hiện, giám sát tiến độ khắc phục và cảnh báo. Nhóm này cần truy ngược từ kết luận đến người xử lý, thời hạn và bằng chứng.

Kịch bản chốt ngày 22/12/2026. Nhân sự, hồ sơ, chốt kiểm soát và thời hạn đều do ATOMS tạo. Mốc hai ngày dùng để ưu tiên xử lý nội bộ trong bài tập. [ACB công bố thời gian trả lời khiếu nại theo loại giao dịch](https://acb.com.vn/cau-hoi-thuong-gap/cau-hoi-khac). Không dùng mốc diễn tập để hẹn khách hàng. VNPT Cloud là hạ tầng trong tình huống. Phiên bản trình diễn đang chạy trên Google Cloud.

## 14 tác vụ đã thử

Độ khó dựa trên số nguồn phải ghép, điều kiện loại trừ và xử lý thời gian. Số ngoại lệ đo theo từng tác vụ. Một hồ sơ có thể xuất hiện trong nhiều báo cáo.

### Trần Minh An · Hạ tầng và mua sắm

| Cấp | Chạy bàn hoặc nhập Query | Đối chiếu |
| --- | --- | --- |
| Dễ | Banking & finance watch | TT-07 giữ 8/11 tin sau lọc thời gian, chủ đề và trùng tiêu đề |
| Vừa | Agentic AI signals | AI-08 giữ 7/10 mục. Nguồn X và Facebook có cờ cần xác minh |
| Vừa | Tạo agent kiểm tra RTO và RPO | HT-05 chỉ ra DB 72/60 phút và S3 18/15 phút. DR đúng ngưỡng được loại |
| Vừa | Create an agent to review P1 incidents | SC-11 tìm 3 sự cố mất dịch vụ hạng 1. INC-001 vượt thời hạn tiếp nhận |
| Khó | Tạo agent đối soát lô giao dịch | LO-10 phát hiện 3 lô bất thường, lô 03 thiếu 1 VND dù khớp số dòng |
| Khó | Procurement review | 14/16 hồ sơ cần rà soát. PR-26-003 có ba báo giá của hai nhà cung cấp. Hai hồ sơ còn lại chờ kiểm soát |

[Xem chi tiết ma trận đề nghị mua và bản tin](acb-workspace.md). Bản tin tự tải từ nguồn nội bộ cùng tên miền, có hỗ trợ tệp xuất được phép. Không đăng nhập tài khoản mạng xã hội.

### Nguyễn Ngọc Linh · Vận hành ATM

Nguồn gồm 12 máy, 36 bảng cân quỹ cuối ngày, 120 giao dịch mẫu và 12 phiếu tra soát. Các giao dịch là mẫu đã chọn. Tổng tiền chi trong bảng cân quỹ là số tổng hợp của cả ngày.

| Cấp | Chạy bàn hoặc nhập Query | Quy tắc và kết quả |
| --- | --- | --- |
| Dễ | ATM cash proof | TM-13 so tồn đầu + tiếp quỹ − tiền chi với kiểm đếm. 4/36 kỳ có vấn đề, trong đó có 1 kỳ thiếu kiểm đếm |
| Vừa | ATM journal match | GD-14 tìm 10/120 giao dịch cần kiểm tra. Đối chiếu tiền máy chi, chuyển mạch và ghi nợ trừ hoàn. Kiểm tra cả bút toán lặp |
| Khó | Withdrawal disputes | TS-15 kết hợp phiếu mở, ngày làm việc, chứng từ và GD-14. Ưu tiên 6/12 phiếu. Loại phiếu đã đóng |
| Khó | Tạo agent dự báo tiếp quỹ ATM | TQ-16 lấy hai lần mức chi trung bình ba ngày, làm tròn lên. TMN-01 và TMN-02 dự kiến thiếu 6 và 7 triệu VND. Tách bốn máy có số dư chưa xác minh, sáu máy đủ quỹ |

**Ca trình diễn**. Hỏi trợ lý “Vì sao TX-008 cần kiểm tra?”. Mở Nhật ký, dò TX-008 rồi tìm TSO-03 trong Tra soát. Giao dịch có hai bút toán và phiếu thiếu chứng từ. TX-010 đã hoàn đủ, số ghi nợ ròng về 0 và không được gắn cờ thiếu tiền. [Quy định GD-14](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/GD-14.docx).

### Lê Thanh Vy · Giám sát tuân thủ

Nguồn gồm 24 phát hiện, 24 hành động khắc phục, 20 bằng chứng và 32 dòng cấp quyền. Quyền trong bài tập là đối tượng rà soát. ATOMS không thay đổi tài khoản.

| Cấp | Chạy bàn hoặc nhập Query | Quy tắc và kết quả |
| --- | --- | --- |
| Dễ | Remediation deadlines | KN-17 xếp 6/24 kiến nghị mở quá hạn theo mức độ và ngày trễ. ACT-01 đứng đầu. Đến hạn hôm nay chưa trễ |
| Vừa | Closure evidence | BC-18 kiểm 16 hành động đã trình hoặc đóng. 9 hồ sơ có vấn đề về chứng từ, phiên bản, hiệu lực hoặc tính độc lập |
| Khó | Entitlement review | PQ-19 phát hiện 2 cặp quyền lập và duyệt cùng hệ thống, 2 quyền hết hạn và 2 quyền sai đơn vị. Loại quyền đã thu hồi |
| Khó | Tạo agent tìm lỗi tái diễn qua các kỳ kiểm tra | TL-20 tìm 7 nhóm có phát hiện ở nhiều kỳ và còn hành động mở. FND-01 và FND-13 trùng kỳ nên không tạo cảnh báo |

**Ca trình diễn**. Mở Khắc phục, tìm ACT-03 và đối chiếu EVD-03. Người xử lý và người kiểm tra cùng mã IT-03. Chuyển sang Sơ đồ, chọn BC-18 để thấy quan hệ với Closure evidence. [Phiếu kiểm soát BC-18](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/BC-18.docx).

## Dữ liệu và giới hạn

- Các báo cáo thực thi quy tắc xác định trong trình duyệt. Câu Query khớp nhóm tác vụ hỗ trợ. Kết quả cần người kiểm soát quyết định. Không có chuyển tiền, hoàn tiền, gửi thư, thay đổi quyền hay quyết định tín dụng.
- API công khai trả bộ dữ liệu diễn tập theo vai trò. Phiên đăng nhập do máy chủ cấp quyết định tài khoản được đọc và ghi trong Studio. Thông tin đăng nhập diễn tập được điền sẵn. Không nhập tài liệu thật. Kho riêng có kiểm quyền, chỉ mục vector và Neo4j được kiểm thử qua môi trường Enterprise riêng biệt.
- Phép tính dùng VND nguyên, so theo ngày chốt. Quy tắc tuổi phiếu đếm các ngày thứ Hai đến thứ Sáu sau ngày tiếp nhận trong kỳ mẫu. Dự báo tiếp quỹ là phép tính bình quân ngắn hạn. Chưa hiệu chỉnh bằng lịch nghỉ, mùa vụ hoặc dữ liệu sản xuất.
- [Nguồn dữ liệu mới](../backend/src/factory/bfsi.py) · [Quy tắc xử lý](../frontend/src/features/studio/bfsi.ts) · [Ca biên](../frontend/tests/bfsi.test.ts) · [Kịch bản trình duyệt](../tests/e2e/bfsi.spec.ts) · [Đánh giá kho tri thức](../backend/src/factory/sovereign/acb_edition.py).
