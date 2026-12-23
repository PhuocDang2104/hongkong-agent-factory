# VNPT AI trong ATOMS

Gateway FastAPI là một tiến trình riêng. API công khai của văn phòng vẫn chỉ đọc. Bản web tĩnh chạy được khi chưa cấp khóa. Chỉ dùng âm thanh và tài liệu giả lập, kể cả khi đội đã có tài khoản thử nghiệm.

## Dùng trong Query

1. Khi tạo agent mới, mở **Query → Skills → VNPT → Import audio or document**. Khi chưa kết nối gateway hoặc hết hạn mức, hai nút nhận dạng bị khóa. Bản công khai có thể mở **GoMeet** trong thẻ mới. Bản nội bộ ẩn liên kết này và vô hiệu hóa nhận dạng giọng nói qua trình duyệt.
2. Chọn **SmartVoice** hoặc **SmartReader** rồi chọn tệp mẫu dưới 10 MB. Tệp chỉ được tải lên sau khi bấm **Send to SmartVoice** hoặc **Send to SmartReader**.
3. Kiểm tra và sửa phần chữ nhận được. **Add to draft** nối nội dung vào bản nháp của phiên đang mở. Tổng độ dài tối đa 700 ký tự. Nếu vượt giới hạn, cần rút gọn trước khi thêm.
4. Có thể đóng bằng Esc để bỏ kết quả. Đóng sau khi tải lên sẽ dừng chờ phản hồi, không thu hồi tệp đã gửi. Chỉ gửi yêu cầu vào Query khi bấm nút gửi hoặc nhấn Enter trong ô soạn thảo.

## Skills/Tools và trợ lý chính

