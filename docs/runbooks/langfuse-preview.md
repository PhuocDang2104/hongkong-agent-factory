# Theo dõi Pip và Factory trên production và 8104

Hai Recorder gửi dữ liệu vào cùng project ATOMS trên VM Langfuse tự quản. Chọn bộ lọc Environment để phân biệt `production` và `test-8104`. Người có quyền Viewer của project đọc được nội dung ở cả hai môi trường. Bộ lọc không phân tách quyền. Chỉ dùng dữ liệu mô phỏng. Tracing mặc định tắt và không tự chuyển sang Langfuse Cloud.

## Cấu hình production

- `scripts/pa-public` lưu [cấu hình Compose](../../infra/deploy/gcp/langfuse.yaml) cùng từng bản phát hành. `scripts/vnpt-gcp` chỉ nạp cấu hình khi bản đích có hỗ trợ và trên máy có `deploy/langfuse/production/recorder.json`. Tệp thật chỉ cho UID 12001 đọc, ngoài Git, gắn chỉ đọc vào Recorder. Các dịch vụ API, graph, worker thực thi và bản nội bộ không nhận khóa. Bản khôi phục trước tích hợp vẫn chạy được.
- Tệp gồm `base_url` cố định là `http://atoms-lf-production:8080`, cặp `public_key` và `secret_key` của project, cùng cờ `capture_io` kiểu boolean. Production yêu cầu `PA_PUBLIC=1`, `ATOMS_LANGFUSE_ENVIRONMENT=production` và `ATOMS_LANGFUSE_RELEASE` bằng mã cây Git 40 ký tự. Không bật `PA_LOOPBACK_PREVIEW` trên production. Kiểm tra trường `version` của observation với `deploy/current`, gồm cả khi rollback.
- Proxy `atoms-lf-production` dùng mạng `vnpt-factory_recorder_out`, chính sách khởi động `unless-stopped`, không mở cổng host. Nginx dùng cấu hình và chứng chỉ máy khách riêng trong `deploy/langfuse/production/bridge` gắn chỉ đọc ở `/client`. Chỉ cho chuyển POST đến đường nhận OpenTelemetry qua TLS hai chiều. Thay chứng chỉ trước 30/12/2028. Proxy 8104 và chứng chỉ của nó độc lập.
- Khi thay đổi cấu hình, tạo lại Recorder qua quy trình triển khai. Để tắt nội dung, đặt `capture_io` thành `false`. Để tắt ghi hoàn toàn, bỏ tệp khỏi đường dẫn kích hoạt rồi triển khai lại. Kiểm tra một yêu cầu mới vì tiến trình đọc cấu hình lúc khởi động. Tắt không xóa lịch sử cũ. Sự cố thu thập không được làm chạy lại yêu cầu của người dùng.

## Máy chủ và quyền truy cập

- Truy cập giao diện HTTPS và đăng nhập vào tổ chức ATOMS. Tài khoản Viewer chỉ đọc, kể cả nội dung prompt và đầu ra đã ghi. Tổ chức đang có một project. Kiểm tra lại phạm vi trước khi thêm project khác. Đăng ký tự do đã tắt.
- VM riêng chạy Docker Compose trong `/opt/atoms-langfuse`. Kiểm tra `sudo docker compose ps` trong thư mục này và `http://127.0.0.1:3105/api/public/health` trên VM. Hai proxy HTTPS và nhận trace chạy riêng. Cổng web nội bộ, Postgres, ClickHouse, Redis và MinIO không mở ra Internet.
- Chứng chỉ HTTPS của giao diện do Caddy gia hạn. Chứng chỉ hai chiều giữa các VM là cặp riêng, cần thay trước 30/12/2028. Nếu địa chỉ gửi của VM 8104 đổi, cập nhật đúng địa chỉ trong quy tắc tường lửa nhận trace. Địa chỉ máy đích đã được giữ cố định.
- Bản sao lưu lúc chuyển máy trong `backup/` trên cùng đĩa với dữ liệu chạy. Đây là bản khôi phục tại thời điểm chuyển máy. Chưa có lịch sao lưu định kỳ ra ngoài VM. Khóa và cấu hình chứa mật khẩu chỉ dành cho quản trị viên.

## Đọc một lượt tạo agent

