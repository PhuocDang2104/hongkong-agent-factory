# ATOMS | Agentic Tool Operations & Manufacturing for Sovereignty

**A Sovereign AI Agents Software Factory for Banking**

Xem [đặc tả ATOMS](../ATOMS.md) để đối chiếu tính năng đang chạy, mô hình VPC, phương án tại chỗ và giới hạn trước khi thí điểm. Bản thử chỉ dùng dữ liệu mô phỏng. Ngân hàng lựa chọn nơi xử lý, nhà cung cấp, mô hình và chính sách phát hành.

## Software Factory

ATOMS mô phỏng cách một nhóm phần mềm xử lý yêu cầu, xây dựng công cụ và bàn giao phiên bản cho người dùng. Từ **Open factory**, người dùng vào tháp VNPT. Chọn **Agentic Factory** để mở văn phòng mười nhân vật và bảng **Query**. **Industry Radar** là agent mẫu được cài sẵn.

| Phòng ban | Trách nhiệm |
| --- | --- |
| Product & Business | Xác định nhu cầu, phạm vi và tiêu chí nghiệm thu |
| Solution Architecture | Thiết kế quy trình và phương án tích hợp |
| Software Engineering | Lắp ráp thành phần và phát triển chức năng |
| Quality & Risk | Kiểm thử chức năng, quyền truy cập và tuân thủ |
| Platform Operations | Đóng gói, quản lý phiên bản và lập kế hoạch vận hành |

**Canvas** mở cùng **Query** để tạo công cụ. Người dùng chỉnh quy trình của agent tại bàn làm việc. Khi chọn nhân sự mặc định trong văn phòng 3D, camera phóng gần và khung bên hiển thị hồ sơ chỉ đọc. **Agents** cho chạy và xem lại kết quả. **Archive** tập hợp nhân sự và hoạt động của phiên đang chọn. Người dùng có thể tải công cụ mẫu hoặc tạo phiên riêng để cấu hình bảng dữ liệu, bảng công việc hay máy tính. Query xử lý yêu cầu bằng mẫu dựng sẵn trong trình duyệt. Tệp HTML tải xuống chạy độc lập và không chứa lịch sử trò chuyện.

Bản độc lập dùng dữ liệu giả lập và lưu phiên trong trình duyệt. Việc triển khai lên hạ tầng doanh nghiệp và tích hợp mô hình AI thuộc phạm vi đề xuất. Xem [hợp đồng dữ liệu](../contracts/atomix.md) và [hướng dẫn trình diễn](demo-90s.md).

## Tình huống riêng cho Trade Finance

Bản đề xuất vận hành sau giai đoạn thử nghiệm của Finance & Business #7. Văn phòng Trade Finance tại Hong Kong là tình huống mô phỏng. Tên và hồ sơ đều dùng để trình diễn.

## Một ca làm việc

Mỗi ngày làm việc lúc 09 giờ HKT, Cam nhận hồ sơ đến hạn. Mực đối chiếu danh mục chứng từ. Hồ sơ đủ giấy tờ được giao cho chuyên viên. Nếu hồ sơ thiếu giấy tờ và được liên hệ, Bông dự thảo thư từ các trường đã duyệt. Cốm tập hợp chứng từ, bảng kiểm và phiên bản thư cho người kiểm soát độc lập. Khi kênh liên hệ bị tắt, hệ thống tạo việc nội bộ.

Người lập có thể thêm bản tóm tắt hồ sơ ngay trước bước duyệt. Họ chạy phiên bản mới trên bản sao, xem từng kết quả dự kiến và thực tế rồi mới kích hoạt. Thay đổi điều kiện cần kiểm thử lại. Mỗi hồ sơ có đường dẫn về bằng chứng và hoạt động theo lượt chạy.

## Lựa chọn mô hình

Trợ lý chính có thể nhận một nhãn ý định từ SmartBot qua gateway riêng. ATOMS quản lý hội thoại và câu trả lời. Query và trình biên tập workflow dùng mẫu cục bộ. Bản triển khai mặc định tắt suy luận từ xa. Đơn vị vận hành đánh giá từng mô hình bằng câu hỏi tiếng Việt và tiếng Anh, độ trễ, tỷ lệ sai ý định, chi phí, chính sách lưu và vị trí xử lý trước khi phê duyệt.

Mỗi đề xuất đi qua gateway có giới hạn độ dài và thời gian. Mô hình không có quyền cấp grant, quyết định duyệt, phát hành luồng hoặc gửi thư. Tác vụ thuần quy tắc gồm lịch làm việc, tính ngày quá hạn, quyền, khóa phiên bản và chống trùng. Nếu kết quả mô hình không hợp lệ, hệ thống từ chối kết quả đó. Việc tiếp tục bằng mẫu cần được thông báo rõ trên giao diện.

## Điểm quyết định trước triển khai

1. Chỉ sử dụng nhà cung cấp trong phạm vi dữ liệu đã được phê duyệt. Xác minh nơi xử lý, thời gian lưu, thỏa thuận dữ liệu, quyền dự án và chi phí. Bản nội bộ chặn đường ra Internet của các container.
2. Bố trí origin HTTPS được quản lý, OIDC và MFA, phân quyền theo nhóm, đường mạng giới hạn và nơi lưu khóa do đơn vị vận hành kiểm soát. Kiểm tra riêng cơ chế sao lưu và khôi phục staging.
3. Mời 10 người nghiệp vụ mới thực hiện bài tập tạo quy trình, xử lý ngoại lệ, duyệt và đối chiếu báo cáo. Mục tiêu là ít nhất 8 người hoàn thành trong 10 phút. Chưa có kết quả người dùng thật.
4. Đối chiếu [bằng chứng QA](acceptance.md), [thiết kế gateway](adr/001-models.md) và [kịch bản trình diễn](demo-90s.md). Giữ hộp thư thử cho đến khi có một dự án tích hợp riêng được phê duyệt. Không triển khai kết nối ngân hàng hay quyết định tín dụng trong phiên bản này.
