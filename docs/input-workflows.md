# ATOMS · Từ ảnh, tài liệu và văn bản đến báo cáo

## Thử trên Studio

Đăng nhập ATOMS, mở Canvas với Query. Trong Query, chọn **Lập bảng từ hóa đơn** hoặc nhập yêu cầu dưới đây.

> Tạo agent nhận ảnh hóa đơn hoặc văn bản, tóm tắt và lập bảng mã hóa đơn, nhà cung cấp, ngày, tổng tiền và đơn vị tiền tệ. Dừng để tôi kiểm tra báo cáo trước khi hoàn tất.

1. Đọc lại các cột và kỹ năng trong đề xuất. Chọn **Xác nhận tạo agent** khi đúng ý.
2. Chọn **Chạy** trên Canvas. Mỗi lượt dùng một nguồn mà agent hỗ trợ. Với yêu cầu trên, chọn **Ảnh** hoặc **Văn bản / CSV**. Nếu muốn đọc tài liệu, hãy yêu cầu thêm **PDF / Office** khi tạo agent.
3. Thử với dữ liệu giả lập bên dưới. Nếu dùng ảnh, kiểm tra lại dấu phân cách tiền, ngày tháng và ký tự dễ nhầm như O và 0. Sửa trực tiếp trước khi gửi.
4. Đánh dấu đã kiểm tra dữ liệu rồi chọn **Tạo báo cáo**. Nếu cần duyệt, xem các dòng đang chờ trên Canvas rồi duyệt hoặc từ chối.
5. Mở tài liệu HTML trong kết quả. Đối chiếu các ô với đoạn trích. Lịch sử ở **Activity** của tài khoản dùng chung. Nội dung báo cáo không được chèn vào Query.

```csv
Mã hóa đơn,Nhà cung cấp,Ngày,Tổng tiền,Tiền tệ
HD-09,Bút Màu,2026-12-19,185000,VND
HD-10,Giấy Xanh,2026-12-20,320000,VND
```

### Tệp mẫu

| Tệp | Dữ liệu cần kiểm tra |
| --- | --- |
| [Hóa đơn HD-982 · PNG](examples/report/HD-982.png) | Bút Màu, ngày 21/12/2026, tổng 1.250.000 VND |
| [Invoice INV-204 · PNG](examples/report/INV-204.png) | Cedar Print, ngày 20/12/2026, tổng 185.50 USD |
| [Hai hóa đơn · CSV](examples/report/invoices.csv) | Hai dòng riêng cho Rose Paper và Blue Sky |
| [Ghi chú cuộc họp · TXT](examples/report/notes.txt) | Tạo agent nhận ghi chú và trích hai việc của Emily và Max, kèm hạn chót |

Trên GitHub, chọn tệp rồi dùng **Download raw file**. Mở ảnh bằng **Chạy → Ảnh**. Dùng **Văn bản / CSV** cho hai tệp còn lại. Đây là dữ liệu tổng hợp dành cho thử nghiệm.

Xem thêm [kết quả benchmark, câu hỏi và đáp án](benchmarks/studio-inputs.md).

## Đọc tài liệu trong Pip và Canvas

**Trong Pip**, dùng nút kẹp giấy để đính kèm tệp tham khảo. Trình duyệt đọc ảnh trên máy. Với tài liệu, ATOMS nhận tệp và trích phần chữ có sẵn. Bấm tên tệp để xem nội dung sẽ đi cùng câu hỏi. Tối đa 5 tệp, 60.000 ký tự mỗi tệp và 120.000 ký tự cho cả lượt. Tệp mô tả yêu cầu có thể giúp Pip thiết kế agent. Đến lúc chạy agent, bạn chọn dữ liệu mới.

Khi gửi, tên tệp hiện ngay trên tin nhắn. Pip vẫn dùng nội dung tệp khi bạn trả lời câu hỏi tiếp theo. Bấm dấu × cạnh tên tệp để loại tệp khỏi những lượt sau. Nếu bấm **Dừng trả lời** hoặc gửi gặp lỗi, tệp và lời nhắn trở lại ô nhập để bạn sửa hoặc gửi lại. Khi đổi phiên hoặc tải lại trang, lịch sử chỉ giữ nhãn tệp. Đính kèm lại nếu bạn muốn Pip đọc tiếp.

