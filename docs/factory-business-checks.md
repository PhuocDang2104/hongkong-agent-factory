# Factory kiểm thử theo yêu cầu đã chốt

## Từ brief đến dự án

Ở lượt tiếp nhận đầu của Pip, kết nối đọc im lặng từng dùng hết 120 giây trước cả bước lập kế hoạch. Bản `2396d8a0` giới hạn thời gian chờ đọc lần đầu ở 40 giây cho yêu cầu tạo mới. Nếu lỗi tạm thời, dùng ngân sách còn lại để gọi lại cùng model tối đa một lần. Không lặp lại tool, không hạ giới hạn token, không đổi model cho chat. Đây là giới hạn chờ đọc HTTP, không bảo đảm tổng độ trễ tối đa 40 giây.

Pip xác nhận mục tiêu, nguồn, quy tắc, đầu ra, ngoại lệ, thời điểm và yêu cầu duyệt. [Đồ thị Factory](../backend/src/factory/sovereign/pip_factory.py) lập kế hoạch, biên dịch, kiểm tra rồi chuyển cho reviewer. Mỗi bước chỉ dùng dữ liệu thuộc phạm vi của phiên hiện tại.

1. Tại Studio, [planner](../backend/src/factory/adapters/models/workflow_assistant.py) dùng Gemini Helium Minimal qua OpenRouter, chỉ chấp nhận Vertex Global. Lỗi tạm thời đủ điều kiện có thể chuyển sang Kimi K3.1 Pro trong cùng giới hạn hai lần gọi. Sai định dạng được sửa trên tuyến ban đầu. Kimi K3.1 Pro vẫn đảm nhiệm phần trò chuyện và phản biện.
2. [Lượt tạo ví dụ](../backend/src/factory/adapters/models/examples.py) dùng Helium Low trong một cuộc gọi riêng. Nó nhận brief đã xử lý, quyết định của người dùng, loại đầu vào và lược đồ hai đầu khi áp dụng. Không chuyển các bước, kết quả, dữ liệu thực hay nhận xét của planner. Mỗi bộ có 2–4 đầu vào khác nhau, ít nhất một kết quả dương. Schema cục bộ và Pydantic kiểm tra lại cả những giới hạn Vertex không nhận trong khai báo tool.
3. [Bộ kiểm tra](../backend/src/factory/application/services/business_checks.py) chạy cùng hàm `evaluate` của Studio hoặc các phép xử lý bảng của Factory. Bản Studio đóng gói mã của web khi dựng image, gọi Node trong tiến trình giới hạn thời gian, bộ nhớ và quyền đọc, tách biến môi trường. Model chỉ cung cấp dữ liệu. Không chạy mã do model sinh cho bài kiểm tra, không gửi thư, không phê duyệt thật.
4. So sánh từng dòng đầu ra theo thứ tự, cả nội dung tại mỗi điểm chờ duyệt, hoặc các vị trí đầu vào bị tách thành ngoại lệ. Nếu sai, planner được xem một phản ví dụ và sửa kế hoạch một lần. Không cho phép đổi bộ kiểm tra, đổi loại đầu vào hay bỏ qua bước xác minh khi sửa. Nếu vẫn sai thì không cấp vé tạo dự án. Khi người dùng mở bản xem trước, Factory biên dịch lại và chạy lại bộ ví dụ đã lưu trong phiên, không gọi thêm model cho kế hoạch đã chốt.
5. Trong Langfuse, xem `factory.examples`, `factory.business_test`, `factory.refine`, `factory.critique`, `factory.handoff` và `factory.build`. So sánh bộ ví dụ trước và sau sửa. `model.retry` là thử lại việc sinh đầu ra, khác với `factory.refine` khi thực thi ra kết quả sai.

## Giới hạn