1. Mở project ATOMS, chọn môi trường cần xem. Dùng mã `X-ATOMS-Trace-Id` trên phản hồi thành công để mở đúng lượt trong giao diện v4. Khi dùng API, đọc `GET /api/public/v2/observations?traceId=…&fields=core,basic,usage,io,model` với khóa của project.
2. Mở `pip.chat`. Mỗi lần gọi model có một `GENERATION`. Xem `tool.prepare_query`, `pip.assess`, `factory.precheck` và `pip.audit` nếu có. `check_only` chỉ kiểm tra phương án. `prechecked` cho biết kế hoạch nào được dùng lại.
3. Mở `factory.preview` và `factory.build` cùng phiên. Kiểm tra các lần dừng `CONFIRM`, `PROPOSE`, `BUILD`, `TESTED` và kết quả `factory.validate_table`. Dừng chờ quyết định là trạng thái bình thường. Chỉ có `factory.run` mới chứng minh đã yêu cầu chạy chương trình bảng.
4. Đối chiếu số dòng kết quả và ngoại lệ với giao diện. Thời gian của bước cha đã bao gồm các bước con. Tổng token chỉ cộng từ các lượt gọi model. Để trống chi phí khi model chưa có giá.

## Đọc nội dung chi tiết ở cả hai môi trường

Chỉ dùng dữ liệu giả lập. Mặc định SDK ghi trạng thái, thời gian, số lượng, model và mức sử dụng. Trong tệp cấu hình riêng của Recorder 8104, đặt `capture_io` thành giá trị JSON `true` để ghi nội dung. Chuỗi `"true"` không bật tùy chọn này. Sau khi thay đổi cấu hình cần tạo lại riêng Recorder với đúng tệp. Khi tắt, các trace cũ vẫn còn trong ổ dữ liệu của Langfuse.

| Quan sát | Cần xem |
| --- | --- |
| `model.generation` | Mở Input → `request` để đọc `instructions`, `input` hoặc `messages`, định nghĩa tool và cấu hình model sau khi định tuyến. Output → `response` chứa phản hồi hiển thị từ nhà cung cấp trước khi chuẩn hóa. Một số trường là chuỗi JSON theo giao thức của model. |
| `tool.*` | Đối chiếu `input.call_id` và `input.arguments` với lời gọi hàm của model. `result` là giá trị trình xử lý trả về. Nếu `structured` là true, hàm được dùng để lấy dữ liệu có cấu trúc. Bước thẩm định kế tiếp vẫn có thể bác đề xuất. |
| `factory.precheck` | Đọc brief đã thay ký hiệu từ Pip, ngôn ngữ, chế độ báo cáo, danh sách công thức và loại tương tác. Xem `factory.retrieve` và model bên trong `factory.plan` để phân biệt phần Factory tra cứu thêm. |
| `factory.handoff` | Đối chiếu `request` và `checked_plan` khi xem trước với kết quả kiểm tra khả thi. Khi đã có kế hoạch, Factory có thể kiểm tra lại mà không gọi model thêm. |
| `factory.execute_table` | Mở `table.partition` nếu có trường bắt buộc, rồi `table.read`, các phép biến đổi và `table.output`. Mỗi bước ghi đầu vào và đầu ra trong lần chạy thật. |

Lượt chat có tệp tham chiếu và chat Workspace demo vẫn chỉ ghi thông số. Loại khỏi dữ liệu gửi đi các trường xác thực, phiên, tệp, nội dung suy luận nội bộ và trường mã hóa. Bộ lọc cũng kiểm tra JSON lồng trong chuỗi. Mỗi payload vượt 192 KiB được thay bằng dấu `size_limit`. Lỗi HTTP chỉ ghi mã trạng thái và loại lỗi. Bộ lọc không bảo đảm nhận ra mọi bí mật trong văn bản tự do. Không nhập thông tin thật, không đưa tệp xuất trace vào Git hay bản dựng.

Các yêu cầu gợi ý và chat trên Canvas có tên `pip.recommendation` và `query.chat`. Mỗi phiên tương ứng với một phiên Recorder trên trình duyệt, có thể bao gồm nhiều cuộc hội thoại. Mã phiên được băm với khóa ngẫu nhiên trong bộ nhớ, đổi sau khi khởi động lại Recorder. Không dùng mã đó để xác thực. Phạm vi này chưa theo dõi toàn bộ ứng dụng, giọng nói hay diễn biến DOM.

## Theo dõi lượt chạy từ Studio

Trong cấu hình riêng của Recorder, thêm `trace_url` dạng `https://<host>/project/<project-id>/traces` của giao diện Langfuse, không có dấu gạch chéo cuối. Giữ nguyên `base_url` của proxy nhận OTLP. Tạo lại Recorder với đúng tệp của môi trường. Bật `capture_io` khi kiểm thử dữ liệu tổng hợp. Trình duyệt chỉ nhận địa chỉ giao diện, cờ ghi nội dung và mã trace tương ứng với lượt chạy. Quyền đọc trace do Langfuse kiểm tra khi mở tab.