**Trên Canvas**, nối nguồn tài liệu (`documentInput`) vào bước **Trích xuất và tóm tắt** (`tableReport`). Có thể nối thêm nguồn ảnh hoặc văn bản để chọn khi chạy. Dùng **PDF / Office** cho PDF có lớp chữ, DOCX, XLSX hoặc PPTX. Kiểm tra các hàng, cột trống và mã định danh trước khi lập bảng. Nếu thấy cảnh báo chỉ đọc được một phần tệp, hãy chia nhỏ tài liệu hoặc dán lại phần đã kiểm tra.

### Công cụ tùy chọn trên Studio công khai và 8104

Trong Pip, mở **Công cụ tài liệu** bên cạnh nút kẹp giấy. Trên Canvas, chọn **Cách đọc tệp** trong hộp thoại **Chạy**. Nếu chọn một nhà cung cấp bên ngoài, bạn cần xác nhận gửi **toàn bộ tệp mẫu** mỗi lần. Chỉ chọn dữ liệu giả lập. Tệp gốc được gửi trước bước lọc văn bản.

| Công cụ | Khi nào dùng | Kết quả |
| --- | --- | --- |
| `local.ocr` | Ảnh PNG hoặc JPEG | OCR mặc định ngay trên máy. |
| `document.read` | PDF có lớp chữ hoặc tệp Office được hỗ trợ | ATOMS trích chữ trực tiếp, giữ hàng và ô trong bảng DOCX. |
| `scnet.general` | PNG, JPEG hoặc PDF | [General OCR](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/ocr.html) trả chữ. Cần kiểm tra thứ tự đọc và vị trí các ô trong bảng. |
| `vision.ocr` | PNG, JPEG hoặc PDF | Qwen đọc chữ để người dùng đối chiếu trước khi tiếp tục. |
| `scnet.parse` | PNG, JPEG, PDF, DOCX, XLSX hoặc PPTX | [Document Parsing](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/ocrdoc.html) trả văn bản và hàng trong bảng. Tính năng thử nghiệm. |
| `scnet.convert` | Ảnh sang Word hoặc PowerPoint, PDF sang Word | [Document Convert](https://www.scnet.ai/ac/openapi/doc/2.0/moduleapi/api/docconvert.html) cho phép tải DOCX hoặc PPTX nếu tệp trả về vượt qua kiểm tra và có chữ đọc được. Tính năng thử nghiệm. |

**Đã cấu hình** cho biết hệ thống đã có thông tin kết nối. Kết quả còn phụ thuộc dịch vụ. [Lần đo trước](benchmarks/scnet-ocr-sol.md) ghi nhận lỗi tải trực tiếp và tác vụ chờ lâu. Nếu yêu cầu lỗi hoặc quá hạn, ATOMS dừng và báo lỗi. Hệ thống không tự đổi nhà cung cấp hay đưa tệp lên trang công khai. Tác vụ đã gửi có thể vẫn chạy ở phía nhà cung cấp sau khi ATOMS ngừng chờ.

Khi chuyển đổi thành công, bấm tên tệp trong Pip hoặc xem ngay dưới vùng chọn tệp trên Canvas để tải bản chuyển đổi. Chỉ phần chữ được dùng làm ngữ cảnh hoặc đưa vào bước kiểm tra báo cáo. Xem [hợp đồng công cụ tài liệu](../contracts/recorder.md#document-tools) để biết các trạng thái và giới hạn.

### Giao diện đã kiểm tra trên cloud

[Canvas sau khi dựng agent](images/langgraph/input-canvas.png) · [Kiểm tra OCR](images/langgraph/input-ocr.png) · [Nhập CSV trên điện thoại](images/langgraph/input-mobile.png) · [Duyệt kết quả](images/langgraph/input-hitl.png) · [Ví dụ hóa đơn tiếng Việt](images/langgraph/vn-flow-output.png)

![Báo cáo hóa đơn với năm cột và bằng chứng](images/langgraph/input-output-Cedar.png)

### Các yêu cầu khác để thử

| Đầu vào | Ví dụ gửi cho Query |
| --- | --- |
| Ảnh | Làm agent đọc ảnh menu thành bảng tên món và giá. |
| Ảnh | Tạo agent đọc ảnh phiếu bảo hành, trích tên sản phẩm, số sê-ri và ngày hết hạn. |
| Văn bản | Làm agent đọc ghi chú cuộc họp mình dán vào, tóm tắt thành bảng ai làm gì, hạn khi nào. |
| CSV | Tạo agent đọc CSV tồn kho mỗi lần chạy, lập bảng SKU, kho, số lượng. |
| PDF hoặc DOCX | Tạo agent để mỗi lần chạy tôi chọn một phiếu giao hàng mẫu dạng PDF có lớp chữ hoặc DOCX, kiểm tra văn bản rồi lập bảng mã phiếu, ngày giao và số lượng. |
| Văn bản và phê duyệt | Tạo agent trích mã hợp đồng và tình trạng từ email mình dán vào, lập bảng và chờ mình duyệt. |
| Thảo luận | Nếu hóa đơn bị mờ thì mình nên kiểm tra những gì trước khi lập báo cáo? |

## Kiến trúc và giới hạn

| Bước | Xử lý |
| --- | --- |
| New Agent | Query dùng ngữ cảnh của tài khoản, đề xuất định nghĩa bảng và danh sách kỹ năng. Người dùng xác nhận trước khi dựng. |
| Nguồn | `imageInput` mặc định dùng Tesseract.js trên trình duyệt với gói tiếng Anh, tiếng Việt và tiếng Trung phồn thể. `textInput` đọc nội dung dán hoặc tệp UTF-8 trên máy. `documentInput` mặc định gửi tệp cho bộ đọc của ATOMS. |
| Kiểm tra | Người dùng đối chiếu và sửa chữ, xác nhận dữ liệu giả lập rồi mới yêu cầu lập bảng. Người dùng chọn và xác nhận riêng từng lần gửi tệp cho nhà cung cấp bên ngoài. |
| `tableReport` | `POST /api/v1/studio/report` kiểm tra đăng nhập, quyền trong tài khoản, phiên bản đã dựng và các cột. API gửi văn bản qua bộ lọc cùng mục tiêu và tên cột đến mô hình tài liệu model API. Không cấp công cụ thực thi cho mô hình. |
| Kiểm chứng | API kiểm tra hình dạng bảng, số ô, trích dẫn và sự xuất hiện của từng giá trị trong nguồn sau khi chuẩn hóa khoảng trắng. Từ chối kết quả không qua kiểm tra. Dấu — biểu thị dữ liệu thiếu. |
| Duyệt và lưu | Bước HITL tùy chọn giữ kết quả để người dùng duyệt trước khi hoàn tất. Bản ghi đã hoàn tất có bảng, tóm tắt, trích dẫn và mã mô hình. Nội dung HTML được escape và hiển thị trong iframe sandbox. |

Chỉ dùng dữ liệu tổng hợp. Phần chữ đã xác nhận được xử lý qua model API. Bộ lọc nhận diện một số địa chỉ email, chuỗi số và bí mật theo mẫu. Không có bảo đảm loại bỏ toàn bộ thông tin nhạy cảm. Bảng, đoạn trích và bản chờ duyệt có thể chứa nội dung nguồn. Người đăng nhập cùng tài khoản có thể đọc lại chúng.

- OCR trên máy nhận một ảnh tối đa 5 MB, 16 megapixel. Nguồn văn bản trên Canvas nhận TXT/CSV tối đa 24 KB. Bộ đọc tài liệu của ATOMS và các công cụ bên ngoài nhận tệp tối đa 3 MB.
- Tối đa 6.000 ký tự sau chỉnh sửa, 14 cột và 20 dòng đầu ra. Không hỗ trợ quét hộp thư, chạy macro hoặc tính lại công thức trong bảng tính. Công cụ thử nghiệm có thể từ chối tệp Office chứa đối tượng nhúng hoặc liên kết ngoài.
- Kỹ năng nhập liệu chạy thủ công. Mỗi lượt cần văn bản mới và xác nhận. Không tự chạy theo giờ, gửi email, ghi sổ hay ra quyết định tín dụng.
- Kiểm tra trích đoạn phát hiện được nhiều giá trị bịa đặt. Nó không chứng minh mô hình đã ghép đúng người, đúng dòng hoặc tóm tắt đúng nghĩa. Hãy đối chiếu với nguồn trước khi sử dụng.
- Việc duyệt báo cáo diễn ra sau khi trích xuất. Xác nhận trước khi gửi văn bản là thao tác độc lập.