- Đã chạy được với dòng văn bản, dữ liệu sau khi nhập thủ công, các dòng đã trích xuất từ tệp và bảng một nguồn dùng các phép dựng sẵn. Với báo cáo, phạm vi đo bắt đầu sau khi trích xuất. Chưa đo độ chính xác OCR hay trích xuất hợp đồng.
- Các luồng có nhiều nguồn, join, skill tự sinh, thao tác trình duyệt và tác động ra ngoài vẫn có các kiểm tra chuyên biệt hiện hữu. Không coi các luồng đó đã qua bộ đối chiếu mới. Trạng thái `TESTED` không chứng minh toàn bộ yêu cầu thực tế.
- Cùng một họ model có thể hiểu sai yêu cầu ở cả hai lượt độc lập. Đầu ra kỳ vọng do model suy ra có thể sai. Ưu tiên lấy ví dụ do người dùng xác nhận nếu quy tắc còn mơ hồ. Giữ nguyên bộ ví dụ trong lúc sửa để tránh điều chỉnh tiêu chí theo kết quả. Bộ kiểm tra cố định trong CI và benchmark dùng đáp án xác định riêng.

## Đo riêng bước lập kế hoạch trên VM, ngày 01/01/2027 UTC

Sáu yêu cầu gồm Contract Review, lọc phản hồi tiếng Anh và tiếng Việt, lọc trước khi giới hạn, loại trừ rồi viết hoa và duyệt, sắp xếp trước khi giới hạn. Ba ngữ cảnh đầu lấy từ phiên thử nghiệm tổng hợp trên 8104, ba ngữ cảnh sau được dựng cho kiểm thử. Mỗi cấu hình chạy hai lần cho mỗi yêu cầu với thứ tự model xáo trộn và tối đa ba lượt song song. So sánh trong cùng ngữ cảnh và bộ tool. Tính cả lỗi timeout 60 giây, không retry khi đo lần đầu.

| Model | Effort gửi đi | P50 (s) | P90 (s) | Max (s) | Đúng trên web đã sửa |
| --- | --- | ---: | ---: | ---: | ---: |
| Kimi K3.2 Flash | low | 3,23 | 6,99 | 10,29 | 12/12 |
| Gemini Helium | minimal | 3,32 | 4,40 | 4,49 | 12/12 |
| Muse Wonder | low | 4,72 | 10,97 | 11,05 | 12/12 |
| DeepSeek V4.1 Flash | high | 5,60 | 8,44 | 15,30 | 12/12 |
| DeepSeek V4.1 Flash | max | 6,73 | 19,67 | 23,99 | 12/12 |
| Kimi K3.1 Pro | high | 11,63 | 49,88 | 60,08 | 11/12 |

Thời gian lấy từ 72 observation `model.generation` của Langfuse test-8104. P90 dùng thứ hạng gần nhất. Đánh giá lượt đầu bằng biên dịch và chạy cùng đầu vào tổng hợp với kết quả kỳ vọng độc lập, trong đó có vị trí và giá trị lúc duyệt. Mốc đo so sánh giữ nguyên prompt cũ của planner. Khi tích hợp đã bổ sung quy ước chung về khoảng trắng, chuẩn hóa và phản ví dụ, nên số chạy thực tế được báo riêng. Mức suy luận là tham số gửi đi, từng nhà cung cấp có thể ánh xạ khác nhau. Nhà cung cấp phía sau OpenRouter thay đổi theo lượt. Ling 3.3 Flash không có endpoint, đã loại khỏi phép so sánh.

Chọn Helium vì độ trễ P90 và thời gian tối đa thấp nhất trên bộ này. Kimi K3.2 Flash nhanh hơn 0,09 giây ở trung vị. Cỡ mẫu chưa đủ phân biệt độ chính xác của năm cấu hình đạt 12/12.

Cùng 72 kế hoạch được chạy với web cũ rồi với web sửa lỗi giữ lại cách viết của dòng đầu tiên. Web cũ đúng 47/72, bản sửa đúng 71/72. 24 trường hợp từng sai do bộ thực thi được khắc phục. Một lần Kimi K3.1 Pro hết giờ dù dùng bộ thực thi nào.
