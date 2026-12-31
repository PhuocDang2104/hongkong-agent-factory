# ATOMS · Nghiệp vụ, kiểm thử và khả năng thực thi

**Phạm vi ngày 27/12/2026** · Đối chiếu lịch sử Git ngày 26/12 theo giờ Việt Nam, bản khôi phục `0bf98a4` và nhánh `codex/browser-session-consent`. Thử trên cụm SSH 8104 với dữ liệu tổng hợp. Không có thao tác trên tài khoản Zalo, Microsoft, SAP hoặc Gmail thật.

**Kết luận** · Có hồi quy nghiệp vụ tại `f945b92`. Khi đổi hai ví dụ để khớp với khả năng hiện có, mình đã sửa cả tiêu chí kiểm thử. Bộ test mới chấp nhận phiên bản rút gọn và từ chối một số dấu hiệu của yêu cầu gốc. Việc này làm mất cảnh báo đáng lẽ phải xuất hiện. Không thể dùng kết quả xanh đó để kết luận hai nghiệp vụ đạt. Lịch sử Git chứng minh tác động, không chứng minh động cơ.

**Kết quả cần phân biệt** · Khôi phục nguyên văn 2/2 đề tiếng Việt và 2/2 bản tiếng Anh. Ở lần kiểm tra cuối, 4/4 tổ hợp đề mẫu và hồ sơ chạy được khi người dùng chọn phạm vi một lượt. Cả 3/3 ca cấp quyền theo phiên đạt. Số đề đạt toàn bộ yêu cầu nền là **0/2**. Bằng chứng bên dưới tách riêng từng mức.

## 1. Đối chiếu từng yêu cầu

