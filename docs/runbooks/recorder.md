# Chạy thử Skill Recorder

Bản này chỉ dành cho dự án Docker Compose `vnpt-factory-test` qua SSH. Mở tunnel [theo runbook GCP](gcp.md) đến cổng 8104 và vào [bài thực hành tiếng Việt](http://127.0.0.1:8104/?view=recorder&lang=vi). Cũng có thể mở từ Personal Assistant trong Canvas. Chỉ dùng dữ liệu mô phỏng. Bản công khai và console riêng không bật cờ recorder.

Khi máy đã có alias SSH được cấp quyền và cổng 8104 đang trống, chạy lệnh sau rồi giữ kết nối. Nếu tunnel đang hoạt động, vào thẳng liên kết trên.

```powershell
ssh -N -T -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -L 127.0.0.1:8104:127.0.0.1:8104 gcloud_phuoc
```

## Dùng thử trong một phút

1. Chọn **Bắt đầu ghi**, nhấn mã PO và số tiền trong tin nhắn HD-010, chọn **Tra PO** rồi nhập 0. Hoặc chọn **Dùng bản ghi mẫu** để phát lại đúng chuỗi thao tác này.
2. Khi trợ lý hỏi chiều tính, gõ “Hóa đơn cao hơn thì ghi cộng một, chỉ lấy ngoại lệ.” Với **Sol · LIVE**, bấm gửi sẽ gọi model ở server bằng câu mẫu, tối đa ba câu trước đã che định danh và ngữ cảnh mô phỏng. Có thể bấm **Sol · LIVE** để chuyển sang cục bộ. **Giọng mẫu** đưa lời thoại mẫu vào ô nhập. Nút loa dùng giọng có sẵn trên máy hoặc phụ đề. Không yêu cầu mic.
3. Chọn **Lưu dòng và dừng ghi** rồi xem lại quy tắc. Chọn **Tạo bản nháp → Xác nhận nhiệm vụ → Dựng workflow → Kiểm thử 6 hồ sơ**. Xem từng dòng, thử PO-008 hoặc đổi số tiền PO-014. Kết quả chỉ là bản thử đến khi bấm **Duyệt bản thử → Áp dụng tại bàn mẫu → Chạy agent**.
4. Chọn **Sửa bản ghi**, đổi chiều và giữ mọi dòng. Sau khi thử lại, PO-008 chuyển từ +1 sang −1. Phải duyệt lại trước khi áp dụng. Dùng **Ghi mới** để bắt đầu ví dụ khác.

Mỗi hồ sơ trình duyệt giữ một mã phiên cục bộ, gắn với một job test ở bộ nhớ server. Dữ liệu job bị thay khi gửi bản nháp mới, sau sáu giờ không hoạt động, khi vượt giới hạn 96 phiên hoặc khi tiến trình khởi động lại. Các thao tác chưa gửi và lịch sử hội thoại trên trang recorder chỉ ở trong bộ nhớ của tab. Nút quay video tùy chọn chỉ nhận một tab, không âm thanh, tự dừng sau 90 giây. Không có tải video lên, không phân tích hình ảnh hoặc chạy nền ngoài vùng thực hành. Gợi ý theo ngày lấy từ tập sự kiện mô phỏng.

## Ranh giới triển khai

[Hợp đồng HTTP](../../contracts/recorder.md) · [Mã điều phối](../../backend/src/factory/sovereign/recorder.py) · [Cấu hình mẫu](../../infra/atomix/recorder.yaml)

- Dùng checkout đã xác minh tại `/srv/vnpt-agent-factory` trên `phuoc-web-vm`. Tài khoản triển khai là `dev-phuoc`. Giữ checkout trên `main` sạch. Các build nhánh thử dùng snapshot trong `qa/recorder-<sha256>`, không đổi nhánh đang được timer theo dõi.
- Với phiên bản này, trên branch làm việc xuất bản chênh lệch bằng Git, chỉ lấy đường dẫn của tính năng. Mốc được dùng khi triển khai là `64b1fafcc2ee492dc85e506afe5da31bebbe3875`. Nếu main thay đổi, rà soát và đồng bộ lại mốc trước khi phát hành. Chuyển patch qua SSH đã xác minh vào `qa/pa-<sha256>.patch`. Giữ tài liệu, tệp người dùng, khóa và tệp môi trường ngoài patch.
- Sau khi kiểm tra danh sách file trong commit, có thể xuất lại patch qua `git diff --binary --output=recorder.patch 64b1faf HEAD -- backend frontend contracts/recorder.md infra/atomix/recorder.yaml infra/nginx/recorder.inc scripts/vnpt-gcp scripts/recorder-test tests/e2e/recorder.spec.ts`. Đặt tệp tạm bên ngoài repo khi thực hiện. Dùng SHA-256 của nội dung patch để đối chiếu trên VM.
- Các lệnh dưới đây chạy trên VM trong thư mục dự án sau khi đặt `h` bằng SHA-256 của patch đã duyệt. Chỉ dùng với nguồn đã rà soát, đích snapshot mới và bộ test 8104 đã khởi tạo. Dùng lại image cùng nguồn nếu hash phần thực thi không đổi. Đường dẫn secret chỉ xuất hiện ở phần mount của container recorder trên VM. Không truyền giá trị qua CLI.

```bash
set -euo pipefail
umask 077
test "$(hostname -s)" = phuoc-web-vm
test "$(id -un)" = dev-phuoc
test "$(pwd -P)" = /srv/vnpt-agent-factory
test "$(git rev-parse HEAD)" = 64b1fafcc2ee492dc85e506afe5da31bebbe3875
[[ "$h" =~ ^[a-f0-9]{64}$ ]]
echo "$h  qa/pa-$h.patch" | sha256sum --check -
path="qa/recorder-$h"
mkdir -m 700 "$path"
git archive HEAD -- .dockerignore backend frontend assets infra contracts fixtures/calendars tests scripts/vnpt-gcp | tar -xf - -C "$path"
git apply --directory="$path" "qa/pa-$h.patch"
install -m 700 "$path/scripts/vnpt-gcp" "qa/vnpt-gcp-$h"
git rev-parse HEAD > "$path.base"
for step in api compat web deploy qa regression; do
  bash "qa/vnpt-gcp-$h" "recorder-$step" "$h"
done
```

Dùng `recorder-live` khi được phép gọi model thật. Kiểm tra log và ảnh trong `evidence/recorder/<sha256>`. Khi quay về phiên bản recorder trước, dùng lệnh `recorder-deploy` với snapshot cũ còn đủ image đã kiểm tra và cùng mốc main. Khi quay về demo test tiêu chuẩn, dùng `test-stack` theo runbook GCP rồi dừng riêng dịch vụ recorder của test. Không chạm vào dữ liệu hoặc container của dự án khác.

## Cách kiểm tra phần hội thoại

[OpenAI Agents SDK](https://openai.github.io/openai-agents-python/handoffs/) và [ví dụ lọc ngữ cảnh](https://github.com/openai/openai-agents-python/blob/main/examples/handoffs/message_filter.py) gợi ý giới hạn dữ kiện chuyển sang tác vụ tiếp theo. [Browser Use](https://docs.browser-use.com/open-source/all-parameters) và [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) là tham chiếu cho hợp đồng đầu ra. [Prompt của Aider](https://github.com/Aider-AI/aider/blob/main/aider/coders/base_prompts.py) và [Harness engineering](https://openai.com/index/harness-engineering/) giúp tách phạm vi đề nghị của model khỏi quyền thay đổi trạng thái của phần mềm.

Trong bản test, model chỉ đề xuất câu nói, chiều trừ và bộ lọc. Hãy kiểm tra câu trả lời trong [bộ Playwright](../../tests/e2e/recorder.spec.ts) cùng các cột mà Factory thực sự xuất ra. Một câu nghe tự nhiên vẫn có thể chọn nhầm dấu hoặc loại mất dòng cần kiểm tra.
