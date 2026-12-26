# Chạy thử Skill Recorder

## Kỹ năng thực thi do Factory tạo

Mở [Pip trên production](https://atoms-vnpt.duckdns.org/?view=assistant&lang=vi&new=1) hoặc [Pip trên 8104](http://127.0.0.1:8104/?view=assistant&lang=vi&new=1). Thử yêu cầu sau với dữ liệu mẫu.

> Tạo agent từ bảng incidents mẫu. Thêm cột sla theo số phút acknowledged. Tối đa 10 phút là Nhanh, trên 10 đến 20 là Theo dõi, trên 20 là Trễ. Trả về code, acknowledged và sla, giữ nguyên thứ tự, chạy thủ công.

Mở **Mã Python và kết quả thử** để kiểm tra tên cột và mốc biên. Nhấn **Duyệt kỹ năng và tạo agent** rồi **Chạy** trên Canvas. Mở **Kỹ năng → Pip · Factory → Kỹ năng đã duyệt** để xem phiên bản đã lưu. Từ phiên chat mới trong cùng hồ sơ trình duyệt có thể yêu cầu Pip dùng lại kỹ năng này để lọc các dòng trễ.

- Python hỗ trợ một hàm thuần `transform(row)` trả về một số hoặc chuỗi. Worker diễn giải tập con của cú pháp Python, không cho phép nhập thư viện, vòng lặp, mã tải về hay truy cập thiết bị. Các cột đầu vào thiếu giá trị được tách riêng trước khi xử lý. Chỉ dùng bảng mẫu của ATOMS.
- Bản chờ duyệt hết hạn sau 30 phút. Chỉ người dùng trong cùng phiên Recorder mới có thể duyệt hoặc từ chối. Khi xóa dữ liệu trình duyệt hay đổi hồ sơ, phiên cũ và kỹ năng gắn với phiên đó không tự chuyển theo.
- Production dùng [cấu hình sandbox](../../infra/deploy/gcp/skill-sandbox.yaml) trong Compose project `vnpt-factory`. Bản 8104 dùng project `vnpt-factory-test` và có hai volume riêng. Mỗi worker dùng đúng image Recorder của môi trường đó, không có mạng, cổng công khai, khóa API hoặc quyền đọc kho quyết định. Recorder gắn thư mục socket chỉ đọc và giữ các bản duyệt trong volume `skill_reviews`. Không dùng chung volume giữa các môi trường.
- Khi build production, `scripts/pa-public` kiểm tra cấu hình và lưu bản tương ứng trong `deploy/pa/<tree>/skill-sandbox.yaml`. Recorder chờ worker sẵn sàng. Chạy `bash scripts/vnpt-gcp smoke` để kiểm tra phép tính qua socket và thư viện trống của phiên mới trên cả hai tên miền. Khi quay về bản chưa có sandbox, bộ triển khai bỏ cấu hình này, dừng worker và giữ các volume. Không xóa volume khi nâng cấp hoặc quay lui.

## Từ trợ lý cá nhân sang Query trên cổng 8104

1. Mở [Studio 2D](http://127.0.0.1:8104/?view=agents&mode=2d&lang=vi). Chọn Pip dưới **Kỹ năng** để tiếp tục cuộc trò chuyện, hoặc **Tạo agent** để bắt đầu cuộc trò chuyện mới. Cũng có thể [vào thẳng PA](http://127.0.0.1:8104/?view=pa&lang=vi).
2. Thử hỏi “Query dùng để làm gì?” rồi “Mình muốn tạo agent theo dõi hạn báo giá”. Chọn câu trả lời gợi ý hoặc gõ yêu cầu riêng, chẳng hạn “Nhập tay mã nhà cung cấp, số báo giá, hạn và trạng thái. Chạy thủ công, có tìm kiếm và xuất CSV.”
3. Đọc hoặc sửa **Yêu cầu gửi Query** rồi chọn **Gửi sang Query**. Query mở một dự án mới. Kiểm tra phương án và các trường trước khi xác nhận tạo. Bấm Pip để quay lại hội thoại riêng và mở lại dự án từ liên kết trong chat.
4. Ở chế độ khách, Query dùng bộ dựng cục bộ với dữ liệu mẫu. Để thử Query có tư vấn bằng mô hình, [đăng nhập tài khoản mẫu](http://127.0.0.1:8104/login?lang=vi) trước khi bắt đầu. Người dùng chung tài khoản thấy yêu cầu đã chuyển sang Query. Chỉ dùng dữ liệu giả lập.
5. Muốn làm mẫu thay vì mô tả, chọn **Dạy bằng thao tác** để vào Workspace trống và tự bắt đầu ghi. **Xem demo** phát lại thao tác mẫu bằng con trỏ đen, sau đó Pip tiếp quản hóa đơn thứ hai. Có thể dừng đếm ngược hoặc tự thao tác bất cứ lúc nào.

## Mở Skill Recorder

Xem [cài tiện ích và chạy agent trên tab khác](browser-agents.md) để thử ghi thao tác DOM và dùng các nguồn API.

Mở [Skill Recorder công khai](https://atoms-vnpt.duckdns.org/?view=recorder&lang=vi) hoặc chọn **Mở Skill Recorder** trong trợ lý trên [Canvas](https://atoms-vnpt.duckdns.org/?view=canvas&lang=vi). Chỉ dùng dữ liệu mô phỏng. Không cần tunnel hoặc tiện ích để thử video. Chọn một tab, cửa sổ hoặc màn hình trong hộp thoại của trình duyệt. Nếu bật hội thoại trực tiếp, cho phép dùng micro và chỉ chia sẻ nội dung được phép gửi cho OpenAI.

Bản SSH dùng dịch vụ riêng tại [cổng 8104](http://127.0.0.1:8104/?view=recorder&lang=vi). Các liên kết bên dưới dùng tên miền công khai. Khi thử qua SSH, giữ nguyên đường dẫn và tham số rồi thay tên miền bằng `http://127.0.0.1:8104`. Hai bản có lịch sử và tiện ích riêng. Console nội bộ không có Recorder.

Riêng với bản SSH, khi máy đã có alias SSH được cấp quyền và cổng 8104 đang trống, chạy lệnh sau rồi giữ kết nối. Nếu tunnel đang hoạt động, vào thẳng liên kết cổng 8104 ở trên.

```powershell
ssh -N -T -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -L 127.0.0.1:8104:127.0.0.1:8104 gcloud_phuoc
```

## Thử từ trợ lý trên 8104

Mở [trang giới thiệu](http://127.0.0.1:8104/?lang=vi) và bấm **Trải nghiệm ngay**. Khách đi thẳng vào [Trợ lý](http://127.0.0.1:8104/?view=pa&lang=vi). Đăng nhập vẫn ở trong menu. Dùng cùng trình duyệt, hồ sơ, địa chỉ và cổng để mở lại agent đã lưu.

1. **Xem demo** phát phần người dùng làm mẫu với HD-001, rồi ATOMS tra PO-008 cho HD-008. Mức chênh là +80.000 ₫. Bấm **Thử thách ATOMS** tại bảng, nhập HD-422, PO-009 và 80550000. Với chiều Hóa đơn − Giá trị PO, dòng mới phải chênh +550.000 ₫. Có thể tạm dừng và tự thao tác.
2. **Dạy bằng thao tác** mở Sheet1 trống. Chỉ bắt đầu thu các bước mẫu khi bấm ghi. Chọn **Ghi từ hóa đơn** để sao chép thông tin từ Messages và làm lần lượt đến lúc ghi dòng. Hoặc chọn **Ghi từ Database**, mở **SQL**, bấm **Ví dụ**, **Chạy SQL** rồi **Đưa sang Sheets**. Trong D2 nhập `=B2-C2`, nhấn Enter và bấm **Dừng và xem**. Một công thức cùng hàng ở cột liền kề sẽ được áp dụng cho cả bảng. Có thể dùng Workspace mà không ghi.
3. Có thể nhập “Tạo quy trình lọc sự cố được xác nhận từ 15 phút trở lên, sắp xếp giảm dần theo thời gian xác nhận, giữ đủ cột”. Bấm **Tạo bản nháp** để xem Canvas. Dấu cộng dưới ô chat mở các công cụ ghi màn hình, video, tiện ích và nguồn dữ liệu. Pip trên Canvas và Workspace mở lại cuộc trò chuyện.
4. **Lưu thành agent** yêu cầu Factory kiểm thử trên hai bộ dữ liệu. Xem quy tắc, kết quả, đặt tên rồi **Xác nhận và lưu**. **Agent của tôi** cho phép chạy lại, thử dữ liệu khác và chỉnh một bản sao. Với agent đối soát hóa đơn, chọn **Ở lại đây** sau khi lưu để giữ nguyên bảng rồi thử hóa đơn khác. Mỗi lượt xác minh thành công được ghi vào lịch sử của agent vừa lưu. Từ **Agent của tôi** cũng có thể mở lại Workspace để thử trên bảng mới. Từ Canvas, **Lịch sử** mở các hoạt động gần đây của riêng agent này. Chọn **Lượt chạy** để xem một kết quả cũ và hỏi PA. Dùng **Mở bản hiện tại** nếu muốn chạy lại hoặc chỉnh bản sao. Chọn dấu × cạnh tên agent để xem chung trong **Hoạt động**.

Các thao tác trong Workspace chỉ chạy trên dữ liệu mô phỏng. Trình ghi bảng nhận các bước đơn giản trên orders và invoices, gồm điều kiện lọc, sắp xếp, giới hạn dòng, chọn cột và công thức số học hai cột. Những thao tác khác vẫn dùng được trong giới hạn của từng ứng dụng. Xem lại các bước và kết quả trước khi duyệt. Dữ liệu tự nhập, SQL thô và nội dung tin nhắn tự gõ không được gửi tự động làm bằng chứng. Chỉ dùng dữ liệu giả lập khi tự nhắn PA hoặc chia sẻ màn hình.

Agent đã duyệt và lịch sử chạy nằm trong volume riêng `pa_agents` của `vnpt-factory-test`. Trình duyệt giữ mã phiên theo vai trò. Xóa dữ liệu trang hoặc đổi trình duyệt sẽ mất đường truy cập của khách. Lịch sử chat ở phía trình duyệt. Bản nháp chưa lưu và lần kiểm thử đang chờ duyệt chỉ ở bộ nhớ của dịch vụ. Chạy agent tạo biên nhận trong môi trường thử, không ghi ra bảng hay hệ thống bên ngoài. Không mở các API thư viện này trên bản công khai.

## Workspace tương tác

[Mở Workspace](http://127.0.0.1:8104/?view=workspace&lang=vi) trên server test. Có thể vào từ **Xem PA làm việc trong Workspace** trên trang Skill Recorder. Chỉ dùng dữ liệu mô phỏng. Bấm **Xem thao tác mẫu** hoặc đợi hết đếm ngược. Không cần cài tiện ích, bật mic hay chia sẻ màn hình.

Ba ứng dụng chạy trong trình duyệt mô phỏng. Phần hội thoại tham khảo [khung thông tin chat của Teams](https://support.microsoft.com/en-gb/teams/chat/show-chat-info-in-microsoft-teams). Khung lọc và kết quả theo cách bố trí của [DBeaver Data Editor](https://dbeaver.com/docs/dbeaver/Data-Editor/). Phần bảng tính dùng các điều khiển quen thuộc trong [thanh định dạng của Google Sheets](https://support.google.com/docs/answer/46973?hl=en). Ứng dụng chỉ hiển thị bản xem trước hóa đơn mẫu. Bạn không cần đăng nhập các dịch vụ này.

1. Con trỏ đen phát lại thao tác mẫu của người dùng trên HD-001. Chú thích nằm cạnh thao tác. Sau màn **Đến lượt ATOMS**, Pip xuất hiện cạnh con trỏ xanh. ATOMS áp dụng các bước đã học cho HD-008 và đánh dấu chênh lệch +80.000 ₫. Chọn **… → Bản ghi** để đối chiếu hai lượt.
2. Nhấn phím cách khi tiêu điểm ở vùng trống để tạm dừng hoặc tiếp tục. Rê chuột hoặc chạm vào tiêu đề chú thích để mở các nút điều khiển. Dùng **Bước tiếp theo** để đi từng thao tác. Chọn **Tôi tự làm** hoặc thao tác trực tiếp. Chọn **Giao lại cho PA** để chạy tiếp từ phần còn thiếu. **Hỏi PA** dừng trình diễn và mở chat. Đóng khung và nhấn tiếp tục khi xem xong.
3. Để ghi quy trình của bạn, chọn **… → Tự ghi** rồi **Bắt đầu ghi**. Có thể nhấn ↗ cạnh tên ứng dụng hoặc ở cuối thanh địa chỉ để mở tab con. Các địa chỉ đuôi `.atoms.test` là địa chỉ nội bộ mô phỏng. Nhập `messages`, `database` hoặc `sheets` rồi nhấn Enter để đổi ứng dụng. Quay lại và tiến tới chỉ di chuyển giữa các ứng dụng trong bài thực hành. Giữ tab chính mở. Trong Messages chọn **Sao chép thông tin** dưới tin nhắn. Sang Database dán mã PO, tra cứu rồi sao chép ngay trên dòng kết quả. Bạn cũng có thể chọn mã PO trong tin nhắn, nhấn Ctrl+C rồi dán vào ô lọc bằng Ctrl+V và nhấn Enter. Điền các ô Sheets theo thứ tự bạn muốn. Có thể gõ giá trị rồi nhấn Enter hoặc dùng nút dán. Bài đối soát chỉ xác nhận một trong hai chiều trừ trên cùng dòng, ví dụ `=C2-D2` và `=D2-C2`. Chọn **Ghi vào bảng**. Dùng nút chạy hóa đơn kế tiếp hoặc đổi dữ liệu để thử lại.
4. Chọn **… → Thử thách PA**. Nhập HD-341, PO-009 và 80000017. Khi lấy hóa đơn trừ PO, kết quả phải là +17 đồng. Khi đảo chiều phép trừ, kết quả phải là −17 đồng. Thử **Thiếu PO** hoặc **Trùng hóa đơn** để xem PA dừng và giữ nguyên bảng.
5. Mở menu **…** cạnh nút phát rồi chọn **Thuyết minh bằng OpenAI** để gửi lời giải thích đến OpenAI đọc thành tiếng. Khi không phát được âm thanh, có thể tiếp tục xem lời giải thích trên màn hình. Nếu hỏi PA giữa câu, âm thanh dừng ngay, ô chat sẽ nhận tin khi yêu cầu giọng đọc đang xử lý kết thúc.

Bản ghi chứa các thao tác trong ba ứng dụng mẫu của cùng phiên. Tab chính điều phối qua BroadcastChannel. Nếu trình duyệt tạm ngưng một tab con, trang chính có thể thực hiện bước đó bằng cùng điều khiển. Phiên không theo dõi tab ngoài. Khi hoàn tất mỗi dòng, dịch vụ kiểm tra dữ liệu và phép tính bằng LangGraph trên bản sao của dữ liệu PO, không ghi về nguồn. Bản ghi hướng dẫn và biên nhận chỉ có hiệu lực trong phiên đang mở. Sau khi tải lại, các ô tự lưu không mang trạng thái đã xác nhận. **Xem lại từ đầu** xóa trang Đối soát và bản ghi hướng dẫn sau khi xác nhận, giữ lại Sheet1 và tin nhắn. Lịch sử trò chuyện PA dùng cơ chế lưu riêng của Canvas và Recorder.

Chạy `recorder-workspace` để kiểm tra hướng dẫn, `recorder-free` để kiểm tra ba ứng dụng độc lập và `recorder-workvoice` để thử thuyết minh và chat thật trên dữ liệu mẫu.

### Dùng độc lập khi tắt PA

[Mở thẳng chế độ tự do](http://127.0.0.1:8104/?view=workspace&mode=free&lang=vi). Ba ứng dụng dùng dữ liệu mẫu trong trình duyệt và không gọi API trợ lý khi vào bằng liên kết này. Nếu đang xem hướng dẫn, chọn **… → Tắt PA** ở tab chính. Khi cần xem lại, chọn **Bật PA**, sau đó **Tiếp tục**. Chọn **Tôi tự làm** để thu gọn chú thích và tự thao tác.

- **Messages** — Chọn hội thoại và nhập tin. Enter hoặc nút Gửi thêm tin vào hội thoại cục bộ. Có thể tìm theo nội dung, tên hoặc mã PO. Chỉ dùng nội dung mẫu. Không có gửi ra ngoài hay trả lời tự động.
- **Database** — Chọn `orders` hoặc `invoices`, dùng ô lọc hoặc mở **SQL** rồi chạy bằng Ctrl+Enter. Truy vấn chỉ đọc trên dữ liệu mẫu hỗ trợ chọn cột, tên thay thế với AS, WHERE, AND, LIKE, ORDER BY, LIMIT và COUNT, SUM, AVG, MIN, MAX. Bấm **Sao chép bảng** để lấy tiêu đề và các dòng kết quả.
- **Sheets** — Chọn **Sheet1** cho bảng trắng hoặc **Đối soát** cho mẫu. Nhấp một ô trong A1:P100 để nhập, sửa hoặc xóa. Nhấn Enter để chốt, Escape để hủy, Tab để chuyển ô. Có thể gõ vào thanh công thức, dán nhiều ô bằng Ctrl+V và hoàn tác. Hỗ trợ các phép tính số học, tham chiếu ô và vùng, SUM, AVERAGE, MIN, MAX, COUNT, ROUND, ABS. Lỗi vòng tham chiếu và chia cho 0 hiện ngay trong ô.

Thử chạy đoạn sau trong Database. Dán bảng vào B3 của Sheet1 rồi gõ `=SUM(D4:D6)` tại D7. Với dữ liệu ban đầu, tổng là 626.000.000 đồng.

```sql
SELECT code, vendor, amount FROM orders
WHERE amount > 80000000 ORDER BY amount DESC LIMIT 3
```

Tab chính giữ dữ liệu tự do trong bộ nhớ phiên của trình duyệt nếu được phép. Tải lại tab chính ở chế độ tự do sẽ đọc lại phiên. Các tab tách riêng cần được mở lại từ tab chính sau khi tải lại. Không dùng để lưu dữ liệu dài hạn. Bảng tính, tin nhắn và truy vấn tự do không tạo biên nhận đối soát. Bản ghi hướng dẫn vẫn chỉ hỗ trợ quy trình hóa đơn mẫu.

## Một cuộc trò chuyện trên Canvas và Recorder

Mở [Canvas](https://atoms-vnpt.duckdns.org/?view=canvas&lang=vi), bấm biểu tượng **Trợ lý cá nhân** rồi thử các câu dưới đây với dữ liệu mô phỏng. Mở [Skill Recorder](https://atoms-vnpt.duckdns.org/?view=recorder&lang=vi) bằng liên kết trong khung chat để tiếp tục với cùng hồ sơ và địa chỉ truy cập.

1. Nhắn “Mình hơi đuối, còn 15 phút trước buổi demo. Nên làm gì đầu tiên?” rồi chuyển sang Recorder và hỏi “Mình còn bao nhiêu phút?”. Cả hai lượt chỉ là hội thoại.
2. Thử “Hãy nhớ gọi mình là An”. Xem đúng nội dung rồi bấm **Lưu ghi nhớ**. Tạo cuộc trò chuyện mới bằng nút **+** và hỏi “Bạn nhớ mình muốn được gọi là gì không?”. Mở **Ghi nhớ** để xem hoặc xóa. Xóa một ghi nhớ vẫn giữ tin nhắn gốc trong lịch sử. Có thể xóa cuộc trò chuyện riêng qua nút thùng rác trên thanh lịch sử.
3. Thử “Tra Google Sheets mẫu, hóa đơn của PO-008 chênh bao nhiêu đồng?”. Nhãn trên câu trả lời cho biết PA đã dùng nguồn nào. REST, Sheets và Excel chỉ cho chat đọc API mô phỏng. Nếu quản trị viên chuyển nguồn sang tài khoản riêng, công cụ chat sẽ từ chối nguồn đó.
4. Thử “Tạo workflow lọc sự cố có thời gian xác nhận từ 15 phút trở lên kể cả đúng 15, sắp xếp giảm dần, giữ đủ cột”. Kiểm tra các bước và bấm **Tạo bản nháp**. Tiếp tục theo các nút duyệt đến **Kiểm thử hai bộ dữ liệu**. Chọn **Mẫu ban đầu** và hỏi “Mã sự cố nào mất đúng 15 phút?”. Kỳ vọng trả lời INC-006 và giữ nguyên kết quả kiểm thử.
5. Thử “Nếu bỏ mốc đúng 15 thì bớt dòng nào?” rồi “Sửa bản nháp để chỉ lấy trên 15 phút, giữ nguyên thứ tự”. Câu hỏi đầu chỉ để thảo luận. Khi thực sự muốn sửa, kiểm tra đề xuất và chọn **Thay bản nháp**. Đây là thao tác bỏ lượt kiểm thử và duyệt trước đó. Khi cần giữ nguyên, bấm **Bỏ qua**. Đề xuất hết hạn sau 10 phút hoặc khi trạng thái liên quan thay đổi.

Lịch sử dùng tối đa 40 lượt mỗi cuộc trò chuyện trong bộ nhớ trình duyệt. Mỗi lần gửi câu hỏi, PA gửi cho OpenAI tối đa 12 lượt gần đây, 12 sở thích đã lưu và thông tin của màn hình hiện tại. Chỉ dùng dữ liệu mô phỏng. Canvas gửi tóm tắt agent và mẫu nghiệp vụ khớp theo vai trò nếu có. Dữ liệu bảng kết quả được lấy qua công cụ khóa theo phiên và lựa chọn hiện tại. Chế độ Agent web chỉ chia sẻ trạng thái và số bước. Chat không nhận bộ định vị DOM, giá trị đã ghi, video hoặc quyền thao tác trên tab khác. Lịch sử của giao diện cũ vốn chỉ lưu cục bộ không được chuyển sang model.

Chọn chat mới chỉ đặt lại cuộc trò chuyện. Bản nháp và trạng thái Factory vẫn thuộc không gian làm việc. Mỗi vai trò mô phỏng có vùng lưu riêng trong trình duyệt. Dùng cùng tab khi đăng nhập theo vai trò. Bản nháp, workflow và đề xuất trên VM nằm trong RAM, có thể mất sau khi dịch vụ khởi động lại. Trò chuyện và ghi nhớ trình duyệt không đồng bộ qua thiết bị.

Cách viết [prompt và vòng gọi công cụ](../../backend/src/factory/adapters/models/conversation.py) tham khảo việc điều chỉnh cách trả lời theo tình huống trong [Codex](https://github.com/openai/codex/blob/main/codex-rs/models-manager/prompt.md) và tách câu hỏi khỏi yêu cầu thao tác trong [Gemini CLI](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/prompts/snippets.ts). Vòng [function calling](https://developers.openai.com/api/docs/guides/function-calling) của Sol giới hạn 3 lần gọi công cụ mỗi lượt, không ghi nội dung suy luận vào lịch sử. Server kiểm tra từng tham số, kiểm thử bản nháp trên bộ dữ liệu thứ hai và xác nhận đúng phiên trước khi chấp nhận đề xuất. Việc gửi ra ngoài, duyệt, áp dụng và thực thi không nằm trong danh sách công cụ của chat.

## Thử bằng video có sẵn

1. Mở [Skill Recorder](https://atoms-vnpt.duckdns.org/?view=recorder&lang=vi). Chọn **Sự cố chậm phản hồi**. Đây là video WebM của một lần thao tác thật trên bảng dữ liệu mô phỏng.
2. Xem video, bỏ những khung hình không cần gửi. Nhấn vào ảnh để tua. Muốn thêm ảnh, dừng video tại vị trí mong muốn rồi bấm **Thêm khung hiện tại**. Khi đã chọn 12 ảnh, bỏ một ảnh trước khi thêm. Để trống phần ghi chú nếu muốn thử chỉ bằng hình.
3. Kiểm tra tóm tắt phần sẽ gửi, tích ô đồng ý rồi bấm **Phân tích bản ghi**. Mở **PA đã thấy gì trong video?** để xem nhận xét và các mốc thời gian. Kiểm tra cột, điều kiện, nguồn và đầu ra ở cuối bản nháp. Với video này, cần chọn đúng INC-004 và INC-001 theo thứ tự giảm dần, có đội SRE và DBA.
4. Thử nhắn “Lấy cả trường hợp đúng 15 phút, giữ nguyên thứ tự và các cột.” Xem lại các bước rồi chọn **Thay bản nháp**. Kiểm tra có thêm INC-006. Nếu chưa rõ nên dùng mốc nào, bắt đầu một chat mới với “Lọc các sự cố chậm phản hồi, mình chưa rõ ngưỡng.” Trợ lý sẽ hỏi lại.
5. Bấm **Tạo workflow → Xác nhận nhiệm vụ → Dựng workflow → Kiểm thử hai bộ dữ liệu**. Kiểm tra **Mẫu ban đầu** và **Lượt mới**. Mở **Thử đổi một ô**, đổi thời gian của INC-006 thành 99 rồi chạy lại. Chọn **Bỏ thay đổi** để trở về số liệu gốc.
6. Chỉ **Duyệt bản thử → Áp dụng trong sandbox → Chạy và ghi bảng mẫu** mới sinh biên nhận. Chạy lại cùng dữ liệu và bản phát hành phải trả lại biên nhận trước đó. Sửa yêu cầu tạo phiên bản mới và loại bỏ kết quả kiểm thử, duyệt và biên nhận của phiên bản cũ.

Hai video còn lại minh họa tính hiệu có dấu theo lô và lấy ba nhà cung cấp có tổng đề nghị lớn nhất. Phần phân tích nhận ảnh và mốc thời gian. Tên file, tên ví dụ, mã kịch bản và kết quả kỳ vọng chỉ dùng ở phía giao diện và bài kiểm thử.

## Vừa nói chuyện vừa dựng nháp

1. Trên Chrome máy tính, mở [Recorder](https://atoms-vnpt.duckdns.org/?view=recorder&lang=vi) và [bảng thực hành](https://atoms-vnpt.duckdns.org/?view=recorder&sheet=incidents&lang=vi) ở hai tab. Chỉ dùng dữ liệu giả lập.
2. Chọn **Bắt đầu ghi**. Chia sẻ đúng tab bảng thực hành, cho phép mic và đợi **Đang truyền màn hình và mic**. Có thể thao tác ở cửa sổ khác mà không quay lại bấm mic từng lượt.
3. Trên bảng, chọn **Lọc**, nhập `15`, để trống dấu. Trong Recorder, kiểm tra **Bản nháp quy trình**. Khi chọn đúng nguồn và nhận ra thao tác, Sol hiện điều kiện còn thiếu dấu. PA có thể hỏi ngay trong lúc Sol đọc ảnh.
4. Trả lời “Chỉ lấy những dòng lớn hơn mười lăm phút, bỏ dòng bằng mười lăm”. Nếu PA đọc sai, nói rõ cả dấu và số. Khi có đính chính, xem lại cả dòng đính chính trước khi gửi. Chọn dấu `>`, bấm **Áp dụng**. Sau đó chọn **Sắp xếp**, giữ thứ tự giảm dần và bấm **Áp dụng**. Kiểm tra nháp có hai bước, lọc trước và sắp xếp sau. Nháp cập nhật bất đồng bộ nên có thể chậm vài giây so với tiếng nói.
5. Bấm **Dừng ghi**. Kiểm tra các ảnh đã chọn, ghi chú và tham số của nháp. Bật **Gửi kèm nháp** nếu muốn dùng lại các bước Sol đã dựng. Ô này tắt mặc định và chỉ hiện khi nháp đủ tham số, có ảnh để đối chiếu và Sol đã xử lý ảnh mới nhất. Bạn có thể bỏ nháp và chỉ gửi bằng chứng đã xem lại. Đồng ý rồi bấm **Phân tích bản ghi**. Bản nháp này vẫn phải qua bước xác nhận, dựng workflow và kiểm thử. Với ví dụ trên, mẫu ban đầu cần trả INC-004 rồi INC-001.
6. PA mặc định xem tab hoặc cửa sổ, trò chuyện và dựng nháp sau khi bạn chọn nguồn, cấp quyền mic. Không cần chọn model. Toàn màn hình chỉ ghi trên máy. **Tắt xem và thoại** dừng chia sẻ trực tiếp, giữ bản ghi cục bộ. **Tạm dừng** ngắt cả mic và gửi hình. Sau khi tiếp tục, chọn **Bật trợ lý** nếu muốn chia sẻ lại.

### Dữ liệu và giới hạn khi chạy song song

- [WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live) gửi trực tiếp video của một tab hoặc cửa sổ và tiếng mic đến GPT Live. Đồng thời trình duyệt chuyển tối đa 32 JPEG theo thay đổi cùng các đoạn phụ đề gần nhất qua dịch vụ Recorder để Sol kiểm tra. Chỉ dùng nguồn bạn được phép chia sẻ. Không thu âm hệ thống, lịch sử phím hay clipboard. Bỏ chọn ảnh sau khi dừng không thu hồi được dữ liệu đã gửi trực tiếp.
- Sol đọc ảnh rõ hơn, đối chiếu cột và skill với graph, cập nhật nháp, kiểm tra tham số và quan hệ ghép. Nó có thể đọc lại ảnh gần nhất sau lời trả lời. Khi có thay đổi mới, bộ kiểm tra loại phản hồi cũ. Nếu hết lượt ảnh, Live vẫn nhận video. Chọn lại các ảnh cần thiết khi xem lại.
- PA dùng [ngữ cảnh GPT Live](https://developers.openai.com/api/docs/guides/live-conversations) để báo giá trị Sol thấy. Với câu hỏi có chữ số khác giá trị Sol đọc, ứng dụng hiển thị thông báo và yêu cầu Live nói lại giá trị. Với sai sót về cột hoặc phép tính, Sol có thể gửi câu sửa theo ngữ nghĩa. Không đảm bảo phát hiện mọi trường hợp, đặc biệt nếu Live đọc số bằng chữ, người dùng ngắt lời hoặc đổi bước quá nhanh. So sánh ghi chú và điều kiện cuối với bảng nguồn.
- Nháp trực tiếp chỉ là gợi ý. Dịch vụ kiểm tra lại bằng chứng và graph tại thời điểm gửi. Nháp không đóng vai trò nhật ký thao tác, không được tự duyệt hay ghi kết quả.

## Hội thoại khi làm trên bảng mẫu

1. Mở riêng [bảng thực hành](https://atoms-vnpt.duckdns.org/?view=recorder&sheet=incidents&lang=vi) và chọn **Ghi thao tác**. Bấm **Bật hội thoại** trong lúc ghi và cho phép dùng mic. Bạn có thể trả lời hoặc ngắt lời PA mà không phải bấm mic ở từng lượt.
2. Trong bảng sự cố, chọn **Lọc** và nhập `15` vào ô giá trị trước khi chọn dấu. Đợi PA hỏi cách xử lý mốc 15 phút. Thử nói “Chỉ lấy những dòng lớn hơn mười lăm phút, không lấy trường hợp bằng mười lăm.” Kiểm tra dấu `>` rồi bấm **Áp dụng**. Hai dòng đúng là INC-001 và INC-004. Nếu lấy cả mốc 15 phút, cần dùng `>=` và có thêm INC-006.
3. **Tắt hội thoại** kết thúc riêng phần thoại. **Tạm dừng** tắt mic, giữ nguồn chia sẻ để tiếp tục ghi. Bấm **Bật hội thoại** nếu muốn trò chuyện lại sau khi tiếp tục. **Dừng ghi**, dừng chia sẻ từ trình duyệt hoặc bỏ bản ghi đều tắt mic và loa PA. Không tự kết nối lại khi mất mạng.
4. Kiểm tra phần **Ghi chú kèm bản ghi** trước khi đồng ý phân tích. Chỉ lời bạn nói được chép vào ghi chú. Có thể sửa hoặc xóa. Chú ý số, đơn vị, dấu và từ phủ định. Nếu ghi chú có số khác với số dùng khi lọc, tính toán hoặc giới hạn dòng, trang xem lại sẽ nêu cả hai và cho phép sửa. Phần này dùng một lượt chép trực tiếp, khác với kiểm tra âm thanh hai lượt của ghi âm từng câu. Chỉ các bước đã **Áp dụng** mới có trong nhật ký.

Với bảng mẫu, mic mặc định tắt. Bật hội thoại cho phép chuyển tiếng mic theo thời gian thực đến OpenAI qua dịch vụ Recorder. Với bảng mẫu, PA nhận tên nguồn, loại thao tác đã áp dụng, tên cột và các giá trị của câu hỏi sau khi bạn ngừng nhập. Không gửi các dòng dữ liệu, video, âm thanh hệ thống hoặc nội dung clipboard trong phiên thoại. Dịch vụ không ghi tệp mic. Bản chat và ghi chú ở trong tab cho tới khi bạn gửi phân tích hoặc bỏ bản ghi. Giới hạn quay 2 phút. Dùng dữ liệu giả lập.

Kênh thoại dùng [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-conversations) qua WebSocket với `gpt-realtime-2.1`, giọng AI Marin, chép lời [`gpt-transcribe`](https://developers.openai.com/api/reference/resources/realtime/subresources/sessions/methods/create). [Phát hiện giọng nói](https://developers.openai.com/api/docs/guides/realtime-vad) quyết định ranh giới lượt. Trước khi trả lời, PA đợi chép xong câu vừa nghe. Nếu có chữ số, PA dùng đúng văn bản hiện trên màn hình thay cho lần tự nghe âm thanh đó. Khi không chép được lời, PA hỏi lại. Cách này giúp giảm sai lệch giữa câu PA nói và ghi chú. Bản chép vẫn có thể sai. Xem [hướng dẫn viết chỉ dẫn hội thoại](https://developers.openai.com/api/docs/guides/voice-prompting). Khi bạn nói xen vào, trình duyệt ngắt phát và báo phần đã phát để bỏ âm thanh còn lại khỏi ngữ cảnh. Mỗi mã mở kênh dùng một lần trong 30 giây và chỉ dành cho cùng nguồn web trên máy cục bộ.

## Tự ghi thao tác

- **Quay tab khác.** Mở [bảng thực hành](https://atoms-vnpt.duckdns.org/?view=recorder&sheet=services&lang=vi) ở tab thứ hai hoặc chuẩn bị bảng dữ liệu giả lập. Quay về Skill Recorder, chọn **Bắt đầu ghi**. Chọn đúng tab cần quay trong hộp thoại trình duyệt, thực hiện các thao tác, sau đó dừng chia sẻ hoặc bấm **Dừng ghi**. [Trình duyệt yêu cầu cấp quyền cho từng lần quay](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia). Các nguồn có sẵn và [chuyển tab đang chia sẻ](https://developer.chrome.com/docs/web-platform/screen-sharing-controls) tùy thuộc trình duyệt và hệ điều hành.
- **Ghi kèm nhật ký.** Trong tab bảng thực hành riêng, bấm **Ghi thao tác kèm video** và chọn tab đó trong hộp chia sẻ. Chỉ các bước đã bấm **Áp dụng** mới vào nhật ký. Với ngưỡng số, thử nhập giá trị trước khi chọn dấu. PA hỏi cách xử lý dòng bằng ngưỡng. Bỏ chọn **Gửi kèm thao tác** để kiểm tra riêng video.
- **Dùng file.** Kéo hoặc chọn video MP4 hay WebM mà trình duyệt giải mã được, tối đa 50 MB và 2 phút. Chọn khung có cả tiêu đề bảng, công thức, điều kiện và kết quả. Có thể giữ video trên thiết bị bằng **Lưu video** trước khi gửi. Khi đã phân tích thành công hoặc hủy, bản video trong bộ nhớ tab được giải phóng.
- **Giọng nói.** Bấm mic để ghi âm. Khi bạn bấm ✓ hoặc hết 25 giây, ứng dụng tự gửi bản ghi cho OpenAI để chép lời. Lời nói được thêm vào cuối tin nhắn hoặc ghi chú đang soạn. Kiểm tra số và từ phủ định, sửa trực tiếp rồi tự bấm gửi. Bấm ✕ hoặc Esc trong lúc ghi để hủy mà không gửi âm thanh. Nếu chép lời thất bại, chọn **Thử chép lại** để dùng lại bản ghi. **Đọc bằng giọng AI** gửi câu trả lời cho OpenAI để tạo tiếng nói. Không dùng hội thoại để duyệt thay người dùng.
- **Việc lặp lại.** Chọn **Bật nhật ký**, thao tác trên bảng của mục này và chọn **Xong một lượt**. Lặp lại cùng bộ thao tác, kể cả tham số, để nhận gợi ý. Mở **Xem lại trước khi gửi** nếu muốn dạy trợ lý. Nhật ký lưu tối đa 40 lượt trong tab, tạm dừng khi tải lại. Có thể dừng và xóa. Bản thử nghiệm chưa quan sát hoạt động trong ngày ở ứng dụng khác.

### Dữ liệu, graph và giới hạn

Chỉ dùng dữ liệu giả lập. Video quay màn hình không kèm âm thanh. [Responses API](https://developers.openai.com/api/docs/guides/images-vision) nhận tối đa 12 ảnh JPEG đã chọn, nhật ký tùy chọn và lời nhắn. Model đọc hình độc lập trước khi lập kế hoạch. [Chép lời](https://developers.openai.com/api/docs/guides/speech-to-text) dùng `gpt-transcribe`. [Đọc bằng giọng AI](https://developers.openai.com/api/docs/guides/realtime-conversations) dùng `gpt-realtime-2.1`. Dùng khóa trên VM. Máy khách không nhận khóa. Khi trình duyệt hỗ trợ AudioWorklet, mic tạo WAV mono 24 kHz ngay trên thiết bị. Trình duyệt khác có thể dùng MediaRecorder. Khi bản chép WAV có chữ số, Realtime nghe lại âm thanh độc lập. Model này không nhận ngưỡng gợi ý hoặc bản chép đầu tiên. Nếu hai lượt nghe cho ra các số khác nhau, ứng dụng giữ nguyên bản nháp đến khi bạn chọn một câu. Bạn cũng có thể đóng lựa chọn và tự gõ. Khi dịch vụ kiểm tra không khả dụng, bạn vẫn sửa được lời đã chép trực tiếp trong ô nhập. Hai lượt nghe cùng kết quả vẫn có thể sai.

Mỗi lần lập, nộp, duyệt hoặc chạy quy trình đều đọc lại graph qua dịch vụ riêng chỉ nhận yêu cầu lấy danh mục. Bản công khai đọc bản chiếu cố định theo từng lần phát hành. Chỉ bước chuẩn bị khi phát hành và bộ đọc của bản SSH dùng hai truy vấn GET qua socket staging, tách khỏi tiến trình có khóa model. Chỉ đối chiếu node và cạnh đã cho phép với bản dữ liệu mô phỏng `ACB-20261222-v1`. API graph trả Neo4j khi khớp với phạm vi PostgreSQL, có thể trả PostgreSQL khi bản chiếu chưa đồng bộ. Xem **Nguồn và skill** để biết nguồn thực tế. Không chuyển tài liệu riêng cho model.

Phép ghép dùng liên kết `Skill:join@1 → Tool:join.keys@1` và quan hệ giữa bản ghi. Đầu ra yêu cầu `Skill:output@1 → Tool:results.show@1`. Các phép bảng `sheet.*` là các hàm được đăng ký trong sandbox. Dữ liệu ngoài tám bảng hoặc dịch vụ chưa cấp quyền cần connector riêng. Video chỉ giúp suy ra quy tắc. Không có thao tác bấm thay người dùng trên website khác. Factory dùng các bộ phận và điểm dừng LangGraph hiện có. Mỗi bước hợp lệ trở thành một nút trong đồ thị chạy bảng.

Mã phiên trình duyệt tách dữ liệu thử nghiệm. Server giữ tối đa 64 phiên chung, xóa sau sáu giờ không hoạt động hoặc khi khởi động lại. Chỉ giữ một bản nháp và một workflow mỗi phiên. Gõ tin nhắn mới từ trang ghi sẽ bắt đầu bản nháp mới. Mở **Bản nháp** để sửa tiếp. Khi hai tab cùng thao tác, tải lại nếu thấy cảnh báo phiên cũ. Bản nháp chỉ giữ quan sát, nội dung trao đổi, tham chiếu và thông số, không lưu video, ảnh hay bản ghi âm.

## Bài hóa đơn có hướng dẫn

Mở [bài hóa đơn](https://atoms-vnpt.duckdns.org/?view=recorder&recipe=invoice&lang=vi) từ cuối trang. Đây là bài cũ có giao diện chuyên biệt và bộ kiểm thử riêng.

1. Chọn **Bắt đầu ghi**, nhấn mã PO và số tiền trong tin nhắn HD-010, chọn **Tra PO** rồi nhập 0. Hoặc chọn **Dùng bản ghi mẫu** để phát lại đúng chuỗi thao tác này.
2. Khi trợ lý hỏi chiều tính, gõ “Hóa đơn trừ PO, chỉ lấy ngoại lệ.” Với **Sol · LIVE**, bấm gửi sẽ gọi model ở server bằng câu mẫu, tối đa ba câu trước đã che định danh và ngữ cảnh mô phỏng. Bấm **Sol · LIVE** để chuyển sang cục bộ. **Giọng mẫu** đưa lời thoại mẫu vào ô nhập mà không cần mic.
3. Chọn **Lưu dòng và dừng ghi** rồi xem lại quy tắc. Chọn **Tạo bản nháp → Xác nhận nhiệm vụ → Dựng workflow → Kiểm thử 6 hồ sơ**. Xem từng dòng, thử PO-008 hoặc đổi số tiền PO-014. Kết quả chỉ là bản thử đến khi bấm **Duyệt bản thử → Áp dụng tại bàn mẫu → Chạy agent**.
4. Chọn **Sửa bản ghi**, đổi chiều và giữ mọi dòng. Sau khi thử lại, PO-008 chuyển từ +80.000 ₫ sang −80.000 ₫. Phải duyệt lại trước khi áp dụng. Dùng **Ghi mới** để bắt đầu ví dụ khác.

Riêng bài hóa đơn, mỗi hồ sơ trình duyệt giữ một mã phiên cục bộ, gắn với một job test ở bộ nhớ server. Dữ liệu job bị thay khi gửi bản nháp mới, sau sáu giờ không hoạt động, khi vượt giới hạn 96 phiên hoặc khi tiến trình khởi động lại. Các thao tác chưa gửi và lịch sử hội thoại trên trang recorder chỉ ở trong bộ nhớ của tab. Nút quay video tùy chọn chỉ nhận một tab, không âm thanh, tự dừng sau 90 giây. Không có tải video lên, không phân tích hình ảnh hoặc chạy nền ngoài vùng thực hành. Gợi ý theo ngày lấy từ tập sự kiện mô phỏng.

## Triển khai

Bản công khai theo [runbook GCP](gcp.md#pa-và-skill-recorder-công-khai). Các bước sau dành riêng cho bản thử qua SSH.

### Bản SSH

[Hợp đồng HTTP](../../contracts/recorder.md) · [Mã điều phối](../../backend/src/factory/sovereign/recorder.py) · [Cấu hình mẫu](../../infra/atomix/recorder.yaml)

- Dùng checkout đã xác minh tại `/srv/vnpt-agent-factory` trên `phuoc-web-vm`. Tài khoản triển khai là `dev-phuoc`. Giữ checkout trên `main` sạch. Các build nhánh thử dùng snapshot trong `qa/recorder-<sha256>`, không đổi nhánh đang được timer theo dõi.
- Với phiên bản này, trên branch làm việc xuất bản chênh lệch bằng Git, chỉ lấy đường dẫn của tính năng. Mốc của bản trình duyệt đầu tiên là `76746204bd45c5f41e412daa2dc97363855258da`. Bản tự do dùng checkout `66c9a4b` và giữ cấu hình test tại `7674620`. Nếu main thay đổi, rà soát và đồng bộ lại mốc trước khi phát hành. Với main từ `d6845c2`, thêm `scripts/recorder-test` vào danh sách của `git archive` vì tệp này đã có ở mốc gốc. Khi chỉ đổi mốc để chạy QA, đối chiếu đầy đủ thư mục snapshot với bản đang chạy bằng `diff -qr` trước khi thử. Chuyển patch qua SSH đã xác minh vào `qa/pa-<sha256>.patch`. Giữ tài liệu, tệp người dùng, khóa và tệp môi trường ngoài patch.
- Kiểm tra danh sách tệp rồi xuất patch cho lần chạy lại bản tự do bằng Git. Đặt thư mục tạm bên ngoài repo. Phần thứ hai khôi phục các tệp nền của riêng snapshot test để tách thay đổi ở bản công khai. Dùng SHA-256 của nội dung đã ghép để đối chiếu trên VM.

```bash
git diff --binary 66c9a4b HEAD -- backend frontend contracts/recorder.md infra/atomix/recorder.yaml infra/atomix/recorder.sources.yaml infra/nginx/recorder.inc scripts/vnpt-gcp scripts/recorder-test tests/e2e > "$tmp/recorder.patch"
git diff --binary 66c9a4b 7674620 -- .dockerignore assets fixtures/calendars contracts infra ':!contracts/recorder.md' ':!infra/atomix/recorder.yaml' ':!infra/atomix/recorder.sources.yaml' ':!infra/nginx/recorder.inc' >> "$tmp/recorder.patch"
```
- Các lệnh dưới đây chạy trên VM trong thư mục dự án sau khi đặt `h` bằng SHA-256 của patch đã duyệt. Chỉ dùng với nguồn đã rà soát, đích snapshot mới và bộ test 8104 đã khởi tạo. Dùng lại image cùng nguồn nếu hash phần thực thi không đổi. Chỉ container recorder và bài thử âm thanh được cấp khóa qua tệp trên VM. Không truyền giá trị qua CLI.

```bash
set -euo pipefail
umask 077
test "$(hostname -s)" = phuoc-web-vm
test "$(id -un)" = dev-phuoc
test "$(pwd -P)" = /srv/vnpt-agent-factory
test "$(git rev-parse HEAD)" = 66c9a4bb78bc657781ca512a58aa92ad8065f416
[[ "$h" =~ ^[a-f0-9]{64}$ ]]
echo "$h  qa/pa-$h.patch" | sha256sum --check -
path="qa/recorder-$h"
mkdir -m 700 "$path"
git archive HEAD -- .dockerignore backend frontend assets infra contracts fixtures/calendars tests scripts/vnpt-gcp scripts/recorder-test | tar -xf - -C "$path"
git apply --directory="$path" "qa/pa-$h.patch"
install -m 700 "$path/scripts/vnpt-gcp" "qa/vnpt-gcp-$h"
git rev-parse HEAD > "$path.base"
for step in api compat web display-tools deploy ux free workspace chatcheck extension examples surface learn qa regression; do
  bash "qa/vnpt-gcp-$h" "recorder-$step" "$h"
done
```

`recorder-ux` kiểm tra đường vào cho khách, Workspace trống, dạy bằng bảng và công thức, phiên riêng, duyệt và lịch sử của nhiều agent. Khi được phép dùng model thật với dữ liệu mô phỏng, `recorder-uxlive` kiểm tra thêm đường đi từ demo, hội thoại, video và thao tác thủ công qua Factory, lưu, chạy và xem lại kết quả.

Khi chỉ thay giao diện, sau khi build và kiểm thử cả hai image, dùng bước `refresh-web` thay cho `deploy` trên 8104. Lệnh kiểm tra phiên bản web đang chạy, mã backend, hai tệp cấu hình Recorder, tình trạng dịch vụ, từng lớp và cấu hình image API. Nếu có sai khác, bước này dừng trước khi thay web. Cách cập nhật này giữ nguyên dịch vụ Recorder và đồ thị, nên phiên ghi và bản nháp đang mở vẫn còn trên server. Tải lại web sau khi hoàn tất lượt thao tác đang dở để nhận giao diện mới.

`recorder-chatcheck` kiểm tra giao diện và bộ nhớ bằng phản hồi giả trong Chrome. `recorder-conversation` chạy thêm các kịch bản dùng Sol thật trên Canvas, Recorder và màn hình Duyệt với dữ liệu mô phỏng.

`recorder-extension` kiểm tra tệp ZIP tải từ web, ghi biểu mẫu và chạy lại với hai dòng dữ liệu. Khi được phép gọi model thật, chạy thêm `recorder-extensionlive` để kiểm tra quyền tạm thời trên hai tab HTTPS mô phỏng và ghép kết quả Factory đã có biên nhận. Bộ kiểm thử dùng hồ sơ Chrome tạm trên VM và lệnh [Extensions.triggerAction](https://chromedevtools.github.io/devtools-protocol/tot/Extensions/#method-triggerAction).

`recorder-examples` quay 3 clip từ thao tác thật trên dữ liệu giả lập trong Chromium ở VM và kiểm tra byte tải xuống. Các video ở thư mục test trên VM, nằm ngoài Git và image. Khi được phép gọi model thật, chạy thêm các bước `speech`, `dictation`, `learnlive`, `adversarial`, `live` theo thứ tự bằng cùng lệnh. Bước speech tạo các WAV tiếng Việt và tiếng Anh tổng hợp. Bước dictation phát lại từng tệp qua thiết bị mic thử của Chromium. Nếu cần kiểm tra lại một tệp mô phỏng từng gây lỗi, đặt bản sao đã đối chiếu SHA-256 ở `evidence/recorder/<mã>/voice-repro.wav`. Bước learnlive còn kiểm tra ngưỡng nhận dạng qua các dòng kết quả thực tế. Kiểm tra log và ảnh trong `evidence/recorder/<sha256>`. Khi quay về phiên bản recorder trước, dùng lệnh `recorder-deploy` với snapshot cũ còn đủ image đã kiểm tra và cùng mốc main. Khi quay về demo test tiêu chuẩn, dùng `test-stack` theo runbook GCP rồi dừng riêng dịch vụ recorder và pa_graph của test. Không chạm vào dữ liệu hoặc container của dự án khác.

## Cách kiểm tra phần hội thoại

Chạy `recorder-display-tools` để dựng image QA riêng có Openbox và [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) trên màn hình ảo. Sau đó chạy `recorder-surface` để kiểm tra tab, cửa sổ và toàn màn hình. Dùng cùng image QA khi chạy `recorder-learn` và `recorder-realtime`. Để kiểm tra thoại cần cho phép gọi OpenAI với dữ liệu giả lập. Chạy `recorder-speech` tạo WAV mẫu, `recorder-voicecheck` tạo câu trả lời và thử hội thoại với model, rồi `recorder-realtime` để thử trong trình duyệt. Dùng `recorder-dialogue` để thử riêng luồng tiếng Việt có ngắt lời, yêu cầu câu hỏi và tiếng nói mới sau khi nhập ngưỡng. Dùng `recorder-devices` để kiểm tra riêng vòng đời thiết bị. Tất cả dùng cùng đối số SHA-256 qua driver như trên. Với chế độ quan sát, chạy `recorder-livecheck` để thử GPT Live với luồng mic im lặng. Khi cần so sánh chính xác nhiều build, dùng cùng bộ WAV tổng hợp đã kiểm chứng trong thư mục bằng chứng trên VM.

### Kiểm tra giao diện mặc định

Chạy `recorder-default` để kiểm tra tab, cửa sổ, quyền mic, tạm dừng, bàn phím và hai ngôn ngữ. Dùng `recorder-surface` để kiểm tra bản ghi cục bộ trên cả ba loại nguồn. Chạy `recorder-corrected` với WAV tổng hợp từ `recorder-voicecheck` để kiểm tra toàn bộ luồng có đính chính, nháp và Factory. Bài này dùng model thật trên dữ liệu giả lập.

### So sánh của bản cũ

Các bài so sánh cần bộ chọn đã ẩn trên giao diện mới. Muốn tái hiện `recorder-sight`, `recorder-rtc`, `recorder-compare`, `recorder-digits` hoặc `recorder-triad`, dùng phiên bản có bộ chọn tại commit `e70234f` cùng bộ kiểm thử của phiên bản đó.

#### Đo ba chế độ

Trên cùng snapshot chạy `recorder-triad` để so ba chế độ với cùng kích thước giao diện, mic tổng hợp và các thao tác giống nhau. Mỗi tình huống dùng ba phiên Chrome riêng và thay đổi thứ tự. Các dòng `MEASURE` chứa thời điểm phát tiếng, nội dung câu hỏi, kết quả Sol và kích thước nguồn, ảnh và luồng H.264. Các dòng `OUTPUT` ghi kết quả kiểm tra tiêu đề WebM, codec và kích thước giải mã từ các phần dữ liệu MediaRecorder trong trình duyệt. Không lưu video thực của người dùng.

`recorder-parallel` cần `voice-answer.wav` từ `recorder-voicecheck`. Kiểm tra trả lời bằng tiếng Việt, nháp nhiều bước, xác nhận riêng và chạy trên hai bộ dữ liệu. Một bài riêng yêu cầu Live chủ ý đọc sai một số để thử đường đính chính. Bài `recorder-corrected` dùng cùng WAV để kiểm tra lời đính chính đi kèm câu trả lời đến lúc dựng workflow. Loại các bài này và lần thử ô chữ nhỏ khỏi số liệu so sánh. Các bài dùng model thật, chỉ chạy với dữ liệu mô phỏng trên server test.

#### So sánh WebRTC và chế độ gửi ảnh

Trên VM đã xác minh và cùng snapshot, chạy `recorder-compare` để đo từng cặp bằng Chrome. Chạy `recorder-digits` để thử riêng các ngưỡng 23, 42, 68 với ảnh đối chứng ô nhập. Chạy `recorder-rtc` với WAV của `recorder-voicecheck` để thử thêm phần trả lời bằng tiếng Việt và dựng bản nháp ở cả hai chế độ. Các lệnh này gọi model thật và có tính phí. Chỉ dùng màn hình và tiếng nói giả lập của [bài thử](../../tests/e2e/pa-webrtc.spec.ts).

Đọc các dòng `MEASURE` và tệp `ab-*.json` trong thư mục bằng chứng. Đối chiếu câu nói với màn hình, kiểm tra cả lần im lặng sai và lần nói thừa. `firstMs` tính từ lúc sửa xong đến khi Web Audio nhận tiếng vượt ngưỡng. `connectionMs` đo riêng từ nút quay đến khi kết nối sẵn sàng, gồm cả thời gian trình duyệt tự chọn nguồn. Kiểm tra `micPackets` và `videoPackets` trên WebRTC. Mic giả lập cần nguồn âm chạy liên tục kể cả trước lúc phát câu trả lời. Không dùng số gói nhận làm mốc bắt đầu nghe tiếng.

[OpenAI Agents SDK](https://openai.github.io/openai-agents-python/handoffs/) và [ví dụ lọc ngữ cảnh](https://github.com/openai/openai-agents-python/blob/main/examples/handoffs/message_filter.py) gợi ý giới hạn dữ kiện chuyển sang tác vụ tiếp theo. [Browser Use](https://docs.browser-use.com/open-source/all-parameters) và [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) là tham chiếu cho hợp đồng đầu ra. [Prompt của Aider](https://github.com/Aider-AI/aider/blob/main/aider/coders/base_prompts.py) và [Harness engineering](https://openai.com/index/harness-engineering/) giúp tách phạm vi đề nghị của model khỏi quyền thay đổi trạng thái của phần mềm.

Kiểm tra câu trả lời cùng đầu ra từng dòng qua [video, hội thoại và giọng nói](../../tests/e2e/pa-learning.spec.ts), [bảng độc lập và bằng chứng kết hợp](../../tests/e2e/pa-independent.spec.ts) và [bài hóa đơn](../../tests/e2e/recorder.spec.ts). Model chỉ đề nghị thao tác trong danh mục. Máy chủ kiểm tra bằng chứng, tham số, kiểu cột, đường ghép và phiên bản trước khi dựng đồ thị. Một câu nghe tự nhiên vẫn có thể chọn nhầm dấu hoặc loại mất dòng cần kiểm tra.
