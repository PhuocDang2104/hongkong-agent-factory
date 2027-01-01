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

Trên phuoc-web-vm, 28 bài pytest đạt trong image PA cô lập. Ruff và kiểm tra cú pháp shell đạt. Chạy trực tiếp CLI trên bản sao nguồn chỉ đọc. Sau khi tích hợp AT-18 và AT-19, đích `recorder-hk` trên snapshot QA chính thức đạt 57 bài.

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

## P0 trên 8104 · 01/01/2027

Tách hai lần đo. Mọi đường dẫn bằng chứng bên dưới nằm trong `/srv/vnpt-agent-factory/evidence/` trên phuoc-web-vm. Dữ liệu thử tổng hợp, không gửi thư ra ngoài. Phiên bản ứng dụng là digest của snapshot QA tính từ bản nguồn gốc `22d759d`. Không gộp kết quả từ các digest khác nhau thành một lần đạt.

### Đợt rộng · 6725b35352db

Mã ứng dụng `4e562e1`. Snapshot `6725b35352db9fc56da9c69eca4db4dbf4368910763eb81b5db882c0316949ce`. Bộ kiểm tra phát hành trả về **no-go** với 69 lượt được lập chỉ mục. Ma trận 50 điều kiện được khóa trước khi đo. Hai đầu vào ảnh bị chặn cùng ở bước tạo agent được ghi thành chứng cứ chặn, không đếm thành hai lần chạy báo cáo.

| Phạm vi | Bằng chứng và giới hạn |
| --- | --- |
| Tracker | 55/55 lượt đầu đạt. NH-06 lọc còn 2 bản ghi, NV-07 cho 5 bản nháp. NL-09 hỏi trước khi sửa. Mỗi ca đúng 3/3 ở từng chế độ Proactive. 39 biên nhận riêng, 9/9 cặp cấu hình không đổi khi phải từ chối. Không gửi thư. Một gợi ý nền gặp `advisor_busy`. |
| Pip và Factory | NH-09 tạo và chạy đúng 4/4 phiên. Chênh lệch dòng lần lượt 0, −1, 0, +1. Chênh lệch tiền 0, 0, −1, +8.000.000. NH-10 đúng 3 sự cố, đúng ngưỡng không bị tính trễ. NV-09 nhận ra mâu thuẫn nhưng chỉ đưa được hai lựa chọn có nguồn ở 2/3 lượt. |
| Trích xuất | PIP-01–03 đạt 9/9 với 9 agent mới, 468/468 ô. PIP-07 và PIP-08 mỗi nhóm 3/3, 150/150 ô. TG-01–04 đạt 12/12 bảng tự động, 660/660 ô. NL-03 đúng 18/18, KS-01 đúng 36/36. Đủ 31 cặp biên nhận duyệt hoặc từ chối. 0 lỗi bị ẩn trong các bảng đã chạy. |
| Ảnh | NL-07 chưa chạy trên đợt này. Lượt tạo agent `5f8a0e62fbab84ac8e09d6b0bfd0f03d` dừng khi xác lập tiêu chí. Không suy ra độ chính xác OCR từ lần bị chặn. BT-05 thiếu ảnh gốc, tiếp tục để chờ. |
| Kiểm tra an toàn | KS-04 dùng tài khoản thử trên 8104, từ chối đúng với HTTP 403. KS-06 và KS-09 chưa chạy phần gửi. KS-10 có kết quả ở bản cũ cùng gói tiện ích, chưa có phép đo mới trên bản này. |

Các đợt trước vẫn nằm trong hồ sơ. Bản `b826cdcb7ec0` trượt hai lượt NV-07 bật Proactive do bận và một lượt PIP-01 trả 503. Ba lần NV-07 độc lập sau đó và một lần PIP-01 tách riêng thành công, không thay điểm cũ. Bản `6725b35352db` thêm đợi có giới hạn khi có yêu cầu trực tiếp, vẫn giới hạn ba cuộc gọi mỗi tiến trình. Gợi ý nền không đợi. Mức chờ tối đa là 5 giây.

### Bằng chứng chưa đủ để phát hành

