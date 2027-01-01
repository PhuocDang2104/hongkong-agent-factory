# Chi phí model và kiểm tra P0 trên 8104 · 01/01/2027

Đã chuyển Factory plan/refine và Proactive trên 8104 sang DeepSeek V4.1 Flash 1214 High. Với 18 lượt có gọi model, chi phí đo được giảm **94,37%** so với Helium. Trung vị lập kế hoạch tăng 2,09 giây. Các bước khác giữ nguyên. Chưa thể suy ra mức giảm trên toàn bộ ATOMS hoặc chi phí hàng tháng.

## Cách đọc số liệu

- Đưa cùng ngữ cảnh tổng hợp trực tiếp vào từng bước trên phuoc-web-vm. Đối chiếu mã băm của messages giữa các model. Mỗi ngữ cảnh có một lượt đầu cho mỗi cấu hình. Tách lượt gọi qua mạng, lỗi hạ tầng và trường hợp backend bỏ qua.
- Planner nhận sáu đề gồm trích bảng có duyệt, phản hồi tiếng Việt và tiếng Anh, lọc và giới hạn, lọc và chuyển chữ hoa kèm duyệt, sắp xếp và giới hạn. Dùng bộ biên dịch thực và chạy đồ thị trong Studio trên nhiều đầu vào, đối chiếu dữ liệu và vị trí duyệt. Số 6/6 đo bước lập kế hoạch. Chưa có thước đo riêng cho refine.
- Proactive có 16 ngữ cảnh. Bốn trường hợp không có hành động hợp lệ nên backend bỏ qua trước khi gọi model. Với 12 trường hợp còn lại, chấm đồng thời ID hoặc SKIP, hành động có nghĩa và kết quả mà người dùng nhìn thấy. Bao gồm duyệt đã có, bị bỏ, bị từ chối, trích xuất và trùng lặp trên nhiều nhánh.
- Độ trễ đo tại lời gọi HTTP, không gồm thời gian người dùng, Pip hoặc bước phê bình. Bảng ghi trung vị và giá trị cao nhất theo giây. Với 6 hay 12 mẫu, p95 theo hạng gần nhất cũng là giá trị cao nhất. Chưa đạt ngưỡng 30 mẫu cùng điều kiện để kết luận ổn định.
- Chi phí USD cộng trực tiếp từ `usage.cost` trên các phản hồi OpenRouter. Giá phụ thuộc nhà cung cấp, cache và số token. Mọi lượt đưa vào bảng đều xác nhận ID model trả về.

| Cấu hình | Plan đúng | Plan giữa / cao nhất | Proactive đúng | Proactive giữa / cao nhất | USD plan | USD Proactive | Tổng USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Helium Minimal qua Vertex | 6/6 | 2,97 / 3,33 | 12/12 | 1,51 / 2,86 | 0,083277 | 0,018773 | 0,102050 |
| **DeepSeek High đang chạy** | **6/6** | **5,05 / 8,47** | **12/12** | **1,40 / 2,56** | **0,004659** | **0,001088** | **0,005746** |
| Kimi K3.2 Flash Low | 6/6 | 2,66 / 5,21 | 12/12 | 0,97 / 2,32 | 0,015182 | 0,005285 | 0,020467 |
| Qwen 3.8 Flash | 2/6 | 8,09 / 11,94 | 7/12 | 1,42 / 2,01 | 0,008508 | 0,001446 | 0,009955 |
| DeepSeek High, thử nghiệm ban đầu | 6/6 | 5,09 / 8,49 | 12/12 | 1,43 / 7,27 | 0,001858 | 0,000682 | 0,002540 |

Ở bản đầu, 18/18 lượt DeepSeek đi qua Baidu. Khi chạy trên giao diện sau đó, một số yêu cầu Proactive và một lượt lập kế hoạch nhận HTTP 429 hai lần liên tiếp. Người dùng nhận 503. Trace `28117e4e1482f5ffbfb780dbf1a5e9d6` lưu cả hai lần. Không suy ra nhà cung cấp của phản hồi lỗi từ lượt thành công trước đó.

