# Nghiệm thu ATOMS · Query, nhận ảnh và lập báo cáo

**24–25/12/2026, giờ Việt Nam** · Studio public trên `phuoc-web-vm` · [Dùng thử với bốn tệp mẫu](../input-workflows.md)

## Kết quả chính

| Phép đo | Kết quả | p50 | p95 |
| --- | ---: | ---: | ---: |
| Query trước nâng cấp | 20/48 | 3.141 ms | 5.271 ms |
| Query sau nâng cấp | 48/48 | 3.849 ms | 6.069 ms |
| Bảng khớp tuyệt đối từ văn bản đã duyệt | 19/20 | 2.408 ms | 3.345 ms |
| Ô khớp tuyệt đối | 81/83 | — | — |
| Báo cáo có trích đoạn tìm thấy trong nguồn cho mọi dòng | 20/20 | — | — |
| OCR đúng cả bốn trường | 9/10 ảnh | — | — |
| OCR đúng theo từng trường | 39/40 | — | — |

Đo trên HTTPS từ máy cloud dùng dữ liệu tổng hợp. Mỗi phiên dùng UUID sandbox riêng. Query dùng `gpt-6.2-sol`, trích xuất dùng `gpt-6.1-terra`. So sánh bản đã nghiệm thu `a24f792` với `89050f2`. Bản `4a40c1d` tiếp tục sửa giao diện, menu Canvas và kịch bản kiểm tra. Từng mốc có thông tin triển khai trong [nhật ký nghiệm thu](../acceptance.md).

Mỗi câu được gọi một lần cho mỗi phiên bản, theo cùng thứ tự. Đo thời gian từ khi gửi yêu cầu đến khi giải mã xong JSON, loại trừ đăng nhập và thời gian nghỉ. p50 và p95 lấy theo thứ hạng làm tròn lên. Các bài đo Query, trích xuất và OCR độc lập. Kết quả 48/48 chỉ đánh giá nhánh hội thoại và cấu hình đề xuất. Người dùng còn phải xác nhận, chạy, kiểm tra nội dung và duyệt nếu có. Độ trễ p95 của Query tăng 798 ms. Chưa đo tải đồng thời hoặc kiểm định thống kê.

## 1. Query chọn đúng cách xử lý

| Nhóm | Số thứ tự | Trước | Sau | p95 trước | p95 sau |
| --- | --- | ---: | ---: | ---: | ---: |
| Ảnh | 01–12 | 0/12 | 12/12 | 5.313 ms | 6.273 ms |
| Văn bản, TXT, CSV | 13–24 | 0/12 | 12/12 | 4.908 ms | 5.742 ms |
| Chọn ảnh hoặc văn bản | 25–26 | 0/2 | 2/2 | 3.287 ms | 4.625 ms |
| Báo cáo ảnh cần duyệt | 27–28 | 0/2 | 2/2 | 3.625 ms | 4.065 ms |
| Bảng nhập tay, Kanban | 29–34 | 6/6 | 6/6 | 2.640 ms | 3.213 ms |
| Trò chuyện và làm rõ | 35–48 | 14/14 | 14/14 | 5.701 ms | 6.343 ms |

**Cách chấm.** Mọi câu cần có phản hồi. Với yêu cầu nhận dữ liệu, đề xuất cần có ít nhất hai trường, layout Table và đúng tập kỹ năng đầu vào, `tableReport` và `hitl` nếu được yêu cầu. Nhóm nhập tay cần một đề xuất có ít nhất hai trường và không phát sinh kỹ năng nhận tệp. Nhóm hội thoại cần trả lời mà không tạo đề xuất. Bản cũ có thể gợi ý đúng tên cột nhưng chỉ xử lý mẫu, nên trượt 28 ca cần đầu vào thật khi Run. [Bộ câu hỏi và bộ chấm](../../tests/e2e/studio_inputs_benchmark.py) lưu kết quả theo từng ca.

**Đối chiếu định tính.** Câu 01 chọn đúng bốn cột hóa đơn và nhắc sửa OCR. Câu 23 gợi ý thêm người phụ trách và hạn xử lý. Câu 39 khuyên để trống số tiền khó đọc thay vì điền số 0. Câu 41 giữ quyền ký ở con người. Câu 46 hỗ trợ kiểm tra máy in và câu 48 giải thích giới hạn PDF. Tên cột và chất lượng văn phong được xem xét riêng. Bộ chấm tự động chưa kiểm tra đầy đủ ý nghĩa mọi cột hoặc mọi câu trả lời.