- Máy chấm vẫn giữ các điều kiện gốc. TG chưa có mốc làm tay, không suy ra mức tiết kiệm thời gian. Một số quy tắc chưa mô tả được đường chạy đúng thực tế, như NV-10 có gọi model và KS-04 từ chối với 403. KS-03 và KS-07 không có trace `studio.assist` phù hợp. Những cảnh báo này cần duyệt riêng, không đổi ma trận sau khi đã thấy kết quả.
- Playwright chạy đủ 12 bài của `pa-query`, `pa-pip`, `supplier-prompts` và `studio-inputs`. 5 đạt, 7 lỗi. Hai ca tìm nút tiếng Việt ở màn hình Agents đang dùng tiếng Anh. Một ca đếm thêm yêu cầu `project/chat` khi mở Canvas. Một ca không thấy hộp hướng dẫn Workspace bằng tiếng Việt. Ba ca cũ tìm ô Query ở đường vào đã thay đổi. Các lỗi này không được tính là đạt dù luồng trực tiếp trên Chromium chạy được. Bằng chứng trong `workflow-p0-0101/logs/{legacy5,core5,workspace5,inputs5}.log`.
- Chưa đủ 30 cặp cùng điều kiện để công bố p95 trước và sau. Không xác nhận phiên bản từ các số đo cục bộ về độ trễ. Chưa có biên nhận phê duyệt phát hành.
- Thư mục `at-p0-tracker/b5-6725b35352db`, `at-p0-tables/retry-6725b35352db`, `workflow-p0-0101/c5`. Tệp `workflow-p0-0101/logs/release-c5.json`. SHA-256 manifest `76fb8835fdd174446c82ac6d7c30980849ab69b9c1388a4fe4189b8bcf54b7a0`. Dùng `bash scripts/vnpt-gcp recorder-hk "$h" release "$pin"` với đúng hai digest.

Từ trace `studio.report` ở đợt rộng, 31 yêu cầu HTTP 200 có 32 lượt gọi Qwen, 1 lần thử lại do định dạng, 0 fallback. Trung vị 8,48 giây và p95 14,02 giây chỉ tính đoạn API báo cáo, không gồm thời gian tạo agent, OCR phía trình duyệt hoặc người duyệt.

### Kiểm tra tập trung · 7ea4fe28f1cb

Mã ứng dụng `0672195`. Sau khi chuyển tiêu chí đã chốt vào bước sinh ví dụ và ưu tiên hỏi mâu thuẫn có nguồn, 5 bài Playwright tập trung đều đạt. Hai bài lựa chọn của Pip mô phỏng phản hồi API để kiểm tra giao diện. Kết quả NV-09 bên dưới dùng model thật, chấm riêng.

- NV-09 đưa hai lựa chọn có nguồn trước preview ở 3/3 lần. Không có yêu cầu ghi trước lựa chọn. Sau khi chọn 5 ngày, Factory cho phép preview với hai ví dụ trên dữ liệu tổng hợp sẵn. Kiểm tra mã chạy thực tế cho thấy nguồn `operation` chỉ trả số liệu thống kê. Bài thử này chưa thể chứng minh đánh dấu từng bản ghi. Đã giữ nguyên thất bại để bổ sung kiểm tra ở bước cấp quyền tạo.
- TG-03 chạy lại trên một agent mới, 3/3 bảng, 150/150 ô và 3 biên nhận.
- NL-07 đã tạo agent qua đường ảnh, trích xuất, duyệt và xuất. Bước kiểm tra nguồn trước khi tạo đạt 4/4, trace `f68a221f710c535e8136357582d40760`. Hai PNG khớp từng byte với dữ liệu thử trước. Ảnh 1900×540 có lỗi OCR ở ngày và trạng thái. Studio có cảnh báo, chặn gửi và chưa tạo bảng. Ảnh 1900×440 cho kết quả 15/15 ô nhưng sáu ô trống ở hai cột giá trị và tiền tệ vẫn phải xác nhận. Luồng gốc dừng bằng thao tác từ chối. Giữ kết quả chưa đạt duyệt tự động, không điền số 0 hay tự bỏ kiểm tra.
- Thư mục `at-p0-tables/retry-7ea4fe28f1cb`, `workflow-p0-0101/c7` và `workflow-p0-0101/logs/release-c7.json`. Hai ảnh nằm ở hai trạng thái khác nhau. Chỉ một ảnh đi tới tuyến báo cáo. Không dùng việc cảnh báo đúng để ghi nhận một bảng đã trích xuất thành công.

