# ATOMS · Phân bổ model cho Enterprise

Cấu hình nằm trong [model_config.py](../backend/src/factory/sovereign/model_config.py). Chỉ gateway trên mạng riêng giữ khóa. Mở Enterprise → Learn, bật **Use OpenAI**. Chọn một tác vụ mẫu hoặc nhập mã quy định. Các chế độ offline và cấm LLM vẫn giữ luồng cục bộ.

| Chức năng | Model | Đầu vào và đầu ra |
| --- | --- | --- |
| Intent Classification | GPT-6 Luna | Chỉ số từ khóa đã biết → một trong bốn tác vụ hoặc REVIEW |
| Personal Assistant | GPT-6 Luna | Tác vụ đã phân loại → giải thích bằng tiếng Việt |
| Product & Business | GPT-6.2 Sol | Mục tiêu mẫu → mục tiêu persona |
| Solution Architecture và Decision Model | GPT-6.2 Sol | CONFIRM → đề xuất kiến trúc, giải thích lựa chọn chiến lược |
| Software Engineering và Complex Code | GPT-6.2 Sol | PROPOSE → hướng dẫn triển khai và hàm Python minh họa |
| Quality & Risk | GPT-6.2 Sol | TEST → rủi ro và ca kiểm thử đề xuất |
| Document Understanding | GPT-6.1 Terra | Read PDF → đọc PDF quy định tổng hợp do máy chủ tạo theo mã đã kiểm quyền |
| Embedding | text-embedding-3-large | So độ tương đồng của chủ đề và tối đa tám chính sách trong cùng lần gọi |
| GraphRAG Answer Generation | GPT-6.2 Sol | Tóm tắt quy định trong tối đa ba nguồn đã xếp hạng |
| Runtime Agent | GPT-6 Luna | Explain counts with Luna → diễn giải số dòng và số bản nháp của lần chạy thủ công |

## Phạm vi

- Thử **Ask Luna** với “Theo dõi hợp đồng procurement”. Thử **Read PDF** và **GraphRAG** với MS-01 hoặc TM-13. Xem định danh model và nguồn trong phần chi tiết. API riêng dùng POST `/api/v1/assist` với `live: true`, `query` và `action` là `personal_assistant`, `document` hoặc `graphrag`.
- Query gốc và tệp người dùng không đi qua gateway. Danh sách mã, chỉ số từ khóa và số đếm được kiểm tra tại máy chủ. Câu trả lời chỉ phản ánh ngữ cảnh mẫu. Luna và Terra là phương án tạm thời khi chưa cấu hình SmartBot và OCR. Không chuyển tài liệu khách hàng sang OpenAI khi có lỗi VNPT.
- Truy xuất GraphRAG lọc quyền trước, sau đó dùng embedding OpenAI để xếp hạng lại quy định diễn tập. Kho pgvector cục bộ 256 chiều vẫn dùng cho tìm kiếm và offline. Hai không gian vector độc lập.
- Sol hỗ trợ giải thích và tạo bản nháp. Mã minh họa chỉ hiển thị dưới dạng văn bản. Compiler, Decision Model theo quy tắc, sandbox, quyền và duyệt của người vận hành tiếp tục quyết định phát hành. Cặp thiết kế và quyết định dùng chung một lần gọi, tương tự cặp triển khai và mã.
- Tóm tắt runtime là tùy chọn riêng cho bàn khởi chạy. Lịch tự động và các bàn nhận bàn giao không gọi model. Giao diện công khai và console kế thừa giữ cơ chế tách mạng hiện hành.
