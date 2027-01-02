# Quyền riêng tư trên Canvas

**Trạng thái** · Đặc tả để review. Phần giao diện và API bên dưới chưa phát hành. Xem [nghiệm thu](acceptance.md) để biết phạm vi đang chạy.

## Tình huống và mục tiêu

Người vận hành muốn biết vì sao agent đối chiếu được hai bảng mà model không thấy HKID, tool nào được dùng khóa gốc và dữ liệu nào sẽ rời hệ thống. Người duyệt cần ra quyết định ngay tại node đang xem. Một lần chạy lại với file khác phải có bằng chứng riêng.

- Người xem nhận ra vị trí dữ liệu đi vào, đổi dạng, bị chặn hoặc cần quyết định.
- Người tạo kiểm tra được cột, mục đích, phạm vi và quyền còn thiếu trước khi chạy.
- Người duyệt nhìn thấy đúng bản sửa đổi, tool và đích trước thao tác có tác dụng bên ngoài.
- Mặc định dùng dữ liệu tổng hợp trên bản công khai. Không gửi thư hoặc kết nối tài khoản thật trong demo.

## Bố cục và luồng tương tác

Dùng theme hiện tại và bộ icon có sẵn. Bên cạnh Run có nút **Quyền riêng tư** / **Privacy** với số việc cần xử lý. Khi tắt lớp này, chỉ các node bị chặn hoặc cần trả lời mới hiện khiên có nhãn. Không thêm một hàng thao tác cố định.

```text
  Đối chiếu nhà cung cấp        [Quyền riêng tư · 1]  [Chạy]
  ┌─────────────────────────────────┬─────────────────────────────────┐
  │                                 │ Tra cứu                Đóng ×  │
  │  Tệp A      Tệp B               │ Lần chạy 8  ·  Bản 3           │
  │   [Ẩn]       [Ẩn]               │                                 │
  │      ╲       ╱                  │ [Dữ liệu] [Quyền] [Lịch sử]    │
  │       Tra cứu                   │                                 │
  │       [Đã bảo vệ]               │ Cột      Nguồn       Model      │
  │          │                      │ HKID     Đã che      HKID_01    │
  │        Báo cáo                  │ Số tiền  42 000      42 000     │
  │       [Cần hỏi]                 │                                 │
  │                                 │ Tool tra cứu dùng khóa nội bộ. │
  │                                 │ Kết quả trả về là vị trí dòng. │
  │                                 │ [Xem đường đi]  [Xem trace]    │
  └─────────────────────────────────┴─────────────────────────────────┘
```

1. Bấm khiên hoặc nhấn Enter để mở panel bên phải rộng khoảng 400 px. Giữ zoom, vùng nhìn, lựa chọn và trạng thái chạy. Nút Esc trả focus về đúng khiên.
2. **Dữ liệu** so sánh *Nguồn* / *What AI sees* trên tối đa 5 dòng mẫu, liên kết hai mã bằng cùng ký hiệu trong lượt chạy. Giá trị nguồn riêng tư luôn che trên giao diện công khai. Chế độ dữ liệu mẫu cho phép xem bản gốc giả lập đã gắn cờ demo từ server. Không có nút giải mã tùy ý.
3. **Quyền** cho biết công cụ, cột, mục đích, quyền đọc hay ghi, đích, thời điểm hết hạn và bước cấp quyền. Model, mã tự sinh, trình duyệt và người xem trace có quyền riêng. Mã thay thế không cấp quyền đọc.
4. **Xem đường đi** làm nổi các cạnh mang trường được chọn. Gắn nhãn ngắn như *Đã thay mã*, *Tổng hợp*, *Chỉ xử lý nội bộ* và *Bị chặn*. Nhấp cạnh để chuyển node. Dùng nét và icon bên cạnh màu.
5. **Lịch sử** dùng đúng lần chạy từ Run History. Mở View Trace qua TraceLink hiện có nếu server cung cấp liên kết. Tắt khi thiếu quyền hoặc không có trace. Hiển thị metadata và số lượng, không ghi lại nội dung nguyên bản.
6. Khi chưa chạy, hiển thị *Dự kiến theo cấu hình*. Sau khi chạy mới hiển thị *Đã quan sát* kèm thời điểm. Nếu người dùng sửa graph, giữ bằng chứng bản cũ ở chế độ chỉ đọc.

| Trạng thái | Nhãn EN | Người dùng có thể làm gì |
|---|---|---|
| Chưa kiểm tra | Not scanned | Chạy kiểm tra hoặc xem lý do thiếu bằng chứng |
| Đã bảo vệ | Protected | Xem quy tắc, số ô đã che và dữ liệu model nhận |
| Cần hỏi | Needs input | Trả lời Pip ngay trong panel |
| Chỉ xử lý nội bộ | Local only | Xem tool được phép dùng giá trị gốc và phạm vi |
| Bị chặn | Blocked | Xem lý do và chọn nguồn hợp lệ hoặc thu hẹp quyền |
| Hết hạn | Expired | Chạy lại trên phiên bản hiện tại |

