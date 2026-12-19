# ATOMS trên Google Cloud

[Website](https://vnpt-agent-factory.34-87-189-25.sslip.io/) · [Tòa nhà](https://vnpt-agent-factory.34-87-189-25.sslip.io/?view=building) · [Dịch vụ nhận dạng](../vnpt-ai.md)

Bản demo chạy trên `phuoc-web-vm` trong `/srv/vnpt-agent-factory`. Compose project `vnpt-factory` có web, API FastAPI chỉ đọc và PostgreSQL 16 riêng. Dữ liệu công khai là dữ liệu mô phỏng. Các phiên làm việc, quy trình, lịch và vị trí bàn được lưu ở trình duyệt.

Caddy phục vụ HTTPS tại tên miền trên và chuyển về `127.0.0.1:8103`. [Đoạn cấu hình Caddy](../../infra/deploy/gcp/Caddyfile) chỉ mô tả site VNPT. Cấu hình đầy đủ nằm trong `/etc/caddy/Caddyfile` và còn phục vụ các dự án khác. Các lần cập nhật ứng dụng không cần thay đổi Caddy. Không dùng kịch bản phát hành ATOMIX, tên miền cũ hay alias `my-cloud` cho dự án này.

## Lấy bản phát hành từ GitHub

Repo riêng là `https://github.com/PhuocDang2104/vnpt-agent-factory.git`. Từ Git Bash trên máy làm việc, thực hiện khi đã kiểm tra nội dung commit.

```bash
git push origin main
bash scripts/gcp-pull
ssh -o StrictHostKeyChecking=yes dev-phuoc@34.87.189.25
```

`gcp-pull` fetch lại nhánh từ GitHub, đối chiếu HEAD rồi chuyển Git bundle qua SSH. VM kiểm tra checksum, thực hiện `git pull --ff-only` vào `deploy/checkout` và xác minh cả commit lẫn cây Git trước khi xuất mã nguồn vào `sources/<tree>`. Credential GitHub ở máy làm việc. Bản dựng Docker chỉ nhận tệp được cho phép trong `.dockerignore`. Nếu nhánh phân kỳ, dừng và kiểm tra lịch sử.

## Bản nội bộ và bản demo

Trên VM, vào đúng thư mục `sources/<tree>` vừa in. Các lệnh sau xây dựng cả hai image web. Bản riêng được đánh dấu bằng nhãn image `io.atoms.private=true`. Hai môi trường dùng chung mã API chỉ đọc và có container, mạng, mật khẩu và volume PostgreSQL khác nhau.

```bash
bash scripts/vnpt-gcp test-api
bash scripts/vnpt-gcp test-web
bash scripts/vnpt-gcp build
bash scripts/vnpt-gcp private
bash scripts/vnpt-gcp verify-private
```

Lần đầu cần có sẵn image PostgreSQL theo digest trong `infra/atomix/compose.yaml`. Bản riêng dùng `--pull never`, không công bố cổng host, lưu trạng thái tại `deploy/private`. Truy cập qua SSH từ máy có quyền vào VM.

```bash
ssh -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes -L 127.0.0.1:4180:/srv/vnpt-agent-factory/deploy/private/run/web.sock dev-phuoc@34.87.189.25
```

Mở [ATOMS nội bộ](http://127.0.0.1:4180) trong lúc giữ kết nối. Không trỏ Caddy công khai vào socket này. Người dùng cần tự đóng tunnel khi xong. Đây là bản thử trên máy dùng chung trong VPC mặc định, chưa có VPC chuyên biệt, SSO hay dữ liệu ngân hàng. Cần xác nhận tách máy, tài khoản, vùng và chính sách truy cập trước khi chuyển môi trường.

Để cập nhật **demo công khai** riêng biệt, chạy `bash scripts/vnpt-gcp deploy` rồi `bash scripts/vnpt-gcp smoke`. `deploy/current` theo dõi demo công khai, `deploy/private/current` theo dõi nội bộ. Muốn quay lại thì vào thư mục source đã xác minh cho **đúng môi trường**, kiểm tra tương thích schema và chạy lại bước triển khai cùng bước kiểm tra tương ứng. Không xóa volume.

## Bộ cài máy chủ tại chỗ

Sau `verify-private`, chạy lần lượt `bash scripts/vnpt-gcp package-private` và `bash scripts/vnpt-gcp verify-package`. Tệp nén cùng tổng kiểm nằm ở `qa/ATOMS-on-prem-<tree>.tar.gz` và `qa/ATOMS-on-prem-<tree>.tar.gz.sha256`. Bước kiểm tra dùng dự án Compose tạm và volume mới, thử nạp gói trong điều kiện quyền tệp hạn chế rồi chạy lại trên cùng volume. Chỉ môi trường thử tạm được thu hồi sau kiểm tra.

Đối chiếu tổng kiểm trong [biên bản nghiệm thu](../acceptance.md) và làm theo [hướng dẫn cài khi không có Internet](../../ATOMS.md#83-cài-tại-chỗ-khi-máy-đích-không-có-internet). Lưu gói ở kho phát hành riêng. Không đưa bí mật hoặc bản sao volume vào gói.

## Đồng bộ bằng gói nguồn khi không dùng GitHub

Đứng tại thư mục gốc của bản đã commit trên Windows. Dùng Git Bash với tài khoản SSH đã cấp và host key đã xác nhận.

```sh
bash scripts/gcp-sync
ssh -o StrictHostKeyChecking=yes dev-phuoc@34.87.189.25
```

Lệnh đồng bộ gửi gói mã nguồn từ Git cục bộ, kiểm tra SHA-256 và in đường dẫn `cd` trên máy chủ. Thư mục có tên là mã cây Git, không kèm lịch sử, remote hoặc tệp ngoài Git. Máy điều phối không cài dependency hay chạy ứng dụng.

Dùng lệnh `cd` vừa nhận trên VM. Chạy lần lượt các bước dưới đây. Nếu có lỗi, xem log trước khi tiếp tục.

```sh
bash scripts/vnpt-gcp test-api
bash scripts/vnpt-gcp test-web
bash scripts/vnpt-gcp build
bash scripts/vnpt-gcp deploy
bash scripts/vnpt-gcp smoke
```

- Hai bước kiểm thử chạy Ruff và kiểm thử giả lập VNPT AI, ESLint, Vitest, TypeScript và build độc lập trong Docker. Bước build tạo image riêng theo mã cây, giữ digest của base image và lockfile. Alpine dùng bản vá còn trong chỉ mục theo cách triển khai của VM.
- Khi chỉ thay giao diện, dùng `bash scripts/vnpt-gcp web` thay bước `deploy` sau khi build. Lệnh đối chiếu mã backend và cấu hình DB với bản trước rồi chỉ cập nhật container web. Hãy chạy `smoke` sau khi cập nhật.
- Bước deploy có thể gây gián đoạn ngắn khi Compose tạo lại container. PostgreSQL dùng volume `vnpt-factory_studio`. Hai mật khẩu riêng chỉ được sinh lần đầu tại `deploy/secrets` trên VM. Seed cập nhật dữ liệu mô phỏng ở DB này. Không ghi đè khóa khi volume còn tồn tại.
- `deploy/current` ghi mã cây khi web, API và DB báo khỏe và dữ liệu mẫu đạt kiểm tra. Bước smoke dùng image kiểm thử có sẵn `atomix-qa:1.57` với Chromium, Xvfb và Mesa, chạy qua HTTPS. Thư mục `evidence/<mã cây>` giữ log và ảnh kiểm tra. Ghi lại kết quả smoke trước khi coi bản đó là mốc khôi phục.
- Để khôi phục phiên bản đã xác minh, chuyển tới thư mục cũ trong `sources`, xác nhận hai image tương ứng còn tồn tại và DB tương thích, rồi chạy lại `deploy` và `smoke`. Giữ nguyên dữ liệu và dịch vụ còn lại trên máy chủ.

## Cấu hình VNPT AI

Public Nginx chỉ trả trạng thái tắt của SmartVoice và SmartReader. Các đường dẫn tải tệp không được công khai. Khi đội có thông tin tích hợp, chạy gateway và proxy riêng theo [cấu hình VNPT AI](../vnpt-ai.md) trên VM. Có thể xem qua SSH bằng `ssh -N -L 127.0.0.1:4173:127.0.0.1:4173 -o StrictHostKeyChecking=yes dev-phuoc@34.87.189.25` khi Vite preview trên VM dùng cổng 4173. Không đưa token vào mã frontend, kho Git hoặc phiên đăng nhập demo.
