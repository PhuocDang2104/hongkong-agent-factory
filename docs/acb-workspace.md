# ATOMS · Vận hành hạ tầng ACB

[Xem cả ba vị trí, 14 tác vụ và ma trận nghiệm thu BFSI](bfsi-roles.md). Phần bên dưới dành cho tài khoản hạ tầng và mua sắm của Trần Minh An.

[Đăng nhập](https://atoms-vnpt.duckdns.org/login?lang=vi) · [Danh sách agent](https://atoms-vnpt.duckdns.org/?view=agents&lang=vi) · [Nghiệm thu](acceptance.md) · [Kiến trúc Enterprise](langgraph-factory.md)

**Kịch bản ngày 22/12/2026, giờ Việt Nam.** Trần Minh An, mã IT-042, thuộc nhóm Hạ tầng và Vận hành. An rà soát chi phí, độ sẵn sàng dịch vụ và thay đổi công nghệ trước cuộc họp đầu ngày. An chuyển ngoại lệ cho người kiểm soát. ATOMS không có quyền mua hàng, ra quyết định tín dụng, gửi thư hay phát lệnh thanh toán.

ACB là bối cảnh diễn tập. Nhân sự, nhà cung cấp, hồ sơ, tin, điều khoản và ngưỡng dưới đây đều do ATOMS tạo. VNPT Cloud là hạ tầng trong tình huống. Máy phục vụ ứng dụng thuộc Google Cloud. Không suy ra quan hệ triển khai thực tế của ACB với nhà cung cấp nào.

## Cộng tác bằng tài khoản diễn tập

- Mỗi thành viên đăng nhập cùng địa chỉ trên [trang đăng nhập](https://atoms-vnpt.duckdns.org/login). Mở **Agents → 2D**, chọn một agent rồi mở **Workflow Assistant**. Query, bản nháp Canvas, lịch chạy, bố cục bàn, kỹ năng, bộ kỹ năng và các dòng nhập qua **Open tool** dùng chung theo tài khoản. Mỗi phiên bản công cụ có dữ liệu riêng. Tab đang xem kiểm tra thay đổi mỗi 3,5 giây và khi lấy lại tiêu điểm.
- **Run** chạy bản nháp trên Canvas. Mở **Workflow Assistant → Activity** để xem giờ, trạng thái và kết quả. **Agent settings** nằm bên trái **Close panel**. Để thay đổi quy trình dùng cho lịch chạy và chuyển tiếp, cần áp dụng workflow.
- **Dữ liệu tạo trước khi nâng cấp** vẫn ở đúng trình duyệt và tên miền cũ. Đăng nhập đúng tài khoản trên máy đó, mở **Settings → Workspace → Import from browser**, kiểm tra tài khoản rồi xác nhận. Hãy lặp lại trên từng máy có dữ liệu riêng. Chỉ nhập dữ liệu mô phỏng mà mọi người dùng chung tài khoản được phép xem. Hệ thống bỏ qua mục đã có cùng khóa và kỹ năng trùng tên, giữ nguyên bản trên máy chủ lẫn dữ liệu cũ trong trình duyệt. Tin nhắn khác nhau của cùng phiên cũ không tự ghép. Dữ liệu của công cụ trên web chỉ nhập vào phiên bản có cùng định nghĩa và chưa có dữ liệu.
- Khi có cảnh báo xung đột, kiểm tra bản mới nhất trước khi sửa lại. Nếu mất mạng, giữ tab mở để gửi lại. Trợ lý cá nhân, nội dung chưa gửi, dữ liệu khách và bản ghi trong tệp HTML ngoại tuyến lưu riêng trên thiết bị. Lịch diễn tập cần ít nhất một tab đang hoạt động.

## Kịch bản trình bày trong 5 phút

**Luồng Procurement mới** · [Một agent, bốn nguồn và hai bước kiểm tra của con người](langgraph-factory.md#supplier-query) · [Nghiệm thu Query](supplier-query-benchmark.md)

1. Mở trang đăng nhập tiếng Việt, giữ tài khoản điền sẵn `an.tm@acb.example`, bấm **Đăng nhập**. Camera tự vào **Agents**. Chọn **2D** để xem thẻ. Tài khoản có ba bàn mặc định và các agent đã được người dùng tài khoản này tạo trên bất kỳ máy nào. Chế độ khách mở Industry Radar và dùng kho trình duyệt riêng.
   - Mở **Supplier Status Tracker**. Chọn **Thêm kỹ năng**, kéo **Human-in-the-loop** lên **VNPT Extract** để yêu cầu kiểm tra dữ liệu từ SAP Ariba. Bước cần duyệt có viền vàng với biểu tượng người. Chạy thử, bấm biểu tượng bảng tính để kiểm tra nguồn, duyệt chạy, kiểm tra trường hợp đồng ở bước VNPT Extract rồi xác nhận đã rà soát bảng. Nhánh Gmail tạo thư nhắc trong chính agent này. Duyệt nội dung rồi bấm gửi riêng để ghi vào hộp thư nội bộ. Xem [hướng dẫn và 50 tình huống Query](supplier-query-benchmark.md).
2. Mở **Cơ sở dữ liệu và hạ tầng → Mua sắm**, tìm `PR-26-003`. Yêu cầu trị giá đúng 100 triệu có ba báo giá nhưng chỉ đến từ hai đơn vị. Mở **Quy định** và tìm `MS-01`. Tải [hướng dẫn PDF](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/MS-01.pdf) và [phiếu kiểm soát Word](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/MS-01.docx).
3. Chạy **Banking & finance watch**. Trong 11 mục có một tin phát hành lại, một tin ngoài chủ đề và một tin cũ. Tám tin còn lại gồm phân quyền giao dịch, điều kiện dịch vụ, chi phí, ngân hàng số và đối soát.
4. Chạy **Agentic AI signals**. Bảy tin trong mười mục liên quan đến mô hình ngôn ngữ, RAG, MCP và điều phối agent. Dòng từ X hoặc Facebook cần xác minh. Chọn **Xem lịch sử** để xem đầy đủ thay vì ba dòng đầu trên thẻ.
5. Chuyển **Thẻ → Sơ đồ**. Chọn **Supplier Status Tracker** để xem các quan hệ với nguồn và kỹ năng. Trở về **Thẻ**, mở trợ lý cá nhân và hỏi “PR-26-008 lệch gì?”, “Dịch vụ nào vượt RPO?”, “Đối soát lô giao dịch” hoặc “Sự cố P1”. Bấm **+ New Agent** để chuyển sang phiên Query trống. Trong workflow có sẵn, **Workflow Assistant** mở lại Query của chính agent đó. Chuyển sang **Hoạt động** và mở từng thẻ để xem kết quả chạy.

Ba yêu cầu sau tạo **thêm** bàn khi người dùng chủ động gửi. Các bài kiểm thử có vùng dữ liệu tạm riêng trong PostgreSQL.

| Nhập trong Query | Nguồn và quy tắc | Kết quả mong đợi |
| --- | --- | --- |
| Tạo agent kiểm tra RTO và RPO | HT-05, dịch vụ hạng 1 | S3 có độ trễ 18 phút, DB phục hồi mất 72 phút. DR đúng 60/15 nên không bị gắn cờ |
| Tạo agent đối soát lô giao dịch | LO-10, ngày giá trị, số dòng và tổng VND | Lô 02 thiếu một dòng, 03 lệch một đồng, 04 lệch số dòng và tổng |
| Create an agent to review P1 incidents | SC-11, gián đoạn toàn bộ dịch vụ hạng 1 | INC-001, INC-003 và INC-006. Chỉ INC-001 vượt 15 phút |

## Đối chiếu nguồn công khai

| Nguồn | Chi tiết áp dụng | Giới hạn |
| --- | --- | --- |
| [ACB ONE BIZ, phân quyền giao dịch](https://acb.com.vn/thong-bao/thong-bao-doanh-nghiep-can-phai-thuc-hien-phan-quyen-khi-giao-dich-tren-ngan-hang-so-acb-one-biz) | Phân biệt người tạo và người duyệt. Trường maker và checker độc lập | Hướng dẫn dành cho khách hàng doanh nghiệp có ngoại lệ. KS-03 là quy ước diễn tập cho mua sắm nội bộ |
| [ACB, chuyển tiền theo lô](https://acb.com.vn/doanh-nghiep-dich-vu-tai-chinh/chuyen-tien-theo-lo) · [VCB DigiBiz, hướng dẫn hai cấp](https://vcbdigibiz.vietcombank.com.vn/statics/HDSD-IB/hdsd-vcbdigibiz-2cap.pdf#page=28) · [BIDV iBank](https://bidv.com.vn/ibank/faq.html) | Bảng kê, lô, chứng từ, người duyệt, thông tin kiểm soát | Mô hình trung gian của ATOMS. Không dùng làm tệp nhập chính thức của bất kỳ ngân hàng nào |
| [ACB, cảnh báo mạo danh](https://acb.com.vn/tai-lieu-san-pham-khcn/canh-bao-cac-hinh-thuc-mao-danh-acb-de-lua-dao) · [ACB, báo cáo thường niên](https://acb.com.vn/nha-dau-tu/bao-cao-thuong-nien) | Chủ đề tin về an toàn kênh số và hoạt động doanh nghiệp | Tiêu đề và số liệu minh họa do ATOMS soạn |
| [VNPT Cloud Object Storage](https://cloud.vnpt.vn/en/service/object-storage-s3) · [Tài liệu dịch vụ VNPT Cloud](https://cloud.vnpt.vn/tai-lieu/article/cam-ket-chat-luong-dich-vu-vnpt-cloud-447) | Mô tả S3, lưu phiên bản, VPC và theo dõi chất lượng | Mục tiêu RTO, RPO và thời hạn phản hồi chỉ áp dụng cho bài tập |

## Hồ sơ, quy tắc và bằng chứng

Bộ [dữ liệu nguồn](../backend/src/factory/acb.py) có 115 bản ghi. Mỗi mã là duy nhất giữa các nhóm. Ngày ISO được so theo ngày chốt. Tiền là số nguyên VND, hiển thị nhóm nghìn theo tiếng Việt.

| Nhóm | Số lượng | Trường đối chiếu |
| --- | ---: | --- |
| Nhân viên | 1 | Mã nhân sự, đơn vị, vai trò, nền tảng, ngày chốt |
| Quy định | 12 | Mã, phiên bản, đơn vị phụ trách, từ khóa, quy tắc Việt và Anh |
| Đề nghị mua | 16 | Mã PR, dịch vụ, CAPEX/OPEX, trung tâm chi phí, ngân sách, người lập và kiểm soát |
| Nhà cung cấp | 6 | Mã SUP, tình trạng đánh giá, hạn hiệu lực, phiên bản hợp đồng |
| Báo giá | 35 | Mã RFQ, PR, SUP, hạn báo giá, giá gồm thuế |
| Đơn hàng | 6 | PO, PR, SUP, GRN, hóa đơn, số tiền theo từng chứng từ |
| Dịch vụ và sự cố | 8 + 6 | Dịch vụ, chủ sở hữu, hạng, số phút phục hồi, độ trễ bản sao, mức ảnh hưởng |
| Lô | 4 | Mã lô, ngày giá trị, số dòng, tổng tiền và số kiểm soát |
| Nguồn tin | 21 | Mã tin, kênh, ngày, đơn vị xuất bản, chủ đề, mã quy định |

### Ma trận kiểm tra mua sắm

| Hồ sơ PR-26 | Quy định | Kỳ vọng |
| --- | --- | --- |
| 001 và 011 | DC-04 | Cùng nhà cung cấp và cùng số hóa đơn, đánh dấu cả hai để đối chiếu |
| 002 | MS-01 | Đề nghị 320 triệu vượt ngân sách 300 triệu |
| 003, 012, 016 | MS-01 | Trùng nhà chào giá, báo giá hết hạn, không có báo giá |
| 004, 005, 015 | NCC-02 | Đang đánh giá, đã hết hạn, sai phiên bản hợp đồng |
| 006 và 013 | KS-03 | Tự kiểm soát hoặc thiếu người kiểm soát |
| 007 | NCC-02 | Thiếu xác nhận phạm vi truy cập dữ liệu |
| 008 và 009 | DC-04 | Hóa đơn HD-008 cao hơn PO-008 80.000 VND, PO-009 thiếu GRN |
| 010 và 014 | MS-01, KS-03, NCC-02, DC-04 | Sẵn sàng cho người kiểm soát. Chưa phê duyệt |

### Đọc bản tin

Trong Canvas, chọn **Workflow Assistant → Agent settings** hoặc từ thẻ agent mở **… → Agent details → Configure**. Để trống nguồn để sử dụng bản tin của ATOMS. Mỗi lần chạy, trình duyệt tải một trong hai nguồn lấy từ PostgreSQL cùng tên miền.

| Agent | Nguồn mặc định | Đối chiếu khi trình bày |
| --- | --- | --- |
| Banking & finance watch | [RSS ngân hàng](https://atoms-vnpt.duckdns.org/api/v1/acb/feeds/banking.rss) | Đọc mã từ `guid`, ngày phát hành và chuyên mục. Tìm `NEWS-BANK-01` ở mục Nguồn tin |
| Agentic AI signals | [Trang tin công nghệ](https://atoms-vnpt.duckdns.org/api/v1/acb/feeds/signals.html) | Bóc tách từng `article` theo kênh, ngày, tiêu đề và quyền công bố. Dò `NEWS-AI-01` trong lịch sử chạy |

Lịch tự động chạy khi mở ứng dụng. Đóng hết tab sẽ tạm ngưng lịch. Khi tải lỗi, agent giữ kết quả đã lưu. Chọn **Thử lại** để lấy bản tin mới. Không truyền nội dung truy vấn hoặc cookie đăng nhập trong lần tải.

Có thể thay nguồn cho một bàn bằng RSS, Atom, HTML đã xuất hoặc JSON cho bài mạng xã hội. Khi có nội dung thay thế, agent xử lý ngay trong trình duyệt, bỏ qua bước tải. Giới hạn 100 mục và 32.000 ký tự. Chỉ dùng dữ liệu diễn tập được phép. Bộ lọc kiểm tra ngày, từ khóa và tiêu đề trùng trong cùng lượt chạy. Tin RSS thiếu ngày được gán ngày ấn bản. Không có crawler đăng nhập, token mạng xã hội hoặc gọi trực tiếp tới tài khoản cá nhân. Trường xác nhận quyền là khai báo trên tệp và không thay thế việc kiểm tra quyền ở nguồn.

```json
[{"channel":"X","visibility":"public","authorized":true,"date":"2026-12-21","text":"MCP tool approval tests"}]
```

```html
<article data-channel="Facebook" data-authorized="true" data-visibility="public">
  <time datetime="2026-12-21"></time><h2>LLM evaluation in Vietnamese</h2>
</article>
```

## Dữ liệu công khai và Enterprise

- **Public**. [Trình xuất bản](../backend/src/factory/acb_publication.py) chạy ngoại tuyến trên VM, sinh 12 PDF tiếng Anh và 12 DOCX tiếng Việt. Giao dịch PostgreSQL chỉ làm mới bảng acb_record và acb_file thuộc bộ diễn tập. API văn phòng chỉ đọc bộ dữ liệu công bố. Trang đăng nhập dùng danh tính diễn tập do máy chủ xác nhận. Người biết thông tin đăng nhập mẫu có thể xem và sửa phần dùng chung của tài khoản.
- **Studio** lưu dữ liệu tài khoản và tối đa 15 kết quả mỗi bàn trong [schema shared](../infra/deploy/gcp/studio.sql). Xem [hợp đồng API](../contracts/atomix.md) và [bài kiểm thử hai trình duyệt](../tests/e2e/shared.spec.ts). Trợ lý tra cứu quy tắc và số liệu bằng [logic cục bộ](../frontend/src/features/studio/bank.ts). Graph công khai biểu diễn quan hệ bàn, workflow và chính sách. Không truyền yêu cầu người dùng từ đây tới Enterprise.
- **Enterprise**. [Bộ nạp](../backend/src/factory/sovereign/acb_edition.py) đưa văn bản trích xuất từ hai định dạng và bản ghi vào lớp tri thức có RLS của môi trường thử. Định danh nội bộ của stack thử được giữ nguyên. Phạm vi đọc yêu cầu acb.training.read hoặc quyền tổng của người vận hành. Dữ liệu đã lọc được lưu trong kho đối tượng có phiên bản. PostgreSQL quản lý metadata, FTS, vector đặc trưng cục bộ 256 chiều và outbox. Neo4j giữ bản chiếu đã kiểm quyền. Bản gốc nhị phân do PostgreSQL công khai phục vụ. Không có kết nối từ web công khai đến mạng riêng.
- **Vận hành**. Theo [runbook GCP](runbooks/gcp.md) và [runbook Enterprise](runbooks/sovereign.md). Trên máy chủ đã đồng bộ GitHub, chạy `bash scripts/vnpt-gcp sovereign-acb` để lập chỉ mục và đo truy vấn. Chạy lại cùng ấn bản không nhân bản hồ sơ. Khi thay đổi nội dung đã lập chỉ mục cần tăng định danh ấn bản. Sau `sovereign-test`, dùng `sovereign-acb-api` để thay API và index trên stack thử. Bản công khai dùng `test-api`, `test-web`, `build`, `deploy`, `smoke`. Bản console riêng dùng volume độc lập và không nhận bộ hồ sơ này.
