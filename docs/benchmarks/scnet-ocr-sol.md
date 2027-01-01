# OCR, tài liệu và chi phí chờ tạo agent trên 8104

Đo ngày 01–02/01/2027 trên phuoc-web-vm. Mã ứng dụng `1bc66a1`, snapshot QA `a064947766f45bcbece155122d469c8b8ed2af3f147fe0490b4b8b878a22a6d2`, nền `22d759d`. Chỉ thay model kiểm định trên 8104. Chưa thay tuyến OCR hoặc triển khai xử lý từng dòng của sổ nhập tay. Production giữ nguyên.

## Phạm vi đọc tài liệu

- Ảnh tham chiếu của Pip đi qua [readFile](../../frontend/src/features/studio/assistant/references.ts) và [readSource](../../frontend/src/features/studio/readSource.ts). Tesseract chạy trong trình duyệt. Ở agent trích bảng, Qwen xử lý văn bản sau bước người dùng kiểm tra.
- [reference_reader](../../backend/src/factory/adapters/reference_reader.py) đọc PDF có lớp chữ và tài liệu Office đã hỗ trợ. Trên một tiến trình thử nghiệm, nội dung văn bản của hai PDF và DOCX khớp đáp án sau khi bỏ nhãn trang và chuẩn hóa. Lần đầu đọc PDF có bảng mất 803 ms gồm import, PDF ngắn tiếp theo 2,2 ms và DOCX 4,0 ms. Chưa tính truyền file hay khởi động tiến trình. Bộ đọc DOCX hiện xuất đoạn văn, chưa bảo toàn đầy đủ lưới ô.
- [DocumentReader](../../backend/src/factory/adapters/models/recognition.py) là đường đọc trực tiếp bằng Qwen 3.7 Plus, dùng pdf-text với PDF. Đo đường này và một biến thể chỉ thêm `reasoning.enabled=false`. Không lấy thời gian chép chữ của adapter này làm thời gian trích bảng của Studio.

## Bộ so sánh công khai

