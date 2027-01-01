# Pip, kiểm tra nguồn và OCR trên 8104

Đo ngày 02/01/2027 theo giờ Việt Nam trên phuoc-web-vm. Chỉ dùng dữ liệu tổng hợp và tài liệu mẫu công khai. Mọi lượt tạo agent dùng phiên QA tách riêng. Production giữ cấu hình đang chạy. [Cách chọn model theo môi trường](../model-routing.md).

## Quyết định đầu tiên của Pip

Ghi lại ngữ cảnh và mô tả tool ngay trước lần gọi đầu. Với từng bài, kiểm tra cùng digest đầu vào giữa các model. Gọi provider thật, kiểm tra schema, số tool call và quyết định. Bộ 10 bài gồm giải thích, sửa agent hiện có, tra cứu, yêu cầu còn mơ hồ, xử lý dòng, duyệt, trích ảnh, bảng, hai quy tắc đối lập và xung đột giữa tệp với chat. Mỗi ô chỉ có một lượt. Điểm không đánh giá văn phong, mọi chi tiết của brief hoặc khả năng chạy agent.

Lần chụp đầu thiếu cờ v2 ở bài có tệp. Giữ log ban đầu nhưng thay kết quả bài đó bằng lượt đo lại cùng chế độ v2 như trình duyệt trên cả 11 cấu hình. Chín bài còn lại giữ nguyên. Thời gian bên dưới chỉ tính một lần gọi model, lấy trung vị và giá trị lớn nhất trên phản hồi hợp lệ. Chi phí tính cho cả mười lượt từ usage, dấu gạch ngang chỉ provider không báo giá.

| Model | Mức | Hợp lệ /10 | Đúng /10 | Sau đối chiếu /10 | Trung vị ms | Lớn nhất ms | USD |
|---|---|---:|---:|---:|---:|---:|---:|
| GPT 6.2 Sol, OpenAI | Low | 10 | 9 | 10 | 3090 | 6246 | — |
| Kimi K3.2 Flash | Low | 10 | 9 | 10 | 3034 | 5337 | 0.02251 |
| Kimi K3.2 Flash | High | 10 | 8 | 9 | 6903 | 13047 | 0.03466 |
| DeepSeek V4.1 Flash 1214 | High | 9 | 8 | 9 | 4374 | 10965 | 0.00612 |
| DeepSeek V4.1 Flash 1214 | xHigh | 9 | 8 | 9 | 6922 | 19938 | 0.00423 |
| Qwen4 35B A3B | Low | 10 | 9 | 10 | 3352 | 6811 | 0.00456 |
| Qwen4 Max | Low | 10 | 9 | 10 | 7016 | 13199 | 0.07427 |
| GLM 5.3 Flash | Low | 9 | 8 | 9 | 3043 | 4678 | 0.00826 |
| Qwen3.8 Flash | Tắt | 10 | 7 | 7 | 6636 | 8113 | 0.00759 |
| Ling 3.2 Flash | Low | 9 | 7 | 8 | 12019 | 37037 | 0.03641 |
| Kimi K3.1 Pro, SCNet | Mặc định | 10 | 9 | 10 | 17046 | 39712 | — |

Hai cấu hình Flash của DeepSeek sai số lượng tool call ở bài bảng. Kimi High sai ở bài còn mơ hồ. Cả 11 lượt đều không đi tới trạng thái hỏi lại đúng chuẩn ở bài tệp và chat. Mười lượt gọi prepare_query đã được đưa trở lại API thật trong tiến trình thử với bộ đối chiếu nguồn v2, chặn phát sinh model bổ sung. Cả mười chuyển từ ready sang clarify với lựa chọn tệp, chat và hủy. Qwen3.8 Flash trả văn bản, không có yêu cầu tạo để đối chiếu. Cột sau đối chiếu chỉ cộng phần sửa này, không phải 10 luồng end-to-end. Chênh lệch 56 ms giữa Sol và Kimi Low quá nhỏ để kết luận model nào nhanh hơn ổn định.

