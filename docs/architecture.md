# Kiến trúc ATOMS

Xem [ATOMS](../ATOMS.md) cho sơ đồ VPC, hợp đồng phân loại ý định, các bước VNPT, phân vùng dữ liệu và phạm vi demo. Phần dưới mô tả chi tiết các thành phần có sẵn trong kho mã.

## Trình soạn thảo Flow

Flow dùng React Flow để vẽ và chỉnh đồ thị. Mỗi workflow có bản nháp riêng trong localStorage. Chỉ bàn agent mới có giao diện chỉnh workflow. Hồ sơ nhân sự mặc định lấy vai trò và nhiệm vụ của phiên hiện tại để hiển thị tóm tắt đầu vào và đầu ra ở khung bên. Khi chạy thử, hệ thống kiểm tra kết nối, vòng lặp và giới hạn 32 node, 64 cạnh. Trình thực thi xử lý các đầu vào trước node nhận và ghi kết quả từng bước. Trợ lý cục bộ nhận các lệnh thêm nguồn, lọc từ khóa và giới hạn số mục.

Industry Radar dùng bài đăng, nhãn ảnh và tin RSS mẫu. Computer Vision đọc nhãn có sẵn và ChatGPT mô phỏng định dạng câu trả lời. Không gửi dữ liệu đến nhà cung cấp. Chỉ **Apply to desk** mới gắn đồ thị vào lượt chạy thật trên trình duyệt. Kết quả đi qua đồ thị trước khi lưu lịch sử và chuyển sang agent kế tiếp.

## Software Factory độc lập

- **Dữ liệu**. Trang đọc `sample.json` và dùng đồng hồ trình duyệt cho chu kỳ 240 giây. `useWorkshop` quản lý phiên và phiên bản. Hàm `project` tính trạng thái công việc cho văn phòng 3D, Canvas, Agents và Activity.
- **Hiển thị**. `Street.ts` điều khiển người đi bộ quanh sảnh. `Floor.ts` và `Walk.ts` đặt robot tại bàn và điều khiển chuyển động trong văn phòng. Thay đổi camera hoặc bật Reduce motion không làm dừng tiến trình.
- **Phiên cá nhân**. Query dùng mẫu cục bộ để tạo định nghĩa công cụ. Trình duyệt lưu phiên bản và các bước kiểm tra trong localStorage. Mỗi lần tải trang sẽ chọn lại phiên mẫu và giữ các phiên cá nhân trong danh sách.
- **Bàn giao**. Người dùng tải tệp HTML độc lập. Bản này không yêu cầu backend, cơ sở dữ liệu từ xa hay khóa mô hình. Xem [hợp đồng dữ liệu](../contracts/atomix.md).

## Tầng Agents & Tools

`desksFor` ánh xạ phiên có bản dựng vào bàn theo thời điểm khởi tạo. Mỗi khu có sáu chỗ. Bản mới đang dựng hoặc gặp lỗi vẫn giữ phiên bản thành công trước đó cho lần gọi tiếp theo. `AgentFloor` dùng lại camera, ánh sáng, mô hình robot và khu phố. Cảnh chỉ hiển thị dữ liệu và chuyển sự kiện chọn bàn về giao diện.

Trình điều phối trong `useOperations` kiểm tra hạn chạy khi mở trang, khi tab đổi trạng thái hiển thị và mỗi năm giây khi có lịch. Một giao dịch đọc và ghi IndexedDB kiểm tra lại hạn, chạy chuỗi và lưu kết quả. Mỗi bàn gọi tối đa một bàn kế tiếp. Chuỗi giới hạn tám bàn và từ chối vòng lặp. Cấu hình có số phiên bản để phát hiện chỉnh sửa đồng thời. BroadcastChannel báo cho các tab khác đọc lại dữ liệu.

Các thao tác chạy cục bộ gồm lọc tiêu đề chưa gặp, nhóm theo chủ đề, thống kê bản ghi và đóng gói HTML. Hai thao tác xử lý văn bản nhận kết quả từ bàn trước hoặc dữ liệu mẫu do người dùng nhập. Báo cáo đọc dữ liệu của đúng phiên và phiên bản công cụ. Chức năng **Open tool** và bản tải xuống dùng chung mã cố định. Tệp tải xuống không bao gồm lịch, lịch sử hoặc bản ghi.

## Console Trade Finance riêng

Ứng dụng mô phỏng Trade Finance. Không kết nối ngân hàng, không thẩm định tín dụng, không có SMTP. Mọi thư được duyệt chỉ xuất hiện trong view test_inbox trên PostgreSQL.

### Ranh giới
- `frontend/src/app/pages/RunPage.tsx` giữ một snapshot và một EventSource. Sự kiện chỉ chứa siêu dữ liệu. Khi có thay đổi, client lấy lại nội dung từ REST có kiểm tra quyền. Trùng seq bị bỏ, thiếu seq hoặc mất kết nối khóa lệnh. Nhấn vào bàn chỉ chọn hàng chờ, người dùng chủ động chọn phạm vi chat.
- `projectRun.ts` ánh xạ cùng tập case_run tới Canvas, WebGL, DOM và roster. Pixel có atlas 32 × 48, bốn chủ đề và neo desk cố định. Registry của Vite chỉ chép GLB khi bật build, API kiểm tra digest manifest. Các điểm neo 3D dùng mét. Mất WebGL trở lại Pixel. Không có animation nào xác nhận gửi thư.
- `backend/src/factory/domain` chỉ nhập thư viện chuẩn. WorkflowVersion kiểm tra cổng và đường đi, tạo digest kèm chính sách, hồ sơ mô hình, lịch và bộ mẫu. `application` dùng các port, `bootstrap.py` ghép PostgreSQL, đồng hồ và danh tính. OpenAPI và sự kiện sinh từ Pydantic tại VNPT. Trường nghiệp vụ giữ snake_case xuyên qua client để tránh ánh xạ trùng.
- `SqlUnitOfWork` đặt tenant và team trong từng transaction. API, worker, migration và chủ bảng dùng role khác nhau. Mỗi deployment phục vụ một phạm vi đã cấu hình. OIDC xác minh chữ ký, issuer, audience, nonce và MFA trên staging. Quyền lấy từ membership, grant và thời hạn. Session cookie chỉ chứa mã ngẫu nhiên. Dữ liệu hồ sơ chỉ trong bộ nhớ phiên.
- Worker nhận tối đa hai job qua SKIP LOCKED, dùng lease 45 giây và fencing token. Lịch theo Asia/Hong_Kong và ngày nghỉ mô phỏng năm 2026. Ngoài năm đã cấu hình, lịch tự động ngừng. Chạy tay vẫn qua cùng kiểm tra. Lỗi không thể khôi phục chuyển xử lý thủ công.
- Quyết định kiểm tra lại deployment, grant, version, người lập, kênh liên hệ và hash. Khóa giao dịch theo deployment rồi quyền, case, phiếu và draft. Thêm chứng từ dùng cùng khóa case. Kết quả bị chặn được commit trước HTTP 409. Khóa lệnh theo người, route và key, còn receipt duy nhất theo tenant, case, action và business date. CSV chống công thức.
- Dữ liệu mẫu là PDF có lớp chữ và metadata giả lập. PgArtifactStore lưu bytea cùng băm SHA-256 và nguồn gốc. Chưa cấp bucket riêng để kiểm chứng VNPT Object Storage. Không chuyển dữ liệu sang Hong Kong.