Bản đang chạy dùng [định tuyến nhà cung cấp của OpenRouter](https://openrouter.ai/docs/guides/routing/provider-selection) với cùng ID model, ưu tiên giá, bắt buộc hỗ trợ tham số và giới hạn USD 0,15 đầu vào, 0,60 đầu ra mỗi triệu token. Các lượt đo sau đi qua nhiều nhà cung cấp. Không đổi sang model khác sau lỗi. Đây là trần **đơn giá**, chưa phải giới hạn số tiền cho cả lượt chat. Cấu hình Vertex mặc định không thay đổi.

## Nên phân bổ model thế nào

| Bước | Quyết định | Lý do và điều kiện xem lại |
| --- | --- | --- |
| Pip, chỉnh sửa Canvas theo yêu cầu, phê bình, mã và duyệt | Giữ Kimi K3.1 Pro qua SCNet | Chưa đo chất lượng hội thoại, gọi tool và sửa mã với model thay thế. Đánh giá bằng số câu hỏi thừa, quyết định bị mất và kết quả chạy sau chỉnh sửa. |
| Proactive, Factory lập và sửa kế hoạch | [DeepSeek Flash High](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214) trên QA | Nếu cần demo nhanh, thử [Kimi Flash Low](https://openrouter.ai/moonshotai/kimi-k3.2-flash) cho planner trước. Chi phí cả hai bước với Kimi vẫn thấp hơn Helium khoảng 80%. |
| Xác định tiêu chí, sinh ví dụ độc lập | Giữ Helium Low qua Vertex | Đánh giá bước này độc lập với planner. Sai tiêu chí khiến hệ thống nghiệm thu nhầm cả khi đồ thị thực thi chính xác. |
| Trích bảng, tài liệu, màn hình, tác vụ nhanh | Giữ Qwen 3.7 Plus | Qwen 3.8 Flash thử ở trên được chấm ở hai công việc khác. Chưa có cơ sở đổi tuyến thị giác. |
| Realtime, ASR, TTS, embedding | Giữ các model Qwen chuyên dụng | Không dùng Helium ở những bước này. Danh sách ID và cấu hình trong [bảng định tuyến](../model-routing.md). |

Theo giá chuẩn, ngữ cảnh ngắn, chưa tính cache, [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol?site_locale=en) có giá USD 2/10 mỗi triệu token vào/ra. [Helium](https://openrouter.ai/google/gemini-helium) có giá USD 1,50/7,50. Chưa chạy Sol trên QA. Chỉ nên cân nhắc cho việc phân xử ca khó nếu giảm số lượt sửa hoặc dùng ngân sách OpenAI riêng.

### Bài kiểm tra độc lập cho tiêu chí và ví dụ

Sau khi sửa lỗi phụ thuộc số trong điều kiện lọc, Helium đúng 6/6 tiêu chí, DeepSeek 5/6, Kimi Flash 4/6. Có trường hợp tham chiếu trường không tồn tại hoặc tạo điều kiện lọc cho yêu cầu giữ tất cả dòng. Qwen 3.8 Flash trả 404 trong mười lần thử ép gọi công cụ ở cấu hình đầu. Không quy đổi lỗi tuyến thành điểm chất lượng.

Bốn bài sinh ví dụ có một sai khác trong bộ chấm thử. So chuỗi nguyên văn cho Helium 1/4, DeepSeek 3/4, Kimi 4/4. Đối chiếu thêm theo quy ước có sẵn `LINE_CONVENTIONS` của [bộ thực thi](../../backend/src/factory/domain/acceptance.py) về bỏ dòng trống và khoảng trắng hai đầu, cả ba đạt 4/4. Giữ cả hai kết quả. Chưa thay chuẩn nghiệm thu hay đổi model sinh ví dụ.

## Đối chiếu với DOCX

Có 74 mã trong báo cáo gốc. Cả 13 mã bị đánh dấu lỗi đều có lượt kiểm tra trước đó. Bảng dưới tổng hợp lịch sử theo [sổ bằng chứng](hk-quality.md), không cộng các bản thành kết quả phát hành của bản hiện tại. Không chạy lại cả DOCX.

| Ca gốc | Bằng chứng đã có | Phạm vi còn mở |
| --- | --- | --- |
| KS-07, NL-04, PIP-06 | Đạt trong sổ `6bfd92f` | Chưa chấm lại trên bản mới |
| NH-06, NV-07, NL-09 | Tracker trên `6725b35352db` lọc còn 2 bản ghi, soạn 5 bản nháp, hỏi trước khi sửa. Mỗi ca 3/3 ở từng chế độ | Không gửi thư |
| NH-09, NH-10 | Bản trên đối soát lô đúng 4/4 phiên và trả đúng 3 sự cố, gồm giá trị biên | Đợt sau NH-09 có thêm một phiên đúng |
| PIP-01, PIP-02, PIP-03 | Đạt trên `22d759d`. Đợt rộng sau đó đúng 468/468 ô từ 9 agent | Kết quả chỉ áp dụng cho mẫu đã thử |
| NV-09 | `fbb03a40f2fb` hỏi mâu thuẫn 5 và 7 ngày trước khi ghi trong 3/3 phiên | Sau khi chọn, precheck chặn do nguồn nhập tay chỉ đưa số tổng hợp. Chưa thể áp quy tắc theo từng bản ghi |
| NL-07 | Có lượt cảnh báo đúng, ảnh khác đúng 15/15 ô và còn sáu ô trống chờ xác nhận. Lượt bổ sung sau đó trượt `report_graph` ở 3/4 tiêu chí | Chưa kết luận luồng gốc đạt trọn vẹn. Thiếu dữ liệu để xác định chính xác đầu ra đồ thị của lượt cũ |

BT-05 vẫn chờ ảnh gốc. Giữ riêng bảy lỗi Playwright cũ về ngôn ngữ, điểm vào Query, hướng dẫn và số lượt gọi khi mở Canvas. Hai bài so sánh nguồn bằng tiếng Việt và Anh trong nhóm Playwright tập trung mô phỏng phản hồi Pip. Không dùng chúng để chấm model.

## Kiểm tra sau khi đổi tuyến

Bản ứng dụng `0886edb` trên nhánh `codex/atoms-workflow-p0`. Snapshot QA `16ebc9230c6b36865b5b1d6d0e66da4485f1b9d26a84174eba513d6b835f0416` từ nền `22d759d`. Bài kiểm thử mở tab mới được bổ sung sau khi build, chạy trực tiếp với snapshot này.

1. Trình duyệt → Pip → Factory → Run. Cùng yêu cầu lọc lô bị 503 trước đó đã đi qua precheck và tạo agent. Bảng giữ đúng các lô 01, 03, 04 có 40, 40, 41 dòng, bỏ lô 02 có 39 dòng. Chat 29,89 giây, model lập kế hoạch 2,38 giây, chạy 63 ms. Trace `25548837dd02fbf90cdd2c994dffc909` và `a9605d8656ada9b92e931c82b2e2cefd` lần lượt cho chat và tạo dự án.
2. Tạo agent đọc ảnh nhãn kho từ Pip. Factory kiểm đúng 4/4 điều kiện nguồn. Ảnh PNG mới 1450 × 415 cho hai dòng Amber 34 và Pine 18. Dừng tại bước duyệt duy nhất, chưa duyệt thay người dùng. Trace `cd48d3a8c5ae159af31564a019924db2` và `f952769b4d42447f87aa730d5a2e08c5`. Ca bổ sung này không thay kết quả NL-07 hoặc BT-05.
3. Tạo phiên QA tổng hợp với hai ô tên tài xế thiếu và một tên đã có. Xác nhận đúng hai ô tùy chọn trong một phiên bản. Tên đã có vẫn giữ nguyên, chưa phê duyệt kết quả, gửi lại quyết định cũ nhận 409. Trường bắt buộc hoặc ảnh hưởng lọc, đánh dấu, sắp xếp vẫn phải xem từng ô.
4. Tải lại và mở tab mới giữ đúng 13 node, 12 ID cạnh của Tracker. ID lạ hiển thị đường về danh sách. Không gửi lệnh tạo, chạy hay ghi Tracker. Proactive trả đúng DeepSeek High theo telemetry. Với Contract Review đã có bước duyệt, bỏ qua không gọi model. Khi thiếu bước duyệt theo yêu cầu, đề xuất một HITL.
5. Đối chiếu bằng log dịch vụ và mã trace của stack test. Không tải được nội dung chi tiết của trace NL-07 cũ từ giao diện API Langfuse qua tuyến hiện có. Không quy lỗi cũ cho số bước duyệt nếu chưa có bằng chứng.

## Việc tiếp theo

1. **NV-09.** Cho nguồn nhập tay khai báo cấu trúc từng dòng và trường còn thiếu. Trước khi hứa tạo agent, chạy thử trên dữ liệu không cùng giá trị với đề mẫu. Giữ nhánh hỏi lại nếu chỉ có số tổng hợp.
2. **NL-07.** Lưu mã nguyên nhân và số lượng dòng hoặc checkpoint lệch, không lưu nội dung gốc. Đối chiếu riêng ảnh khó OCR, ảnh đủ chữ nhưng thiếu trường và điều kiện duyệt khi chạy lại sau sửa.
3. **Chi phí và độ trễ.** Trace ảnh nhãn kho ghi nhận bước preview `e4cb29fc5c537ac4f8548cf7eec772aa` lặp kiểm tra nguồn bằng ba lượt Qwen trong 6,72 giây. Cân nhắc dùng lại bằng chứng ngắn hạn chỉ khi cùng tài khoản, quyền, revision, tiêu chí, đồ thị, model, bộ kiểm và bản OCR. Đổi bất kỳ thành phần nào phải kiểm lại. Không dùng lại quyết định của người duyệt.
4. **Kiểm thử.** Đối chiếu bảy trường hợp Playwright cũ với điểm vào và ngôn ngữ đã duyệt. Giữ điều kiện nghiệp vụ và kiểm tác động thật. Chạy đủ ma trận trên cùng snapshot trước khi đề nghị phát hành.

Bằng chứng VM ở `evidence/atoms-p0-cost-0101/`. Tệp `logs/compare.json` tổng hợp số đo, `logs/{choice,planner,final-choice,final-planner,rules3}.jsonl` ghi từng lượt, `logs/after-*.jsonl` ghi các span. Các thư mục `plan10`, `bins10`, `route10`, `review10` lưu ảnh và log giao diện. Kết quả bộ kiểm, build và chuyển phiên bản nằm ở `evidence/workflow-p0-0101/logs/`. Không đưa dữ liệu nguồn người dùng, bí mật, ảnh thử hoặc phiên trình duyệt vào Git.
