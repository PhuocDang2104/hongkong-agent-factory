# Ghi và chạy agent trên trình duyệt

Dùng Chrome máy tính phiên bản 116 trở lên. Tải đúng bản cho địa chỉ Studio đang mở. Tiện ích cài từ máy thử cổng 8104 chỉ hoạt động với bản SSH. Mọi ví dụ đều dùng dữ liệu mô phỏng. Chỉ mở các biểu mẫu thử nghiệm mà bạn có quyền thao tác.

## Cài một lần trên mỗi hồ sơ Chrome

1. Mở Agent web (`/?view=recorder&tool=browser&lang=vi`). Tải atoms-recorder.zip (`/downloads/atoms-recorder.zip`) ngay trên trang và giải nén vào thư mục cố định.
2. Mở `chrome://extensions`, bật **Developer mode**, bấm **Load unpacked** và chọn thư mục chứa `manifest.json`. Ghim **ATOMS Skill Recorder** lên thanh công cụ. Xem [hướng dẫn cài bản giải nén của Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world).
3. Trở lại tab Agent web. Chờ trạng thái **Đã kết nối tiện ích**. Nếu chưa kết nối, bấm **Kiểm tra lại**. Xác nhận tab này và tiện ích ở cùng hồ sơ Chrome. Khi cập nhật thủ công, thay nội dung thư mục cũ, bấm nút tải lại tiện ích trong Chrome rồi làm mới các tab liên quan.

Pip dùng tiện ích từ phiên bản 1.1 để biết trình duyệt đã kết nối, có bản ghi hoặc đang bận. Tab trợ lý chỉ được hỏi trạng thái tổng quát. Nếu đang dùng phiên bản cũ, tải lại ZIP từ đúng Studio, cập nhật thư mục cài, tải lại tiện ích và làm mới tab. Bản ghi thuộc về tiện ích và nguồn Studio hiện tại. Không gỡ tiện ích khi còn cần bản ghi đã lưu.

Trang chỉ tải tệp và nhận trạng thái. Việc cài, gỡ và cấp quyền đều do người dùng thực hiện. Nếu chính sách của máy chặn cài bản giải nén, dùng máy thử nghiệm được phép hoặc dùng chế độ quay màn hình trong Skill Recorder.

## Iframe, Shadow DOM và chạy lại từ phiên bản 2.3

Trang chính bao gồm iframe cùng nguồn và các vùng Shadow DOM mở, kể cả khi lồng nhau. Khi ghi hoặc phát lại, tiện ích nhận diện cả vùng chứa và ô nhập. Mỗi lượt gắn với tài liệu đã chọn. Nếu trang thay iframe giữa lúc duyệt và ghi, hãy kiểm tra các ô rồi cấp quyền lại.

Với **Thao tác trực tiếp** hoặc agent Factory điền biểu mẫu, nếu trang có iframe khác nguồn, chọn khung theo tên miền trong cửa sổ tiện ích trước khi cấp quyền. Tiện ích chỉ dùng khung con trực tiếp đã chọn ở chế độ DOM. Với HTTPS, Chrome có thể hỏi quyền truy cập trang đó. Quyền trang do Chrome quản lý riêng trong phần cài đặt tiện ích. Để dừng dùng một tác vụ đã cấp quyền, bấm **Thu hồi quyền đã cấp cho tab này**. Khung chuyển hướng, khung sandbox và Shadow DOM đóng nằm ngoài phạm vi này.

Để thử dùng lại mapping, mở một tab chứa `Team: Ops · Status: Ready` và một biểu mẫu có nhãn Team và Status. Yêu cầu sao chép hai trường, chọn **Cho phép và chạy trong phiên này**, rồi thay tin nguồn bằng `Team: East · Status: Pending` và chạy lại. Tiện ích đọc lại dữ liệu và dùng liên kết đã xác minh. Với bảng, khóa dòng mới phải khớp duy nhất. Câu tự do hoặc thay đổi bố cục có thể cần model phân tích lại. Lệnh cố định cũng có thể điền lại biểu mẫu đã xóa trắng.

Factory có thể dùng lại liên kết các cột đầu ra API với ô trên biểu mẫu trong 8 phút sau lần chạy đã xác minh. Mỗi lượt vẫn đọc lại nguồn. Bản ghi độc lập dùng cách ghép cột do người dùng chọn khi lưu.

## Nhận diện ô nâng cao từ phiên bản 2.2

