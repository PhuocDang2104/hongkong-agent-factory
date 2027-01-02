# Review trước khi gộp privacy-runtime · 02/01/2027

So sánh `341dcc5` với `83e90f7`. Git cho phép fast-forward. Hai lượt review độc lập xem xét cả các điểm giao tiếp giữa mã mới và mã có sẵn. Vị trí dòng dưới đây trỏ tới bản trước khi sửa. Đường dẫn backend tính từ `backend/src/factory`, đường dẫn giao diện tính từ `frontend/src/features/studio`.

## Standards

| Mức | Vị trí và quy tắc | Sai lệch và cách xử lý |
|---|---|---|
| P1 | `entrypoints/recorder.py:440`, hợp đồng Recorder 237–238 | Đổi tệp rồi hỏi kiểu cột bỏ qua thu hồi phiếu cũ. Đã thu hồi trước khi trả câu hỏi. Cả preview và build cũ phải trả 409. |
| P1 | `application/services/privacy_intake.py:138`, `private_table.py:27`, hợp đồng 264–267 | Thống kê toàn cột vẫn tới model khi có bộ lọc. Đã kiểm tra cả câu hỏi nhiều dòng trước khi cấp thống kê. Nếu chưa rõ phạm vi thì không tự điền tổng. |
| P1 | `application/services/private_table.py:73`, hợp đồng 264–267 | Ô trống có thể làm lệch cột trong XLSX. Đã kiểm tra địa chỉ ô và bỏ phép tổng hợp khi bố cục không nhất quán. |
| P1 | `application/services/extensions.py:70,98`, hợp đồng 263 | Skill chỉ xin cột tên làm mất bằng chứng từ cột điện thoại. Đã phân loại theo cả dòng và schema trước khi chọn cột ở bước thử và chạy. |
| P1 | `application/services/privacy_intake.py:100`, hợp đồng 264–265 và `backend/AGENTS.md` | Câu trả lời trễ có thể áp vào câu hỏi giống hệt. Đã đối chiếu thêm lượt người dùng và kiểm tra hạn mức trước khi đổi trạng thái. |
| P2 | `conversation.ts:384`, `supplier/privacy.ts:41`, hợp đồng 296–302 | Che cả bản duyệt làm thay đổi mã được hiển thị trong khi digest vẫn giữ nguyên. Đã tách nội dung chat khỏi bản duyệt. Bản lưu cục bộ bị thay đổi phải xin lại preview. |
| P2 | `adapters/recorder_extension/surfaces.js:12,21`, hợp đồng 491–494 | Ngoại lệ mã nghiệp vụ quá rộng và bỏ qua tiêu đề bảng nằm trong tbody. Đã thu hẹp ngoại lệ và nhận diện thẻ th ở hàng đầu. |
| P2 | `entrypoints/atomix.py:171`, `entrypoints/recorder.py:75`, `backend/AGENTS.md` | Hai nơi khởi động cùng gắn trực tiếp bộ nhận diện. Đã tập trung cấu hình ở `bootstrap.install_privacy`. |

Bốn rủi ro bổ sung trong review

1. `adapters/reference_reader.py:189` và `local_ner.py:13` bỏ qua nội dung phụ của tài liệu hoặc cho qua ảnh khi thiếu worker. Đã mở rộng kiểm tra và chặn đường gửi ảnh trên bản public khi không quét được.
2. `adapters/models/recognition.py:69` bị giới hạn 3 MiB khi đọc PDF. Đường kiểm tra PDF của AI giữ mức 10 MB. Tệp tham chiếu thông thường vẫn 3 MiB.
3. `recorder/learn/useCapture.ts:149` có thể thêm khung thứ 13 trong lúc quét. Đã khóa việc chọn và thêm khung trong khoảng đó.
4. Bằng chứng cũ chưa bao phủ toàn bộ bàn phím, điện thoại, VI/EN, extension và hội thoại trực tiếp. Kết quả theo phạm vi thực tế ở [nghiệm thu](acceptance.md). Kiểm tra hàm nhận diện DOM chưa chứng minh đầy đủ một phiên ghi của extension.

