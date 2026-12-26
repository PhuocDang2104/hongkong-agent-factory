---
name: atoms-landing
description: Chỉnh trang chủ ATOMS, hiệu ứng cuộn, cảnh laptop, Prompt, workflow và phần giới thiệu bảo mật bằng tiếng Anh và tiếng Việt.
---

# Chỉnh trang chủ ATOMS

Đọc `../../README.md` tính từ thư mục chứa skill. Trong monorepo, đọc thêm `AGENTS.md`, `frontend/AGENTS.md`, `.agents/skills/ai-factory-office/SKILL.md` và `contracts/atomix.md`. Giữ nguyên các route đăng nhập, công cụ và văn phòng. Giới hạn mọi thao tác chạy thử ở dữ liệu mô phỏng.

## Nội dung và tương tác

1. Đặt tiếng Anh làm mặc định trong `index.html`. Đồng bộ tiếng Việt ở `templates`, `setLanguage`, `setTask` và `setReview` trong `landing/app.js`. Dùng cách viết tự nhiên, giữ tên ATOMS, Bob the Agent, AI agent, workflow và prompt.
2. Giải thích dữ liệu đến từ dịch vụ người dùng kết nối, nhật ký hoạt động và quyền xem màn hình. Trang demo chỉ mô tả các quyền này. Không yêu cầu quyền truy cập thật hoặc gửi prompt ra mạng. Gán nội dung người dùng bằng `textContent`.
3. Giữ chung một dòng thời gian cho nút, cuộn, cảm ứng và bàn phím. Các mốc lần lượt là trang đầu `0`, kết nối `0.5`, gợi ý chủ động `1`, xác nhận prompt `1.5`, làm mẫu bằng Skill Recorder `1.75`, workflow `2`, Bob `3`, kết thúc `4` và bốn trụ cột `5`.
4. Trong Bước 01, **View workflow** mở prompt trên cùng laptop. **Yes, preview** chuyển sang cảnh Skill Recorder. Hai nút ghi màn hình và tải video chỉ để minh họa. Người xem cuộn, dùng bàn phím hoặc chọn Bước 02 để xem workflow. Khi quay lại hoặc đổi ngôn ngữ, giữ yêu cầu người dùng đã sửa.
5. Chỉ cho phép tương tác với cảnh đang hiện bằng `inert`. Cập nhật `aria-current` và nhãn truy cập khi thêm cảnh hoặc thay đổi điều hướng.

## Hình ảnh và chuyển động

- Dùng nền trắng có chấm và ánh sáng trôi nhẹ. Giữ khuôn mặt và áo vest sạch khi cảnh đứng yên. Dùng thẻ xoay theo chiều sâu và chuyển cảnh màu xanh.
- Giữ cùng nhân vật hư cấu qua bốn ảnh trong `landing/assets`. Chân dung nhìn chếch sang trái. `turn-sequence.webp` gồm sáu góc máy đồng nhất trên lưới 3 × 2. Khi thay ảnh, đối chiếu vị trí tai, cằm và cổ áo theo cả hai chiều cuộn trong `figure.js`.
- Khi thay `shoulder.webp` hoặc `shoulder-mobile.webp`, đo lại bốn góc vùng hiển thị theo thứ tự trên trái, trên phải, dưới phải, dưới trái. Cập nhật `wide` và `tall` trong `studio.js`. Giữ vùng hiển thị 1600 × 980 và lớp Prompt cùng ma trận chiếu.
- Nạp GSAP, cards, scene và app theo đúng thứ tự trong HTML. Ảnh chân dung dự phòng cần hiện được khi WebGL không khả dụng. Giữ tuỳ chọn giảm chuyển động.

## Rà soát

Kiểm tra EN và VI ở 1440 × 832, 390 × 844 và 320 × 690. Thử bấm, nhấn Enter, cuộn ngược, đổi ngôn ngữ giữa hai cảnh, sửa prompt, đổi lịch và chạy thử Bob. Kiểm tra mũi tên biến mất cùng workflow, hai đường dẫn vào ứng dụng và khả năng quay lại trang chủ. Ghi rõ môi trường, phần đã chạy và phần còn thiếu trong `docs/acceptance.md`.