Chrome yêu cầu quyền [debugger](https://developer.chrome.com/docs/extensions/reference/api/debugger) lúc cài đặt. Tiện ích mặc định dùng DOM và đợi trang ổn định sau mỗi lần điền. Với ô chỉ có nhãn `title` hoặc vùng nhập văn bản có `role="textbox"`, chọn **Dùng trình gỡ lỗi Chrome (CDP)** trong cửa sổ tiện ích trên tab đích trước khi cho phép agent chạy. Tùy chọn này áp dụng cho Thao tác trực tiếp và agent Factory điền biểu mẫu.

Chrome hiện thanh thông báo trong lúc tiện ích đọc thông tin hỗ trợ tiếp cận hoặc nhập liệu. Tiện ích ngắt kết nối sau mỗi đợt đọc và ghi. Nếu đã duyệt theo phiên, lựa chọn CDP gắn với tab và tác vụ đó. Để đổi chế độ, thu hồi quyền trên tab rồi chạy lại. Khi gặp lỗi, xem lại các ô đã điền trước khi chạy tiếp.

## Cấp quyền một lần từ phiên bản 2.1

1. Từ Pip, chạy agent đã lưu. Với **Thao tác trực tiếp**, nhập yêu cầu và chọn **Bắt đầu phiên**.
2. Nếu cần đọc từ tab khác, chọn tab nguồn bằng biểu tượng ATOMS trên thanh công cụ. Trên tab cuối, thường là tab đích, chọn **Cho phép và chạy trong phiên này**. Kiểm tra đúng tác vụ, đúng trang và chỉ dùng dữ liệu mẫu. Nội dung trên trang có thể được gửi tới compatibility API và trang đích có thể tự lưu khi agent điền.
3. Giữ nguyên các tab, đổi dữ liệu rồi bấm **Chạy lại** trong Studio. Với thao tác trực tiếp, giữ nguyên lời nhắn và chế độ nguồn rồi bấm **Bắt đầu phiên**. Agent sẽ đọc lại trang. Bản ghi đã chia sẻ với Factory vẫn phải còn hiệu lực. Kết quả xác minh là giá trị đọc lại trên trang. Hãy kiểm tra riêng trạng thái lưu của ứng dụng.
4. Mở tiện ích trên tab đã chọn và bấm **Thu hồi quyền đã cấp cho tab này** để gỡ các quyền liên quan. Đóng hoặc tải lại tab dữ liệu, đổi trang, đổi hồ sơ hay khởi động lại Chrome cũng khiến quyền cũ không dùng lại được. Muốn duyệt từng lần, chọn nút phụ thay cho cấp quyền trong phiên.

Mỗi lượt vẫn do người dùng khởi động. Tác vụ trong Factory có tối đa 16 bước quan sát và 8 phút cho một lượt. Thao tác trực tiếp có 5 phút. Các bước phê duyệt nghiệp vụ trong Canvas hoặc Enterprise vẫn giữ nguyên. Chrome có thể cần người dùng chọn từng tab theo cơ chế [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab). Quyền sử dụng lại được lưu trong [bộ nhớ phiên của tiện ích](https://developer.chrome.com/docs/extensions/reference/api/storage#property-session).

## Điền trực tiếp và duyệt thủ công từ phiên bản 1.2

Trên bản thử nghiệm SSH, mở [Agent web trên 8104](http://127.0.0.1:8104/?view=recorder&tool=browser&lang=vi) và tải [ZIP cùng bản](http://127.0.0.1:8104/downloads/atoms-recorder.zip). Nếu đã cài bản cũ, giải nén đè vào đúng thư mục đã cài rồi bấm tải lại tiện ích và làm mới Studio.

1. Từ Pip, bấm **Thao tác trực tiếp trên web** để chuyển lời nhắn sang Agent web. Hoặc mở Agent web và bấm **Dùng yêu cầu mẫu**. Kiểm tra yêu cầu rồi bấm **Bắt đầu phiên**.
2. Mở **Tin Zalo mẫu**. Bấm biểu tượng ATOMS trên thanh công cụ Chrome rồi **Đọc tab nguồn**. Có thể thêm một tin mẫu khác trước khi đọc.
3. Từ Agent web mở **Bảng Excel mẫu** trong tab khác, bấm ATOMS rồi **Đọc tab đích**. Hai trang này chỉ mô phỏng dữ liệu và biểu mẫu web, không đăng nhập dịch vụ bên ngoài.
4. Về Agent web, bỏ chọn đoạn không liên quan, kiểm tra các ô và bấm **Đề xuất thay đổi**. Chỉ gửi dữ liệu mẫu. Đề xuất phải khớp dòng có tên mặt hàng và giữ nguyên các ô khác.
5. Tại tab bảng, mở ATOMS và kiểm tra các thay đổi trước khi bấm **Áp dụng trên tab này**. Tiện ích đọc lại giá trị sau khi ghi. Nếu không xác minh được, kiểm tra cả bảng trước khi thử tiếp. Một trang có thể tự lưu ngay sau khi nhập.

Chọn **Dùng lời nhắn** nếu đã có giá trị ngay trong yêu cầu. Khi đó chỉ cần chọn tab đích. Mỗi phiên kéo dài tối đa 5 phút. Phiên hỗ trợ tối đa 24 đoạn nguồn, 64 ô có nhãn và 8 thay đổi. Mỗi thay đổi cần giá trị có trong yêu cầu hoặc văn bản nguồn. Đối với bảng, cần một khóa nhận diện dòng duy nhất, ví dụ mã mặt hàng. Nếu tên trùng nhau, cung cấp mã hoặc làm rõ dữ liệu trước khi bắt đầu lại.

Tiện ích hỗ trợ ô nhập văn bản, danh sách chọn và ô bảng cho phép sửa trực tiếp trong phạm vi đã cấp quyền. Với giao diện vẽ bằng canvas hoặc ứng dụng desktop, dùng chia sẻ màn hình để dạy quy trình hoặc dùng dữ liệu mẫu trong Studio.

## Ghi mẫu rồi phát lại trong ba tab

1. Ở tab A **Agent web**, bấm **Ghi thao tác mới** rồi **Mở phiếu mẫu ở tab mới**. Trên tab B, bấm biểu tượng ATOMS rồi **Ghi trên tab này**.
2. Điền mã `MANUAL-01`, giá trị `15`, chọn nhóm **Dữ liệu**, đánh dấu **Ưu tiên** rồi bấm **Xem trước phiếu**. Rời ô nhập để trình duyệt phát sự kiện thay đổi. Bấm **Dừng** ở góc dưới hoặc trong tab A.
3. Về tab A, xem lại 5 bước và đặt tên agent. Chọn **REST JSON**. Ghép **Mã tham chiếu** với `code` và **Giá trị** với `acknowledged`. Giữ nguyên lựa chọn và ô đánh dấu. Bấm **Tạo agent**. Cũng có thể dùng toàn bộ giá trị đã ghi nếu chọn **Giữ nguyên dữ liệu mẫu**.
4. Chọn dòng 4, kiểm tra `INC-004` và `25`, bấm **Chạy ở tab khác**. Mở phiếu mẫu lần nữa thành tab C, mở ATOMS tại đó, đọc các giá trị thực tế rồi bấm **Chạy trên tab này**. Agent tự thực hiện các bước còn lại. Phiếu phải hiển thị **INC-004 · 25 · Dữ liệu · Ưu tiên**. Kiểm tra số bước thành công trên tab A.
5. Tải lại phiếu C, đổi sang dòng 2 ở A và chạy lại. Lần này kết quả là **INC-002 · 6 · Dữ liệu · Ưu tiên**. Có thể xóa agent đã lưu bằng nút **Xóa**.

## Nối với workflow của Personal Assistant

Tạo và kiểm thử workflow trong Skill Recorder như trước. Duyệt, áp dụng trong sandbox, sau đó bấm **Chạy và ghi bảng mẫu**. Khi có biên nhận, mở **Agent trình duyệt** ở cuối trang. Ghi một lần cách điền trang đích. Chọn **Kết quả Factory đã áp dụng**, đối chiếu các cột và tạo agent. Kết quả dùng được trong phiên Studio hiện tại. Một bản nháp hay kết quả chạy trước khi duyệt chưa đủ điều kiện.

Các bước DOM đến từ bản ghi người dùng duyệt. LangGraph chuẩn bị giá trị cho từng bước từ dòng đã chọn. Video hay lời nhắc riêng lẻ không cấp quyền cho mô hình điều khiển tab. Khi đổi dữ liệu, chọn **Đọc lại nguồn** rồi xem lại. Nếu định nghĩa workflow, nguồn hoặc cột thay đổi, tạo lại agent.

## Nguồn API chỉ đọc

| Nguồn | Dữ liệu mô phỏng có sẵn | Hợp đồng nếu quản trị viên cấu hình |
| --- | --- | --- |
| REST JSON | Sự cố dịch vụ | GET HTTPS trả mảng bản ghi phẳng hoặc đối tượng có trường `items` |
| Google Sheets | Đơn mua và hóa đơn | [Sheets API values.get](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get) trả ma trận `values` có hàng tiêu đề |
| Excel | Tổng hợp các lô | [Microsoft Graph worksheet range](https://learn.microsoft.com/en-us/graph/api/worksheet-range?view=graph-rest-1.0) trả ma trận `values` có hàng tiêu đề |

Các cột mẫu có hậu tố `_kVND` dùng đơn vị nghìn đồng. Chẳng hạn HD-008 có `billed_kVND = 240080` và `amount_kVND = 240000`, tức hóa đơn cao hơn PO-008 80.000 đồng. Tên cột không được trùng. Giới hạn mỗi lần đọc là 50 dòng dữ liệu, 40 cột, 160 ký tự mỗi ô và 256 KiB mỗi phản hồi. Chuỗi giống thông tin xác thực hay mã cá nhân có thể bị từ chối. Nguồn REST nhận chuỗi, số hoặc giá trị logic đơn giản. Không dùng đối tượng lồng nhau hoặc ô null. Dùng số hoặc chuỗi cho cột sẽ ghép.

Trên domain công khai, cả ba nguồn chỉ dùng API nội bộ `pa_graph` và hiện nhãn **API mô phỏng**. Riêng trên bản SSH, để thử với một dịch vụ đã được cấp phép chứa dữ liệu giả, quản trị viên có thể đặt JSON ngoài Git tại `/srv/vnpt-agent-factory/deploy/vnpt-factory-test/secrets/browser_sources` trước khi chạy `recorder-deploy`. Chỉ tài khoản triển khai và tiến trình recorder cần đọc tệp này. Dùng tệp thường, có nội dung và quyền đọc tối thiểu. Overlay [recorder.sources.yaml](../../infra/atomix/recorder.sources.yaml) chỉ gắn tệp vào recorder ở `/run/secrets/browser_sources`.

- Khóa `rest` chứa `url` HTTPS cố định và trường `bearer` nếu cần. Không đặt thông tin xác thực trong URL. Không theo chuyển hướng.
- Khóa `sheets` hoặc `excel` chứa `document` (spreadsheet ID hoặc drive item ID), `sheet` (tên trang), `range` (ví dụ `A1:D7`) và `bearer` chỉ có quyền đọc. Excel dùng đường dẫn `/me/drive`.
- Nguồn không được khai báo tiếp tục dùng dữ liệu mô phỏng. Nguồn đã cấu hình báo lỗi nếu đọc thất bại. Chưa có OAuth cho từng người dùng hoặc tự làm mới token. Mỗi cấu hình áp dụng chung cho người có quyền vào server test. Không đặt token trong frontend, ZIP, log, ảnh hay tài liệu.

## Quyền và giới hạn

Tiện ích dùng [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) và [chrome.scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting). Tiện ích công khai chỉ kết nối với Recorder tại `https://$ATOMS_STUDIO_HOST`. [Bản SSH](recorder.md) dùng tiện ích khác dành cho localhost và 127.0.0.1 tại cổng 8104 hoặc 8080. Cùng một hồ sơ Chrome có thể dùng nhiều cửa sổ. Khi phát lại bản ghi, tab đích phải khác tab nguồn và cùng giao thức, máy chủ, cổng, đường dẫn. Chế độ điền trực tiếp có thể dùng hai trang khác tên miền khi bạn cấp quyền riêng trên mỗi tab. Kiểm tra đúng bản ghi nghiệp vụ ở tab đích vì URL có thể khác phần truy vấn.

- Mỗi lần ghi tối đa 40 bước trong 2 phút trên tab đã chọn, gồm iframe cùng nguồn và Shadow DOM mở. Hỗ trợ ô nhập, chọn đơn, checkbox, radio và nút thông thường có tên nhận diện được. Điều hướng sẽ dừng phiên.
- Bản ghi chờ duyệt ở bộ nhớ phiên. Tối đa 12 agent cho mỗi địa chỉ Studio trong bộ nhớ cục bộ của tiện ích. Tránh đổi qua lại giữa `localhost` và `127.0.0.1`. Không ghi phím, mật khẩu hay toàn bộ nội dung trang. Bộ lọc trường nhạy cảm có giới hạn, chỉ dùng dữ liệu giả. Tên ô và giá trị được hiển thị trên web để duyệt. API chuẩn bị chỉ nhận loại thao tác, cột đã ghép, số dòng và các mã tham chiếu.
- Hủy hoặc dừng từ Studio, cửa sổ tiện ích hoặc nút nổi. Agent dừng nếu ô bị đổi, trùng, vô hiệu hóa hoặc không còn tìm thấy. Kiểm tra phần đã chạy trước khi thử lại. Số bước hoàn thành xác nhận thao tác trên DOM. Trạng thái lưu ở hệ thống đích cần được kiểm tra riêng.
