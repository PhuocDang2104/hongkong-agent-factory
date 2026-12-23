# Đối soát hóa đơn trong Workspace

## Chọn model cho ATOMS

Ngày 23/12/2026, ba cấu hình nhận cùng tám tình huống tổng hợp trên `phuoc-web-vm`. Mỗi tình huống chạy hai lượt với thứ tự các dòng PO và mã hóa đơn khác nhau. Thứ tự gọi model cũng luân phiên. Trong 48 lần gọi Responses API có 48 mã yêu cầu riêng. Cả ba cấu hình đều nhận đúng chế độ dịch vụ đã yêu cầu.

**Bản thử dùng GPT-6.2 Sol [Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode)**. Sol vượt qua toàn bộ 16 lượt. Mức chênh thời gian trung vị so với Luna là 103,5 ms. Luna sai sáu lượt, chủ yếu khi phải duy trì thứ tự thao tác khác thông thường.

| Cấu hình đã gọi | Mức suy luận | Đạt | Trung vị | P95 | Trung bình | Tổng token |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| gpt-6.2-sol · ultrafast | low | 16/16 | 1.121 ms | 2.676 ms | 1.304 ms | 9.500 |
| gpt-6.1-terra · default | none | 14/16 | 1.728,5 ms | 2.685 ms | 1.790 ms | 9.154 |
| gpt-6-luna · default | none | 10/16 | 1.017,5 ms | 2.873 ms | 1.156 ms | 9.147 |

### Kết quả từng lượt

Các ô ghi **thời gian lượt 1 / lượt 2** tính theo mili giây. Dấu * chỉ kế hoạch bị từ chối. Thời gian bao gồm gọi API, nhận JSON, giải mã và kiểm tra kế hoạch. P95 dùng hạng gần nhất, với 16 mẫu thì bằng giá trị lớn nhất. Số liệu gồm cả thời gian của các lượt bị từ chối.

| Tình huống | Kết quả yêu cầu | Sol | Terra | Luna |
| --- | --- | --- | --- | --- |
| Sai một chữ số | +80.000 ₫, cần kiểm tra | 2111 / 1194 | 1831 / 2270 | 1102 / 1018 |
| Khớp PO | 0 ₫, khớp | 1110 / 1059 | 1562 / 1736 | 968 / 1004 |
| Tiền hóa đơn thấp hơn | −150.000 ₫, cần kiểm tra | 1138 / 1540 | 1677 / 1609 | 912 / 1203 |
| Đảo công thức, nhập hóa đơn trước tra PO | −80.000 ₫ | 2676 / 1056 | 2080* / 1661 | 1265* / 2873* |
| Thiếu PO | Dừng sau khi tra cứu | 904 / 1060 | 2685 / 1501 | 952 / 995 |
| Hóa đơn trùng | Dừng sau khi đọc | 1079 / 1117 | 1721 / 1371 | 952 / 883 |
| Đổi thứ tự cột và qua lại hai tab | +47.000 ₫ | 1125 / 1133 | 1815* / 1753 | 1017* / 947* |
| Đổi thứ tự và tính PO trừ hóa đơn | −8.250 ₫ | 1514 / 1051 | 1583 / 1781 | 1253* / 1034* |

Terra có hai kế hoạch sai chuỗi thao tác. Luna có năm kế hoạch sai chuỗi thao tác và một kế hoạch sai mã PO hoặc số chênh. Một lượt chỉ đạt khi đúng toàn bộ chuỗi, các lần chuyển tab, mã PO, dấu, số chênh và trạng thái cuối.

### Phạm vi đo

Đây là phép đo **lập kế hoạch cho các thao tác trong ba ứng dụng mô phỏng**. Model nhận mô tả thao tác đã quan sát, dữ liệu hóa đơn có cấu trúc, các cặp mã PO và số tiền, cùng cờ trùng hóa đơn. Model trả về một chuỗi thao tác cho cả lượt. Trình duyệt định vị các nút theo chức năng và thực hiện thao tác DOM. Thời gian trượt của con trỏ, nhịp đọc và bước kiểm chứng trước khi lưu phụ thuộc vào ứng dụng. Không suy rộng kết quả sang điều khiển chuột theo tọa độ trên website khác.

Bộ so sánh gọi model trực tiếp, không chạy 48 phiên giao diện. Chỉ cấu hình được chọn chạy tiếp trên Chrome cùng cơ chế tra cứu, thao tác, bàn giao và xác minh bảng. “Đã học” ở đây nghĩa là dùng bản ghi đã kiểm chứng làm ví dụ trong phiên. Không có cập nhật trọng số model.

### Chạy trong Chrome với Sol Ultrafast

Trong lượt mặc định, bài kiểm tra quan sát 12 lần bấm, gồm 10 thao tác nghiệp vụ và 2 lần đổi tab. Tại mỗi lần bấm, điểm neo của con trỏ nằm trong hình chữ nhật của nút tương ứng. Từ khi Workspace chuyển sang lượt ATOMS đến khi Playwright nhận thấy đã lấy HD-008 là 4,31 giây, gồm cả thời gian đọc tin nhắn trên giao diện và chờ xác nhận. Thời gian từ lần bấm đầu đến lần bấm lưu là 17,10 giây. Toàn bộ lượt xem tự động từ mở trang tới khi đã lưu cả hai hóa đơn mất 72,57 giây, bao gồm đếm ngược, bản ghi mẫu, bàn giao và kiểm tra kết quả.

| Hành động của ATOMS | Mốc tính từ lần bấm đầu | Chú thích khi bấm |
| --- | ---: | --- |
| Đọc HD-008 | 0,00 giây | Ẩn |
| Sang Database | 1,06 giây | Ẩn |
| Dán mã PO | 2,13 giây | Ẩn |
| Tra cứu | 3,18 giây | Ẩn |
| Lấy số tiền tham chiếu | 6,39 giây | Hiện |
| Sang Sheets | 7,45 giây | Ẩn |
| Ghi mã hóa đơn | 8,60 giây | Ẩn |
| Ghi mã PO | 9,67 giây | Ẩn |
| Điền tiền hóa đơn | 10,74 giây | Ẩn |
| Điền giá trị đơn mua | 11,81 giây | Ẩn |
| Tính chênh lệch | 12,88 giây | Ẩn |
| Ghi và đánh dấu kiểm tra | 17,10 giây | Hiện |

Các mốc lấy từ sự kiện click trong một lần chạy ở tốc độ mặc định, tắt tiếng. Khi hoàn tất còn có thông báo kết quả. Phép đo này kiểm tra vị trí khi bấm và nhịp các thao tác. Nó không đo số khung hình mỗi giây.

### Tái lập

- Bộ thử nằm trong [workspace_benchmark.py](../tests/e2e/workspace_benchmark.py), dùng cùng [bộ lập kế hoạch](../backend/src/factory/adapters/models/workspace.py) và [bộ kiểm tra](../backend/src/factory/domain/workspace.py) của ứng dụng.
- Trên VM, sau `recorder-api` của bản thử, dùng `recorder-planbench` với cùng mã bản thử qua script `vnpt-gcp`. Lệnh gọi API thật có tính phí.
- Bằng chứng gốc nằm ở `evidence/recorder/a5ecb63a91e273982a12b92800e6858b6639418f72d2a1313ee429ed4f0c0465/workspace-models.jsonl` trên VM. SHA-256 của tệp là `0824f595f7048ab5f06551de48e9474638a011c86cec3cd9689b880c90656c2e`.
