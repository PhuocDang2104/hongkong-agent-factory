# VNPT Việt Nam · Tài liệu lịch sử

> Không áp dụng các bước dưới đây cho ATOMS. Hệ thống hiện tại dùng [runbook Google Cloud](gcp.md) và [phương án VPC hoặc tại chỗ](../../ATOMS.md).

Máy dùng chung vm-vnpt-web qua alias my-cloud có host key đã lưu. Ubuntu 22.04, 6 vCPU, 15 GiB RAM, trống 37 GiB lúc kiểm kê, Docker 29 và Compose 5.6.1. Không thấy GPU NVIDIA. Chỉ dùng /srv/ai-factory và các dự án Docker cô lập. Người dùng yêu cầu thêm đúng tên miền ATOMIX vào Caddy của Minute. Giữ nguyên các site khác, cổng công cộng, firewall, DNS, dữ liệu và dịch vụ dùng chung. Không deploy AWS. SSH bắt buộc StrictHostKeyChecking. Dấu vân tay máy và quyền vùng kiểm thử được giữ ngoài repo.

## ATOMIX

Tài liệu lưu trữ dùng tên miền từ tệp riêng `atomix/hostname` trên máy cũ. Không đưa giá trị thật vào mã nguồn.

Văn phòng công khai dùng giao diện tiếng Anh và [API đọc dữ liệu mô phỏng](../../contracts/atomix.md). Người dùng có thể xem các phòng, công việc và sản phẩm mẫu. Web, API và PostgreSQL chạy trong dự án riêng theo SHA, tách khỏi console QA có đăng nhập. Các phiên bản có volume riêng. Dùng lệnh dưới đây từ Git Bash, trên commit cần phát hành. Dừng nếu một bước báo lỗi.

```bash
bash scripts/vnpt-remote preflight
bash scripts/vnpt-remote edge-info
bash scripts/vnpt-remote sync
bash scripts/vnpt-remote atomix-check
bash scripts/vnpt-remote atomix-ship
bash scripts/vnpt-remote atomix-smoke
bash scripts/vnpt-remote evidence
```

