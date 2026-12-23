# ATOMS hoạt động như thế nào?

**Agentic Tool Operations & Manufacturing for Sovereignty**

*A Sovereign AI Agents Software Factory for Banking*

Một chuyên viên tài trợ thương mại thường xuyên phải đọc chứng từ, tìm mã hóa đơn và ghi lại giấy tờ còn thiếu. Với ATOMS, chuyên viên mô tả công việc một lần, chọn kỹ năng đọc và bóc tách tài liệu, kiểm tra kết quả trên hồ sơ mẫu rồi lưu quy trình để chạy lại. Một nhóm khác có thể dùng lại các kỹ năng đó cho một mục đích khác.

**Ý tưởng cốt lõi là biến yêu cầu nghiệp vụ thành một công cụ có phiên bản và một agent có thể vận hành công cụ đó.** Giá trị tích lũy nằm ở các kỹ năng, quy trình và công cụ mà đội ngũ có thể kiểm tra, cải tiến và tái sử dụng.

[Mở ATOMS](https://atoms-vnpt.duckdns.org/) · [Đặc tả sản phẩm và kiến trúc](../ATOMS.md) · [Kết quả kiểm thử](acceptance.md)

## 1. Ai tạo agent và ai thực hiện công việc?

| | Agentic Factory | Agent nghiệp vụ |
| --- | --- | --- |
| Câu hỏi | Cần dựng công cụ gì và kiểm tra ra sao? | Với đầu vào lần này, cần xử lý gì và trả kết quả nào? |
| Thành phần | 10 nhân sự mặc định trong 5 phòng ban | Agent do người dùng tạo, có bàn làm việc trong **Agents** |
| Khi hoạt động | Khi tạo hoặc sửa một phiên bản công cụ | Khi bấm **Run**, đến lịch hoặc được bàn khác gọi |
| Quyền của người dùng | Xem vai trò, đầu vào, đầu ra và nhiệm vụ của từng nhân sự | Chỉnh workflow trên Canvas, thử từng bước và áp dụng tại bàn |
| Kết quả | Phiên bản công cụ đã qua kiểm tra và workflow ban đầu | Kết quả của một lượt chạy, có thể chuyển sang bàn tiếp theo |

```mermaid
flowchart TD
    Q["Query · Mục tiêu và dữ liệu mẫu"] --> F["Agentic Factory · Dựng và kiểm tra"]
    S["Skills/Tools · Kỹ năng và bộ đã lưu"] -->|Chọn trước khi tạo| F
    F --> V["Phiên bản công cụ"]
    F --> C["Canvas · Workflow ban đầu"]
    S -->|Thêm hoặc thay bước| C
    C --> T["Run workflow · Xem đầu ra từng bước"]
    T -->|Cần sửa| C
    T -->|Apply to desk| D["Bàn agent · Cấu hình đang dùng"]
    V --> D
    V --> H["Tải công cụ HTML"]
    D --> R["Chạy thủ công hoặc theo lịch"]
    R --> L["Kết quả và lịch sử"]
    R -->|Nếu đã cấu hình| N["Agent kế tiếp"]
```

**Ví dụ phân biệt hai luồng.** Iris trong nhà máy xác định những trường cần theo dõi. Khi chuyên viên chạy agent đọc hóa đơn, chính bước **Information Extraction** trong workflow xử lý nội dung mẫu. Iris chỉ tham gia lại khi người dùng yêu cầu dựng một phiên bản công cụ mới.

## 2. Từ Query đến một agent sẵn sàng chạy

Trong [Query](https://atoms-vnpt.duckdns.org/?view=canvas), người dùng chọn bộ kỹ năng nếu cần rồi gửi mục tiêu, chẳng hạn `Build a document tracker`. ATOMS tạo phiên, gán bàn ở lần dựng đầu tiên và xác định cách xử lý từ yêu cầu cùng kỹ năng đã chọn.

- Với công việc có quy tắc rõ như lọc dòng, ghi nhận hoặc tính tổng, hệ thống có thể dùng các bước xác định trước.
- Với yêu cầu phân tích hoặc kỹ năng cần mô hình, hệ thống có thể thêm bước phân tích mô phỏng. Khi người dùng yêu cầu rõ `without an LLM`, hệ thống loại kỹ năng cần mô hình và kiểm tra lại giới hạn khi áp dụng, chạy workflow.

| Phòng ban | Vai trò mặc định | Kết quả trong ví dụ theo dõi chứng từ |
| --- | --- | --- |
| Product & Business | Iris phân tích nhu cầu, Ava xác định tiêu chí nghiệm thu | Cần thấy mã hồ sơ, số hóa đơn và tình trạng chứng từ |
| Solution Architecture | Owen xác định trường dữ liệu, Atlas chọn thành phần | Cấu trúc bản ghi, chức năng tìm kiếm và xuất dữ liệu |
| Software Engineering | Mia bố trí giao diện, Kai dựng trình sửa bản ghi, Nova cấu hình xử lý | Biểu mẫu nhập liệu và danh sách có thể tìm kiếm |
| Quality & Risk | Theo kiểm tra định nghĩa, Zara kiểm tra giới hạn của gói ngoại tuyến | Đối chiếu trường dữ liệu và kiểm tra mã chạy cố định |
| Platform Operations | Jude đóng gói phiên bản | Công cụ có thể mở hoặc tải xuống |

Web hiện tại dùng mẫu dựng và quy tắc cục bộ. Mười nhân vật 3D minh họa phân công và tiến độ của các bước kiểm tra. Mỗi nhân vật chưa có một mô hình AI riêng. Khi chọn nhân vật, camera phóng gần và mở [hồ sơ chỉ đọc](images/factory-profile.png). **Archive → Activity** cho xem tiến độ theo phiên.

## 3. Agent dùng Skills/Tools như thế nào?

Trong [Skills/Tools](https://atoms-vnpt.duckdns.org/?view=skills), mỗi thẻ cho biết chức năng, đầu vào và đầu ra. Danh mục dùng chung với Query và Canvas. Có ba cách tái sử dụng.

| Đơn vị | Cách dùng | Điều được lưu |
| --- | --- | --- |
| **Skill / Tool** | Chọn một chức năng như OCR, lọc từ khóa hoặc loại trùng. Dùng **Create skill** để tạo quy tắc mới | Chức năng có sẵn hoặc công thức xử lý văn bản |
| **Skill set** | Dùng **Create skill set** để chọn và sắp thứ tự tối đa 16 kỹ năng. Mở bộ đã lưu và chọn **Use in Query** | Danh sách lựa chọn để tạo agent khác |
| **Workflow** | Mở Canvas của một agent, sửa các nút, cấu hình và đường nối | Cách dữ liệu đi từ nguồn qua các bước xử lý đến kết quả của agent đó |

Khi nhận một bộ kỹ năng, ATOMS tạo workflow mặc định và chèn các bước theo chức năng của chúng. **Đường nối trên Canvas quyết định dữ liệu đi đâu.** Chẳng hạn, Ingest đưa văn bản vào luồng, Reply và Notify có thể nhận cùng kết quả để tạo hai bản nháp song song. Các nhánh phải dẫn tới một nút đầu ra chung. Canvas kiểm tra chu trình, kết nối và giới hạn 32 nút, 64 cạnh.

Khi muốn biến thể riêng, mở [chi tiết OCR](images/atoms-skill-detail.png), nhập `Limit to 1` trong **Edit with Query** rồi chọn **Create a copy**. Bản sao dùng cách đọc gốc rồi giữ dòng đầu tiên. Quy tắc này tác động lên **kết quả văn bản**. Nó không huấn luyện lại mô hình OCR. Các bộ và workflow đã lưu giữ cấu hình trước đó.

## 4. Thử từ đầu đến cuối với hồ sơ TF-1041

**Mục tiêu** là tạo một bản tóm tắt để chuyên viên biết giấy tờ nào cần xem lại. Toàn bộ ví dụ dùng dữ liệu giả lập.

1. Trong **Skills/Tools**, bấm **Create skill set**, lần lượt chọn **OCR**, **Information Extraction**, **Document Summarization**. Đặt tên `Đọc chứng từ` và bấm **Save set**.
2. Mở bộ trong **Skill sets**, chọn **Use in Query**, gửi `Build a document tracker with fields: Case ID, Invoice number, Transport document`. Sau khi dựng xong, kiểm tra các bước trên Canvas.
3. Bấm **Run workflow**. Mở từng nút và đối chiếu kết quả với bảng dưới.
4. Khi kết quả đúng, chọn **Apply to desk**. Vào [Agents](https://atoms-vnpt.duckdns.org/?view=agents), bấm **Run** rồi bấm thời điểm chạy gần nhất để xem lại kết quả.

| Bước | Dữ liệu vào | Dấu hiệu chạy đúng |
| --- | --- | --- |
| OCR | Lớp văn bản mẫu của chứng từ | Có dòng `Hóa đơn: INV-72` và `Chứng từ vận tải: Chờ bổ sung` |
| Information Extraction | Các dòng văn bản | Có cặp `Hóa đơn = INV-72` và tình trạng chứng từ vận tải |
| Document Summarization | Các cặp trường và giá trị | Một dòng tóm tắt chứa số hóa đơn và tình trạng cần xem lại |

### Cách kiểm tra việc áp dụng thay đổi

Trong nút OCR, đổi số hóa đơn mẫu thành `INV-73` rồi chạy thử. Nếu đầu ra vẫn là `INV-72`, hãy xem giá trị ngay sau OCR và sau bước bóc tách. Chỉ khi bấm **Apply to desk** thì cấu hình mới được gắn vào các lần chạy tại bàn. **Detach** đưa bàn về workflow mặc định.

Trong demo, workflow trả kết quả để chuyên viên xem lại. Muốn lưu thành một bản ghi trong biểu mẫu, chuyên viên nhập các giá trị đã kiểm tra. Bước ghi tự động từ OCR vào biểu mẫu chưa được triển khai.

Việc đọc được dòng “Chờ bổ sung” chỉ cho biết tài liệu mẫu đang ghi gì. Muốn kết luận một bộ hồ sơ thật còn thiếu giấy tờ, ngân hàng cần đối chiếu với danh mục bắt buộc và phiên bản chứng từ mới nhất. [Kịch bản kiểm soát nghiệp vụ](../ATOMS.md#3-luồng-nghiệp-vụ-bfsi) mô tả cách xử lý khi chứng từ mới đến trong lúc chờ duyệt.

## 5. Vận hành, bàn giao và cải tiến

- **Sửa công cụ bằng Query.** Ví dụ, thêm trường người phụ trách sẽ tạo phiên bản mới trong cùng phiên. Bàn giữ phiên bản thành công gần nhất trong khi bản thay thế đang dựng hoặc gặp lỗi.
- **Sửa cách xử lý bằng Canvas.** Thêm bước lọc hoặc đổi mẫu phản hồi, xem trước rồi áp dụng tại bàn. Bản nháp Canvas và phiên bản biểu mẫu có vòng đời riêng.
- **Nối agent với agent.** Tại bàn A, chọn **Configure → Call after success**, chọn bàn B rồi lưu. Ví dụ, bàn A lọc tin mới và bàn B tổng hợp theo chủ đề. Mỗi bàn gọi tối đa một bàn kế tiếp. Chuỗi có tối đa tám bàn, không lặp. Bàn lập báo cáo hoặc đóng gói HTML luôn dùng dữ liệu công cụ của chính nó.
- **Theo dõi lần chạy.** Mỗi bàn giữ 15 kết quả gần nhất, gồm thời điểm, phiên bản, nguồn kích hoạt và kết quả. Một chuỗi chỉ ghi nhận kết quả sau khi toàn bộ các bước thành công. Lịch chạy của demo dựa vào trình duyệt, tạm dừng khi đóng tab cuối cùng.
- **Tải công cụ.** Tệp HTML chứa giao diện và logic cố định của công cụ. Workflow, lịch, lịch sử trò chuyện và kết nối nhà cung cấp vẫn ở môi trường ATOMS.

## 6. Các tính năng cốt lõi cho ngân hàng

| Nhu cầu | Có thể thử trên web | Hướng phát triển cho ngân hàng |
| --- | --- | --- |
| Xử lý chứng từ | SmartReader đọc văn bản mẫu, bóc tách và tóm tắt | Gắn nguồn chứng từ được phép, dẫn chiếu bằng chứng và yêu cầu người kiểm soát duyệt |
| Hỗ trợ tổng đài | SmartVoice xử lý hội thoại mẫu, tạo tóm tắt và kịch bản đọc | Gắn STT/TTS trong môi trường được ngân hàng phê duyệt |
| Theo dõi phản hồi | vnSocial phân loại cảm xúc mẫu, SmartBot tạo bản nháp thông báo | Quản lý quyền kết nối kênh và duyệt nội dung gửi |
| Quản lý tài sản phần mềm | Lưu phiên, bản sao skill, bộ kỹ năng và lịch sử tại trình duyệt | Kho dùng chung theo đơn vị, quyền theo vai trò, duyệt phiên bản, theo dõi và khôi phục |

**Trợ lý cá nhân** có lịch sử riêng và hỗ trợ tìm hiểu sản phẩm. **Query** tạo hoặc sửa công cụ. **Trợ lý workflow** sửa đồ thị đang mở. SmartBot chỉ phân loại ý định cho trợ lý cá nhân khi gateway được cấu hình và người dùng đồng ý. Các nút SmartBot trong workflow mô phỏng nhận tin, trả lời và thông báo.

Mục tiêu triển khai là để ngân hàng kiểm soát dữ liệu, hạ tầng, lựa chọn mô hình và phần mềm trong VPC riêng hoặc tại chỗ. Bản demo có 11 module VNPT chạy với dữ liệu mẫu. Gateway đang tắt. Console Trade Finance là ứng dụng riêng. Electron và quản trị tập trung là hướng phát triển.

## Đối chiếu với mã nguồn

| Câu hỏi | Mã nguồn và kiểm thử |
| --- | --- |
| Query dựng và kiểm tra phiên bản ra sao? | [useWorkshop.ts](../frontend/src/features/studio/useWorkshop.ts) · [factory.ts](../frontend/src/features/studio/factory.ts) · [composer.ts](../frontend/src/features/studio/composer.ts) |
| Skill được lưu, sao chép và ghép vào workflow thế nào? | [skillCatalog.ts](../frontend/src/features/studio/skillCatalog.ts) · [recipes.ts](../frontend/src/features/studio/recipes.ts) · [pipeline.ts](../frontend/src/features/studio/pipeline.ts) |
| Dữ liệu VNPT mẫu và kết quả mong đợi ở đâu? | [vnptSkills.ts](../frontend/src/features/studio/vnptSkills.ts) · [atoms.test.ts](../frontend/tests/atoms.test.ts) |
| Bàn chạy và chuyển kết quả thế nào? | [operations.ts](../frontend/src/features/studio/operations.ts) · [useOperations.ts](../frontend/src/features/studio/useOperations.ts) · [Hợp đồng giao diện](../contracts/atomix.md) |