Chọn Sol Low trên 8104 theo ngân sách OpenAI. Khi có đợt phát hành production, cấu hình đã chọn cho Pip là Kimi K3.2 Flash Low. Không đổi cấu hình chạy thật trong phép đo. Model đối chiếu lại trích dẫn và kiểm tra lời đề nghị dùng cùng tuyến với Pip, vẫn thực hiện kiểm tra độc lập. Kiểm định tiêu chí và ví dụ có cấu hình riêng. Factory tiếp tục dùng DeepSeek Flash High cho plan, refine và Proactive trên 8104.

## OCR và đọc tài liệu

Dùng lại [năm mẫu và hai ảnh riêng NL-07](scnet-ocr-sol.md), giữ nguyên đáp án. Bài PDF có lớp văn bản dùng pdf-text. Không suy ra độ chính xác trên PDF scan. Hai ảnh tổng hợp 1900 × 440 và 1900 × 540 được chấm riêng. Đo chênh lệch ký tự sau NFKC và bỏ khoảng trắng trên bốn mẫu có đáp án chữ (708 ký tự), số dòng đúng nguyên dạng của hai bảng (10 dòng), chênh lệch ký tự trên hai ảnh NL-07 (328 ký tự). Điểm dòng có thể giảm vì Markdown hoặc dấu phân tách dù giá trị đúng. Trung vị tính trên lượt trả đầy đủ. Lỗi cắt đầu ra vẫn tính là bài hỏng.

| Model | Mức | Đủ /7 | Lỗi chữ | Dòng /10 | Lỗi NL-07 | Trung vị ms | USD |
|---|---|---:|---:|---:|---:|---:|---:|
| Qwen3.7 Plus, số đo trước | Mặc định | 7 | 0 | 10 | 0 | 17702 | 0.01083 |
| Qwen3.7 Plus, số đo trước | Tắt | 7 | 1 | 10 | 0 | 2653 | 0.00235 |
| Qwen3.8 27B | Tắt | 7 | 1 | 5 | 0 | 1240 | 0.00552 |
| Qwen3.8 27B | Low | 7 | 1 | 5 | 0 | 1162 | 0.00253 |
| Qwen3.8 27B | High | 7 | 1 | 5 | 0 | 1198 | 0.00319 |
| Qwen3.8 Flash | Tắt | 7 | 1 | 5 | 0 | 1505 | 0.00091 |
| Qwen3.8 Flash | Low | 6 | 0 trên phần đọc được | 0 | 0 | 2560 | 0.00238 |
| Qwen3.8 Flash | High | 7 | 1 | 5 | 0 | 2794 | 0.00240 |
| Qwen4 35B A3B | Tắt | 7 | 587 | 5 | 2 | 1591 | 0.00031 |
| Qwen4 35B A3B | Low | 7 | 796 | 0 | 0 | 1194 | 0.00043 |
| Qwen4 35B A3B | High | 7 | 239 | 0 | 0 | 1588 | 0.00042 |
| Qwen4 Max | Tắt | 7 | 1 | 10 | 0 | 2226 | 0.00882 |
| Qwen4 Max | Low | 7 | 1 | 5 | 0 | 2373 | 0.00973 |
| Qwen4 Max | High | 7 | 1 | 5 | 0 | 2637 | 0.01080 |
| Qwen4 Max | xHigh | 7 | 40 | 0 | 0 | 7647 | 0.03058 |

### Đo lại khi yêu cầu giữ cột bằng tab

Bốn biểu mẫu mới có 100 ô, gồm tám ô trống, 20 hàng kể cả tiêu đề. Giữ nguyên thứ tự, dấu, số 0 đầu dòng và dòng trùng. Chấm từng vị trí, không dồn ô trống. Sau đó kiểm tra lại bốn cấu hình trên bảy mẫu cũ với cùng hướng dẫn chép bảng. Không thay đáp án giữa hai lần.

