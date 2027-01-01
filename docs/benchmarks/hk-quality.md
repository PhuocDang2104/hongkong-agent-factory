# Đối chiếu bằng chứng Hong Kong

AT-01 chấm lại bằng chứng đã thu trên VM. Mỗi mã chỉ đóng góp một kết quả cho từng đợt và nhóm điều kiện. Một lần thử lại thành công vẫn giữ nguyên lỗi trước đó trong cùng đợt.

## Chạy trên snapshot QA

Theo [runbook Recorder](../runbooks/recorder.md), xác minh snapshot `h` cùng commit gốc trên phuoc-web-vm. Lấy `pin` từ biên nhận SHA-256 đã duyệt độc lập. Đặt bộ đã khóa trong `evidence/recorder/$h/hk/$pin/` với thư mục 0700, tệp 0400 hoặc 0600, thuộc dev-phuoc. Chỉ dùng tên tệp đơn, không dùng liên kết. Không đưa bộ này vào Git hay image.

```bash
cd /srv/vnpt-agent-factory
bash scripts/vnpt-gcp recorder-hk "$h"
bash scripts/vnpt-gcp recorder-hk "$h" check "$pin"
bash scripts/vnpt-gcp recorder-hk "$h" compare "$pin"
bash scripts/vnpt-gcp recorder-hk "$h" ledger "$pin" "$case_id" "$seed"
```

Lệnh đầu chạy pytest với dữ liệu tổng hợp. Mỗi lệnh mở container tạm, không mạng, không khóa dịch vụ và chỉ gắn nguồn cùng bằng chứng ở chế độ đọc. Trong container, cú pháp tương ứng là `sh scripts/qa-hk ledger --manifest /input/manifest.json --sha256 "$pin" [--case ID] [--seed N]`. Bỏ bộ lọc để lấy cả sổ.

- `check` xuất JSONL từng lượt, gồm mã, bản, tuyến, nhánh, model và tham chiếu bằng chứng. Khi không chạy, `attempt` là null.
- `compare` tách `counts` của đợt hiện tại với `cumulative` sau khi kế thừa. Chỉ so trong cùng mode, route, branch, provider và model.
- `ledger` giữ lần đo gần nhất, cờ `inherited`, các lượt của đợt đó và lịch sử. Thứ tự ưu tiên là fail, blocked, partial, pass. Chưa có lần đo nào ghi not_run.
- Mã thoát 2 báo bộ bằng chứng sai. Mã 0 cho biết bộ đọc đã xử lý xong, kể cả khi có ca trượt. Không dùng mã thoát để phê duyệt phát hành.

## Khóa dữ liệu

[Xem schema](../../tests/e2e/hk_suite.py) và [ví dụ tổng hợp](../../tests/e2e/test_hk_suite.py). Tệp `manifest.json` có `version` 1, `size` bằng số mã duy nhất, `judgeSha256` của hk_suite.py, `cases` và `runs` theo thứ tự thời gian. Tham chiếu tệp gồm `file` và `sha256`. Giữ mỗi phiên bản ở thư mục riêng. Lưu digest nguồn, đáp án và bộ chấm trước khi thu kết quả. Đối chiếu lại chúng trước khi duyệt digest manifest hoàn chỉnh.

- Mỗi ca có `id`, `source`, `expected`. Đặt cả hai tham chiếu là null khi chưa có nguồn hoặc khi chỉ đọc sổ cũ. Với dữ liệu tổng hợp, lưu mảng từ `synthetic_rows(seed, split)` và đặt `generated` bằng true để kiểm tra lại thứ tự dòng và cột. Khóa riêng hai tập fixed và holdout. Viết đáp án độc lập.
- Mỗi đợt có `id`, `build`, `mode`, `route`, `branch`, `data`. Với archive, data là CSV đủ mã. `archive.key`, `archive.value` và `archive.labels` quy định cột mã, cột điểm và ánh xạ trạng thái. Không suy ra điểm từng ô hoặc số lần thử từ CSV.
- Với replay, ui hoặc provider, data là JSONL gồm `case`, `attempt` liên tiếp từ 1 và `evidence`. Khóa `selected` khi chỉ chạy một phần. Mỗi tệp bằng chứng chứa `case`, `attempt`, `run`, `sourceSha256`, `actual`. Nếu có gọi model, ghi đúng provider và model cho cả đợt và từng lần. Hai trường này bắt buộc trong mode provider. Mọi sai lệch đều bị từ chối.
- `actual` và tệp đáp án có ba trường JSON độc lập, gồm `original` cho điều kiện gốc, `exact` cho toàn bộ đầu ra, `effects` cho tác động. So theo kiểu và giá trị, giữ thứ tự mảng. Bất kỳ trường nào lệch đều chặn kết luận đạt.

## Đối chiếu ngày 01/01/2027

Trên phuoc-web-vm, 28 bài pytest đạt trong image PA cô lập. Ruff và kiểm tra cú pháp shell đạt. Chạy trực tiếp CLI trên bản sao nguồn chỉ đọc. Chưa chạy đích recorder-hk qua snapshot chính thức.

| Đợt | Đạt | Lỗi | Một phần | Bị chặn | Kế thừa |
|---|---:|---:|---:|---:|---:|
| 6bfd92f | 49 | 6 | 7 | 12 | 0 |
| 22d759d, chỉ ca vừa đo | 4 | 1 | 0 | 0 | 0 |
| Sổ sau hai đợt | 49 | 7 | 7 | 11 | 69 |

