# ATOMS Mirror

Mirror giúp ATOMS nhận ra việc một người lặp lại hằng ngày để gợi ý agent làm thay. Có hai phần:

| Phần | Người dùng tải | Thu gì |
|---|---|---|
| Tiện ích Chrome | `/mirror/ATOMS-Mirror-Chrome.zip` | Loại thao tác, loại trang và loại trường trong Chrome |
| Module cho máy tính, không bắt buộc | `/mirror/mac.sh` hoặc `/mirror/ATOMS-Mirror-Windows.cmd` | Loại ứng dụng đang ở phía trước |

Trang hướng dẫn là [`/?view=mirror-setup`](../src/features/studio/mirror/Setup.tsx). Lần đăng nhập đầu tiên trong Chrome trên máy tính mở trang này một lần, có nút **Để sau, vào Factory**. Trang giới thiệu có mục `#mirror`. Mở lại từ **Cài đặt › Workspace › Mirror**.

## Dữ liệu

- Chỉ ghi sau khi người dùng bấm **Đồng ý và bắt đầu ghi**, tới giờ dừng đã chọn. Có thể tạm dừng, dừng, bỏ qua một tab hoặc xóa bất kỳ lúc nào.
- Lưu mã thao tác như `copy`, `paste`, mã nơi làm việc như `mail`, `sheet`, và mã trường như `amount`. Mã hồ sơ được đổi thành bí danh có khóa.
- Không lưu nội dung gõ hoặc sao chép, địa chỉ trang, tiêu đề, ảnh màn hình hay số hồ sơ. Trang đăng nhập, thanh toán và trang có ô mật khẩu bị loại.
- Dữ liệu nằm trong bộ nhớ của tiện ích. Trang ATOMS đọc bản tổng hợp để hiển thị. Máy chủ chỉ nhận đoạn yêu cầu mà người dùng đã đọc, sửa và bấm **Mở trong Factory**.
- Khi cài, Chrome hỏi quyền đọc mọi trang web vì công việc lặp lại nằm ở nhiều trang khác nhau. Tiện ích chỉ gắn vào trang trong phiên ghi. Tab ẩn danh không được ghi.

## Tệp

- `chrome/` là tiện ích Manifest V3 ở dạng nguồn. `worker.js` giữ phiên, `observer.js` chạy trong trang, `patterns.js` tìm chuỗi lặp, `vocabulary.js` là toàn bộ mã được phép ghi.
- `desktop/` có chương trình đọc ứng dụng phía trước và bộ cài cho Mac và Windows. Chrome tự chạy chương trình này qua Native Messaging khi có phiên và tắt khi phiên dừng. Không có cổng mạng, dịch vụ nền hay mục khởi động cùng máy, không cần quyền quản trị. **Bản Windows mới kiểm tra bằng PowerShell trên Linux, chưa chạy trên máy Windows thật.**
- `pack.ts` đóng gói ba tệp tải về lúc `vite build`. Bản nội bộ không có Mirror.

`key` trong `manifest.json` là khóa công khai, giữ cho mã tiện ích giống nhau trên mọi máy. Trang ATOMS và module máy tính chỉ nói chuyện với đúng mã đó. Khi thêm tên miền ATOMS, thêm vào `externally_connectable` rồi tăng `version`.

## Phát hành bản mới

1. Tăng `version` trong `chrome/manifest.json`. Trang hướng dẫn sẽ mời người dùng bản cũ cập nhật.
2. Người dùng kéo ZIP mới vào `chrome://extensions`, Chrome thay bản cũ tại chỗ.
3. Khi lên Chrome Web Store, dùng cùng `key` để giữ mã tiện ích, rồi thay bước 1 của trang hướng dẫn bằng liên kết cửa hàng.

## Kiểm tra

- `tests/mirror-module.test.ts` kiểm tra gói tải về, nhãn hai ngôn ngữ và phép tìm chuỗi lặp.
- `tests/e2e/mirror-setup.spec.ts` ở thư mục gốc cài đúng tệp ZIP đang phát hành vào Chromium rồi ghi, tìm việc lặp, xuất và xóa trên trang giả.

## Gỡ

Gỡ tiện ích trong `chrome://extensions`. Gỡ module máy tính bằng lệnh ở cuối bước 2 của trang hướng dẫn.