[Danh mục VNPT và kịch bản Zalo](../ATOMS.md#4-vnpt-trong-skillstools-query-và-canvas) có 12 kỹ năng chạy với dữ liệu mẫu. Ingest đưa tin mẫu vào quy trình. Reply và Notify tạo bản nháp riêng cho từng kênh Facebook, Zalo, Viber hoặc Telegram. Không có webhook hay lệnh phát tin thật. Chọn kỹ năng trong thư viện không bật gateway.

Mở **Skills/Tools → VNPT → SmartBOT RAG** và chọn **Preview** để thử câu hỏi về hồ sơ TF-1041. Với tài khoản mua sắm, thử thêm `MS-01 cần mấy báo giá?`. Bản xem trước tìm theo mã hoặc chủ đề trong các quy định mà vị trí hiện tại được xem. Khi có đúng một nguồn, kết quả hiển thị mã, phiên bản quy định và nội dung trích dẫn. Nếu chưa xác định được nguồn, công cụ đề nghị cung cấp một mã tài liệu.

Để thử trên Canvas, chọn **SmartBot · Ingest → SmartBOT RAG → SmartBot · Reply** trong Query. Nhập từng câu hỏi trên một dòng ở Ingest. Đặt mẫu Reply là `{{text}}` để đưa câu trả lời kèm nguồn vào bản nháp. Nếu giữ mẫu mặc định, Reply chỉ xác nhận đã nhận yêu cầu. Bộ truy xuất chạy cục bộ, chưa gọi API RAG của nhà cung cấp.

Chỉ **trợ lý cá nhân** có thể hỏi SmartBot để phân loại ý định. Trong bản nội bộ hoặc môi trường phát triển đã cấu hình gateway, mở trợ lý và chọn cho phép chia sẻ câu hỏi mới. Mỗi lượt chỉ gửi trường `text`. ATOMS tạo câu trả lời cục bộ. Khi không có quyền, gặp lỗi hoặc nhận nhãn lạ, ứng dụng dùng quy tắc tại máy. Không gọi bộ phân loại từ Query, trợ lý workflow hay các nút SmartBot.

## Dịch vụ

| Dịch vụ | Cách tích hợp | Điều kiện để dùng thật |
| --- | --- | --- |
| SmartVoice STT / ASR | Nhận dạng giọng nói tiếng Việt từ WAV hoặc MP3. Adapter gọi `POST /stt-service/v3/standard` với dữ liệu nhị phân và đọc `object.transcript`. | Kiểm tra quyền truy cập API v3 của gói được cấp. Với WAV, ưu tiên PCM 16 bit, 16 kHz theo [hướng dẫn tích hợp SmartVoice, mục V](https://smartvoice.vnpt.vn/docs/VNPT%20Smart%20Voice_T%C3%A0i%20li%E1%BB%87u%20h%C6%B0%E1%BB%9Bng%20d%E1%BA%ABn%20t%C3%ADch%20h%E1%BB%A3p.pdf#page=36) và [thông số kỹ thuật](https://vnptai.io/smartvoice/vi/engine-specs). |
| SmartReader OCR | Đọc PDF, PNG và JPEG theo [định dạng SmartReader](https://vnptai.io/smartreader/vi/engine-specs). Adapter hỗ trợ quy trình bất đồng bộ `scan-table`. | Cần đối chiếu hợp đồng với tài liệu của đội và cấu hình trường kết quả trước khi bật. |
| GoMeet | Mở [cổng VNPT GoMeet](https://gomeet.vnpt.vn/) để họp. | VNPT hướng dẫn liên hệ để lấy API và SDK. Chưa tự động tạo phòng, mời người tham dự hay tải bản ghi. |

**Chưa có phản hồi thực từ tài khoản của đội.** STT và ASR cùng chỉ chức năng nhận dạng tiếng nói. Tính năng này nhận tệp do người dùng chọn, tách biệt với nhận dạng trực tiếp qua trình duyệt trong Chat Live.

### Kiểm tra gói SmartReader

Mục 7 của [hướng dẫn cung cấp dịch vụ VNPT AI](https://vnptai.io/vi/dieukhoansudung) mô tả cách xem tài liệu tích hợp sau khi đăng nhập. Cấu hình thử nghiệm dựa trên [ví dụ tích hợp công khai của một đội khác](https://huggingface.co/spaces/danghoang2605/mediflow-ai/blob/main/vnpt_client.py). Chưa xác nhận ban tổ chức VNPT AI Hackathon 2026 cấp cùng phiên bản.

Đối chiếu ba bước dưới đây với bộ Postman hoặc tài liệu trong [console SmartReader](https://console-smartreader.vnpt.vn/) trước khi điền `VNPT_OCR_TEXT_PATH`.

1. Máy chủ gửi `file` và `title` dưới dạng multipart tới `/file-service/v1/addFile`, đọc `object.hash`. Tên tệp gửi đi là `sample` kèm phần mở rộng tương ứng.
2. Máy chủ gửi mã băm và loại tệp tới `/rpa-service/aidigdoc/v1/integration/ocr/scan-table`, đọc `object.session_id`.
3. Máy chủ hỏi kết quả qua `POST` vào đường dẫn bước 2 có thêm `/result`. Khi `object.status` là `SUCCESS`, adapter chỉ trả về chuỗi ở đường dẫn đã cấu hình bên trong `object`. Mỗi phản hồi phải có `message` bằng `IDG-00000000`.

Ví dụ với **dữ liệu giả lập của kiểm thử**, khi `object.pages` là mảng và mỗi phần tử có mảng chuỗi `lines`, đặt `VNPT_OCR_TEXT_PATH=pages.lines`. Các dòng được nối bằng ký tự xuống hàng. Để trống biến này nếu chưa rõ cấu trúc. Nếu gói dùng giao thức khác, cần thay adapter [SmartReader](../backend/src/factory/adapters/models/vnpt.py) và cập nhật kiểm thử trước khi cấp quyền.

## Cấu hình riêng trên Google Cloud hoặc VNPT Việt Nam

Bản hackathon dùng [quy trình Google Cloud](runbooks/gcp.md). Bản mặc định không khởi chạy gateway và không mở mạng ra ngoài. Khi được cấp quyền, dùng môi trường thử nghiệm cô lập có đường mạng giới hạn tới `https://api.idg.vnpt.vn`. Không cấp mạng hay khóa cho API công khai. Tài khoản demo trên web không xác thực được quyền sử dụng các dịch vụ trả phí.

| Biến môi trường | Mục đích |
| --- | --- |
| `APP_MODE=test`, `AI_REGION=gcp` hoặc `vnpt-vn`, `AI_APPROVED=true` | Ba điều kiện đồng thời để tiến trình riêng nạp cấu hình dịch vụ. |
| `VNPT_GATEWAY_SECRET` | Bí mật ngẫu nhiên tối thiểu 32 ký tự ASCII in được, không có khoảng trắng, chỉ cấp cho tiến trình proxy nội bộ và gateway. Không đặt vào `VITE_*`, mã nguồn, ảnh Docker hoặc tệp trong Git. |
| `VNPT_MAX_REQUESTS` | Số lượt dùng chung cho STT, OCR và phân loại ý định trong **một tiến trình**, mặc định 0. Một lượt gồm cả các bước xử lý cùng tệp, tính cả lỗi của nhà cung cấp. Bộ đếm đặt lại khi khởi động. Cần giới hạn chi phí riêng ở tài khoản dịch vụ. |
| `ATOMS_SMARTBOT_BRIDGE` | URL HTTPS của cầu nối do đơn vị quản lý. Tên máy viết thường, kết thúc bằng `.internal`, không có thông tin người dùng, số cổng, query hoặc fragment. Chỉ bộ phân loại còn chấp nhận `AI_REGION=on-prem`. |
| `ATOMS_SMARTBOT_TOKEN_FILE` | Tệp token riêng cho cầu nối, tối thiểu 32 ký tự ASCII in được sau khi bỏ khoảng trắng hai đầu. Cầu nối chịu trách nhiệm ánh xạ SDK đã cấp. |
| `VNPT_STT_TOKEN_ID_FILE`, `VNPT_STT_TOKEN_KEY_FILE`, `VNPT_STT_ACCESS_TOKEN_FILE` | Ba đường dẫn tới tệp bí mật chỉ gateway được đọc, do môi trường cung cấp cho SmartVoice. |
| `VNPT_OCR_TOKEN_ID_FILE`, `VNPT_OCR_TOKEN_KEY_FILE`, `VNPT_OCR_ACCESS_TOKEN_FILE` | Ba đường dẫn riêng cho SmartReader. |
| `VNPT_OCR_TEXT_PATH`, `VNPT_OCR_MAC_ADDRESS` | Đường dẫn trường văn bản bắt buộc với OCR. Chỉ đặt địa chỉ MAC nếu gói yêu cầu. |

Tiến trình nội bộ dùng `uvicorn factory.entrypoints.vnpt:app --host 127.0.0.1 --port 8091 --workers 1 --no-access-log` cùng không gian mạng với proxy. Chỉ cho phép truy cập proxy trong phiên riêng đã xác thực. [Vite](../frontend/vite.config.ts) bật proxy cho dev và preview khi biến `VNPT_GATEWAY_SECRET` có mặt trong môi trường tiến trình. Proxy chỉ nhận truy cập HTTP cùng nguồn qua loopback. Proxy bỏ cookie và header Authorization, ghi đè header `X-VNPT-Gateway` bằng bí mật phía máy chủ rồi chuyển nguyên đường dẫn `/api/vnpt/`. Không đưa header này vào mã phía trình duyệt.

Gateway không ghi tệp tải lên vào đĩa hay cơ sở dữ liệu. Khi bật, dịch vụ nhận tệp tại VNPT. Header SmartVoice `save-log: false` yêu cầu bỏ liên kết audio khỏi kết quả. Chính sách lưu dữ liệu tại nhà cung cấp phụ thuộc gói dịch vụ.

## Hợp đồng giao diện

- `GET /api/vnpt/capabilities` trả về hai giá trị boolean `stt` và `ocr`. Có thêm `smartbot` khi nạp được bộ phân loại. Thiếu trường tương đương với tắt. Đây là trạng thái cấu hình cùng hạn mức tại gateway. Không phát sinh yêu cầu tới nhà cung cấp.
- `POST /api/vnpt/intent` chỉ nhận JSON `{"text":"Tôi tìm kỹ năng ở đâu?"}` dài 1 đến 2.000 ký tự và trả về một nhãn, chẳng hạn `{"intent":"skills"}`. Các nhãn hợp lệ được quy định trong [hợp đồng ứng dụng](../backend/src/factory/application/ports/intent.py). Gateway giới hạn 4 giây. Lỗi hoặc quá hạn ở cầu nối trả 502. Đây là giao thức nội bộ. Cần đối chiếu tài liệu và quyền truy cập thực tế của đội trước khi nối SDK.
- `POST /api/vnpt/stt` nhận `audio/wav` hoặc `audio/mpeg`. `POST /api/vnpt/ocr` nhận `image/jpeg`, `image/png` hoặc `application/pdf`. Gửi trực tiếp nội dung tệp dưới 10.000.000 byte và đặt `Content-Type` tương ứng.
- Khi thành công, JSON chỉ có trường `text`. Phản hồi từ nhà cung cấp được giới hạn 2 MB mỗi lần. Gateway chờ tối đa 90 giây cho một lượt sau khi nhận đủ tệp.
- Khi lỗi, trường `detail` chứa mã cố định. HTTP 403 hoặc 503 chỉ lỗi quyền hay cấu hình, 413 và 415 chỉ lỗi tệp, 422 báo không có văn bản, 429 báo hết hạn mức, 502 hoặc 504 báo lỗi xử lý hoặc quá hạn. Gateway không tự động tải lại tệp.

[Kiểm thử hợp đồng](../backend/tests/contract/test_vnpt.py) dùng HTTPX MockTransport và ASGITransport với tệp giả lập, không cần mạng hay tài khoản VNPT. Trên máy triển khai Google Cloud, chạy `bash scripts/vnpt-gcp test-api` tại thư mục bản phát hành.

[Kiểm thử giao diện](../tests/e2e/workshop.spec.ts) mô phỏng API trên màn hình 375 px. Các trường hợp gồm dịch vụ chưa bật, thoát bằng Esc, xác nhận tải tệp, giới hạn độ dài, sửa văn bản và bỏ kết quả mà vẫn giữ bản nháp.