| Model | Mức | Ô đúng /100 | Ô trống /8 | Trung vị 4 mẫu ms | Lỗi chữ /708 | Dòng /10 | Lỗi NL-07 | Trung vị 7 mẫu ms | USD 7 mẫu |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Qwen3.8 Flash | Tắt | 100 | 8 | 1758 | 0 | 10 | 0 | 1979 | 0.00099 |
| Qwen4 35B A3B | Tắt | 100 | 8 | 922 | 3 | 10 | 0 | 1207 | 0.00034 |
| Qwen4 Max | Tắt | 100 | 8 | 3278 | 1 | 10 | 0 | 1863 | 0.00585 |
| Qwen3.8 27B | Low | 100 | 8 | 1164 | 2 | 10 | 0 | 1687 | 0.00360 |
| Qwen3.8 27B | Tắt | 77 | 6 | 778 | — | — | — | — | — |
| Qwen3.8 Flash | Low | 100 | 8 | 3290 | — | — | — | — | — |
| Qwen4 35B A3B | Low | 100 | 8 | 2169 | — | — | — | — | — |
| Qwen4 Max | Low | 99 | 8 | 3738 | — | — | — | — | — |
| Qwen3.7 Plus | Tắt | 100 | 8 | 2376 | — | — | — | — | — |

Chọn Qwen3.8 Flash tắt reasoning để đọc tệp khi người dùng chọn Qwen. Qwen4 35B nhanh trên mẫu mới nhưng thêm nội dung ngoài tài liệu ở vòng đầu. Qwen3.7 Plus vẫn trích bảng có cấu trúc từ văn bản đã xem lại. OCR ảnh tại máy và đọc lớp chữ không cần gọi model. Không dùng kết quả chép chữ để khẳng định độ chính xác trích bảng.

Tổng usage.cost do OpenRouter trả về cho các phép đo mới khoảng 0,325 USD, kể cả lần chụp đầu trùng bài xung đột. Không tính các lượt dùng ứng dụng, OpenAI trực tiếp và SCNet. Có 91 lượt OCR vòng đầu, 36 lượt trên mẫu bổ sung và 28 lượt đo lại, ngoài hai đường tham chiếu đã đo trước đó.


## Kết quả chạy thật trên 8104

Đối chiếu ID trace và các span từ log dịch vụ với request Chromium. Cổng nhận Langfuse chỉ nhận ghi và API đọc công khai trả 403. Chưa xác nhận hiển thị trace trên giao diện Langfuse. Thời gian tính bằng mili giây từ ba phản hồi Chromium.

| Lượt chạy | Pip và precheck | Preview | Build | Tổng |
|---|---:|---:|---:|---:|
| Nhãn kho, bản trước a0649477 | 54605 | 5036 | 79 | 59720 |
| Nhãn kho, e0328e9b | 27005 | 182 | 35 | 27222 |
| Nhãn kho, e5a29363 | 23668 | 238 | 32 | 23938 |
| Bảng trường học, e5a29363 | 29425 | 189 | 127 | 29741 |

Tổng ba request của nhãn kho giảm 59,9% ở lượt thứ hai sau thay đổi. Chênh lệch gồm model, cache và dao động provider. Không cộng thời gian của span cha và span con. Hai lượt mới đều trả đủ bốn ô và dừng trước phê duyệt.

- Lượt nhãn kho `e00333145d73824fa37987dd92b09262` có Sol Low khoảng 2,91 giây cho Pip, 1,85 + 3,33 giây cho kiểm định, DeepSeek High 4,06 giây cho kế hoạch, hai lần trích bảng Qwen3.7 Plus tổng 4,54 giây, Kimi Pro phản biện 5,27 giây, Sol kiểm tra lời đề nghị 1,21 giây. Preview `58323be93cd5e42e4a21c3dee7928b8a` dùng lại bằng chứng. Không có model.generation ở preview. Build `e1a0fcc03a892d7eb371af8791031bdb`.
- [Bằng chứng trích xuất](../../backend/src/factory/application/services/source_proof.py) gắn với phiên, quyền, phiên bản nguồn, yêu cầu, cấu hình và đồ thị. Tối đa 120 giây trong cùng tiến trình. Thiếu hoặc thay đổi dữ kiện sẽ buộc kiểm tra lại. Các kiểm tra nghiệp vụ, phê duyệt và ví dụ vẫn chạy. Không dùng dữ liệu của một Run để trả kết quả cho Run khác.
- [Sổ nhập tay](../../backend/src/factory/domain/manual_register.py) hỗ trợ tối đa 500 dòng, so sánh ngưỡng số, gắn cờ hoặc lọc, giữ ID riêng cho từng dòng và không xuất ID nội bộ ra CSV. Form lưu theo phiên bản agent. Sổ tổng hợp cũ giữ nguyên. Nếu chỉ có nguồn tổng hợp hoặc không thể chứng minh quy tắc, Factory dừng trước khi lập kế hoạch. Đánh dấu không cấp quyền gửi thư. Hệ thống chưa hỗ trợ tùy ý công thức nhiều bước, lịch chạy và phê duyệt trên nhánh sổ này.
- [Registry tài liệu](../../backend/src/factory/application/ports/documents.py) dùng chung cho Pip và Factory. Chọn công cụ trong Pip hoặc tại node nguồn `imageInput` hay `documentInput` lúc Run. Remote cần xác nhận riêng từng tệp. Không tự chọn một dịch vụ khác khi lỗi. Hủy gửi ghi nhận 0 request. SCNet General OCR và Qwen đọc được ảnh. ATOMS đọc DOCX giữ các cột. Hai đường thử nghiệm SCNet Parsing và Convert báo 502 khi tải file lên. Không chuyển tệp sang một URL công khai để tránh lỗi. [Quy trình thử bằng tệp tổng hợp](../input-workflows.md).
- Trên Canvas, node PDF/Office đọc PDF đã chọn qua Qwen, đổi sang ATOMS xóa dữ liệu tạm. Đọc DOCX vào cùng workflow, xuất 4 trường học × 2 cột đúng 8/8 ô và dừng chờ duyệt. Trace preview `d78f4064c2ced61c519b9e54cd03ca6f`. Các phép đo chỉ xác nhận bộ mẫu nhỏ. Với file lớn, giới hạn tệp gửi ngoài 3 MB, 6000 ký tự sau xem lại và 20 dòng đầu ra vẫn áp dụng.


