# Hai mức mô hình cho AI Factory

| Tác vụ | Test trên VNPT Việt Nam | Đề xuất production |
|---|---|---|
| Phân loại yêu cầu Ask | gpt-6.1-terra | deepseek-flash |
| Hiểu yêu cầu Builder | gpt-6.2-sol | deepseek-v4-pro |

Đây là ánh xạ theo nhiệm vụ. Chưa đo độ tương đương về độ chính xác, tốc độ hoặc giá. Tham chiếu [Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra), [Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) và [danh mục DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/).

Gateway chỉ phân loại ý định thành cấu trúc hẹp và kiểm tra lại bằng Pydantic. Graph và câu trả lời có nguồn được tạo từ dữ liệu nghiệp vụ. Lịch, số học, quyền, kiểm soát trùng và quyết định duyệt đều do mã xác định. Đường dẫn [Responses](https://developers.openai.com/api/docs/guides/structured-outputs/) dùng JSON Schema và store=false. Điều này không đảm bảo loại bỏ mọi nhật ký nhà cung cấp. DeepSeek dự kiến dùng [JSON Output](https://api-docs.deepseek.com/guides/json_mode/) với Chat Completions và xác thực lại phía máy chủ.

Mặc định dùng rules và Templates only. Muốn mở thử OpenAI cần đúng địa bàn [được hỗ trợ](https://developers.openai.com/api/docs/supported-countries/), phê duyệt project, hạn mức, mạng chỉ tới nhà cung cấp và secret file riêng của gateway. Chỉ xử lý dữ liệu mẫu đã duyệt. Không đặt key vào VITE, API, worker, Dockerfile, Git hoặc chat. Không dùng proxy VNPT để chuyển tiếp yêu cầu từ địa bàn không được hỗ trợ.

Cấu hình production DeepSeek là đề xuất kỹ thuật. Trước sử dụng cần rà nơi xử lý, hợp đồng, dữ liệu, đánh giá song ngữ, khả năng truy cập từng model và đo chi phí. Cấu hình AWS Hong Kong luôn cách ly, không kết nối hai API công khai và không phát hành tài nguyên. Voice và OCR ngoài chưa bật.
