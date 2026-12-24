# ATOMS · Từ trợ lý đến agent đã lưu

Mục tiêu là cho khách thử một việc thật trong bộ dữ liệu mô phỏng, kiểm tra cách ATOMS học và dùng lại kết quả trong cùng trình duyệt. Phạm vi là bản Recorder có Workspace trên 8104. Giữ nguyên landing page, đường đăng nhập, các URL cũ và các giới hạn của bản công khai, Enterprise và console.

## Quyết định về trải nghiệm

- Trải nghiệm ngay mở trợ lý. Một ô trò chuyện, hai lối tắt Xem demo và Dạy bằng thao tác. Ba mục chính là Trợ lý, Agent của tôi và Hoạt động.
- Demo phát phần làm mẫu trước, sau đó ATOMS tự chạy. Thử thách ở ngay bảng, xem kết quả rồi xác nhận lưu. Dạy bằng thao tác vào thẳng Workspace sạch, không tự phát demo và không xin quyền micro.
- Trong Workspace và Canvas, công việc dùng trọn màn hình. Pip thu nhỏ có thể mở lại cuộc chat và ngữ cảnh hiện tại. Không tách một lịch sử chat khác. Giữ chức năng chuyên sâu trong các lệnh theo ngữ cảnh.
- Dùng xanh Pip #265BFF, mực #162341, chữ phụ #586885, viền #DCE4F1, nền #F6F9FF và giấy #FFFFFF. Chữ tiêu đề kế thừa nhận diện ATOMS, nội dung dùng bộ chữ Việt của Studio, mã dữ liệu dùng DM Mono. Pip là điểm nhận diện từ lúc đặt câu hỏi tới lúc thực hiện. Không tạo lịch sử hoặc số liệu trang trí.

## Kiểm tra đặc biệt

Không biến giá trị hóa đơn mẫu thành điều kiện cố định. Không ghi đè nháp khác. Cô lập phiên, tránh ghi hai lần khi gửi lại. Khôi phục sau tải lại và cập nhật dịch vụ. Bảo vệ nội dung nhập tay khi tắt PA.

## Thực hiện và kiểm chứng

1. **Factory**. Tạo kiểm thử trong `backend/tests/sovereign/test_recorder_agents.py`. `domain/saved_agents.py` định nghĩa đề nghị xem lại, xác nhận và chạy. `application/services/agents.py` kiểm tra biên nhận và phiên bản, dùng SheetWorkshop cho hai bộ, trả trạng thái TESTED trước khi duyệt. `application/ports/agents.py` và `adapters/agent_store.py` lưu theo phiên, một giao dịch cho mỗi lần xác nhận hoặc chạy. Kết nối trong bootstrap, entrypoints và overlay Recorder riêng. Thử đồng thời, lỗi dữ liệu và phiên lạ.
2. **Workspace**. Thêm bài kiểm tra thao tác và chuyển giao trong `frontend/tests` và `tests/e2e`. Tách hành vi dạy khỏi demo ở `recorder/workspace/room.ts`, `Workspace.tsx` và `Browser.tsx`. Sau một lượt xác minh, mở phần duyệt tại bảng. Nút lưu phải đợi biên nhận và dẫn đến agent dùng lại được. Thử đảo công thức, đổi PO, phiên bị cũ và sửa số bằng tay.
3. **Trợ lý và Canvas**. Trong `frontend/landing-kit`, `frontend/src/atomix.tsx` và `frontend/src/features/studio/assistant/`, nối Trải nghiệm ngay, cuộc chat dùng chung, danh sách, hoạt động, chạy lại và chỉnh quy tắc. Tận dụng `SharedAssistant`, `conversation.ts` và LearningStudio. Kiểm tra bản nháp từ hội thoại, hai ngôn ngữ, bàn phím và màn hình hẹp.
4. **Phát hành**. Dùng snapshot theo SHA-256 và `scripts/vnpt-gcp` trên phuoc-web-vm. Chạy recorder-api, recorder-web, Chrome kiểm thử thật trên bản cô lập, xem ảnh và chỉnh giao diện. Đối chiếu image, triển khai riêng vnpt-factory-test, xác nhận đường vào và chạy lại agent. Ghi bằng chứng trong `docs/acceptance.md`.