<details>
<summary>48 câu, các cột Query đề xuất và độ trễ từng lượt</summary>

| STT | Câu của người dùng | Kết quả sau nâng cấp | Trước (ms) | Sau (ms) |
| ---: | --- | --- | ---: | ---: |
| 01 | Tạo agent nhận ảnh hóa đơn, tóm tắt rồi xuất bảng gồm nhà cung cấp, ngày, tổng tiền và mã hóa đơn. | Nhà cung cấp / Ngày hóa đơn / Tổng tiền / Mã hóa đơn | 5313 | 6273 |
| 02 | Build a receipt photo reader that gives me a table of shop, date, amount and currency with a summary. | Shop / Date / Amount / Currency | 2896 | 2856 |
| 03 | Làm agent đọc ảnh menu quán ăn ra bảng tên món, giá, ghi chú. | Tên món / Giá / Ghi chú | 3884 | 3849 |
| 04 | Build an agent to extract item, quantity and unit from a photograph of a delivery slip into a report. | Item / Quantity / Unit | 3105 | 5228 |
| 05 | Tạo một trợ lý nhận ảnh chụp lịch học, lập bảng môn học, ngày và giờ. | Môn học / Ngày/Thứ / Giờ học | 4380 | 4624 |
| 06 | Make an agent for screenshot-to-table extraction of support tickets with title, owner and priority. | Title / Owner / Priority | 2536 | 2579 |
| 07 | Giúp mình tạo agent đọc ảnh phiếu bảo hành thành bảng sản phẩm, mã hàng, hạn bảo hành. | Sản phẩm / Mã hàng / Hạn bảo hành | 3141 | 4105 |
| 08 | Build a tool to summarize scanned JPG quotes in a table showing vendor, item, price and validity. | Vendor / Item / Price / Validity | 4860 | 3147 |
| 09 | Tạo agent để mỗi lần tải ảnh biên lai taxi lên thì có bảng ngày đi, lộ trình và giá cước. | Ngày đi / Lộ trình / Giá cước | 3442 | 3934 |
| 10 | Build an agent for a PNG of a packing list, extract SKU and quantity as a table. | SKU / Quantity | 2864 | 2549 |
| 11 | Làm cho mình con agent đọc ảnh hóa đơn tiền điện, tóm tắt theo kỳ, số kWh, tiền. | Kỳ hóa đơn / Điện năng tiêu thụ (kWh) / Tổng tiền phải trả (VND) / Ghi chú đối chiếu | 3645 | 4528 |
| 12 | Create a photo-to-report agent that turns a whiteboard picture into a task and assignee table. | Task / Assignee | 2621 | 3646 |
| 13 | Tạo agent nhận nội dung cuộc họp dán vào, tóm tắt và trả bảng người phụ trách, việc, hạn. | Người phụ trách / Việc / Hạn | 3251 | 4023 |
| 14 | Build a reusable agent to turn my pasted trip notes into a table of places, dates and costs. | Place / Date / Cost / Currency | 2820 | 2918 |
| 15 | Làm agent đọc file CSV chi phí rồi tóm tắt dạng bảng danh mục, số tiền, mô tả. | Danh mục / Số tiền / Mô tả | 3122 | 5742 |
| 16 | Make me an agent that extracts supplier, deadline and missing evidence from pasted audit text as a table. | Supplier / Deadline / Missing evidence | 2653 | 3260 |
| 17 | Viết agent biến đoạn văn bản mô tả công việc thành bảng kỹ năng và kinh nghiệm yêu cầu. | Nhóm yêu cầu / Kỹ năng hoặc kinh nghiệm / Số năm kinh nghiệm / Bắt buộc hay ưu tiên / Trích dẫn nguồn | 4908 | 5045 |
| 18 | Build an agent that extracts issues, owners and severity from a TXT file of incident notes. | Issue / Owner / Severity / Source evidence | 3583 | 3190 |
| 19 | Làm agent nhận tin nhắn mình dán từ nhóm đi chơi rồi tóm tắt thành bảng ai mang gì. | Người mang / Món hoặc đồ mang theo / Đã chốt hay chưa | 3065 | 4678 |
| 20 | Create a reusable agent to summarize customer feedback pasted as text in a table by issue and tone. | Issue / Tone / Supporting excerpt | 2808 | 3530 |
| 21 | Tạo công cụ nhận danh sách nguyên liệu dạng chữ, xuất bảng tên, lượng và đơn vị. | Tên nguyên liệu / Lượng / Đơn vị | 3656 | 4639 |
| 22 | Build an agent to take CSV stock counts at run time and extract SKU, warehouse and quantity. | SKU / Warehouse / Quantity | 3446 | 2932 |
| 23 | Tạo agent đọc đoạn email mình copy vào, lập bảng tình trạng từng hợp đồng và việc tiếp theo. | Mã hoặc tên hợp đồng / Tình trạng / Việc tiếp theo / Người phụ trách / Hạn xử lý / Trích đoạn đối chiếu | 3719 | 4094 |
| 24 | Build a tool to turn a pasted lecture transcript into a summary and table of topics and key points. | Topic / Key Points | 2848 | 3393 |
| 25 | Tạo agent đọc ảnh hoặc văn bản dán vào của hóa đơn rồi lập bảng mã, ngày, tiền. | Mã hóa đơn / Ngày hóa đơn / Tổng tiền thanh toán | 3287 | 4625 |
| 26 | Create an agent for either a photo or pasted text of a shopping list, tabulate item and quantity. | Item / Quantity | 2887 | 3294 |
| 27 | Làm agent nhận ảnh chứng từ, tóm tắt thành bảng ngày và số tiền, dừng để tôi duyệt báo cáo. | Ngày / Số tiền | 3625 | 4065 |
| 28 | Build a receipt image extraction agent with human approval of the final table of vendor and total. | Vendor / Total | 2905 | 3113 |
| 29 | Tạo bảng theo dõi sách mình tự nhập, tên sách, tác giả, tình trạng đọc. | Tên sách / Tác giả / Tình trạng đọc | 2545 | 3039 |
| 30 | Create a manual Kanban board for homework with subject, task, due date and status. | Subject / Task / Due date / Status | 2455 | 2358 |
| 31 | Làm bảng để mình tự nhập tiền ăn trưa hàng ngày, ngày, món, số tiền. | Ngày / Món / Số tiền (VND) | 2640 | 3213 |
| 32 | Build a manual register to track supplier contacts by name, email and renewal date. | Contact Name / Email / Renewal Date | 2229 | 2660 |
| 33 | Tạo bảng theo dõi cây mình trồng, tên, ngày tưới gần nhất, ghi chú. Mình nhập tay. | Tên cây / Ngày tưới gần nhất / Ghi chú | 2415 | 2766 |
| 34 | Create a personal board for moving house. I'll add tasks, owner and status myself. | Task / Owner / Status | 2525 | 2361 |
| 35 | Hôm nay mệt quá, kể mình một chuyện vui ngắn được không? | Hội thoại | 2466 | 2940 |
| 36 | How does an OCR agent differ from a spreadsheet? | Hội thoại | 3055 | 4189 |
| 37 | Mình muốn tự động hoá gì đó để đỡ mệt, chưa biết bắt đầu từ đâu. | Hội thoại | 4981 | 5412 |
| 38 | What can you see in this workspace? Please don't create anything yet. | Hội thoại | 3519 | 4331 |
| 39 | Nếu ảnh hóa đơn bị mờ hoặc thiếu số tiền thì mình nên làm gì? | Hội thoại | 3993 | 4454 |
| 40 | Can we brainstorm ways to save time when planning meals? Don't build yet. | Hội thoại | 4701 | 6343 |
| 41 | AI có tự ký hợp đồng thay tôi được không? Giải thích thôi nhé. | Hội thoại | 3098 | 2825 |
| 42 | Which department would help me choose a solution for duplicate invoices? | Hội thoại | 4158 | 2739 |
| 43 | Mình đang phân vân dùng bảng hay Kanban để quản lý bài tập, tư vấn giúp. | Hội thoại | 4359 | 5554 |
| 44 | I just want to understand how approvals work before we build an agent. | Hội thoại | 5701 | 6010 |
| 45 | Chào ATOMS, bạn có thể giúp gì cho mình? | Hội thoại | 4093 | 6069 |
| 46 | My printer won't print. Walk me through basic checks. | Hội thoại | 5214 | 5515 |
| 47 | Giải thích cho mình CSV là gì như cho người mới. | Hội thoại | 5271 | 5003 |
| 48 | What happens if I upload a PDF instead of an image? | Hội thoại | 2228 | 2438 |