- Khi đổi mô hình, làm theo [quy trình tài sản 3D](../../assets/district/README.md). Sau `sync`, dùng `district-style` và `get-format` để định dạng và lấy mã đã định dạng, hoặc `district-preview` để chụp các góc xem thử trong mạng cô lập. Nếu mã hoặc tài sản thay đổi, commit rồi đồng bộ SHA mới trước khi kiểm tra phát hành.
- `atomix-check` đối chiếu kích thước và SHA-256 của từng tài sản với danh mục và nội dung trong image web, kiểm tra Meshopt trên các GLB, rồi lưu báo cáo `atomix-assets.txt`. Trình duyệt kiểm tra cả chế độ Enhanced và Automatic.
- `edge-info` đối chiếu DNS, mạng, tệp cấu hình và Caddy đang chạy. `sync` chỉ nhận bản Git sạch. `atomix-check` dựng hai image, tạo DB thử riêng, kiểm tra quyền đọc, chạy Chromium, kiểm tra mã, tạo SBOM và quét Trivy. SHA và ID image được ghi trên máy chủ khi đạt.
- `atomix-ship` yêu cầu đúng cặp image đã kiểm tra. Khóa DB ngẫu nhiên sinh trên VM. API chỉ dùng tài khoản `studio_reader` có quyền đọc view `publication`. Chỉ frontend tham gia mạng Caddy với bí danh theo SHA. Không mở cổng máy chủ cho ba container. API và DB chỉ dùng mạng nội bộ.
- Phần được phép trong Minute giới hạn ở [một site](../../infra/atomix/Atomix.Caddyfile). [Script nạp cấu hình](../../scripts/atomix_edge.py) kiểm tra khóa, chủ sở hữu, tệp đang gắn, cấu hình đang hoạt động, đối chiếu nội dung trước và sau khi [nạp lại bằng Caddy](https://caddyserver.com/docs/command-line#caddy-reload). Khi cấu hình lệch hoặc tên miền đã thuộc site khác, dừng để rà soát. Không khởi động lại dịch vụ dùng chung.
- Sau khi cập nhật site, script chờ HTTPS, kiểm tra mã băm SHA-256 của JavaScript, dữ liệu mẫu và hai đường dẫn riêng phải trả 404. Nếu hết lượt chờ, script yêu cầu hoàn nguyên riêng phần ATOMIX. Khi đạt, SHA nằm trong `/srv/ai-factory/atomix/current`. `atomix-smoke` kiểm tra lại HTTPS và dùng Chromium trên VNPT qua tên miền với chứng thư hợp lệ. Khi Git HEAD đã thay đổi, truyền SHA đầy đủ của bản đang phục vụ sau `atomix-smoke` hoặc `evidence`.
- Để quay về phiên bản trước, dùng worktree sạch ở đúng SHA từng qua kiểm tra, còn đủ image và biên bản trên VM. Chạy lại `atomix-ship` và `atomix-smoke` ở SHA đó. Luôn giữ volume và bí mật của phiên bản phải khôi phục. Lần đầu phát hành chưa có phiên bản cũ. Không trỏ tên miền sang console thử nghiệm.

## Console Trade Finance riêng

Chạy `bash scripts/vnpt-remote verify` sau khi đồng bộ để kiểm tra console trong mạng QA kín. Bộ kiểm thử công khai chạy riêng bằng `atomix-smoke`. Nếu `verify` bị gián đoạn, dùng `bash scripts/vnpt-remote stop-check <sha>` với SHA đầy đủ của lượt kiểm tra đó để thu hồi container và mạng tạm còn lại. Lệnh đối chiếu đúng dự án tạm theo nhật ký, nhãn và thư mục phát hành, giữ nguyên volume.

Máy điều phối chỉ chạy make vnpt-preflight, make vnpt-sync, make vnpt-verify, make vnpt-evidence hoặc scripts/vnpt-remote tương ứng qua Git Bash. Không chạy ứng dụng ở máy điều phối. Bản test dùng mạng riêng và danh tính thử. Không chuyển khóa vào máy điều phối. Staging cần origin HTTPS, OIDC và MFA do dự án cấp, mạng egress giới hạn, nơi lưu sao lưu mã hóa và cấu hình chuyển route được phê duyệt. Chưa phát hiện các tài nguyên này trong lần kiểm kê đầu. Không xuất bản stack test.
## Phân tách tài nguyên

- Chỉ sử dụng SSH my-cloud và đúng host key đã biết. File /srv/ai-factory/trust thuộc root, mode 0400. Nội dung ghép nhãn ai-factory, vnpt-vn, isolated-test với băm machine-id đã đối chiếu trong lần kiểm kê độc lập. Không đặt danh tính máy bằng biến môi trường.
- Mỗi SHA được đóng gói từ danh sách Git cho phép và kiểm SHA-256 sau truyền. Cây Git phải sạch. Thư mục releases theo SHA, QA, tools, evidence và vùng staging được tách riêng. Tệp khóa, ảnh tham khảo, Word, HTML cũ, video đầu vào và dữ liệu người dùng không được đồng bộ. Script lấy evidence chỉ chấp nhận ảnh PNG, WebM QA, báo cáo text và SBOM.
- Chỉ bước tải dependency của các container build và bộ quét dùng DNS mạng host vì resolver trong bridge mặc định không hoạt động. Runtime đóng mạng. Runner không gắn Docker socket vào container. VM dùng PostgreSQL bytea cho PDF mẫu, không dùng kho của dịch vụ khác. Tham chiếu [VNPT Cloud](https://cloud.vnpt.vn/) và [điều kiện khởi động Compose](https://docs.docker.com/compose/how-tos/startup-order/).
- PostgreSQL khỏe trước migration, migration xong mới mở API và worker. Web đợi API xác nhận schema cùng heartbeat. Đồng hồ kiểm thử chỉ tác động nghiệp vụ. Ngày mẫu bắt đầu 15/12/2026 09 giờ HKT. Timestamps hạ tầng có thể khác ngày mẫu.
- Danh tính QA được cấp từ IdP OIDC biệt lập. Client chuyển trình duyệt tới endpoint loopback bên trong namespace web. Staging cần HTTPS và MFA thực, chỉ dùng sub đã có membership. Không gắn IdP QA, route QA hoặc fixture seed vào staging. Không lưu cookie vào bằng chứng.

## Dùng thử giao diện từ máy Windows

Trang thử nghiệm và dữ liệu giả nằm trong dự án Docker QA trên VNPT. Chỉ SSH lắng nghe trên 127.0.0.1 của máy người dùng. Không cần cài Node, cấp khóa AI hay chạy máy chủ web tại máy đó.

1. Khi đã chạy `verify` và `demo` thành công cho cùng bản, đứng ở thư mục gốc của Git và mở Git Bash. Chạy lệnh dưới đây. Giữ cửa sổ đó mở trong khi dùng. Nếu đã có phiên chuyển tiếp, bỏ qua bước này.
2. Mở [AI Factory](http://localhost:8080) trên máy đã kết nối. Giữ nguyên tên `localhost` và cổng 8080 để callback OIDC khớp. Chọn **Sign in with QA identity** rồi **checker** để xem hồ sơ, hoặc **maker** để dùng Builder. Chỉ thử với dữ liệu giả.
3. Chọn **3D** ở màn hình rộng từ 768 px có WebGL 2. **Building** mở toàn cảnh. Bấm vào tòa nhà chính hoặc **Floor 11** để trở lại bàn làm việc. Dùng hai nút xoay, kéo để di chuyển, giữ Shift và kéo để xoay hoặc đổi độ nghiêng, cuộn để thu phóng. **Fit** đặt lại máy quay. Nút góc dưới bên phải mở toàn màn hình nếu trình duyệt hỗ trợ. Nhấn Esc để thoát.
4. Nút mặt trời chuyển giữa ánh sáng ban ngày, chế độ nhẹ và hoàng hôn. Chọn **Settings → Reduce motion** để chuyển góc ngay và dừng các chuyển động nền. Có thể chuyển sang Pixel hoặc List mà vẫn theo dõi cùng lượt chạy.

```bash
bash scripts/vnpt-remote preview 1932e2fd5f5453f0d4dcecca60dd257c6a839be4
```

Nhấn Ctrl+C trong cửa sổ tạo phiên để ngắt. Khi khởi động lại máy hoặc mất kết nối, chạy lại lệnh trên. Nếu cổng 8080 đã có ứng dụng khác sử dụng, giữ nguyên dịch vụ đó. Không sửa địa chỉ callback hoặc công bố cổng từ xa. Bước `preview` kiểm tra danh tính VM, container web khỏe, image khớp biên bản xác minh, cờ QA, sandbox và 3D. Kết nối kết thúc khi container đã đối chiếu dừng. Khi không có SHA, lệnh dùng Git HEAD nên cần truyền đúng SHA của bản đã chạy nếu tài liệu đã thay đổi.

Nếu SSH chạy ẩn trên Windows, có thể ngắt phiên bằng PowerShell. Đoạn lệnh chỉ chọn tiến trình SSH của đường chuyển tiếp QA này. Đóng phiên không dừng các dịch vụ trên VNPT.

```powershell
Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" } |
  Where-Object { $_.Name -eq 'ssh.exe' -and $_.CommandLine -match 'my-cloud' -and
    $_.CommandLine -match '127\.0\.0\.1:8080:' -and $_.CommandLine -match 'docker wait' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId }
```

## Hai mức kiểm thử AI

`verify` luôn dùng rules. Bài kiểm thử adapter dùng MockTransport riêng để kiểm tra URL cố định, payload và cách loại bỏ output sai cấu trúc cho bốn model. Compose kiểm riêng overlay `infra/compose/gateway.yaml` khi AI_APPROVED=false mà không kết nối mạng ngoài. Khi đã được phép thử live, người quản trị cần cung cấp mạng egress giới hạn, project OpenAI có quyền trên hai model, file secret chỉ gateway đọc và ngân sách theo đợt. Overlay chỉ dành cho APP_MODE=test trên VNPT. Chưa chạy live hoặc chuyển tiếp yêu cầu ra khỏi QA. Không bật DeepSeek khi triển khai staging.

## Các lệnh từ Git Bash

| Lệnh | Tác dụng |
|---|---|
| `bash scripts/vnpt-remote preflight` | Đọc nhận diện và điều kiện triển khai. |
| `bash scripts/vnpt-remote sync` | Gửi SHA đã rà soát. |
| `bash scripts/vnpt-remote verify` | Dựng stack riêng afcheck, kiểm drift, lint, hai biến thể, OIDC QA, UI, SQL, cạnh tranh, backup, cutover, quét và SBOM. |
| `bash scripts/vnpt-remote benchmark` | Chạy trình duyệt 1080p trong mạng loopback riêng trên VM. |
| `bash scripts/vnpt-remote evidence <SHA>` | Tải ảnh, clip và báo cáo đã lọc. |
| `bash scripts/vnpt-remote contracts` | Sinh lại hợp đồng trên VNPT. Sau đó fetch, xem diff, commit, sync và kiểm tra lại. |
| `bash scripts/vnpt-remote release` | Preflight, sync, verify, deploy, smoke và evidence. |
| `bash scripts/vnpt-remote rollback <SHA>` | Xác minh revision tốt rồi gọi cơ chế chuyển tuyến của dự án. |

## Điều kiện trước khi mở staging

Bộ điều khiển phải do dự án cung cấp dưới /srv/ai-factory/staging, không chọn proxy bằng suy đoán. Cần origin, oidc, deploy.env 0600, route thực thi 0700, backup và trust 0400. Bộ điều khiển phải xác minh chữ ký và digest, kiểm tra tương thích schema, sao lưu/khôi phục thử trên vùng riêng, tạo candidate, chuyển worker và route nguyên tử, thực hiện smoke qua HTTPS và cô lập lại nếu lỗi. Tên các thao tác được khai báo tại infra/deploy/vnpt-vn/release. Chưa có bộ điều khiển ngoài repo, không áp dụng những lệnh này trên proxy dùng chung.

Lần đầu ở đích mới cần có revision QA thứ hai đã kiểm chứng để chạy diễn tập. Dòng qa/compatible trên VM hiện tại chỉ tới 831b3aa1aa852e2fff31d2c7afaf9810eaa69800 của suite kín. Không chấp nhận nó cho rollback staging. Network dành cho nhà cung cấp AI do hạ tầng kiểm soát. Thiếu điều kiện phải giữ chế độ rules và tắt voice. Không chuyển API OpenAI sang Hong Kong.

Không chạy down -v, tự động downgrade cơ sở dữ liệu hoặc dọn Docker toàn máy. Dừng các project tạm đã nhận diện theo label và working_dir, giữ volume, ghi lại lỗi chưa xác minh.