Ba nhận xét về bảo trì

- Hai bước nhận dạng cột và tính toán đã sử dụng chung bộ đọc bảng. Bộ che chuỗi ở domain vẫn xử lý định dạng độc lập.
- Quyết định phân loại dùng tên kiểu dữ liệu thay cho vị trí số khi cấp quyền dùng thống kê.
- `workflow_assistant.py:85` còn một hàm chuyển tiếp ngắn. Giữ lại tên gọi hiện tại để tránh thay đổi giao diện nội bộ ngoài phạm vi review.

## Spec

| Mức | Yêu cầu và vị trí | Kết quả |
|---|---|---|
| P1 | Che ảnh trước khi gửi, `adapters/local_ner.py:12` | Bản production trước đây thiếu socket. Compose đã gắn worker không có mạng, API và Recorder chỉ đọc thư mục socket. Kiểm tra worker bằng ảnh và câu tổng hợp. |
| P1 | Cùng mã trong phiên và luồng chat, hợp đồng Recorder 259–261, `conversation.ts:362` | Trước đây chỉ gửi thread ở màn tạo agent. Đã gửi cả Canvas và Recorder. Demo vẫn giữ lịch sử tạm. |
| P1 | Che dữ liệu ở tool và trace, `adapters/models/privacy.py:80`, `adapters/trace_content.py:81` | Đã truyền bộ nhận diện sang tác vụ tách context, kiểm tra trường văn bản trước khi dùng và che riêng khi ghi trace. Giữ nguyên schema và mã thực thi. |
| P1 | Che dữ liệu tệp, `adapters/reference_reader.py:179` | Đã kiểm tra thêm thông tin PDF, tiêu đề, bình luận, văn bản bị tách thành nhiều phần và thuộc tính XML. Từ chối thành phần nhúng không kiểm tra được. Bộ nhận diện vẫn có thể bỏ sót. |
| P2 | Trả lời khi không tạo agent, `application/services/requirements.py:379` | Giữ thay đổi có phạm vi rộng hơn phép tính. Khi câu hỏi đánh giá trống, chỉ dùng lại nội dung đã được kiểm tra thuộc loại hội thoại, không bị chặn và không có bước chuẩn bị Query. Áp dụng cả khi không có tệp. |
| P1 | Đổi tài liệu làm mất hiệu lực phiếu, hợp đồng 237–238 | Đã thêm ca đổi tài liệu dẫn tới câu hỏi phân loại rồi thử lại cả hai thao tác cũ. |
| P1 | Skill tự sinh chỉ thấy dòng được bảo vệ, hợp đồng 263 | Đã kiểm tra trường tên đơn lẻ trong bản ghi có và không có dữ kiện cá nhân. |
| P1 | Tổng hợp theo đúng phạm vi, hợp đồng 267 | Đã chặn cấp tổng toàn cột cho câu hỏi có điều kiện. Chưa bổ sung bộ tính toán riêng cho mọi điều kiện lọc. |
| P1 | Áp dụng quyết định cho cả cột, hợp đồng 264–265 | Đã che cả ô ngắn cùng cột khi cột là định danh hoặc điện thoại. Giá trị gốc dùng cho tính toán cục bộ vẫn tách khỏi prompt. |

Kiểm thử tích hợp còn phát hiện đoạn trích trong báo cáo có thể nhận mã email khác nhau giữa hai lần mở. Đã dùng che cố định cho đoạn trích và giữ nguyên kiểm tra gốc ở `test_shared.py:406`. Thiết kế [Privacy trên Canvas](privacy-canvas.md) vẫn ở bước đặc tả.

**Tổng kết** · Standards có 15 phát hiện gồm 8 về quy tắc, 4 rủi ro và 3 nhận xét bảo trì, nghiêm trọng nhất là phiếu cũ còn hiệu lực. Spec có 9 phát hiện, nghiêm trọng nhất là ảnh có thể đi ra ngoài khi thiếu worker.