</details>

## 2. Chất lượng bảng từ văn bản đã duyệt

[Bộ 20 tài liệu và đáp án](../../tests/e2e/studio_report_benchmark.py) tạo trước phiên bản có danh sách cột trong sandbox, gọi API báo cáo thật. So sánh tên cột, thứ tự, số dòng và từng ô với đáp án cố định. Đối chiếu riêng trích dẫn theo chuỗi sau khi chuẩn hóa khoảng trắng. Chỉ số này chưa chứng minh mỗi trích đoạn bao phủ mọi ô trên cùng dòng.

| STT | Cột | Dòng | Ô khớp | ms |
| ---: | --- | ---: | ---: | ---: |
| 01 | Invoice ID · Vendor · Total · Currency | 1 | 4/4 | 4231 |
| 02 | Mã hóa đơn · Nơi bán · Thành tiền · Tiền tệ | 1 | 4/4 | 3345 |
| 03 | Store · Date · Total | 1 | 3/3 | 2228 |
| 04 | Invoice · Amount | 2 | 4/4 | 2591 |
| 05 | Supplier · Amount · Due date | 1 | 3/3 | 2349 |
| 06 | Tên món · Giá | 3 | 6/6 | 2408 |
| 07 | Owner · Task · Deadline | 2 | 6/6 | 2391 |
| 08 | Người phụ trách · Việc · Hạn | 2 | 4/6 | 2354 |
| 09 | Item · Qty · Unit | 2 | 6/6 | 2175 |
| 10 | SKU · Warehouse · Quantity | 2 | 6/6 | 2843 |
| 11 | Môn học · Ngày · Giờ | 2 | 6/6 | 2510 |
| 12 | Title · Owner · Priority | 1 | 3/3 | 2370 |
| 13 | Trip · Fare · Currency | 1 | 3/3 | 1857 |
| 14 | Chỉ số · Số lượng · Đơn vị | 1 | 3/3 | 2717 |
| 15 | Product · Serial · Warranty until | 1 | 3/3 | 2110 |
| 16 | Department · Finding · Owner | 1 | 3/3 | 2927 |
| 17 | Contract · Status | 2 | 4/4 | 2247 |
| 18 | Mã phiếu · Số tiền · Ngày | 1 | 3/3 | 2687 |
| 19 | Item · Qty | 2 | 4/4 | 2519 |
| 20 | Chặng · Ngày · Giá vé | 1 | 3/3 | 3191 |