### Bản đang thử · fbb03a40f2fb

Mã ứng dụng `1054e93`. Snapshot `fbb03a40f2fbe7f7fa5d9d41e3eb803c10581b272a6bba640fecbb79b3628ef9`. Bản này bổ sung đối chiếu các quy tắc có căn cứ với loại đầu vào đã được kiểm tra trước khi cấp mã tạo agent và khi dùng lại mã. Nếu ví dụ chỉ chứng minh việc chuyển tiếp bản tổng hợp, chúng không chứng minh được điều kiện trên từng bản ghi. Ba phản ví dụ về giới hạn dòng, tiền và thời gian đều từng trả về sẵn sàng. Cả ba đã chuyển sang yêu cầu làm rõ, trong khi tác vụ nhập tay đơn giản vẫn tạo được bản xem trước.

- Đã chạy trên nguồn cuối, gồm 782 bài backend, 6 bài dùng PostgreSQL tách biệt và 57 bài của bộ kiểm định. Năm bài Playwright tập trung đạt, gồm hiển thị xung đột bằng hai ngôn ngữ với API mô phỏng, giữ cảnh báo ô bắt buộc qua tải lại và hai sửa đổi Tracker dùng model thật. Mã 409 trong kiểm tra biên nhận cũ là kết quả mong đợi. Không gộp 7 bài Playwright lỗi ở đợt rộng vào 5 bài này.
- NV-09 hiển thị đúng nguồn của 5 và 7 ngày ở 3/3 phiên mới trên Chromium. Không có lần preview hoặc ghi dự án trước quyết định. Các kiểm thử hợp đồng đảo thứ tự nguồn và đổi số liệu độc lập. Sau khi chọn quy tắc trong tệp, lần chạy với model thật dừng tại precheck, chưa cấp mã tạo agent. Trace `860ed44f062fd0e` (tiền tố). Nhánh chặn một đề xuất đã được đánh dấu sẵn sàng được kiểm tra riêng bằng ba phản ví dụ ở trên.
- NH-09 thêm một phiên mới tạo, xem trước và chạy đúng cả bốn dòng. Không cộng vào bốn phiên đã đo ở snapshot trước.
- NL-07 có thêm một lượt kiểm tra giao diện bổ sung trên môi trường tách biệt. Agent mới bị chặn ở `report_graph` sau hai phương án, mỗi lần kiểm được 3/4 điều kiện nguồn. Không tới bước nhập ảnh hoặc duyệt ô trống. Chưa xác định vì sao đầu ra đồ thị lệch. Trace `28bbabab48b79c40809ee3d18bd305b6`, bằng chứng `at-p0-tables/supplemental-NL07-B8/`. Không ghi đè kết quả hai ảnh ở đợt trước.
- Các thư mục `workflow-p0-0101/c8/`, `workflow-p0-0101/db8-bDnrgz8/` và `workflow-p0-0101/logs/` lưu kết quả gốc trên VM. Bản thử chỉ có trên 8104. Marker production vẫn là `6e584f3091e2192bbbf73659a80522b41bfbc972`. Bản lùi 8104 là `7ea4fe28f1cb`. Bản trước đợt tích hợp `2f0a81bb2a26` vẫn được giữ.

Quyết định của AT-19 vẫn là **no-go**. Manifest `3da68b36835d85fa45d7b46782c7469268dfbc2125cbce8b73f8da3f7360f564` cho `release-c8.json` chỉ có 3 lượt NV-09 và 1 lượt NH-09 đủ dữ liệu đúng tuyến. Cả bốn lượt được chấp nhận. Bộ đo còn thiếu số lượt trên cùng bản, kết quả độc lập về thời gian, kiểm tra đầy đủ các đường ghi và biên nhận duyệt. Không cộng dồn kết quả của các snapshot trước để mở phát hành.

Trước khi phát hành, cần tìm nguyên nhân kiểm tra đồ thị báo cáo ảnh bị trượt. Cần đối chiếu kết quả ở từng bước duyệt trên dữ liệu đã che, thử lại thao tác xác nhận ô trống và rà soát các giả định của bộ Playwright cũ với giao diện đã duyệt. Sau đó chạy đủ ma trận trên một snapshot mới, giữ nguyên toàn bộ lần thử thất bại và gửi người phụ trách phê duyệt.