Đọc [hai bản gốc của An Hoài Thái](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/b7ad2bed8f6a5987545320d92053b4a23af17452/frontend/src/features/studio/mirror/sampleActivity.ts#L25-L135), [bản bị thu hẹp](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/frontend/src/features/studio/mirror/sampleActivity.ts#L24-L71) và [diff của commit](https://github.com/PhuocDang2104/hongkong-agent-factory/commit/f945b9216e1f915e366f16ffd7bd241e79712647). Cả hai ngôn ngữ đều bị ảnh hưởng. Hai tên tệp vẫn xuất hiện ở bản rút gọn nên chỉ nhìn tên tác vụ rất dễ bỏ sót thay đổi.

### P1 · Cập nhật tiến độ mua sắm

| Tiêu chí gốc | Sau f945b92 | Mức hiện tại trên 8104 |
|---|---|---|
| Theo dõi tin mới trong nhóm Zalo Mua sắm IT, bỏ tin ngoài phạm vi | Người dùng tự đọc hoặc tự dán tin | Chưa có cơ chế kích hoạt nền hoặc hàng đợi sự kiện. Có thể đọc tin hiển thị khi người dùng chạy |
| Tách tên hàng, tiến độ, người phụ trách. Tìm đúng dòng Excel theo tên | Khách tự nhập ba trường, tài khoản có chức năng trích văn bản tạo bảng đề xuất | Đã kiểm tra khớp dòng trên trang mẫu. Chưa kiểm chứng Zalo Web và Excel Online thật |
| Ghi F và G, giữ nguyên phần không được nhắc tới | Người dùng tự chép sang Excel | Đã chứng minh trên DOM mẫu với dữ liệu mới và các ô ngoài phạm vi. Cần thêm nghiệm thu cho mọi tổ hợp thiếu thông tin |
| Trùng tên phải hỏi, không tự chọn | Không còn tiêu chí chọn dòng | Đã chặn khi có dòng trùng. Chưa có hội thoại giải quyết xong xung đột rồi tiếp tục đúng lượt đang dở |
| Tự lưu tệp, lưu dấu vết gắn tin gốc, báo cáo cuối ca | Tìm, đếm dòng, xuất CSV hoặc xem tóm tắt | Chưa xác nhận lưu ở máy chủ đích, không có nhật ký theo từng tin và báo cáo cuối ca |
| Mở tệp lỗi phải báo và giữ tin xử lý lại | Không còn | Có dừng và báo lỗi. Chưa có hàng đợi bền vững để tiếp tục |

### P2 · Nhập hóa đơn vào bảng thanh toán

| Tiêu chí gốc | Sau f945b92 | Mức hiện tại trên 8104 |
|---|---|---|
| Theo dõi hóa đơn mới trong sheet Đầu vào | Tự nhập hoặc dán hóa đơn | Đọc dữ liệu trang đã chọn khi người dùng chạy. Chưa theo dõi nền |
| Tìm theo mã, bỏ qua trùng, cùng mã khác số tiền phải hỏi và không ghi đè | Người dùng tự đối chiếu | Kiểm tra trùng trong phạm vi DOM có thể quan sát. Chưa chứng minh kiểm tra cả sổ và chống ghi hai lần giữa các lượt |
| Thêm dòng mới vào sheet Chờ duyệt. Chuyển nhà cung cấp B sang C, tiền D giữ nguyên, hạn F sang E theo ngày/tháng | Nêu tên bốn trường. Người dùng chép tay | Điền được dòng đã mở sẵn trên trang mẫu. Chưa tự tạo dòng mới trong workbook thật |
| Thiếu mã, tiền hoặc ngày thì dừng, báo chính xác trường thiếu | Chế độ dán để trống ô thiếu | Chưa có bằng chứng cho tất cả nhánh lỗi của tác vụ gốc. Không được tính một dòng thiếu nhưng vẫn ghi là thành công |
| Tự lưu, ghi mã đã thêm, tổng hợp số dòng và hóa đơn trùng cuối ca, giữ hóa đơn khi lỗi tệp | Đếm hoặc xuất CSV, bảng kết quả trong Studio | Chưa có biên nhận ghi tệp từ xa, hàng đợi, tổng hợp cuối ca |

Hai đề trên khác bài **đối chiếu hóa đơn với PO**. Bài PO đọc bảng dữ liệu mẫu, tính chênh lệch, lọc và tách ngoại lệ. Bài đó có thể chạy thành công ngay cả khi P1 và P2 chưa đáp ứng được yêu cầu tự động trọn ca.

## 2. Test nào bị đổi

| Tệp trong f945b92 | Thay đổi và đánh giá |
|---|---|
| [mirror-insights.test.ts](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/frontend/tests/mirror-insights.test.ts#L18-L57) | Bỏ kiểm tra sáu bước, hai URL mẫu, theo dõi tin mới, tránh nhập trùng và giữ tiền ở D. Đổi sang bắt buộc nhập tay và CSV hoặc dán. Biểu thức phủ định còn cấm các cụm như `https:`, `tự lưu`, `monitor new`, `automatically`, `skip duplicates`, `ghi đè`. Đây là đảo nghĩa tiêu chí. |
| [mirror-insights.spec.ts](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/tests/e2e/mirror-insights.spec.ts) | Đổi kiểm tra URL, bước 1 và 6, cột F/G và F sang E thành nhập tay, xuất CSV, tên trường và dán. Bỏ kiểm tra tiêu đề với loại extract. Đổi chữ nút thành Xem yêu cầu có thể hợp lý, nhưng không biện minh cho việc mất tiêu chí. |
| [test_recorder_learning.py](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/backend/tests/sovereign/test_recorder_learning.py) | Từ so khớp toàn bộ câu hỏi có hai lựa chọn Manual entry và Import CSV sang chỉ xác nhận clarify, không có đề xuất và không có Import CSV. Chặn lựa chọn chưa kiểm chứng là đúng. Test cũ sau sửa vẫn có thể qua với danh sách rỗng mà không chứng minh được trường hợp hợp lệ. |
| [test_recorder_assessment.py](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/backend/tests/sovereign/test_recorder_assessment.py) | Thêm 150 dòng kiểm tra điều kiện gợi ý, quyền và phương án thay thế. Không có dòng test nào bị xóa trong tệp này. |
| [pa-extension.spec.ts](https://github.com/PhuocDang2104/hongkong-agent-factory/blob/f945b9216e1f915e366f16ffd7bd241e79712647/tests/e2e/pa-extension.spec.ts) | Thu hẹp vùng tìm nút trùng tên, kiểm tra quyền giao tiếp với tiện ích và giữ ô ở kiểu mật khẩu trong lúc thử. Vẫn kiểm tra không ghi vào ô bị chặn. |

### Tái hiện độc lập

Dùng nguyên tệp `frontend/tests/mirror-insights.test.ts` từ parent `4eb70c5` có SHA-256 `e1944cabe31fbb46382dd5f2f2d888ccbb31ac3f692b45062c70715d8e86221a`. Gắn mã Studio từ từng commit ở chế độ chỉ đọc vào cùng môi trường Vitest trên VM. Không thay assertion để phù hợp từng phiên bản. Có chạy đối chứng bằng bộ test đi kèm từng phiên bản.

| Mã Studio | Bộ gốc cố định | Bộ đi kèm | Diễn giải |
|---|---:|---:|---|
| `b7ad2be` của Thái | 7/7 | 7/7 | Mốc gốc |
| `4eb70c5` ngay trước thay đổi | 7/7 | 7/7 | Trước thay đổi vẫn đạt |
| `f945b92` | **5/7** | **7/7** | Hai lỗi đã bị bộ mới che mất |
| `0bf98a4` khôi phục | 7/7 | 12/12 | Nội dung mẫu được khôi phục |

Hai test đỏ dừng ở kiểm tra định dạng bước và cụm “Giữ số tiền ở cột D”. Một bài test dừng tại assertion lỗi đầu tiên, nên hai lỗi đỏ không phản ánh hết số tiêu chí bị mất. Đây là test nội dung. Chưa một con số nào trong bảng này đo khả năng theo dõi Zalo, ghi vào Excel hoặc xử lý hết ngoại lệ.

Nhánh hiện tại giữ riêng bài gốc, ghim bốn mã băm lấy từ đề gốc Việt và Anh, khôi phục kiểm tra URL, bước và cột trên trình duyệt. Kiểm tra backend yêu cầu đúng trạng thái, đúng danh sách lựa chọn và không cấp mã phê duyệt khi còn thiếu đầu vào. Bộ test đi từ yêu cầu thủ công hợp lệ đến Factory được giữ riêng với bộ bắt buộc hỏi lại khi yêu cầu theo dõi nền. Bản `0bf98a4` trước đó đã thay bài thành công bằng bài hỏi lại. Mình đã bổ sung lại trường hợp thành công bằng request kiểm tra đề xuất, chat qua giao diện và bản xem trước Factory. Không dùng ví dụ thủ công để thay cho P1/P2.

### Các thay đổi khác đáng chú ý trong lịch sử

- [f3cf21c](https://github.com/PhuocDang2104/hongkong-agent-factory/commit/f3cf21ccd3d8e4ac3f743e8143e7151638106f9b) chuyển kiểm tra kế hoạch sai lên bước đánh giá trước khi cấp ticket. Các test kiểm tra việc bị chặn sớm hơn. Bài điều hướng thẳng từ Pip sang form cũ được thay bằng việc xác minh các bước trong kế hoạch Factory.
- [9c8636e](https://github.com/PhuocDang2104/hongkong-agent-factory/commit/9c8636e48e9daedf4ff42eeec0804d3bd9125337) tích hợp thay đổi cho phép Mirror giữ đường dẫn và tên trường trong hồ sơ cục bộ. Test đổi từ cấm lưu hai mục đó sang yêu cầu chúng có mặt cục bộ. Vẫn kiểm tra dữ liệu riêng tư không đi vào payload phân tích. Đây là thay đổi phạm vi riêng tư cần giải thích cho người dùng, đặc biệt trên máy chung. Khác dữ liệu cấp quyền Browser Use.
- [98fd9c0](https://github.com/PhuocDang2104/hongkong-agent-factory/commit/98fd9c0a8b82ae6e8f6edc0022bee57bd05fdfcd) bổ sung xác minh, chống lặp và kiểm tra lại trước khi chạy. [998b225](https://github.com/PhuocDang2104/hongkong-agent-factory/commit/998b2254473dae52e6bfc83bc211e1ae96702a87) tăng thời gian đợi thẻ gợi ý lên 125 giây, vẫn kiểm tra đúng số thẻ.

## 3. Browser Use sau thay đổi

Mục tiêu là để người dùng bấm chạy lại trên cùng dữ liệu nguồn và đích mà không phải duyệt lại quyền cho mỗi lượt. Mình chọn **duyệt một lần cho tác vụ trong phiên**. Các tài khoản mẫu của Studio là hồ sơ trong trình duyệt. Cấp quyền dài hạn cần một cơ chế định danh chắc chắn hơn.

- Với agent đã lưu, lần đầu dùng biểu tượng ATOMS để chọn tab nguồn nếu cần. Ở tab cuối chọn **Cho phép và chạy trong phiên này**. Có thể chọn nút phụ nếu chủ động muốn xem từng thay đổi. Trong Studio, bấm **Chạy lại** để đọc dữ liệu mới.
- Với **Thao tác trực tiếp**, cùng lời nhắn và kiểu nguồn có thể dùng lại quyền trên đúng các tab bằng nút **Bắt đầu phiên**. Nếu đổi nhiệm vụ thì chọn tab lại. Bản ghi cục bộ độc lập chưa chia sẻ cho Factory vẫn có luồng chạy riêng.
- Quyền lưu trong [bộ nhớ phiên của Chrome](https://developer.chrome.com/docs/extensions/reference/api/storage#property-session), ràng buộc với Studio, tab điều khiển, vai trò, hồ sơ Recorder, tác vụ và tài liệu trình duyệt cụ thể. Quyền không chứa văn bản trang, giá trị ô hay nội dung lời nhắn. Chrome cần một tương tác của người dùng trên tab ngoài Studio theo [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab). Không mở quyền đọc mọi website.
- Khi đã cấp quyền, mỗi lượt vẫn kiểm tra dữ liệu mới, danh tính tài liệu, bằng chứng và tính duy nhất. Các nhãn trường được khóa theo lần ghi đầu. Quyền cũ không tự mở rộng sang trường mới. Tiện ích chỉ nhận một lượt từ thao tác chạy thực của người dùng. Không tự bấm gửi, thanh toán hoặc cấp quyền hộ. Các bước phê duyệt nghiệp vụ riêng trong Canvas, sandbox và Enterprise không đổi.
- Mở ATOMS trên tab liên quan và chọn **Thu hồi quyền đã cấp cho tab này**. Đóng hoặc tải lại tab dữ liệu, đổi trang, đổi hồ sơ, đổi định nghĩa agent hoặc khởi động lại trình duyệt thì không dùng được quyền cũ. Một lượt chạy agent kéo dài tối đa 480 giây, tối đa 16 bước. Thao tác trực tiếp có giới hạn 5 phút.
- Kết quả `verified` xác nhận các ô trên trang. Trang có thể tự lưu nhưng không có biên nhận từ dịch vụ lưu workbook. Kết quả `TESTED` trong Factory xác nhận kế hoạch hoặc thử nghiệm mẫu. Chưa thể suy ra mọi website và dữ liệu tương lai đều chạy được.

Mã cần xem khi review gồm [quyền trong phiên](../backend/src/factory/adapters/recorder_extension/consent.js), [bridge](../backend/src/factory/adapters/recorder_extension/bridge.js), [worker của agent](../backend/src/factory/adapters/recorder_extension/execution.js), [thao tác trực tiếp](../backend/src/factory/adapters/recorder_extension/direct-worker.js), [vòng chạy Factory](../backend/src/factory/application/services/execution.py) và [hướng dẫn dùng](runbooks/browser-agents.md).

## 4. Mức hoàn thiện của các tính năng chính

**Cách xếp mức** · “Đã chạy” cần có đầu ra đối chiếu được trong phạm vi ghi rõ. “Một phần” có đường chạy thực nhưng thiếu một phần mục tiêu. “Mô phỏng” chỉ mô tả phạm vi hệ thống được thay bằng dữ liệu hoặc giao diện giả lập. Với mục chỉ đọc mã, chưa đo độ ổn định trong lượt này.

| Tính năng và mục tiêu | Mức hiện tại | Bằng chứng và phần còn thiếu |
|---|---|---|
| Pip hỏi đáp, ghi nhớ, đọc ngữ cảnh ứng dụng | Một phần | [Mô hình hội thoại](../backend/src/factory/adapters/models/conversation.py) có tool calling và context theo màn hình. Pip đọc một phần lịch sử và dữ liệu được cấp quyền. [Giới hạn](../backend/src/factory/domain/projects.py) là 12.000 token output, 12 lần gọi công cụ, 48 cặp hội thoại gần nhất và 16.000 ký tự brief. Không đo chất lượng trí nhớ dài hạn ở lượt này. |
| Nhận tài liệu, hiểu yêu cầu và hỏi lại trước khi xây | Đã chạy nhánh hỏi lại | [Hồ sơ hội thoại](../backend/src/factory/domain/conversation.py) và [bộ đọc](../backend/src/factory/adapters/reference_reader.py) hỗ trợ tối đa 5 tham chiếu, 3 MiB mỗi tệp, 60.000 ký tự mỗi tệp, tổng 120.000 ký tự. Có CSV, TSV, XLSX, DOCX, PDF, PPTX, TXT, Markdown và JSON. Dữ liệu được trích để hiểu yêu cầu. Không thể từ đó suy ra có quyền ghi tệp gốc. |
| Mirror và gợi ý của Pip phù hợp năng lực Factory | Một phần | [Bộ kiểm tra](../backend/src/factory/application/services/pip_projects.py) kiểm tra nội dung đề xuất và mô tả, phân biệt có kế hoạch với cần hỏi lại. Khi gửi sang Pip, phạm vi, phiên, thiết bị và đầu vào được kiểm tra lại. Hai đề liên tục có thể xem, nhưng chưa được cấp ticket xây như đề khả thi. Việc mô hình diễn đạt tự do đúng 100% chưa được chứng minh. |
| Từ Pip qua Query đến Factory, chọn kỹ năng và kiểm tra kế hoạch | Có đường chạy thực | [Pip LangGraph](../backend/src/factory/sovereign/pip_factory.py) phân đường discuss, query và factory. [Registry](../backend/src/factory/application/services/skill_registry.py) dùng chung mô tả nghiệp vụ và khả năng thực thi. [DAG](../backend/src/factory/application/services/studio_dag.py) và [bộ biên dịch automation](../backend/src/factory/domain/automation.py) có giới hạn riêng. Chưa có bộ lập kế hoạch ghép tùy ý mọi API, app, vòng lặp và kỹ năng. |
| Sinh Execution Skill thiếu, sandbox, sửa lỗi rồi duyệt | Một phần | [Dịch vụ sinh kỹ năng](../backend/src/factory/application/services/extensions.py) hỗ trợ phép biến đổi cột bằng Python thuần trên dữ liệu bảng mẫu. Kiểm thử có sửa lại, chặn lỗi và tái dùng theo đúng hợp đồng. Không tự sinh connector tùy ý, OAuth hay chương trình nền. |
| Agent đối chiếu hóa đơn và PO | Đã chạy với bảng mẫu | [Bài kiểm tra riêng](../tests/e2e/pa-factory-gates.spec.ts) so kết quả với dữ liệu gốc và dữ liệu thay đổi, tách dòng thiếu, kiểm tra dấu tiền và bỏ dòng khớp. Không thay cho nghiệp vụ nhập hóa đơn P2. |
| REST, Sheets, Excel và dữ liệu doanh nghiệp | Một phần | [Nguồn API](../backend/src/factory/adapters/browser_sources.py) do quản trị cấu hình, đọc theo danh mục. Luồng public dùng dữ liệu tổng hợp. Ghi DOM, ghi vào bộ dữ liệu Studio và ghi qua API thật là ba loại bằng chứng khác nhau. |
| Browser Use không cần dạy trước, dùng lại với dữ liệu mới | Đã chạy trong phạm vi DOM mẫu | [Bài Chrome](../tests/e2e/pa-execution.spec.ts) kiểm tra giá trị từng ô, trường không được đổi, hàng trùng, thu hồi quyền và dữ liệu mới. DOM chính phải có trường sửa được và nhãn phù hợp. Chưa chứng minh với bảng vẽ canvas, iframe, desktop và toàn bộ workbook thật. |
| Skill Recorder, video và thao tác ghi sẵn | Một phần | [Luồng học](../backend/src/factory/application/services/teaching.py) dựng bản nháp từ bằng chứng, có xác minh phiên bản. Bản ghi DOM có thể chia sẻ cho Factory. Ghi màn hình riêng chỉ cung cấp bằng chứng. Một video bất kỳ chưa tự trở thành agent điều khiển được ứng dụng bất kỳ. |
| Hội thoại giọng nói và nhìn màn hình song song | Có mã, chưa đo lại trực tiếp | [WebRTC](../frontend/src/features/studio/recorder/learn/directLive.ts) có microphone, video và kênh sự kiện. Phân tích bổ sung dùng khung hình chọn lọc. Chưa kiểm tra lại môi trường mic thật, độ trễ và độ chính xác trong đợt này. |
| Workspace hóa đơn và nhà cung cấp, Canvas | Demo tương tác | [Đối soát](../backend/src/factory/application/services/workspace.py) kiểm tra phiên bản và dấu vết kết quả. [Nhà cung cấp](../backend/src/factory/application/services/supplier_demo.py) dùng bản ghi tổng hợp. Chuyển động hướng dẫn, [đoạn gõ mẫu](../frontend/src/features/studio/recorder/supplier/AssistantWalkthrough.tsx) và giao diện ứng dụng doanh nghiệp được dựng để trình diễn. Không có thư thật nào được gửi. |
| Phê duyệt nghiệp vụ, phát hành, vận hành dài hạn | Một phần | Có chốt duyệt, kiểm tra phiên bản và nhánh [Enterprise](sovereign-execution.md) riêng. Chưa nghiệm thu tích hợp ngân hàng, tài khoản thật hay chạy không cần người theo dõi. Quyền trong trình duyệt không thay cho phê duyệt nghiệp vụ. |

## 5. Phần cần làm để đạt hai nghiệp vụ gốc

1. Chốt nguồn sự kiện và đích ghi được cấp quyền. Cần biết khi nào tin hoặc hóa đơn đến, có khóa định danh ổn định, biết dữ liệu đã lưu thành công và đọc lại được từ nguồn đích.
2. Có hàng đợi bền vững, lưu trạng thái theo từng tin hoặc hóa đơn, chống xử lý lặp khi thử lại và sau khởi động lại. Hỏi người dùng khi có nhiều dòng hoặc cùng mã khác tiền, rồi tiếp tục đúng hồ sơ.
3. Kiểm tra toàn bộ sheet và ràng buộc số tiền, đơn vị, ngày, cột. Lưu bản ghi thay đổi và đối chiếu tổng cuối ca với đầu vào.
4. Tách bộ nghiệm thu nghiệp vụ khỏi test giao diện. Mỗi bộ dữ liệu phải có đầu ra độc lập, điều kiện không được ghi và bằng chứng quan sát được. Nếu cần đề xuất phương án thủ công, giữ cả đề gốc và yêu cầu lựa chọn rõ ràng. Các ca chưa chạy được phải hiện ở phần còn thiếu.

## 6. Kết quả kiểm tra trên VM

**Môi trường** · Cụm `vnpt-factory-test`, web SSH `127.0.0.1:8104`. Cùng bộ mã ứng dụng với nhánh local, thêm danh sách địa chỉ loopback khi build web test. Môi trường không sử dụng tên miền production. Không gửi thư hoặc dùng dữ liệu khách hàng thật.

| Phép kiểm tra | Kết quả và ý nghĩa |
|---|---|
| Test gốc độc lập | Cùng một tệp và cùng môi trường Vitest trên bốn phiên bản Studio. Xem bảng ở mục 2. |
| Backend | Ruff và 510 bài pytest đạt trên bản cuối. Phạm vi gồm các tệp `test_recorder*.py`, unit và contract. Một số bài dùng model giả lập để cố định đầu vào và lỗi. |
| Frontend | 413 bài Vitest, kiểm tra TypeScript, ESLint các tệp liên quan, build và kiểm tra nginx đạt. Bản cuối giữ nguyên gói web đã kiểm thử, đối chiếu toàn bộ thư mục frontend. |
| Đề xuất ban đầu | Khách và tài khoản mẫu đều giữ nguyên hai prompt tiếng Việt, đủ 1.252 và 1.337 ký tự. Không có extension, cả 4 trường hợp đều đánh dấu cần hỏi lại về chạy nền. Hai yêu cầu thủ công đối chứng được kiểm tra trước, trả về đúng brief và tới bước tạo agent. |
| Mirror | Ba ca trình duyệt gồm giao diện tiếng Anh, tiếng Việt ở màn hình hẹp và luồng phân tích đã đăng nhập dùng API thật. Có kiểm tra tiêu đề, URL, cột và việc không tự gửi chat. |
| Factory và sandbox | Bài PO đạt trên hai bộ dữ liệu. Bài tạo nhãn SLA đi qua sinh kỹ năng, đòi duyệt, chạy với dữ liệu thay đổi và chọn lại kỹ năng đã duyệt. Ca mô tả không khớp và yêu cầu chạy nền không cấp quyền tạo. |
| Hai đề qua Factory với tiện ích | Bốn ca Chrome đạt trên bản cuối, gồm hai đề với cả khách và đăng nhập. Mỗi lần đều kiểm tra đề gốc ở trạng thái cần hỏi, chủ động chọn phương án một lượt, tạo agent trong Factory, lưu và chạy trên trang mẫu. Ghi đúng Lan ở P1. P2 ghi đúng HD-102, An Phát, 2.500.000 đồng, 28/12, sau đó HD-305, Minh Long, 3.740.000 đồng, 15/01 trên dòng mở sẵn. Ô ghi chú giữ nguyên. Đây là nhánh duyệt thủ công để đối chứng. |
| Phiên đã cấp quyền | Chrome tải ZIP 2.1.0 gồm 11 tệp. Agent điền Máy in → Đang chờ báo giá, Lan. Lượt sau điền Màn hình → Đang kiểm tra, Mai, giữ các ô còn lại. Lệnh khởi động giả bị chặn. Thêm dòng trùng ngoài khung nhìn dẫn tới `ambiguous`. Sau thu hồi không thể chạy lại bằng quyền cũ. |
| Thao tác trực tiếp | Hai lần dùng cùng lời nhắn với dữ liệu khác nhau không cần duyệt lại. Đổi nội dung lời nhắn phải chọn lại tab. Luồng duyệt từng thay đổi khi người dùng tự chọn vẫn được thử riêng, kể cả nguồn bị đổi và biểu mẫu chưa từng dạy. |
| Tab ngoài Studio | Website thử nghiệm HTTPS do Playwright cung cấp trên `form.example.test`, Chrome cấp activeTab qua thao tác thanh công cụ. Mã INC-004 cho 25 phút. Đổi sang INC-002 cho 6 phút, giữ nguyên Notes. Quyền hết khi tải lại trang đích và khi đổi hồ sơ Studio. Kiểm tra tiếng Anh, tiếng Việt, bàn phím và khung nhìn 390 px. |
| Kiểm tra triển khai | Sáu container của cụm thử nghiệm khỏe. Giữ nguyên DB, graph, các container ngoài cụm. Tải ZIP từ web và so trực tiếp từng tệp với mã nguồn đã triển khai. Worker chạy mã kỹ năng không có mạng. |

Sau khi kiểm tra danh sách phụ thuộc và mã giao diện giống hệt nhau, bản chạy cuối dùng lại image nền của lần build trước, thay phần mã Factory và kiểm tra từng byte của 210 tệp trong cả hai image Python. Dữ liệu thử là tổng hợp. Hành động bấm và kết quả được quan sát qua Chrome trên VM.

### Những lần trượt trong lúc kiểm tra

- Lần đầu dùng mã mới, agent dừng ở `missing` và ô vẫn là 25 thay vì 6. Yêu cầu lúc quan sát có cả mã cũ và mã cho lượt mới. Bản sửa chỉ đặt lại mã tra cứu đã xác minh cho lượt hiện tại khi xác định được một tham chiếu rõ ràng. Giữ nguyên yêu cầu đã lưu, kiểm tra lại giá trị đầu ra.
- Hai lần tạo lại agent REST đã dừng ở `clarify`. Truy vết trên VM cho thấy cả ba lần lập kế hoạch đều dùng tiêu đề “Tra thời gian xác nhận”. Bộ kiểm tra nhãn điều khiển chặn hai chữ “xác nhận” trong **tên hiển thị** với lỗi `PRIVATE_DESCRIPTION`. Bài hồi quy mới thất bại trước khi sửa và qua sau khi chỉnh. Chỉ dùng tên hiển thị trung tính cho trường hợp này. Nhãn nút và trường nhạy cảm, dữ liệu riêng tư, yêu cầu người dùng và phiên bản đã ký vẫn được kiểm tra như trước. Ca Chrome sau sửa giữ nguyên đầu ra yêu cầu là 6.
- Ca nhập hóa đơn ở phiên có đăng nhập từng dừng ở `ambiguous` dù Factory đã trả `TESTED`. Trước đó model nhận tên từng ô, thiếu nhãn chung của biểu mẫu. Tiện ích nay chỉ cung cấp nhãn đã lọc khi tất cả các ô nằm trong cùng một nhóm. Nhãn cũng được kiểm tra lại trước khi ghi. Không ép model bỏ qua mơ hồ, không đưa tên hóa đơn hoặc ứng dụng cụ thể vào quy tắc. Ca đối chứng với nhóm an toàn và kết quả mô hình là `ambiguous` vẫn bắt buộc không ghi. Thử riêng phần ra quyết định với hai hóa đơn mẫu trả đúng bốn giá trị cho mỗi hóa đơn. Kết quả trình duyệt được ghi riêng.
- Lần dựng đối chứng lịch sử đầu tiên chưa chạy được vì quyền đọc tệp và cấu hình build 3D khác đời. Kết quả ở mục 2 chỉ tính lần dùng cùng môi trường và gắn đúng mã Studio của từng mốc. Không tính lỗi thiết lập môi trường là lỗi nghiệp vụ.

Đường dẫn bằng chứng tương đối trên VM nằm dưới `/srv/vnpt-agent-factory/evidence/workspace-public/`. Mỗi thư mục dùng toàn bộ SHA-256 của bản vá. Các tiền tố dưới đây đủ để tìm đúng thư mục.

| Tiền tố | Bằng chứng |
|---|---|
| `89011b9b2492` | `contract-studio` lưu phép thử cố định và đối chứng theo commit |
| `9fb71ae8258a` | `external-a` trượt khi đổi mã, `gates-a` kiểm tra bốn trường hợp gốc không có extension |
| `75a7ca4f4cde` | `checks/frontend-tests.log`, `gates-b`, `mirror-b`, `manual-fallback-b`, `external-b`, `external-repeat`, `rest-plan-trace.log` |
| `6efc816c7978` | `title-check.log` trước sửa |
| `bc0e89ec5196` | `title-check.log` sau sửa, `backend-tests-isolated.log`, `session-c`, `external-c`, `original-c`, `fallback-c`, `health.txt` |
| `66172839295b` | `backend-tests-isolated.log`, `group-check.log`, `original-d`, `invoices-d`, `progress-d`, `session-d`, `health.txt` |

Các bộ kiểm tra được chạy theo từng mốc trong quá trình sửa. Ca chịu ảnh hưởng bởi lỗi đặt tên và mã tra cứu được chạy lại trên bản cuối. Chưa chạy lại toàn bộ E2E của monorepo, chưa đánh giá độ trễ voice, và chưa xác minh một chu kỳ làm việc thật từ đầu đến cuối.
