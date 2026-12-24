# ATOMS · Từ ảnh và văn bản đến báo cáo

## Thử trên Studio

Đăng nhập [ATOMS](https://atoms-vnpt.duckdns.org/login?lang=vi), mở [Canvas với Query](https://atoms-vnpt.duckdns.org/?view=canvas&lang=vi). Trong Query, chọn **Lập bảng từ hóa đơn** hoặc nhập yêu cầu dưới đây.

> Tạo agent nhận ảnh hóa đơn hoặc văn bản, tóm tắt và lập bảng mã hóa đơn, nhà cung cấp, ngày, tổng tiền và đơn vị tiền tệ. Dừng để tôi kiểm tra báo cáo trước khi hoàn tất.

1. Đọc lại các cột và kỹ năng trong đề xuất. Chọn **Xác nhận tạo agent** khi đúng ý.
2. Chọn **Chạy** trên Canvas. Mỗi lượt nhận một nguồn. Chọn ảnh PNG/JPEG hoặc chuyển sang **Văn bản / CSV** nếu agent hỗ trợ cả hai.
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
| Văn bản và phê duyệt | Tạo agent trích mã hợp đồng và tình trạng từ email mình dán vào, lập bảng và chờ mình duyệt. |
| Thảo luận | Nếu hóa đơn bị mờ thì mình nên kiểm tra những gì trước khi lập báo cáo? |

## Kiến trúc và giới hạn

| Bước | Xử lý |
| --- | --- |
| New Agent | Query dùng ngữ cảnh của tài khoản, đề xuất định nghĩa bảng và danh sách kỹ năng. Người dùng xác nhận trước khi dựng. |
| Nguồn | `imageInput` đọc ảnh trên trình duyệt qua Tesseract.js với gói tiếng Anh và tiếng Việt do ATOMS phục vụ. `textInput` nhận nội dung dán hoặc tệp UTF-8. Hai nhánh là lựa chọn thay thế trong một lượt. |
| Kiểm tra | Người dùng sửa chữ, xác nhận dữ liệu giả lập. Chỉ đến đây trình duyệt mới yêu cầu trích xuất. Không tải tệp gốc lên máy chủ. |
| `tableReport` | `POST /api/v1/studio/report` kiểm tra đăng nhập, quyền trong tài khoản, phiên bản đã dựng và các cột. API gửi văn bản qua bộ lọc cùng mục tiêu và tên cột đến mô hình tài liệu OpenAI. Không cấp công cụ thực thi cho mô hình. |
| Kiểm chứng | API kiểm tra hình dạng bảng, số ô, trích dẫn và sự xuất hiện của từng giá trị trong nguồn sau khi chuẩn hóa khoảng trắng. Từ chối kết quả không qua kiểm tra. Dấu — biểu thị dữ liệu thiếu. |
| Duyệt và lưu | Bước HITL tùy chọn giữ kết quả để người dùng duyệt trước khi hoàn tất. Bản ghi đã hoàn tất có bảng, tóm tắt, trích dẫn và mã mô hình. Nội dung HTML được escape và hiển thị trong iframe sandbox. |

Chỉ dùng dữ liệu tổng hợp. Phần chữ đã xác nhận được xử lý qua OpenAI. Bộ lọc nhận diện một số địa chỉ email, chuỗi số và bí mật theo mẫu. Không có bảo đảm loại bỏ toàn bộ thông tin nhạy cảm. Bảng, đoạn trích và bản chờ duyệt có thể chứa nội dung nguồn. Người đăng nhập cùng tài khoản có thể đọc lại chúng.

- Một ảnh tối đa 5 MB, 16 megapixel hoặc một tệp TXT/CSV tối đa 24 KB. Tối đa 6.000 ký tự sau chỉnh sửa, 14 cột và 20 dòng đầu ra. Nên chia nhỏ tài liệu dài. Chưa hỗ trợ PDF, Excel, ảnh nhiều trang hoặc quét hộp thư.
- Kỹ năng nhập liệu chạy thủ công. Mỗi lượt cần văn bản mới và xác nhận. Không tự chạy theo giờ, gửi email, ghi sổ hay ra quyết định tín dụng.
- Kiểm tra trích đoạn phát hiện được nhiều giá trị bịa đặt. Nó không chứng minh mô hình đã ghép đúng người, đúng dòng hoặc tóm tắt đúng nghĩa. Hãy đối chiếu với nguồn trước khi sử dụng.
- Việc duyệt báo cáo diễn ra sau khi trích xuất. Xác nhận trước khi gửi văn bản là thao tác độc lập.