Chạy lại một agent cũ hoặc chạy agent vừa tạo. Trên Canvas, **Xem trace** mở lần chạy gần nhất. Trong **Hoạt động → Lịch sử chạy**, mở từng kết quả để xem đúng lần đó. Sau khi tải lại trang, đối chiếu mã trace, `agent_id`, `agent_version`, `run_id`, `trigger` và `engine`. Khi tạm dừng chờ duyệt, các bước tiếp theo dùng lại trace ban đầu. Mỗi lần chạy lại có mã mới. Nút chỉ hiện khi tra được liên kết. SDK gửi nền nên có thể cần chờ vài giây để xem dữ liệu.

- `factory.run` và `recorder.run` ghi kết quả thực thi trên máy chủ. Xem từng toán tử trong `table.*` hoặc `node.*`.
- `workflow.run` nhận báo cáo từ Studio sau khi lưu thành công. `client.canvas` kèm số thứ tự, node cha, trạng thái, thời gian xử lý cục bộ theo micro giây và các dòng dữ liệu. `client.supplier` lấy các bước từ ảnh chụp kết quả đã xác nhận của API. Lượt định kỳ của Supplier được chuyển khi Studio đồng bộ kết quả. Không suy ra thời gian xử lý trên máy chủ từ thời gian gửi báo cáo.
- `execution.run` nối các lần quan sát, tra cứu, tính toán, duyệt và xác minh qua mã lượt chạy. Trạng thái thao tác trong tab dựa trên xác nhận của tiện ích. Trace không chứa video hay bản ghi toàn bộ DOM.

Studio giới hạn mỗi phía của một bước ở 100 dòng, 4.096 ký tự mỗi dòng và giảm tiếp khi báo cáo lớn. Kiểm tra `truncated`, `input_count`, `output_count`. Với bảng lấy từ tệp người dùng, chỉ gửi số lượng và trạng thái. Call Review dùng văn bản mẫu trong `shared.training_call`. File âm thanh không đi qua luồng này.

Recorder giữ ánh xạ mã lượt chạy, agent, trace và span trong `/var/lib/pa-agents/runtime-<environment>.sqlite3` trên volume của từng môi trường. Khi vượt 50.000 bản ghi, xóa 1.000 ánh xạ cũ nhất. Lịch sử chỉ giữ mã tra cứu. Liên kết cũ có thể mất nếu xóa volume hoặc dữ liệu Langfuse hết hạn. Không tạo lại trace cho lịch sử trước khi bật tính năng. Nếu tắt theo dõi hoặc bộ nhận gặp lỗi, kiểm tra biên nhận của agent trước khi quyết định chạy lại.

## Cấu hình riêng của 8104

- Dùng image Recorder có extra `tracing` và giữ `PA_LOOPBACK_PREVIEW=1`. Chỉ bật khi có `ATOMS_LANGFUSE_CONFIG_FILE` trỏ đến một tệp JSON gắn chỉ đọc lúc chạy. Các trường bắt buộc gồm `base_url`, `public_key`, `secret_key` và `release`. Lấy cặp khóa từ project tự lưu trữ, dùng mã bản dựng cho release. Giữ tệp riêng ngoài Git, ngoài ngữ cảnh build, chỉ cấp quyền đọc cho UID chạy Recorder.
- Địa chỉ nhận cho 8104 là `http://atoms-lf-bridge:8080` trong mạng riêng của Recorder. Chỉ chuyển POST tới `/api/public/otel/v1/traces` qua TLS xác thực hai chiều đến cổng 8443 của VM đích. Cổng này chỉ nhận từ IP của máy 8104. Giao diện công khai đi qua HTTPS trên cổng 443.
- SDK gửi theo lô ở nền. Laptop có thể tắt. Nếu đường giữa hai máy hoặc bộ nhận bị gián đoạn, giao dịch vẫn tiếp tục nhưng các lô có thể mất sau khi hết lượt thử. Kiểm tra hai proxy, địa chỉ, chứng chỉ và nhật ký trước khi thử bằng yêu cầu mới. Không coi khoảng trống trace là bằng chứng không có giao dịch.
- Để tắt hẳn, bỏ biến cấu hình và mount tương ứng của riêng Recorder 8104, tạo lại dịch vụ này, kiểm tra sức khỏe rồi dừng đường chuyển tiếp. Không xóa dữ liệu, đổi phiên bản production hoặc chạy lệnh dọn chung.
- Để giữ số liệu nhưng ngừng ghi nội dung, bỏ `capture_io` hoặc đặt về `false` trong cấu hình riêng, sau đó tạo lại Recorder 8104. Nếu thêm trường mới, kiểm tra dữ liệu thực được gửi và thử lỗi bộ xuất trước khi bật.