Cả 74 mã cũ khớp giữa hai bảng. Một ca chờ ảnh giữ nguyên trạng thái bị chặn. Đây là kết quả đọc sổ lịch sử. Chưa có lượt UI hay provider mới.

Bằng chứng trong `evidence/at-p0-01/` gồm `contracts-3.log`, `baseline-4cedbbff3c2c/`, `replay.KiPsFEZg/` và hai mẫu tổng hợp `variants.MO8n7gjY/`. SHA-256 manifest là `ac1eb97a79c0d21fafc43932ee7439af9a627da2e3d679aa34fc6637ac5a67cc`.

## AT-18 và AT-19 · Đánh giá ứng viên P0

[Bộ đánh giá](../../tests/e2e/hk_release.py) tách khỏi bộ chấm AT-01 để giữ nguyên digest cũ. Dùng [ví dụ tổng hợp qualification](../../tests/e2e/test_hk_release.py) để xem cấu trúc. Trước khi chạy, người duyệt khóa [ma trận P0](../superpowers/plans/2027-01-01-pip-factory-quality.md#ma-trận-quyết-định-phát-hành), phạm vi ảnh hưởng và đáp án. Giữ bản khóa trong hồ sơ `scope`. Khi có kết quả, duyệt riêng digest manifest cuối cùng. Mỗi lệnh dưới đây chạy trong container QA cô lập trên VM, với thư mục bằng chứng riêng gắn chỉ đọc như AT-01.

```sh
sh scripts/qa-hk summarize --manifest /input/traces.jsonl --sha256 "$trace_pin"
sh scripts/qa-hk release --manifest /input/manifest.json --sha256 "$pin"
```

`summarize` nhận JSONL sự kiện đã ẩn danh của Studio. Mỗi `trace_id` có một span gốc với `parent` bằng null. Tên span gốc là tuyến. Xuất trùng cùng span chỉ tính một lần. Thiếu cha, vòng lặp hoặc hai nội dung khác nhau cùng ID đều làm bộ đọc dừng. Tách số yêu cầu, lần gọi model, retry, lý do từng yêu cầu, mã HTTP, Retry-After và độ trễ từng bước tính theo µs. Đếm token trên generation và embedding. Tổng token là null nếu thiếu số liệu ở bất kỳ lần gọi nào hoặc không có lần gọi. Chi phí chưa đo được cũng là null.

Manifest cho `release` có ba trường.

- `matrix` là danh sách điều kiện duy nhất theo `case`, `route`, `branch`. `required` đếm lượt độc lập. Tách riêng chế độ, biến thể, role và đường chạy bằng `branch`. Khóa `change` khi phải đổi hoặc phải giữ cấu hình, `cells` cho số ô mỗi lượt, `provider` và `model` khi có generation, `expectedHttp` khi cần mã cụ thể như 409. Chỉ đặt `new` cho ca mới chưa có trong sổ cũ.
- `baseline` ghi `build`, `attempts` của các ca bị tác động và mảng `traces`. Mỗi dòng sổ cũ có `case`, `status` và `evidence`. Nếu đã có phép đo tương ứng, thêm `route`, `branch`, `traceRef`. Giữ nguyên ca chờ. Một ca từng đạt thiếu trong ma trận sẽ chặn phát hành.
- `candidate` ghi `build`, `checks`, `attempts` và `traces`. Mỗi lượt ghi bộ ba điều kiện, `run` riêng cho mỗi phiên mới, `attempt` liên tiếp từ 1, `status`, `evidence`, `traceRef` và ba điểm boolean `scores.original`, `scores.exact`, `scores.effects`. Đối chiếu SHA-256 cấu hình `before`, `after` đọc lại và `expected` đã khóa khi có `change`. Với bảng, ghi `observedCells`, `correctCells` và `hiddenErrors`. Lưu mọi lần trượt và thử lại, mỗi lần có trace và tệp riêng.

Mỗi mục trong `CHECKS` cần `status` và `evidence`, gồm biên nhận người duyệt, đối chiếu image, môi trường, quyền, đường ghi, telemetry và diễn tập quay lui. Mọi `evidence` là cặp `file`, `sha256` như AT-01. CLI kiểm tra quyền, digest và tệp khác rỗng. Người duyệt đối chiếu nội dung biên nhận với SHA ứng viên và ma trận đã khóa. Khi gọi trực tiếp `evaluate_release` từ Python, bên gọi phải kiểm tra tệp trước.

Kết quả có chỉ mục bằng chứng, lý do chặn và độ phủ từng điều kiện. So p95 theo hạng gần nhất từ lượt đầu có trace cùng tuyến, nhánh và model. Nếu mỗi bên có ít nhất 30 mẫu, tăng trên 20% sẽ chặn phát hành. Dưới ngưỡng này, `insufficient_samples` công bố cỡ mẫu và để ngỏ kết luận độ trễ. Riêng `release` trả mã 0 khi đạt các điều kiện đã cung cấp, 1 khi `no-go` và 2 khi dữ liệu sai. Lệnh chỉ đọc bằng chứng. Quyết định triển khai vẫn thuộc người phụ trách sản phẩm.
