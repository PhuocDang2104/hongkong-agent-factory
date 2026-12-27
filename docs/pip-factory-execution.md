# Từ yêu cầu trong Pip đến agent chạy được

## Thử trên bản 8104

Mở [Pip](http://127.0.0.1:8104/?view=pa&lang=vi&new=1) qua tunnel test. Chỉ dùng dữ liệu mô phỏng. Có thể bắt đầu bằng tài khoản khách. Cùng một yêu cầu có thể cho kết quả khác nếu người dùng có nguồn dữ liệu, kỹ năng đã duyệt hoặc quyền trên tab khác nhau.

### Tra cứu ngay trong Pip

> Tạo agent chạy thủ công tra API REST mẫu của ATOMS theo mã sự cố code INC-004. Trả về service và số phút acknowledged trong Pip. Nếu không có đúng một dòng thì dừng. Chỉ đọc, không sửa gì.

Chọn **Lưu agent**, rồi **Chạy agent**. Mẫu `INC-004` có thời gian xác nhận 25 phút. Đổi mã tra cứu thành `INC-002` rồi **Chạy lại** để nhận 6 phút. Luồng này chạy được khi chưa cài tiện ích.

### Đọc một tab và cập nhật tab khác

1. [Tải ATOMS Skill Recorder](http://127.0.0.1:8104/downloads/atoms-recorder.zip), giải nén và mở `chrome://extensions`. Bật Developer mode, chọn Load unpacked và trỏ tới thư mục có `manifest.json`. Ghim tiện ích ATOMS. Nếu đang dùng bản cũ, cập nhật lên 2.0 rồi tải lại trang Pip.
2. Mở [Tin nhắn mẫu](http://127.0.0.1:8104/?view=recorder&demo=chat&lang=vi) và [Bảng tính mẫu](http://127.0.0.1:8104/?view=recorder&demo=grid&lang=vi) ở hai tab riêng. Giữ tab Pip mở.
3. Gửi yêu cầu này cho Pip.

> Tạo agent chạy thủ công. Đọc tin nhắn mới nhất trong tab Zalo Web tôi cấp quyền, tìm đúng dòng theo tên mặt hàng trong tab Excel Web tôi chọn. Điền tiến độ vào cột F và người phụ trách vào cột G theo tin nhắn. Không đổi các ô khác. Nếu trùng tên thì dừng. Tôi duyệt trước khi ghi. Chỉ dùng dữ liệu mô phỏng.

4. Kiểm tra quy trình, chọn **Lưu agent** và **Chạy agent**. Mở tiện ích trên tab tin nhắn, chọn **Cho phép tab nguồn**. Trên tab bảng tính, chọn **Cho phép tab đích**.
5. Agent sẽ chuyển giữa các tab đã cấp quyền. Chờ nhắc duyệt trên bảng tính. Mở tiện ích, kiểm tra hai ô của dòng Máy in, chọn **Duyệt và áp dụng**. Kết quả dự kiến là “Đang chờ báo giá” và “Lan”.
6. Thêm tin “Màn hình chuyển cho Mai phụ trách. Đang kiểm tra.” Mở lại agent từ Pip hoặc **Agent của tôi → Agent web và API**. Chạy lại và cấp quyền mới. Kiểm tra dòng Màn hình chuyển sang “Đang kiểm tra” và “Mai”, dòng Máy in vẫn giữ kết quả trước.

**Dừng phiên** trong Pip trước bước ghi để hủy. Nếu nguồn đã đổi, có hai dòng trùng tên hoặc một tab bị đóng, kiểm tra lại dữ liệu trước khi chạy lần nữa. Bản mẫu giữ nội dung trong tab và đặt lại khi tải lại. Biên nhận xác minh các ô trên trang. Việc lưu lên hệ thống khác phụ thuộc vào chính trang đó.

### Thử hai yêu cầu gốc trong Mirror

1. Mở [Gợi ý chủ động](http://127.0.0.1:8104/?view=mirror&sample=1&lang=vi) rồi bấm **Xem yêu cầu**. Cả khách và nhân viên đều nhận cùng bản nháp. Hai đề đều yêu cầu theo dõi dữ liệu mới. Bấm gửi để Pip kiểm tra phạm vi. Chỉ mở bản nháp sẽ chưa tạo agent.
2. Nếu cần giữ đầy đủ yêu cầu, giữ nguyên đề và dừng ở đây. Factory chưa có chế độ chạy nền. Để thử riêng phần thao tác trên tab, cài tiện ích theo hướng dẫn ở trên. Khi Pip đề xuất **Chạy từng lượt khi tôi yêu cầu và duyệt trước khi ghi**, đọc lại phần thay đổi trước khi chọn. Chỉ chọn nếu đồng ý thử một lượt có giám sát.
3. Lưu agent và mở **Trang mẫu**. Với tiến độ mua sắm, chọn [Tin nhắn](http://127.0.0.1:8104/?view=recorder&demo=chat&lang=vi) làm nguồn và [Bảng tính](http://127.0.0.1:8104/?view=recorder&demo=grid&lang=vi) làm đích. Với hóa đơn, chọn [Hóa đơn đầu vào](http://127.0.0.1:8104/?view=recorder&demo=incoming&lang=vi) làm nguồn và [Bảng chờ duyệt](http://127.0.0.1:8104/?view=recorder&demo=pending&lang=vi) làm đích.
4. Bấm **Chạy agent**, cấp quyền từng tab, kiểm tra giá trị đề xuất rồi duyệt. Bảng hóa đơn có sẵn một dòng trống. Tải lại tab đích để đặt lại dòng đó. Chọn một mã khác ở tab nguồn rồi chạy lại cùng agent.

Các trang thực hành chỉ có dữ liệu mô phỏng trong tab. Kiểm tra các ô trên trang không chứng minh rằng Excel đã lưu file, kiểm tra được toàn bộ mã trùng hay tổng hợp được cả ca.

### Dùng lại thao tác đã dạy

Trong [Agent trình duyệt](http://127.0.0.1:8104/?view=recorder&tool=browser&lang=vi), ghi một lần thao tác điền [phiếu mẫu](http://127.0.0.1:8104/?view=recorder&demo=dispatch&lang=vi) và mở bản xem trước. Gắn cột `code` với Mã tham chiếu, `acknowledged` với Giá trị từ REST JSON. Đặt tên kỹ năng, lưu và chọn **Dùng với Factory**. Chỉ những bản ghi đã chia sẻ mới có mặt trong danh sách của Factory.

> Tạo agent dùng lại kỹ năng trình duyệt đã chia sẻ “Điền mã và số phút vào phiếu sự cố”. Tra API REST mẫu theo code INC-004 rồi điền code và acknowledged vào phiếu trên tab đích theo bản ghi. Chạy thủ công, dừng nếu thiếu mã và đợi tôi duyệt trước khi điền.

Dùng đúng tên đã đặt. Chạy trên một tab phiếu mới cùng đường dẫn, kiểm tra dữ liệu và duyệt. **Ngừng chia sẻ** sẽ vô hiệu hóa liên kết của agent với bản ghi đó. Cần duyệt lại quy trình nếu dùng bản ghi khác.

## Ai quyết định bước nào

| Thành phần | Phạm vi |
| --- | --- |
| Pip | Thu nhận yêu cầu và tài liệu tham chiếu. Hỏi về dữ kiện thiếu, mâu thuẫn hoặc quyết định ảnh hưởng kết quả. Người dùng duyệt bản yêu cầu trước khi tạo. |
| Kiểm tra gợi ý | Phân biệt hỏi đáp và đề xuất có hành động. Kiểm tra mô tả cùng prompt qua Factory. Lựa chọn đã xác minh được giữ theo phiên. Nội dung đã sửa, hồ sơ khác hay thay đổi quyền cần được kiểm tra lại. |
| Factory LangGraph | Dùng danh mục hiện hành để lập kế hoạch, biên dịch, phản biện và chạy thử phần có thể kiểm tra. Có thể dùng DAG của Studio, bảng mẫu, nguồn API, kỹ năng đã duyệt, thao tác trình duyệt hoặc bản ghi. |
| Sandbox | Kỹ năng mới là phép biến đổi thuần trên từng dòng. Factory sinh mã, thử với ví dụ và dữ liệu thay đổi, có thể sửa hai lần. Người dùng xem và duyệt trước khi đưa vào sử dụng. |
| Tiện ích Chrome | Giữ tham chiếu tài liệu và phần tử. Chỉ xử lý tab được cấp quyền, kiểm tra đề xuất tại máy, xin duyệt và đọc lại các trường đã thay đổi. |
| Kho agent | Lưu định nghĩa đã duyệt và trạng thái lượt chạy gần nhất theo hồ sơ. Mỗi lượt xin quyền tab mới và đọc lại dữ liệu. Không lưu ảnh chụp DOM vào định nghĩa. |

## Ranh giới của bản thử nghiệm

- Gợi ý khả thi có nghĩa là Factory đã xác minh được đường thực hiện trong phạm vi hiện tại. Chỉ khi người dùng cấp quyền lúc chạy, agent mới biết trang thực tế có trường và dữ liệu phù hợp hay không.
- Với Browser Use, một lượt có tối đa một tab nguồn và một tab đích. Hỗ trợ đọc văn bản hiển thị, mở mục, cuộn, chuyển tab, tra một dòng, áp dụng kỹ năng đã duyệt hoặc một phép tính và đề nghị sửa tối đa 8 trường DOM. Bản ghi có thể chứa tối đa 40 bước đã được duyệt trên trang tương thích.
- Tiện ích chỉ gửi phần văn bản và mô tả trường cần xử lý sau khi cấp quyền. Giá trị cố định và vị trí phần tử của kỹ năng ghi mẫu ở trong tiện ích. Thông tin Mirror bổ sung tại máy nằm trong bản nháp cho đến khi người dùng gửi.
- Không hỗ trợ theo dõi nền liên tục, tự đăng nhập, gửi thư, thanh toán, điều khiển ứng dụng desktop hoặc ghi trực tiếp vào bảng vẽ bằng canvas. Không dựa vào tên thương hiệu để suy ra quyền truy cập.
- Bài thử Zalo và Excel sử dụng các tab mô phỏng. REST, Sheets và Excel trong các bài thử dùng dữ liệu mẫu của ATOMS. Không dùng tài khoản khách hàng, dữ liệu cá nhân hoặc dịch vụ thật.

Xem [hợp đồng Recorder](../contracts/recorder.md), [kết quả nghiệm thu](acceptance.md) và các kịch bản [Pip](../tests/e2e/pa-factory-gates.spec.ts), [Browser Use](../tests/e2e/pa-execution.spec.ts) và [tiện ích](../tests/e2e/pa-extension.spec.ts).
