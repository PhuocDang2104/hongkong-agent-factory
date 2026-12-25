# ATOMS | Supplier Status Tracker

**Từ một tin nhắn Teams đến bảng hợp đồng cần xử lý mỗi sáng**

> “Lotus Storage có hai hợp đồng đang chờ. Hợp đồng nào có thể trình ký hôm nay, hợp đồng nào còn vướng và tôi cần nhắc ai?”

Minh An là chuyên viên Mua sắm tại một ngân hàng đa quốc gia. Trong tình huống này, một hợp đồng có thể đi qua nhiều vòng rà soát trong 2–3 tháng. Mỗi sáng, An phải mở lại từng hồ sơ để trả lời ba câu hỏi trên. Có hồ sơ đã chờ 39 ngày dù bản hợp đồng đã hoàn tất.

**Supplier Status Tracker** là một agent duy nhất. Agent đối chiếu bốn nguồn, lập bảng có liên kết về từng hồ sơ và soạn thư nhắc việc sau khi An duyệt bảng. An quyết định có gửi từng thư hay không. Người có thẩm quyền vẫn quyết định chấm thầu và ký hợp đồng.

> **Phạm vi demo.** Kịch bản dùng dữ liệu tổng hợp. **Teams inbox** thay cho nguồn thư đến trong câu chuyện và sơ đồ bên dưới. **Gmail drafts** vẫn là nơi duyệt thư đi. Bản Studio đối chiếu tại [756c309](https://github.com/PhuocDang2104/vnpt-agent-factory/tree/756c30916807906e07e926abee986c48cbb51f25) còn dùng **Mail inbox** và hội thoại mẫu. Phần Pip xử lý hợp đồng qua Teams là kịch bản đề xuất cho nhóm demo. Chưa có kết nối Microsoft Teams thật.

## 1. Một nhà cung cấp, hai kết luận khác nhau

**08:00 · Teams inbox · Kênh Procurement × Risk**<br/>
Tin nhắn minh họa của Mai Linh, bộ phận Risk

> An ơi, bên mình vẫn đang chờ bổ sung bằng chứng bảo mật cho hợp đồng bảo trì AR-26001. Hợp đồng mở rộng AR-26009 đã qua thẩm định rồi. Em kiểm tra giúp chị xem hợp đồng nào trình ký được nhé.

Hai hợp đồng cùng thuộc **Lotus Storage** và cùng mã nhà cung cấp **VN-341**. Nếu An tra theo tên rồi áp kết quả “đã qua thẩm định” cho cả hai dòng, hồ sơ bảo trì sẽ bị đánh dấu sai. Ngay trong hồ sơ bảo trì, phiên bản đánh giá cũ và mới cũng khác nhau.

| Nguồn đối chiếu | AR-26001 · Bảo trì lưu trữ | AR-26009 · Mở rộng lưu trữ |
|---|---|---|
| SAP Ariba | Final · chờ 39 ngày | Final · chờ 3 ngày |
| Risk platform | v1 Cleared → **v2 In review** | **v2 Cleared** |
| Supplier list | VN-341 · Active | VN-341 · Active |
| Teams inbox | Còn thiếu bằng chứng bảo mật | Đề nghị xác nhận lịch kiểm tra cuối |
| **Kết luận** | **Awaiting review** · Mai Linh, Risk | **Ready to sign** · Minh An, Procurement |
| **Hành động** | Soạn nháp hỏi tiến độ thẩm định | Trình người có thẩm quyền xem xét ký |

Quy tắc quan trọng nhất là **mỗi dòng ứng với một hợp đồng**. Dùng mã hợp đồng để ghép đánh giá và trao đổi, dùng mã nhà cung cấp để kiểm tra trạng thái hoạt động. Tin nhắn giải thích tình hình. Kết quả thẩm định phải lấy từ phiên bản mới nhất trên Risk platform.

## 2. Trước khi có agent · Một buổi sáng của Minh An

| Bước | An thao tác thủ công | Điểm dễ sai hoặc mất thời gian |
|---|---|---|
| 1 · Teams inbox | Đọc chuỗi tin, tìm mã hợp đồng và việc còn thiếu. | Một tin nhắn có thể nhắc tới nhiều hợp đồng. Hồ sơ không có tin mới dễ bị quên. |
| 2 · SAP Ariba | Mở từng mã, kiểm tra Draft hay Final, lấy mã nhà cung cấp, số ngày chờ và đường dẫn. | Cùng nhà cung cấp có thể có nhiều hợp đồng ở các giai đoạn khác nhau. |
| 3 · Risk platform | Tra đánh giá theo hợp đồng, so phiên bản, kiểm tra kết quả còn hiệu lực. | Bản cũ có thể ghi Cleared trong khi bản mới đang xét lại. |
| 4 · Supplier list | Tìm đúng mã nhà cung cấp trong bảng đăng ký, kiểm tra Active hay Inactive. | Hợp đồng Final và Risk Cleared vẫn có thể bị giữ vì nhà cung cấp ngừng hoạt động. |
| 5 · Sheets | Ghi một dòng, dán link nguồn, xác định trạng thái, người giữ bước tiếp theo và sắp xếp theo ngày chờ. | Phải lặp lại cho cả danh sách, kể cả hồ sơ không thay đổi. |
| 6 · Gmail | Chọn đúng người, soạn lời nhắc, kiểm tra nội dung và quyết định gửi. | Dễ nhắc nhầm nhóm hoặc nhắc lại hồ sơ đã đủ điều kiện. |

```mermaid
flowchart LR
    T[/Tin nhắn Teams/] --> A[Tra hợp đồng Ariba]
    A --> R[Kiểm tra bản Risk mới nhất]
    R --> S[Tra mã nhà cung cấp]
    S --> W[Ghi một dòng vào Sheets]
    W --> N{Còn hợp đồng?}
    N -->|Có| A
    N -->|Hết| F[Lọc hồ sơ cần nhắc]
    F --> G[Soạn và kiểm tra từng thư]
    G --> D{Gửi?}
    D -->|Có| Y([Gửi thủ công])
    D -->|Không| X([Giữ lại])
    classDef decision fill:#FFF4D7,stroke:#CE8500,color:#694000
    classDef work fill:#ECF2FF,stroke:#4267DD,color:#142960
    class N,D decision
    class A,R,S,W,F,G work
```

**Vì sao cần cải tiến?** Ngày mai An lại phải mở các nguồn này để biết điều gì đã thay đổi. Một bảng tính chỉ phản ánh lần cập nhật gần nhất. Phần đáng tự động hóa là tìm, ghép, kiểm tra và chuẩn bị thông tin lặp lại. Việc thẩm định rủi ro và quyết định ký vẫn thuộc các bộ phận có thẩm quyền.

## 3. Từ thao tác mẫu đến đề xuất của Pip

Demo của Phát có hai phần. Con trỏ đen phát lại cách người dùng đọc hóa đơn **HD-001** trong Messages, tra đơn mua trong Database và ghi chênh lệch vào Sheets. Sau khi người xem bấm **Bắt đầu**, con trỏ xanh của Pip áp dụng cách làm đó cho **HD-008**. Giữ nhịp này khi chuyển sang Supplier Status Tracker.

| Màn hình | Demo đối soát hóa đơn hiện có | Kịch bản Supplier Status Tracker đề xuất |
|---|---|---|
| Messages | Tìm số hóa đơn, mã PO và số tiền | **Teams inbox** · Tìm mã hợp đồng và trao đổi liên quan |
| Database | Tra giá trị đơn mua theo PO | Tra hợp đồng Ariba và phiên bản đánh giá Risk theo mã hợp đồng |
| Sheets | Tính chênh lệch hóa đơn với PO | Đọc **Supplier list** và ghi kết quả sang **Status sheet** riêng |
| Lượt làm mẫu | Người dùng xử lý HD-001 | An kiểm tra AR-26001 và phát hiện Risk v2 đang xét lại |
| Lượt Pip thực hiện | ATOMS đối soát HD-008 | Pip kiểm tra AR-26009, cùng nhà cung cấp nhưng có kết luận khác |

**Lời đề xuất của Pip sau lượt làm mẫu**

> Mình thấy bạn vừa tra cùng một hợp đồng ở ba nơi rồi chép kết quả vào bảng. Mình có thể làm thử với AR-26009 và chỉ cho bạn nguồn của từng kết luận. Bạn muốn xem trước không?

An chọn **Bắt đầu**. Pip tra lại từng nguồn cho AR-26009. Khi hai dòng cùng xuất hiện, An thấy ngay vì sao chỉ hợp đồng mở rộng được trình ký. Nếu chưa xác định được mã, Pip cần hỏi lại trước khi ghép tin nhắn.

**Yêu cầu An xác nhận để chuyển sang Query**

> Mỗi sáng lúc 8 giờ, kiểm tra toàn bộ hợp đồng tôi được xem, kể cả hồ sơ không có tin Teams mới. Đối chiếu Ariba, Risk và danh sách nhà cung cấp. Tóm tắt trao đổi Teams, xếp hồ sơ chờ lâu nhất lên trước và gắn link nguồn. Sau khi tôi duyệt bảng, soạn thư nhắc cho những hợp đồng chưa sẵn sàng ký đã chờ từ 7 ngày. Để tôi duyệt và gửi từng thư.

Trong bản trình diễn, chuyển từ yêu cầu đã xác nhận sang **Canvas của Supplier Status Tracker đã dựng sẵn**. Pip giúp An mô tả thao tác. Factory dùng yêu cầu và các quy tắc An xác nhận để cấu hình agent. Một lần quan sát không đủ để suy ra ngưỡng 7 ngày, quyền ký hay lịch chạy.

## 4. Sau khi có agent · Một lần chạy trên Canvas

Sơ đồ giữ 11 node và hai điểm duyệt gắn trên node như Canvas. **Teams inbox → VNPT Summary** là nhánh trao đổi đầu vào. **Gmail drafts → Send** là nhánh nhắc việc đầu ra.

```mermaid
flowchart LR
    A[Ariba contracts<br/>SAP Ariba] --> E[VNPT Extract<br/>Contract fields]
    R[(Risk platform<br/>Assessments)]
    S[/Supplier list<br/>RAG · Sheet/]
    T[/Teams inbox<br/>Teams threads/] --> V[VNPT Summary<br/>Conversation summary]
    E --> M[Match records<br/>Join by ID]
    R --> M
    S --> M
    V --> M
    M --> F[Filter<br/>Up to 50 rows]
    F --> W[Status sheet<br/>HITL · Review sheet]
    W -->|Đã duyệt bảng| G[Gmail drafts<br/>HITL · Review each draft]
    G -->|Duyệt thư rồi bấm Send| O([Send<br/>Internal only])
    classDef source fill:#EDF6FF,stroke:#4983C6,color:#133259
    classDef tool fill:#F0ECFF,stroke:#7454D9,color:#372478
    classDef task fill:#E8EFFF,stroke:#2454F6,color:#152F74
    classDef human fill:#FFF6D9,stroke:#EBA700,stroke-width:2px,color:#704500
    classDef output fill:#E2F7F0,stroke:#00856A,color:#07584B
    class A,R,S,T source
    class E,V tool
    class M,F task
    class W,G human
    class O output
```

1. **Đọc bốn nguồn.** Danh sách hợp đồng Ariba xác định phạm vi kiểm tra. VNPT Extract bóc tách trường hợp đồng. VNPT Summary tóm tắt hội thoại theo mã. Risk và Supplier list cung cấp trạng thái có cấu trúc. Tên skill trên sơ đồ mô tả chức năng, nhà cung cấp thực thi phụ thuộc cấu hình.
2. **Ghép và lọc.** Match records ghép theo mã, chọn phiên bản Risk cao nhất và áp dụng quy tắc ở mục 5. Filter mặc định xếp thời gian chờ giảm dần, tối đa 50 dòng. Ngưỡng 7 ngày chỉ áp dụng cho việc soạn nháp.
3. **Kiểm tra kết quả.** Lần đầu, chọn **Preview → Approve & run** để chạy đúng bản đã xem. Mở **Status sheet** để kiểm tra nguồn. Xác nhận bảng tại **Confirm & draft** trước khi tạo thư. Bộ lọc hiển thị trong cửa sổ không thu hẹp phạm vi duyệt toàn bảng.
4. **Duyệt từng thư.** Mở **Gmail drafts**. An có thể sửa nội dung, từ chối hoặc chọn **Approve draft**. Chỉ khi An bấm **Send** riêng cho thư đã duyệt, hệ thống mới ghi vào hộp thư đi nội bộ. Demo không gửi thư ra ngoài.
5. **Theo dõi lượt tiếp theo.** Activity lưu tóm tắt theo thời điểm. Khi bật lịch 08:00 ICT, lượt mới chỉ chạy khi lượt trước đã hoàn tất. Bảng hoặc thư còn chờ quyết định được giữ lại.

## 5. Quy tắc xác định hồ sơ cần xử lý

Áp dụng từ trên xuống. Dừng ở điều kiện đầu tiên khớp.

| Điều kiện | Trạng thái trên bảng | Người giữ bước tiếp theo |
|---|---|---|
| Nhà cung cấp Inactive | On hold | Supplier Operations kiểm tra đăng ký |
| Thiếu đánh giá Risk | Missing data | Risk tìm hồ sơ thẩm định |
| Risk Expired hoặc Blocked | On hold | Risk gia hạn hoặc kiểm tra khắc phục |
| Risk chưa Cleared | Awaiting review | Risk cập nhật tiến độ |
| Risk Cleared nhưng hợp đồng chưa Final | Awaiting terms | Legal hoàn thiện điều khoản |
| Nhà cung cấp Active, Risk Cleared, hợp đồng Final | **Ready to sign** | Procurement trình người có thẩm quyền xem xét ký |

**Ready to sign** chỉ đánh dấu đủ điều kiện để trình ký trong kịch bản này. **Duyệt bảng** cho phép soạn nháp. **Duyệt thư** cho phép người dùng thực hiện bước gửi. Ba quyết định này độc lập.

### Kết quả đối chiếu với bộ dữ liệu mẫu

| Kết quả | Số lượng | Mã hợp đồng |
|---|---:|---|
| Ready to sign | 3 | AR-26002, AR-26009, AR-26010 |
| Cần theo dõi và đã chờ từ 7 ngày | 6 | AR-26001, AR-26003, AR-26004, AR-26005, AR-26006, AR-26007 |
| Cần theo dõi nhưng chưa đến hạn nhắc | 1 | AR-26008 · chờ 5 ngày |

**Cách tái hiện nhãn “5 pending” trong ảnh.** Với cấu hình mặc định, bảng có 10 dòng, 7 hồ sơ cần theo dõi và 6 thư nháp sau khi duyệt bảng. Mở thư AR-26001 và chọn **Approve draft** rồi dừng trước **Send**. Còn 5 thư chờ duyệt, 1 thư đã duyệt và 0 thư đã gửi.

### Thư nhắc việc mẫu để An xem lại

> **Đến** · Mai Linh, Risk<br/>
> **Tiêu đề** · AR-26001 · Cập nhật hồ sơ Lotus Storage
>
> Chào Linh,
>
> Hợp đồng bảo trì AR-26001 của Lotus Storage đã chờ 39 ngày. Bản thẩm định v2 vẫn đang ở trạng thái In review. Nhờ Linh xác nhận giúp mình hồ sơ còn thiếu bằng chứng bảo mật nào và thời điểm dự kiến hoàn tất nhé.
>
> Cảm ơn Linh,<br/>
> Minh An · Procurement

Đây là ví dụ sau khi An chỉnh nội dung. Mẫu thư mặc định hỏi tiến độ và thời gian dự kiến hoàn tất. Chi tiết về bằng chứng bảo mật cần được An đối chiếu với trao đổi nguồn trước khi thêm.

## 6. So sánh hai luồng

| Công việc | An làm thủ công | An dùng Supplier Status Tracker |
|---|---|---|
| Bắt đầu ngày làm việc | Mở lại từng hệ thống và dò việc còn tồn | Mở bảng từ lượt chạy đã lên lịch hoặc chạy theo yêu cầu |
| Tìm hồ sơ | Dò tin nhắn và bảng theo dõi hôm trước | Lấy hợp đồng làm danh sách gốc, bổ sung ngữ cảnh Teams |
| Kiểm tra dữ liệu | Tự so mã, phiên bản và trạng thái từng nguồn | Agent ghép theo mã và gắn nguồn để An kiểm tra |
| Xác định việc tiếp theo | Tự suy ra nhóm cần liên hệ từ các màn hình | Bảng nêu trạng thái và người phụ trách theo quy tắc |
| Nhắc việc | Đếm ngày chờ, chọn người nhận và viết từng thư | Agent soạn nháp đủ điều kiện sau khi An duyệt bảng |
| Ra quyết định | An quyết định gửi, người có thẩm quyền quyết định ký | Giữ nguyên quyền quyết định, có lịch sử kiểm tra và xử lý thư |

Với 10 hợp đồng mẫu, An có thể bắt đầu từ **một bảng có nguồn, ba hồ sơ để trình ký và sáu thư cần xem lại**. Giá trị cần kiểm chứng khi thử nghiệm thực tế là thời gian chuẩn bị bảng, số hồ sơ bị bỏ sót và số lần nhắc sai người. Chưa có số đo để kết luận rút ngắn bao nhiêu ngày trong chu kỳ ký.

## 7. Kịch bản trình diễn 90 giây

| Thời gian | Hình ảnh và thao tác | Lời dẫn gợi ý |
|---|---|---|
| 0–15 giây | Mở tin Teams có hai mã của Lotus Storage. | “Cùng một nhà cung cấp, vì sao chỉ một hợp đồng được trình ký?” |
| 15–35 giây | Con trỏ đen tra AR-26001, chỉ vào Risk v1 và v2, ghi dòng đầu. | “Nếu chỉ nhìn bản Cleared cũ, tôi sẽ trình nhầm hợp đồng đang được rà soát lại.” |
| 35–50 giây | An xác nhận cho Pip thử. Con trỏ xanh kiểm tra AR-26009 và ghi dòng thứ hai. | “Pip làm lại các bước với mã khác. Tôi có thể mở lại từng nguồn để kiểm chứng.” |
| 50–65 giây | Chuyển sang Canvas đã dựng. Mở Status sheet, lọc Ready to sign rồi trở về All. | “Mỗi sáng, tôi cần thấy cả những hợp đồng không có ai nhắn thêm.” |
| 65–80 giây | Xác nhận bảng. Mở Gmail drafts, duyệt AR-26001 rồi dừng trước Send. | “Tôi vừa duyệt nội dung một thư. Năm thư còn chờ và chưa thư nào được gửi.” |
| 80–90 giây | Đặt hai dòng AR-26001 và AR-26009 cạnh nhau. | “ATOMS làm phần đối chiếu lặp lại. Tôi quyết định cần nhắc ai và hồ sơ nào được trình ký.” |

**Khi trình diễn bằng bản hiện có**, giới thiệu phần Teams và con trỏ xử lý hợp đồng theo kịch bản ở mục 3. Chuyển sang Tracker để thao tác thật từ Canvas, Status sheet và Gmail drafts. Demo đối soát hóa đơn hiện tại chưa tự sinh Tracker từ các thao tác này.

## Tài liệu đối chiếu cho nhóm triển khai

- [Demo hai phần của Pip](../frontend/src/features/studio/recorder/workspace/WalkthroughIntro.tsx) và [lời dẫn từng bước](../frontend/src/features/studio/recorder/workspace/story.ts).
- [Hướng dẫn Workspace và chuyển yêu cầu sang Query](runbooks/recorder.md).
- [Node và vị trí HITL trên Canvas](../frontend/src/features/studio/supplier/flow.ts) và [cấu hình mặc định](../frontend/src/features/studio/supplier/types.ts).
- [Dữ liệu hợp đồng, phiên bản Risk và quy tắc ghép](../backend/src/factory/domain/supplier.py).
- [Điều kiện soạn nháp, phê duyệt, lịch chạy và Activity](../backend/src/factory/application/services/supplier.py).
- [Kiểm thử nghiệp vụ](../backend/tests/contract/test_supplier.py) và [kiểm thử tương tác trên Canvas](../tests/e2e/supplier.spec.ts).
