# ATOMIX | Agentic Tool Operations & Manufacturing for Infrastructure eXecution

## Software Factory

ATOMIX mô phỏng cách một nhóm phần mềm xử lý yêu cầu, xây dựng công cụ và bàn giao phiên bản cho người dùng. Bản frontend độc lập mở tại sảnh tòa nhà. Khi vào **Software Factory**, người dùng thấy mười robot trong văn phòng và bảng **Query** của phiên đang chọn. Phiên mặc định **Purchase requests · Demo** tự lặp sau bốn phút.

| Phòng ban | Trách nhiệm |
| --- | --- |
| Product & Business | Xác định nhu cầu, phạm vi và tiêu chí nghiệm thu |
| Solution Architecture | Thiết kế quy trình và phương án tích hợp |
| Software Engineering | Lắp ráp thành phần và phát triển chức năng |
| Quality & Risk | Kiểm thử chức năng, quyền truy cập và tuân thủ |
| Platform Operations | Đóng gói, quản lý phiên bản và lập kế hoạch vận hành |

**Canvas** mở cùng **Query** để tạo công cụ. Khi chọn một agent hoặc worker, người dùng thấy đầu vào, các bước xử lý và đầu ra của đối tượng đó. **Agents** và **Activity** hiển thị nhiệm vụ và tiến trình của phiên đang chọn. Người dùng có thể tải công cụ mẫu hoặc tạo phiên riêng để cấu hình bảng dữ liệu, bảng công việc hay máy tính. Query xử lý yêu cầu bằng mẫu dựng sẵn trong trình duyệt. Tệp HTML tải xuống chạy độc lập và không chứa lịch sử trò chuyện.

Bản độc lập dùng dữ liệu giả lập và lưu phiên trong trình duyệt. Việc triển khai lên hạ tầng doanh nghiệp và tích hợp mô hình AI thuộc phạm vi đề xuất. Xem [hợp đồng dữ liệu](../contracts/atomix.md) và [hướng dẫn trình diễn](demo-90s.md).

## Tình huống riêng cho Trade Finance

Bản đề xuất vận hành sau giai đoạn thử nghiệm của Finance & Business #7. Văn phòng Trade Finance tại Hong Kong là tình huống mô phỏng. Tên và hồ sơ đều dùng để trình diễn.

## Một ca làm việc

Mỗi ngày làm việc lúc 09 giờ HKT, Cam nhận hồ sơ đến hạn. Mực đối chiếu danh mục chứng từ. Hồ sơ đủ giấy tờ được giao cho chuyên viên. Nếu hồ sơ thiếu giấy tờ và được liên hệ, Bông dự thảo thư từ các trường đã duyệt. Cốm tập hợp chứng từ, bảng kiểm và phiên bản thư cho người kiểm soát độc lập. Khi kênh liên hệ bị tắt, hệ thống tạo việc nội bộ.

Người lập có thể thêm bản tóm tắt hồ sơ ngay trước bước duyệt. Họ chạy phiên bản mới trên bản sao, xem từng kết quả dự kiến và thực tế rồi mới kích hoạt. Thay đổi điều kiện cần kiểm thử lại. Mỗi hồ sơ có đường dẫn về bằng chứng và hoạt động theo lượt chạy.

## Hai model trong đề xuất production

| Tác vụ | Test đã chọn | Production đề xuất | Ranh giới |
|---|---|---|---|
| Xác định ý định Ask | [gpt-6.1-terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) | [deepseek-flash](https://api-docs.deepseek.com/quick_start/pricing/) | Chỉ phân loại yêu cầu. Máy chủ kiểm tra phạm vi, tạo câu trả lời và dẫn chứng. |
| Phân tích yêu cầu Build | [gpt-6.2-sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) | [deepseek-v4-pro](https://api-docs.deepseek.com/quick_start/pricing/) | Đề xuất bộ dữ liệu, ngưỡng ngày và nhu cầu tóm tắt. Máy chủ biên dịch đồ thị trong danh mục cho phép. |

Cách ghép cặp dựa theo vai trò của tác vụ. Chưa có phép đo tương đương giữa các nhà cung cấp. Cần đánh giá hai ngôn ngữ trên cùng bộ câu hỏi trước khi chọn ngưỡng. Các chỉ số cần ghi gồm tỷ lệ phân loại đúng, tỷ lệ trích dẫn đúng phiên bản, số trường hợp phải chuyển người xử lý, độ trễ p95 và chi phí thực theo lượt.

Mỗi đề xuất đi qua gateway có giới hạn độ dài và thời gian. Mô hình không có quyền cấp grant, quyết định duyệt, phát hành luồng hoặc gửi thư. Tác vụ thuần quy tắc gồm lịch làm việc, tính ngày quá hạn, quyền, khóa phiên bản và chống trùng. Nếu kết quả mô hình không hợp lệ, hệ thống từ chối kết quả đó. Việc tiếp tục bằng mẫu cần được thông báo rõ trên giao diện.

## Điểm quyết định trước triển khai

1. Chỉ sử dụng provider ở địa bàn và trong phạm vi dữ liệu đã được phê duyệt. Xác minh nơi xử lý, thời gian lưu, thỏa thuận dữ liệu, quyền project và chi phí. Cấu hình Hong Kong hiện tại đóng kết nối ra ngoài. Đề xuất DeepSeek chưa thay đổi chính sách đó.
2. Bố trí origin HTTPS được quản lý, OIDC và MFA, phân quyền theo nhóm, đường mạng giới hạn và nơi lưu khóa do đơn vị vận hành kiểm soát. Kiểm tra riêng cơ chế sao lưu và khôi phục staging.
3. Mời 10 người nghiệp vụ mới thực hiện bài tập tạo quy trình, xử lý ngoại lệ, duyệt và đối chiếu báo cáo. Mục tiêu là ít nhất 8 người hoàn thành trong 10 phút. Chưa có kết quả người dùng thật.
4. Đối chiếu [bằng chứng QA](acceptance.md), [thiết kế gateway](adr/001-models.md) và [kịch bản trình diễn](demo-90s.md). Giữ hộp thư thử cho đến khi có một dự án tích hợp riêng được phê duyệt. Không triển khai kết nối ngân hàng hay quyết định tín dụng trong phiên bản này.
