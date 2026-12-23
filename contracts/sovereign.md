# ATOMS · luồng phát hành có kiểm soát

## Kế hoạch và ranh giới

1. Mốc đối chiếu là `09a082a`. Theo dõi từ `useWorkshop.send` qua `composer`, `factory.advance`, `useOperations` tới `operations`. Các phiên Studio cũ ở trình duyệt, API office chỉ đọc. Giữ nguyên luồng này, API OIDC và Alembic 0001–0005 của Trade Finance. Kiểm tra bằng test-api, test-web, verify-private và smoke trên VM.
2. Bổ sung gói `factory.sovereign`, schema SQL độc lập và LangGraph. Factory xác nhận persona và đề xuất trước khi dựng. Runtime chạy bản bất biến tại bàn. Kiểm tra phiên bản, phân quyền, thử từng nhánh và duyệt từng tác động bằng dữ liệu mô phỏng.
3. Nối kho riêng, FTS, vector và Neo4j qua outbox. Tích hợp Studio khi bật `VITE_ATOMS_UPGRADE`, giữ chế độ xem mặc định. Kiểm tra hai chiều khi sửa workflow và hai chế độ Graph.
4. Dựng stack thử riêng trên VM. Kiểm tra khôi phục, thu hồi, hai ca nghiệp vụ và ảnh. Quay lui bằng cách dừng stack thử, giữ nguyên volume và checkout. Không cập nhật traffic hoặc DB đang chạy.

## API

Factory có năm agent phòng ban. Mỗi agent là một node LangGraph và có một ngữ cảnh cho toàn bộ đầu việc của nó trong một lượt dựng. Bốn điểm dừng CONFIRM, PROPOSE, BUILD, TESTED vẫn giữ nguyên. Worker là nhãn công việc để đối chiếu đầu ra, không có phiên riêng. Runtime tiếp tục chạy workflow của bản đã phát hành.

- GET `/workspace` bổ sung `departments` theo mã phòng ban, gồm tên và các đầu việc. Sự kiện lịch sử và SSE giữ trường `role` để khớp worker 3D, thêm `department` theo mã phòng ban.
- Artifact mới bổ sung `department` và `context_id`. Các đầu việc cùng phòng và cùng lượt nhận một mã chung. Khi sửa, chỉ mang theo hai kết quả Product & Business. Các đầu việc còn lại nhận ngữ cảnh mới. Artifact cũ không bắt buộc có hai trường này.

Các đường dẫn nằm dưới `/api/v1` trên origin SSH thử được cấp quyền. Nginx xác thực kênh bằng socket riêng và ghi đè danh tính cho người dùng mô phỏng. Máy chủ đặt phạm vi RLS theo tài khoản. Không nhận tenant, quyền hoặc thread từ JSON.

- GET `/workspace` lấy jobs, desks, runs, approvals, events, skills, catalog, gateway.
- Activity lấy tối đa 100 lần chạy gần nhất trong phạm vi RLS, lọc các release được phép trước khi giới hạn và sắp theo thời gian thực thi `at` giảm dần. Giao diện chọn theo `desk_id`, giữ `release_id`, `trigger`, kết quả và trạng thái của từng lần chạy. Các mốc dựng từ `events` dùng cho tiến trình nhà máy. GET `/jobs/{id}/events` là SSE chứa metadata có thứ tự.
- POST `/proposals` tạo Learn. POST `/jobs/{id}/decisions` với version và CONFIRM, PROPOSE, APPROVE hoặc REJECT. PUT `/workflows/{id}/draft` có If-Match để sửa bằng workflow hoặc query. POST `/workflows/{id}/tests` và `/workflows/{id}/deploy` cùng kiểm tra version.
- POST `/desks/{id}` điều khiển lịch, bàn giao, tháo hoặc quay lại bản đã thử. POST `/runs` có desk_id và idempotency_key. POST `/approvals/{id}/decisions` duyệt từng bản nháp vào kênh thử nội bộ.
- GET `/graph` nhận focus, depth, kind, q, offset, limit. GET `/knowledge` tìm bằng chứng. PostgreSQL là nơi xác minh quyền và phiên bản cuối.
- Trả 403 khi thiếu quyền, 409 khi hành động hết hiệu lực và 412 khi ghi đè nháp cũ. Tách mã lỗi khỏi nội dung nguồn. Không cho kênh bên ngoài tạo agent.