### Một quyết định ảnh hưởng cả cột

Với một cột số dài chưa rõ nghĩa, nếu workflow chỉ đếm dòng thì dùng ngay mã thay thế. Khi có phép tính cần biết kiểu dữ liệu, dừng riêng nhánh phụ thuộc và hỏi một lần. Ví dụ *Cột Value dùng để làm gì?* với các lựa chọn **Số tiền**, **Số điện thoại**, **Mã định danh**. Không hiện số gốc trong câu hỏi. Dùng cùng quyết định cho các dòng của đúng cột đó trong cùng nguồn. Nếu dữ liệu trộn kiểu, gắn cờ các dòng ngoại lệ, không tự chuyển thành 0.

Pip và Canvas đọc cùng một quyết định của backend. Sau khi xác nhận, cập nhật số việc cần xử lý, giữ nguyên phần đã hoàn thành. Nếu người dùng chuyển file, đổi cột, quyền, phiên bản hay mục đích sử dụng, bắt buộc kiểm tra lại. Một lần chọn kiểu dữ liệu không đồng nghĩa duyệt gửi mail.

## Hợp đồng dự kiến

Đọc trạng thái theo `workflowId`, `version`, `runId`, `nodeId` và `revision`. Dùng chung luồng sự kiện Run hiện có, tải chi tiết khi mở panel, không mở kết nối thứ hai. Mỗi thay đổi quyền hoặc câu trả lời có mã chống gửi lặp. Mọi kiểm tra quyền thực hiện trên server. Chỉ cho phép quyết định tại bước Review phù hợp.

```json
{
  "nodeId": "lookup",
  "revision": 7,
  "mode": "observed",
  "status": "local_only",
  "fields": [
    {"columnId": "col-2", "kind": "identity", "action": "alias", "count": 12,
     "sample": "[HKID_01]", "detectors": ["schema", "pattern"]}
  ],
  "uses": [
    {"tool": "sheet.lookup", "purpose": "match", "columnId": "col-2",
     "destination": "local", "output": "row_index", "permission": "consumed"}
  ],
  "pending": [],
  "traceAvailable": true
}
```

- Không đưa giá trị gốc, khóa bí mật, bảng ánh xạ, payload file, tọa độ DOM riêng tư hoặc thông tin xác thực vào phản hồi. Ví dụ trên dùng mã minh họa.
- Chỉ công bố các mốc đã xác nhận. Khi thiếu bằng chứng hoặc lỗi detector, giữ trạng thái chưa kiểm tra hoặc bị chặn. Không suy ra an toàn từ số ô che bằng 0.
- Backend kiểm tra người dùng, workspace, phiên bản, nguồn và lần chạy. Sai quyền trả 403, revision cũ trả 409 rồi tải lại. Nếu thao tác đang chờ duyệt đã đổi, hủy quyết định cũ.
- Panel trên mobile chuyển thành sheet toàn màn hình, không buộc cuộn ngang. Nút tối thiểu 44 px, dùng được bằng bàn phím và trình đọc màn hình. Tôn trọng reduced motion, kiểm tra dark/light và VI/EN.

## Nghiệm thu giao diện dự kiến

| Ca | Kết quả bắt buộc |
|---|---|
| Hai bảng có cùng định danh viết khác nhau | Cùng mã trong một lượt, giải thích phép ghép, không lộ định danh trên mạng tới model |
| Hai người khác nhau và hai lượt chạy | Hai người có mã khác nhau, lần chạy mới không kế thừa mã cũ |
| Số tiền và điện thoại cùng độ dài | Tính đúng tổng, che số điện thoại, đếm dòng không hỏi thừa |
| Đổi file trong lúc Pip đang hỏi | Câu trả lời cũ không cấp quyền hoặc áp dụng sang file mới |
| Cấp quyền cho lookup rồi đổi tool hoặc phiên | Chặn thao tác và không tiết lộ giá trị |
| Mất OCR hoặc NER đã cấu hình | Không chuyển ảnh thô, giải thích cách thử lại |
| Đi từ lịch sử sang Canvas và trace | Cùng node và run, không có nội dung thô trong log, không nhân đôi kết nối |
| Đóng panel, đổi ngôn ngữ và dùng màn hình 390 px | Giữ vị trí, không mất lựa chọn, không che nút duyệt |

## Thứ tự triển khai sau review

1. Thêm bản ghi quyết định và sự kiện theo node. Kiểm tra quyền ở API và viết test chống đọc chéo.
2. Làm lớp khiên, panel so sánh và đường đi trên Canvas. Đối chiếu với trace của cùng lượt.
3. Đồng bộ bước hỏi lại với Pip, xử lý revision cũ và nghiệm thu bàn phím, mobile, VI/EN trên host QA.
