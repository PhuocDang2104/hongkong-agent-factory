# Kiểm tra đầu ra model và cơ chế thử lại

Bản tích hợp trên nhánh `codex/proactive-review`, kiểm thử trên VM ngày 31/12/2026 UTC. [Kết quả nghiệm thu](acceptance.md).

## Hai lỗi ưu tiên cao

1. Trước đây nhà cung cấp chỉ nhận yêu cầu trả JSON ở một số đường gọi. Nay [adapter](../backend/src/factory/adapters/models/model_api.py) gửi `json_schema` với các phản hồi có tên và schema. Backend vẫn kiểm tra hợp đồng gốc trước khi chuyển kết quả cho ứng dụng. Nếu nhà cung cấp trả 400/422 và nói rõ không hỗ trợ định dạng đó, lần gọi còn lại có thể dùng JSON mode với cùng schema và bộ kiểm tra. Tool có schema tham số và luôn được kiểm tra cục bộ, kể cả khi dịch vụ không có strict tool calling.
2. [Factory Reviewer](../backend/src/factory/domain/projects.py) dùng kiểu Pydantic `ProjectReview` đóng. [Adapter](../backend/src/factory/adapters/models/discovery.py) yêu cầu đúng một tool review. [LangGraph](../backend/src/factory/sovereign/pip_factory.py) kiểm tra lần cuối trước khi phân nhánh, kể cả khi một adapter khác bỏ qua kiểm tra ở tầng dưới.

| Verdict | Điều kiện |
| --- | --- |
| `pass` | Danh sách vấn đề và câu hỏi đều rỗng. |
| `revise` | Từ 1 đến 5 vấn đề cụ thể dài tối đa 300 ký tự mỗi mục và câu hỏi rỗng. |
| `clarify` | Đúng một trường câu hỏi có nội dung, tối đa 800 ký tự và danh sách vấn đề rỗng. |

Cả ba trường `verdict`, `issues`, `question` đều bắt buộc. Sai kiểu, thừa trường hay phản hồi không thể diễn giải đều bị từ chối. Chỉ một `pass` hợp lệ được đi tiếp.

## Giới hạn gọi model

[Kiểm tra cục bộ](../backend/src/factory/adapters/models/output_schema.py) đọc JSON, chặn khóa trùng và số không hữu hạn, kiểm tra theo JSON Schema, rồi chạy Pydantic với hợp đồng có gắn kiểu. Không tải tham chiếu schema từ mạng. [Cơ chế dùng chung](../backend/src/factory/adapters/models/model_retry.py) giới hạn mỗi lượt sinh phản hồi ở hai lần gọi, kể cả khi một adapter gọi qua gateway lồng nhau.

- Sai cấu trúc được yêu cầu sửa một lần nếu còn thời gian. Chỉ gửi mã lỗi và đường dẫn trường đã lọc. Không gửi lại nguyên văn kết quả sai.
- Lỗi mạng và HTTP 408, 429, 500, 502, 503, 504 có thể được thử lại khi còn đủ thời gian. Gọi lại cùng tuyến tôn trọng `Retry-After`. Không tự gửi lại ảnh, tệp hay âm thanh sau lỗi mạng. Các yêu cầu luồng thoại trực tiếp, nhận dạng và phát âm thanh có vòng đời riêng.
- Một lần thử lại chỉ sinh và kiểm tra đầu ra. Không bao quanh thao tác ghi, gửi mail, thực thi tool hay bấm duyệt. Lỗi đọc phản hồi khác với vấn đề nghiệp vụ mà Factory cần lập lại kế hoạch.
- Thời gian chờ được tính lại từ thời gian còn lại trước mỗi lần gọi. HTTPX giới hạn từng giai đoạn mạng, nên đây không phải cam kết độ trễ đầu cuối.
- Langfuse ghi `attempt`, `fallback`, mã HTTP và sự kiện `model.retry` gồm loại lỗi. Chính sách ẩn dữ liệu nhạy cảm, tùy chọn ghi chi tiết và ranh giới môi trường không đổi.

## Xác nhận yêu cầu từ Pip đến Factory

- Khi Pip lặp lại cấu trúc JSON đầu vào trong câu trả lời, trong `reply` hoặc `brief` của tool, adapter từ chối kết quả trước khi gọi tool. Nó yêu cầu trả lời lại đúng một lần nếu còn thời gian. Bộ kiểm tra nhận dạng theo những khóa có trong ngữ cảnh hiện tại, kể cả JSON bị cắt hoặc bọc trong Markdown. Vẫn chấp nhận JSON do người dùng yêu cầu với cấu trúc khác. Đây là kiểm tra cấu trúc, không phát hiện được mọi kiểu diễn đạt lại bằng văn xuôi.
- Schema tạo dự án yêu cầu 1–14 trường và 1–32 bước. Precheck có 90 giây cho yêu cầu đã đánh giá và 45 giây khi thăm dò phương án. Nếu dịch vụ chưa xác nhận, hệ thống giữ quyết định người dùng đã cung cấp và chưa cấp vé tạo.
- Reviewer chờ tối đa 35 giây mỗi lần. Lần thử thứ hai sau lỗi mạng còn phụ thuộc vào thời gian còn lại của đồ thị. Một verdict hợp lệ yêu cầu sửa nghiệp vụ (`revise`) quay về bước lập kế hoạch riêng. Cần phân biệt bước này với `model.retry` khi đọc trace.
- Trên đường thành công, so sánh brief và quyết định đã kiểm tra giữa `factory.precheck` và `factory.handoff`. Bước xem trước và dựng agent phải tái sử dụng kế hoạch đã duyệt. Đối chiếu kết quả bằng mã phiên, mã trace, trạng thái `TESTED` và các node đầu ra.