## NV-09 trên bản 6451bf11

Cùng yêu cầu gốc trong hai phiên Chromium độc lập. Không có preview trước khi giải quyết xung đột. Sau xác nhận, Factory kiểm chứng ba bộ dữ liệu, tạo phiên bản TESTED với operation → output. Mỗi lượt chạy trên Canvas kiểm tra kết quả từng dòng, ID khi sửa, lưu phiên bản và nội dung CSV. Ở ba lượt, các giá trị nằm dưới, đúng và trên ngưỡng. Đổi số ngày giữa hai hợp đồng mà không thay đổi tổng vào lần thứ hai. Lần thứ ba thêm bản ghi trùng và bản ghi thiếu số ngày.

| Lựa chọn | Hỏi lại ms | Chốt và kiểm tra ms | Preview ms | Build ms | Điều kiện đã lưu | Kết quả |
|---|---:|---:|---:|---:|---|---|
| Tệp | 4859 | 23553 | 191 | 217 | Days waiting ≥ 5 | 3/3 |
| Chat | 4378 | 18836 | 126 | 35 | Days waiting ≥ 7 | 3/3 |

- Sau khi giữ tổng bằng 16 ở ngưỡng 5 và 22 ở ngưỡng 7, cờ đổi từ C2, C3 sang C1, C2. Cả hai phiên giữ hai C2 và tách riêng C4 thiếu số ngày. Không gửi thư, không tạo thêm Gmail. Phiên tệp có trace `16a9a62f9fad12ef3f84e03e0072cdab` với một retry vì định dạng ở bước lập kế hoạch. Phiên chat có trace `630ec5c32215b66738dcfe4f4e0c187d`.
- Điều tra ban đầu tìm thấy hai lỗi. Mốc thời gian được gắn với một kỹ năng soạn thư khiến bộ kiểm tra loại cả cờ số. Sau khi tách điều kiện khỏi quyền hành động, một form còn yêu cầu nhập toán hạng trong khi chính sách là tách dòng thiếu. Bản cuối ràng buộc form với chính sách đã xác minh trước khi biên dịch. Không hạ yêu cầu kiểm tra trường bắt buộc của báo cáo tải tệp.
- Khi Canvas lưu kết quả trong tab khác, lần ghi của sổ có thể nhận 409. Kiểm tra lại cùng mã lệnh, cùng nội dung và phiên bản tăng lên trước khi công nhận lưu thành công. Không tính 409 là thành công. Kiểm tra thêm trên bản e5a29363 bằng tiếng Việt cần người dùng xác nhận mục tiêu và phê duyệt do thông tin có trong tệp. Sau xác nhận đạt 3/3. Bài lọc tám ngày trên bản e0328e9b cũng đạt 3/3.