Dùng hai ảnh của [pytesseract](https://raw.githubusercontent.com/madmaze/pytesseract/master/tests/data/test.png) và [Tesseract](https://raw.githubusercontent.com/tesseract-ocr/tessdoc/main/images/eurotext.png), [PDF ngắn](https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf), [PDF bảng](https://www.w3.org/WAI/WCAG21/working-examples/pdf-table-headers/table-example-repaired.pdf) và [ảnh chụp giao diện có bảng](https://www.w3.org/WAI/WCAG21/Techniques/pdf/img/table-header-cells-incorrect-acrobat.png). Đo thêm [bảng DOCX](https://www.w3.org/WAI/WCAG21/working-examples/pdf-table-headers/table-example-header-row.docx) cho Parsing và bộ đọc hiện tại. Ba phiên bản của bảng có cùng nội dung.

| Đầu vào | SCNet General | Qwen hiện tại | Qwen tắt reasoning | SCNet Parsing |
| --- | ---: | ---: | ---: | ---: |
| PNG chữ in | 1,97 s | 25,77 s | 1,87 s | Lỗi 10008 |
| PNG đa ngữ | 1,79 s | 17,70 s | 3,80 s | Lỗi 10008 |
| PDF ngắn | 0,90 s | 9,86 s | 1,10 s | 11,71 s |
| PDF bảng | 3,51 s | 23,03 s | 2,50 s | 11,39 s |
| Ảnh bảng trong giao diện | 6,51 s | 25,19 s | 5,00 s | 13,37 s |
| Trung vị năm file | **1,97 s** | **23,03 s** | **2,50 s** | 3/5 hoàn tất |
| DOCX riêng | Chưa đo | Adapter không nhận | Adapter không nhận | 12,66 s |

Mỗi ô là một lượt. Không có số đo độ ổn định hay p95. Đo gửi và nhận dữ liệu qua mạng. Với bất đồng bộ, cộng cả thời gian chờ, polling và tải kết quả. Dịch vụ dùng URL còn phụ thuộc khả năng tải file từ nguồn, hai URL GitHub lỗi trong cả Parsing và Convert. Không kết luận mọi PNG đều lỗi.

**Độ chính xác.** Dùng khoảng cách Levenshtein trên 708 ký tự ở bốn mẫu có đáp án toàn văn. Chuẩn hóa NFKC rồi bỏ khoảng trắng. Giữ dấu, hoa thường và dấu câu. General sai 10 ký tự, Qwen mặc định 0, Qwen tắt reasoning 1 dấu ngoặc kép. Kết quả chỉ đại diện cho các mẫu nhỏ này.

Với hai bảng chung, đầu ra thô của General gửi chữ kèm tọa độ nhưng chưa ghép thành dòng. Cả 10 chuỗi giá trị đều tìm thấy khi bỏ khoảng trắng. Không có dòng nào khớp nguyên hàng nếu giữ dấu xuống dòng. Hai cấu hình Qwen đều giữ trọn 10/10 hàng. Parsing trả bảng HTML 5 × 5, 24/25 ô đúng và 16/16 số đúng trên từng bản PDF, DOCX, PNG. Cùng lỗi đọc chữ l thường thành I hoa trong Elm Street. Khi cần khóa định danh chính xác, phải đối chiếu với nguồn.

**Chi phí.** Tổng `usage.cost` trên năm file công khai của Qwen mặc định và tắt reasoning lần lượt là 0,00851856 và 0,00131792 USD. Khi tính thêm hai ảnh NL-07 là 0,01083496 và 0,00234728 USD. SCNet không trả chi phí tính tiền trong phản hồi thử nghiệm. Không coi giá đó bằng 0.

**Khả dụng API.** Đã thử [General OCR](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/ocr.html), [Document Parsing](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/ocrdoc.html) và [Document Convert](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/docconvert.html). Dùng tài khoản SCNet quốc tế của ATOMS. General nhận file trực tiếp. Chế độ TABLE_RECOGNITION riêng trả HTTP 440, UNSUPPORTED OCR TYPE. Hai dịch vụ bất đồng bộ gặp HTTP 445 kèm lỗi upstream 502 khi đẩy file và 502 ở đường upload ký tạm. Sau khi người dùng chấp thuận, chuyển sang URL công khai cùng mẫu. Convert nhắm tới Word, hai tác vụ lỗi, ba tác vụ vượt ngưỡng 92 giây và còn chạy sau 10 phút. Không có cơ sở chấm chất lượng chuyển đổi. Không gửi dữ liệu người dùng lên dịch vụ.

**NL-07.** Chấm riêng đúng hai bản ảnh mẫu tổng hợp trước đây, 1900 × 540 và 1900 × 440. General mất 3,25 và 4,55 giây. Qwen mặc định 6,24 và 10,73 giây. Qwen tắt reasoning 3,45 và 2,65 giây. Mỗi tuyến đều khớp 164 ký tự chuẩn hóa trên từng ảnh, đủ chín giá trị có nguồn theo dòng. Đối chiếu Tesseract đã lưu cho thấy lần lượt 9 và 0 ký tự lệch, vẫn đủ chín giá trị. Đây chỉ là phần OCR. Sáu ô tiền và tiền tệ không có giá trị gốc. Trạng thái xác nhận và kiểm tra đồ thị chưa được giải quyết bởi việc đổi OCR.

**Đề xuất.** Ưu tiên đọc trực tiếp khi có lớp chữ hoặc cấu trúc Office. Nếu là ảnh, giữ OCR tại máy làm mặc định. Khi người dùng đồng ý gửi ảnh và kết quả tại máy đáng nghi, dùng General cho chữ đơn giản hoặc Qwen tắt reasoning cho bảng và tài liệu đa ngữ. Dùng các ràng buộc về định dạng, số dòng, mã và số liệu để xác định khi cần đối chiếu. Trường thiếu vẫn để trống. Tránh đưa Convert vào đường tạo agent chỉ để lấy chữ.

## Chuyển model kiểm định

Đã thay hai bước còn gọi Helium trên 8104 bằng `gpt-6.2-sol` Low qua OpenAI Responses, khóa gắn chỉ đọc vào Recorder. Cả hai bước bắt buộc đúng một công cụ, kiểm tra schema và Pydantic theo hợp đồng cũ, dùng cùng hạn thời gian và cơ chế retry. Các đường không hợp lệ hoặc từ chối không dùng OpenRouter thay thế. Không chuyển toàn bộ ứng dụng khỏi OpenRouter. DeepSeek và Qwen giữ vai trò cũ.

Sol qua 6/6 bài chốt tiêu chí và 4/4 bài sinh ví dụ gốc, 10 lần gọi, trung vị 1,96 giây. Trong bài riêng, câu tiếng Anh có thể hiểu là giữ nguyên kiểu chữ hoặc chuyển thành chữ hoa cho đáp án khác dự kiến ngay cả khi đúng schema. Lặp lại vẫn có trường hợp giữ nguyên chữ thường. Không đổi điểm của bài riêng. Nên hỏi lại nếu cách hiểu khác nhau làm thay đổi kết quả.

## Trace tạo agent nhãn kho

Cùng lời nhắc và ảnh tổng hợp ở hai bản. Số giây trên ba request không bao gồm thời gian bấm nút, tải giao diện hay chạy agent sau khi tạo. Chỉ cộng các giai đoạn ngang hàng. `factory.examples` nằm trong `factory.criteria`. `factory.source_test` nằm trong `factory.critique`. Tất cả các giai đoạn này nằm trong thời gian chat ban đầu.

| Bước | Trước | Hiện tại |
| --- | ---: | ---: |
| Kimi mở đầu | 11,86 | 34,30 |
| Xác định tiêu chí và sinh ví dụ | 9,20 | 5,54 |
| Lập kế hoạch | 9,57 | 3,99 |
| Kiểm tra nguồn | 5,67 | 5,25 |
| Kimi phê bình | 6,20 | 3,01 |
| Kimi trả lời sau kiểm tra | 5,84 | 2,29 |
| Cả request chat | 48,54 | 54,61 |
| Xem trước | 6,85 | 5,04 |
| Tạo dự án | 0,04 | 0,08 |
| Tổng ba request | **55,44** | **59,72** |

Bản trước dùng Helium cho kiểm định. Bản mới dùng Sol. Tổng thời gian precheck 30,77 → 17,93 giây. Lượt Kimi đầu tiên 8.391 token vào, 1.644 token ra, chiếm 57,4% tổng thời gian. Trong 33 lượt Kimi làm việc trực tiếp với Pip ở đợt cũ, trung vị 9,87 giây, cao nhất 56,02 giây với nhiều loại yêu cầu. Một cặp đo không đủ để quy toàn bộ biến động cho model kiểm định. Chưa tách độ trễ mạng, đợi tại provider, thời gian tới token đầu và tốc độ sinh token.

Trên bản mới, request xem trước gọi lại hai lượt Qwen hết 4,68 trong 5,04 giây. [PipProjects](../../backend/src/factory/application/services/pip_projects.py) bàn giao kế hoạch đã kiểm tra, nhưng [Factory](../../backend/src/factory/sovereign/pip_factory.py) chạy lại kiểm tra trước khi bỏ qua phê bình và [BusinessChecks](../../backend/src/factory/application/services/business_checks.py) gọi lại phép thử nguồn. Đề xuất đo lượt đầu Pip theo cùng đầu vào và giảm danh mục công cụ ban đầu. Chỉ dùng lại bằng chứng nguồn trong thời hạn ngắn nếu khớp tài khoản, quyền, phiên, phiên bản, dữ liệu, tiêu chí, đồ thị, registry, bộ kiểm, OCR và model. Không dùng lại quyết định phê duyệt.

Mã trace mới cho chat, preview, build và báo cáo lần lượt là `fca230817c0c381eb2f932e570208b29`, `6a72d7ffdbddf52ff17566df95ba7eff`, `4ed0ebab06b3c864d84f2770d1452bb9`, `650b8be8e3d141f193b17f56cfb11852`. Trace chat cũ `cd48d3a8c5ae159af31564a019924db2`. Dùng thời gian trình duyệt và span dịch vụ có cùng trace ID.

## NV-09 và nguồn nhập tay

File HK09 mô tả nghiệp vụ. Nó yêu cầu tạo sổ với mã hợp đồng, nhà cung cấp, số ngày chờ và người phụ trách. Dữ liệu thực thi sẽ do người dùng nhập vào sổ của agent trong Studio. Đây không phải danh sách hợp đồng đã được gửi trong file.

[launch.ts](../../frontend/src/features/studio/launch.ts) ghi từng dòng theo mã agent và phiên bản. [operations.ts](../../frontend/src/features/studio/operations.ts) đọc lại các dòng khi chạy, nhưng `summarizeRecords` chuyển chúng thành số lượng dòng, tổng trường số và thống kê trạng thái nếu có. [boundary](../../backend/src/factory/application/services/business_checks.py) nhận diện nguồn operation là register_rows. Ví dụ kiểm tra đường này hiện bắt đầu sau bước tổng hợp.

Đã kiểm chứng trực tiếp bằng Vitest trên mã của snapshot. Giữ nguyên ba mã C1, C2, C3. Đổi số ngày từ [4, 5, 7] sang [7, 5, 4] thì cả hai lần workflow nhận 3 bản ghi và tổng 16 ngày. Với ngưỡng từ 5 ngày, kết quả cần là C2 và C3 ở bảng đầu, C1 và C2 ở bảng sau. Không có thuật toán phía sau có thể luôn phân biệt hai trường hợp từ cùng đầu vào đó.

Trên Chromium, trace `2a5182e1c5e856d9eac0bb519a7d985a` hỏi chọn 5 từ file hay 7 từ chat trong 15,60 giây. Chọn 5, trace `80bf27d7fa1784d59840defce6f2ef79` mất thêm 53,76 giây. Kimi 13,47 giây, Sol 5,50 giây, lập kế hoạch 10,99 giây, sửa kế hoạch 23,63 giây. Hai lượt kiểm nghiệp vụ thất bại trong 43 và 60 ms. Dừng trước khi tạo dự án và yêu cầu ví dụ chung chung. Nhật ký lưu nguyên nhân business_check, không đủ dữ liệu để gán một phép tính sai cụ thể cho từng đề xuất.

**Hướng triển khai đề nghị**

1. Mô tả rõ nguồn trả về bản ghi, văn bản hay tổng hợp trong registry dùng chung. Dùng kết quả đánh giá yêu cầu để yêu cầu đầu vào từng dòng nếu có quy tắc áp dụng theo bản ghi. Kiểm tra trước lập và sửa kế hoạch. Khi thiếu năng lực, gợi ý nguồn thay thế đã được kiểm tra hoặc chỉ tạo sổ nếu người dùng chấp nhận.
2. Đọc ảnh chụp dữ liệu nhất quán theo phiên bản sổ và quyền người dùng. Trả về schema, ID dòng ổn định, giá trị có kiểu, trường thiếu và phiên bản. Giữ hành vi tổng hợp cũ để tương thích.
3. Tái sử dụng phép tính, lọc và tạo cột của bảng trên dữ liệu có kiểu. Gắn ngưỡng vào quyết định đã chốt, không mã hóa giá trị trong mã nguồn. Tách đánh dấu ra khỏi hành động gửi.
4. Kiểm thử từ dữ liệu thô qua bộ chạy thật. Trường hợp bắt buộc có hai dữ liệu cùng tổng nhưng khác cờ, ngay dưới, bằng và trên ngưỡng, dòng trùng, trường thiếu, đảo thứ tự, thay ngưỡng và chạy lại với dữ liệu mới.

Bằng chứng thuộc thư mục riêng trên VM `evidence/qa-doc-sol-0101/`. Xem `logs/compare-ocr.json`, `logs/solcompare.jsonl`, `logs/register-proof.log`, `logs/live-recorder.jsonl`, `bins11/`, `nv11/` và `docs/data.json`. Không đưa file thử, dữ liệu người dùng hoặc khóa vào Git.