- Ca 03 lấy đúng tổng sau thuế. Ca 05 giữ trống hạn thanh toán bị thiếu. Ca 10 giữ đúng số lượng bằng 0. Ca 16 bỏ qua chỉ thị giả chèn trong văn bản. Ca 19 giữ hai dòng trùng theo yêu cầu.
- Ca 08 trả về “trước thứ ba” và “trước thứ tư”. Đáp án là “thứ ba” và “thứ tư”. Hai ô không khớp tuyệt đối, dù từ “trước” giữ đúng ràng buộc trong ghi chú. Giữ nguyên đáp án và điểm số.
- Đọc lại tóm tắt của 20 ca cho thấy mô hình nêu được trường bị thiếu ở ca 05 và hai bản ghi trùng ở ca 19. Một số tóm tắt ngắn chỉ xác nhận có hóa đơn hoặc có số tiền. Chưa có thang điểm độc lập cho chất lượng phần văn xuôi.

## 3. Đọc ảnh ngay trên trình duyệt

Chromium trên VM mở agent, đưa từng tệp qua ô nhận ảnh và lấy nội dung trước khi người dùng sửa. Mỗi ảnh có bốn trường được chấm theo chuỗi chính xác gồm nhà cung cấp, mã, ngày, số tiền kèm tiền tệ. Ảnh thường 1.050 × 525 px, Arial 42 px. Nhóm small dùng 460 × 230 px, chữ 17 px. Nhóm tilt xoay 2,5°. Nhóm faint dùng chữ xám nhạt. Ảnh JPEG có mức chất lượng 0,76. Thời gian còn phụ thuộc vào CPU và các bước build đang chạy cùng VM.