## Proactive

[Backend Proactive](../backend/src/factory/adapters/models/proactive.py) chỉ chấp nhận một ID trong danh sách của request hiện tại hoặc `SKIP`. Nếu không có lựa chọn hợp lệ, bỏ qua model. Sau khi nhận ID, backend kiểm tra lại danh sách, xác định vị trí, dựng edit hoặc câu hỏi và tạo lời giải thích bằng ngôn ngữ giao diện.

[Tuyến model](../backend/src/factory/adapters/models/vertex_proactive.py) dùng OpenRouter với `google/gemini-helium`, reasoning `minimal`, giới hạn cả `provider.only` và `provider.order` ở `google-vertex/global`. Tắt tự đổi provider, yêu cầu hỗ trợ tham số và kiểm tra model cùng provider trả về. Không có khóa GCP mới. Không dùng Google AI Studio.

- Lượt đầu dành tối đa 9 giây chờ mạng để giữ thời gian dự phòng trong ngân sách 28 giây.
- Khi tuyến chính gặp lỗi tạm thời, lần gọi thứ hai dùng `deepseek/deepseek-v4.1-flash-1214` với reasoning `high` qua OpenRouter. Nếu ID sai thì sửa trên chính Helium. Hai nhánh dùng chung một lượt thử lại.
- Không chuyển sang DeepSeek khi model trả `SKIP`, sai tuyến, thiếu quyền, sai thông tin xác thực hoặc bị chặn vì chính sách. Nếu cả hai lần đều lỗi, Proactive không tạo edit.
- [Quy tắc định tuyến của OpenRouter](https://openrouter.ai/docs/guides/routing/provider-selection) cho phép chọn endpoint cụ thể. [Danh sách endpoint Helium](https://openrouter.ai/api/v1/models/google/gemini-helium/endpoints) phân biệt Vertex và AI Studio. Đầu vào đi qua OpenRouter và tuyến Vertex là global. DeepSeek dùng tuyến riêng của OpenRouter. Kết quả kỹ thuật này không xác nhận điều kiện lưu trú dữ liệu tại Hong Kong.

## Phạm vi từng nhánh

| Luồng | Kiểm tra trước khi sử dụng kết quả | Vòng nghiệp vụ vẫn giữ |
| --- | --- | --- |
| [Pip và tool](../backend/src/factory/adapters/models/conversation.py) | Kiểm tra envelope, tên, số lượng tool và schema tham số trước khi `invoke`. Dịch vụ kiểm tra `QueryTurn`, `Preview`, `Note` và nguồn dữ liệu. | Giới hạn 12 lượt tool. Phản hồi lỗi nghiệp vụ có thể dẫn tới một lượt hội thoại mới. |
| [Requirement Assessment](../backend/src/factory/adapters/models/requirements.py) | `Evaluation` và `Audit` cho hai tool đánh giá. Đối chiếu dữ kiện với người dùng, tệp và ứng dụng. | [Sửa trích dẫn](../backend/src/factory/application/services/requirements.py) một lần khi thỏa điều kiện. |
| [Studio và Factory](../backend/src/factory/sovereign/pip_factory.py) | Schema tool, Pydantic review, biên dịch node, liên kết và ràng buộc nghiệp vụ. | Tối đa hai lượt lập kế hoạch Studio hoặc ba lượt ở nhánh có hiệu ứng, tính cả lần đầu. |
| [Automation](../backend/src/factory/adapters/models/automation.py) và [Browser](../backend/src/factory/adapters/models/direct_browser.py) | `Design`, `Verdict`, `Decision`, `Proposal` và kiểm tra đích, nguồn, thao tác có thể thực hiện. | Không nhân đôi thao tác trên trình duyệt. |
| [Sinh skill](../backend/src/factory/sovereign/factory_intake.py) | Kiểm tra cấu trúc đầu ra writer, ứng viên và hợp đồng, chạy thử trên dữ liệu mẫu. | Tối đa ba lượt thử mã khi kiểm thử thất bại. |
| [Dạy bằng thao tác](../backend/src/factory/adapters/models/teaching.py), [đọc màn hình](../backend/src/factory/adapters/models/screen_reader.py), [Workspace](../backend/src/factory/adapters/models/workspace.py) | Schema theo yêu cầu và kiểu Pydantic. Dịch vụ xác minh tác vụ và dữ liệu đã quan sát. | Bộ biên dịch có thể gửi một lượt phản hồi sửa đề xuất. |
| [Canvas, Mirror](../backend/src/factory/adapters/models/workflow_assistant.py), [báo cáo](../backend/src/factory/application/services/input_report.py), [Supplier](../backend/src/factory/adapters/models/supplier.py) | Schema cho JSON hoặc tool. Kiểm tra riêng về vị trí, bằng chứng từng ô, ký tự và các ID hợp lệ. | Không thực thi lại thao tác có hiệu ứng. Chat tự do vẫn nhận văn bản. |
| [Nhận diện ý định bất đồng bộ](../backend/src/factory/adapters/models/providers.py) | Kiểm tra JSON, `Intent` và giới hạn model theo profile. | Dùng cùng chính sách lỗi, tắt retry ngầm của HTTP transport. |

Tham khảo [Pydantic](https://docs.pydantic.dev/latest/concepts/json/), [Pydantic AI output](https://ai.pydantic.dev/output/) và [Pydantic AI retries](https://ai.pydantic.dev/retries/). Bản này dùng Pydantic có sẵn, bổ sung JSON Schema và registry tham chiếu cục bộ. Không thay LangGraph bằng framework khác.
