# ATOMS Mirror

Mirror giúp ATOMS nhận ra việc một người lặp lại hằng ngày để gợi ý agent làm thay. Có hai phần:

| Phần | Người dùng tải | Thu gì |
|---|---|---|
| Tiện ích Chrome | `/mirror/ATOMS-Mirror-Chrome.zip` | Loại thao tác, loại trang và loại trường trong Chrome |
| Module cho máy tính, không bắt buộc | `/mirror/mac.sh` hoặc `/mirror/ATOMS-Mirror-Windows.cmd` | Loại ứng dụng đang ở phía trước |

Trang hướng dẫn là [`/?view=mirror-setup`](../src/features/studio/mirror/Setup.tsx). Lần đăng nhập đầu tiên trong Chrome trên máy tính mở trang này một lần, có dải gợi ý bỏ qua với nút **Bỏ qua, vào demo** ở mọi bước. Mở lại trang này trong **Cài đặt**, mục **Hướng dẫn cài Mirror**. Lần đầu có một màn ví dụ, sau đó mỗi màn hình chỉ có một việc: cài tiện ích, chọn có thêm module hay không, bật ca. Khi ca đang chạy, trang có ba bước dẫn tới gợi ý đầu tiên và tự đánh dấu theo dữ liệu của ca. Mở lại từ **Cài đặt › Workspace › Mirror**. Tab **Mirror** trong Factory (`/?view=mirror`) hiển thị dữ liệu của ca và cho phép yêu cầu AI phân tích.

## Dữ liệu

- Chỉ ghi sau khi người dùng bấm **Đồng ý và bắt đầu ghi**, tới giờ dừng đã chọn. Có thể tạm dừng, dừng, bỏ qua một tab hoặc xóa bất kỳ lúc nào.
- Lưu mã thao tác như `copy`, `paste`, mã nơi làm việc như `mail`, `sheet`, và mã trường như `amount`. Mã hồ sơ được đổi thành bí danh có khóa.
- Không lưu nội dung gõ hoặc sao chép, địa chỉ trang, tiêu đề, ảnh màn hình hay số hồ sơ. Trang đăng nhập, thanh toán và trang có ô mật khẩu bị loại.
- Nhật ký nằm trong Chrome. Từ bản 1.1.0, báo cáo `atoms.mirror/1` có thêm `recent` gồm tối đa 40 mã `service.action` gần nhất theo thứ tự thời gian. Mục này chỉ hiển thị trên máy, không đưa vào tệp tải xuống hay gửi cho AI. Mỗi chuỗi lặp có thể có `fields` là các loại ô trong những lần lặp khớp. Hai mục đều có thể vắng ở bản 1.0.0.
- Chỉ khi người dùng yêu cầu AI phân tích, ATOMS mới gửi bản tổng hợp bằng mã phân loại và số liệu tới máy chủ và dịch vụ AI. Không gửi bí danh hồ sơ hoặc mốc thời gian của ca.
- **Tự động hóa việc này** đưa prompt viết sẵn vào ô **Nhập yêu cầu** của Trợ lý. Mirror không ghi link hay tên file nên các dòng đó để trống cho người dùng điền hoặc để Pip hỏi. Chưa có gì được gửi cho tới khi người dùng bấm gửi. Agent đã tạo và yêu cầu của nó hiện với những người khác trong workspace dùng chung. Chỉ dùng dữ liệu mẫu. Xóa ca trong Chrome không xóa dự án trong Factory.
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

Gỡ tiện ích trong `chrome://extensions`. Gỡ module máy tính bằng lệnh ở cuối bước **Ứng dụng trên máy** của trang hướng dẫn.
