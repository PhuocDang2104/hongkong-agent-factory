# Nhật ký khôi phục

## Giao diện Central · 16/12/2026

Bản chạy hiện hành `qa-vnpt-1932e2f` dùng giao diện trắng, chuyển cảnh tòa nhà và tầng 11, hỗ trợ toàn màn hình và giảm chuyển động. [Bản ghi nghiệm thu](acceptance.md) có kết quả kiểm thử, ảnh, clip và giới hạn hiệu năng trên CPU. [Cách mở demo](runbooks/legacy-staging.md#dùng-thử-giao-diện-từ-máy-windows) dùng SSH qua 127.0.0.1 tới đúng web QA đã kiểm tra. Dữ liệu demo tách riêng theo revision.

## Các mốc trước

Đích duy nhất là vùng thử riêng của AI Factory trên vm-vnpt-web, hạ tầng thử nghiệm. Không có cổng ứng dụng công khai. Xem [runbook](runbooks/legacy-staging.md).

| Revision | Dấu mốc |
|---|---|
| 0ec7524 | Đối chiếu ảnh Builder và lỗi bố cục. |
| 831b3aa | Tách kích thước cột khỏi biến màu. Bản tham chiếu trong diễn tập rollback kín. |
| 2230383 | Hai bản dựng, kiểm tra giao dịch, WebGL fallback, backup và vòng đo ban đầu. Còn cảnh báo hệ điều hành và FPS thấp. |
| 58e93bc | Pixel dùng lại khung hình ở độ phân giải gốc, 3D Lite giới hạn bộ đệm trên SwiftShader. |
| 2ad137b | Giảm số gói runtime, thử lỗi worker và cơ sở dữ liệu, kiểm bàn phím và Offer. |
| 7782461 | Đã qua kiểm thử hợp đồng của hai cặp model bằng transport giả lập, đóng phiên đang nhận SSE và mở hồ sơ v4. |
| 867102c | Tách công cụ đóng gói khỏi runtime, chỉnh biểu mẫu cấp quyền và thêm vòng chuyển đổi Pixel, List và 3D. Đã qua toàn bộ lệnh verify trên AI ngày 16/12/2026 lúc 04 giờ 52 phút 09 giây giờ Việt Nam. |

Ứng dụng kiểm chứng tại `867102ce1edc845763a0c06693aebb4b657b20d7`. Demo riêng `afdemo867102ce1` giữ bốn hồ sơ ban đầu với 3D bật. Ở thời điểm kiểm tra có năm container, không có port publish và ba image khớp bản vừa qua kiểm thử. Project afcheck đã dừng an toàn. Đã phục hồi sao lưu vào DB mới và chuyển phiên bản qua lại trong QA.

Đã gắn tag Git `qa-vnpt-867102c` cho snapshot chạy trên VM. Hai bài benchmark đã kết thúc. Pixel đạt trung vị 59,88 FPS. 3D Lite chỉ đạt 5,26 FPS bằng SwiftShader. Không có GPU phần cứng trong bài đo. Deploy dừng với mã 78.

Hiện chưa có HTTPS riêng của staging, bộ điều khiển route, OIDC có MFA và secret compatibility API. Dữ liệu QA nằm trong PostgreSQL riêng của từng project. Kiểm tra bằng chứng qua `bash scripts/vnpt-remote evidence 867102ce1edc845763a0c06693aebb4b657b20d7`. Đọc [nghiệm thu](acceptance.md) trước khi phát hành. Khi hạ tầng sẵn sàng, lệnh tiếp theo là `make hk-preflight`, sau đó `make hk-release`. Trường hợp cần dừng demo thay vì mở staging, dùng `bash scripts/vnpt-remote down` từ đúng revision ứng dụng ở trên. Không xóa volume.