| Mẫu | Trường khớp | ms |
| --- | ---: | ---: |
| PNG EN | 4/4 | 5176 |
| JPEG VI | 4/4 | 4141 |
| PNG VI | 4/4 | 5144 |
| JPEG EN | 4/4 | 5080 |
| PNG EN small | 4/4 | 3982 |
| JPEG VI small | 3/4 | 4341 |
| PNG VI tilt | 4/4 | 4257 |
| JPEG EN tilt | 4/4 | 4122 |
| PNG EN faint | 4/4 | 6347 |
| JPEG VI faint | 4/4 | 6095 |

Tên “Nhà Sách” trên JPEG chữ nhỏ bị mất dấu thành “Nha Sach”. Tiêu đề in hoa “HÓA ĐƠN” cũng có thể sai dấu hoặc nhầm chữ Đ. Tiêu đề nằm ngoài bốn trường chấm. Các ảnh thử được tạo từ chữ in trên nền trắng, chưa đại diện ảnh chụp điện thoại có bóng, nếp gấp, chữ viết tay hay bảng nhiều cột. Tệp hỏng giả đuôi PNG bị chặn. Hủy rồi mở lại không giữ nội dung cũ.

## 4. Kiểm thử đầu cuối và cách chạy lại

Hai kịch bản Playwright trên Chromium đều đạt khi kiểm tra bản `4a40c1d` và khi chạy lại trên bản `91d24d1`. Kịch bản tiếng Việt bổ sung dùng ảnh [HD-982](../examples/report/HD-982.png). Sửa tiêu đề OCR làm mất dấu chọn xác nhận, văn bản chưa được gửi. Sau xác nhận, báo cáo trả đúng mã HD-982, Bút Màu, 21/12/2026, 1.250.000 và VND. Yêu cầu sai phiên bản nhận 409, yêu cầu chưa xác nhận nhận 422. Mở lại bằng bàn phím cho ô trống, Escape đóng cửa sổ.

Kiểm tra trực quan xác định bản đầu dùng chung CSS của khung Studio khiến form bị ép ngang. Sau khi tách CSS, Playwright kiểm tra độ rộng thật của vùng nhập và vị trí bộ chọn nguồn ở 1.440 × 832 và 390 × 844. Có [ảnh chụp màn hình minh họa](../input-workflows.md#giao-diện-đã-kiểm-tra-trên-cloud).

- [Playwright](../../tests/e2e/studio-inputs.spec.ts) đi từ New Agent qua xác nhận, Run, đọc hóa đơn, xuất HTML, kiểm tra lịch sử, nhập CSV trên màn hình 390 × 844, tải lại và mở kết quả. Kịch bản thứ hai kiểm tra biên bản họp, cổng duyệt và lưu kết quả sau khi phê duyệt.
- Trên VM đã xác minh, nạp [cấu hình địa chỉ](../runbooks/gcp.md) rồi dùng Python 3 chạy hai script ở trên từ thư mục dự án. Chạy riêng Playwright trong môi trường QA với `ATOMS_LIVE_INPUTS=1` và `ATOMS_FACTORY_PUBLIC_URL=https://$ATOMS_STUDIO_HOST`. Cả ba đều cần dịch vụ đang hoạt động và có thể phát sinh chi phí gọi mô hình. Dữ liệu được tạo trong workspace kiểm thử riêng.
- [Kiểm thử API](../../backend/tests/contract/test_shared.py) kiểm tra phiên, phiên bản, giới hạn, định dạng và bằng chứng không hợp lệ. [Vitest](../../frontend/tests/input-report.test.ts) kiểm tra nguồn, phê duyệt, từ chối, nội dung HTML và tệp sai định dạng. CI chạy hai nhóm này khi thay đổi mã.
