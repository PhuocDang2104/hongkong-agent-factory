# Chạy thử Skill Recorder

Bản này chỉ dành cho dự án Docker Compose `vnpt-factory-test` qua SSH. Mở tunnel [theo runbook GCP](gcp.md) đến cổng 8104 và vào [bài thực hành tiếng Việt](http://127.0.0.1:8104/?view=recorder&lang=vi). Cũng có thể mở từ Personal Assistant trong Canvas. Chỉ dùng dữ liệu mô phỏng. Bản công khai và console riêng không bật cờ recorder.

Khi máy đã có alias SSH được cấp quyền và cổng 8104 đang trống, chạy lệnh sau rồi giữ kết nối. Nếu tunnel đang hoạt động, vào thẳng liên kết trên.

```powershell
ssh -N -T -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -L 127.0.0.1:8104:127.0.0.1:8104 gcloud_phuoc
```

## Thử bằng video có sẵn

1. Mở [Skill Recorder](http://127.0.0.1:8104/?view=recorder&lang=vi). Chọn **Sự cố chậm phản hồi**. Đây là video WebM của một lần thao tác thật trên bảng dữ liệu mô phỏng.
2. Xem video, bỏ những khung hình không cần gửi. Nhấn vào ảnh để tua. Muốn thêm ảnh, dừng video tại vị trí mong muốn rồi bấm **Thêm khung hiện tại**. Khi đã chọn 12 ảnh, bỏ một ảnh trước khi thêm. Để trống phần ghi chú nếu muốn thử chỉ bằng hình.
3. Kiểm tra tóm tắt phần sẽ gửi, tích ô đồng ý rồi bấm **Phân tích bản ghi**. Mở **PA đã thấy gì trong video?** để xem nhận xét và các mốc thời gian. Kiểm tra cột, điều kiện, nguồn và đầu ra ở cuối bản nháp. Với video này, cần chọn đúng INC-004 và INC-001 theo thứ tự giảm dần, có đội SRE và DBA.
4. Thử nhắn “Lấy cả trường hợp đúng 15 phút, giữ nguyên thứ tự và các cột.” Kiểm tra có thêm INC-006. Nếu chưa rõ nên dùng mốc nào, bắt đầu một chat mới với “Lọc các sự cố chậm phản hồi, mình chưa rõ ngưỡng.” Trợ lý sẽ hỏi lại.
5. Bấm **Tạo workflow → Xác nhận nhiệm vụ → Dựng workflow → Kiểm thử hai bộ dữ liệu**. Kiểm tra **Mẫu ban đầu** và **Lượt mới**. Mở **Thử đổi một ô**, đổi thời gian của INC-006 thành 99 rồi chạy lại. Chọn **Bỏ thay đổi** để trở về số liệu gốc.
6. Chỉ **Duyệt bản thử → Áp dụng trong sandbox → Chạy và ghi bảng mẫu** mới sinh biên nhận. Chạy lại cùng dữ liệu và bản phát hành phải trả lại biên nhận trước đó. Sửa yêu cầu tạo phiên bản mới và loại bỏ kết quả kiểm thử, duyệt và biên nhận của phiên bản cũ.

Hai video còn lại minh họa tính hiệu có dấu theo lô và lấy ba nhà cung cấp có tổng đề nghị lớn nhất. Phần phân tích nhận ảnh và mốc thời gian. Tên file, tên ví dụ, mã kịch bản và kết quả kỳ vọng chỉ dùng ở phía giao diện và bài kiểm thử.

## Vừa nói chuyện vừa dựng nháp với GPT Live + Sol

1. Trên Chrome máy tính, mở [Recorder](http://127.0.0.1:8104/?view=recorder&lang=vi) và [bảng thực hành](http://127.0.0.1:8104/?view=recorder&sheet=incidents&lang=vi) ở hai tab. Chỉ dùng dữ liệu giả lập.
2. Chọn **Bắt đầu ghi → GPT Live + Sol → Quay một tab hoặc cửa sổ**. Chia sẻ đúng tab bảng thực hành, cho phép mic và đợi **Đang truyền màn hình và mic**. Có thể thao tác ở cửa sổ khác mà không quay lại bấm mic từng lượt.
3. Trên bảng, chọn **Lọc**, nhập `15`, để trống dấu. Trong Recorder, kiểm tra **Nháp của Sol**. Khi chọn đúng nguồn và nhận ra thao tác, Sol hiện điều kiện còn thiếu dấu. PA có thể hỏi ngay trong lúc Sol đọc ảnh.
4. Trả lời “Chỉ lấy những dòng lớn hơn mười lăm phút, bỏ dòng bằng mười lăm”. Nếu PA đọc sai, nói rõ cả dấu và số. Khi có đính chính, xem lại cả dòng của Sol trước khi gửi. Chọn dấu `>`, bấm **Áp dụng**. Sau đó chọn **Sắp xếp**, giữ thứ tự giảm dần và bấm **Áp dụng**. Kiểm tra nháp có hai bước, lọc trước và sắp xếp sau. Nháp cập nhật bất đồng bộ nên có thể chậm vài giây so với tiếng nói.
5. Bấm **Dừng ghi**. Kiểm tra các ảnh đã chọn, ghi chú và tham số của nháp. Bật **Gửi kèm nháp** nếu muốn dùng lại các bước Sol đã dựng. Ô này tắt mặc định và chỉ hiện khi nháp đủ tham số, có ảnh để đối chiếu và Sol đã xử lý ảnh mới nhất. Bạn có thể bỏ nháp và chỉ gửi bằng chứng đã xem lại. Đồng ý rồi bấm **Phân tích bản ghi**. Bản nháp này vẫn phải qua bước xác nhận, dựng workflow và kiểm thử. Với ví dụ trên, mẫu ban đầu cần trả INC-004 rồi INC-001.
6. Nếu cần so sánh, quay lại bằng **GPT Live · WebRTC** hoặc **Cho PA xem và hỏi trực tiếp · Sol**. Cả ba đều tắt mặc định. **Tắt xem và thoại** dừng riêng phiên chia sẻ. **Tạm dừng** ngắt cả mic và gửi hình, tiếp tục không tự kết nối lại.

### Dữ liệu và giới hạn khi chạy song song

- [WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live) gửi trực tiếp video của một tab hoặc cửa sổ và tiếng mic đến GPT Live. Đồng thời trình duyệt chuyển tối đa 32 JPEG theo thay đổi cùng các đoạn phụ đề gần nhất qua server test để Sol kiểm tra. Chỉ dùng nguồn bạn được phép chia sẻ. Không thu âm hệ thống, lịch sử phím hay clipboard. Bỏ chọn ảnh sau khi dừng không thu hồi được dữ liệu đã gửi trực tiếp.
- Sol đọc ảnh rõ hơn, đối chiếu cột và skill với graph, cập nhật nháp, kiểm tra tham số và quan hệ ghép. Nó có thể đọc lại ảnh gần nhất sau lời trả lời. Khi có thay đổi mới, bộ kiểm tra loại phản hồi cũ. Nếu hết lượt ảnh, Live vẫn nhận video. Chọn lại các ảnh cần thiết khi xem lại.
- PA dùng [ngữ cảnh GPT Live](https://developers.openai.com/api/docs/guides/live-conversations) để báo giá trị Sol thấy. Với câu hỏi có chữ số khác giá trị Sol đọc, ứng dụng hiển thị thông báo và yêu cầu Live nói lại giá trị. Với sai sót về cột hoặc phép tính, Sol có thể gửi câu sửa theo ngữ nghĩa. Không đảm bảo phát hiện mọi trường hợp, đặc biệt nếu Live đọc số bằng chữ, người dùng ngắt lời hoặc đổi bước quá nhanh. So sánh ghi chú và điều kiện cuối với bảng nguồn.
- Nháp trực tiếp chỉ là gợi ý. Dịch vụ kiểm tra lại bằng chứng và graph tại thời điểm gửi. Nháp không đóng vai trò nhật ký thao tác, không được tự duyệt hay ghi kết quả.

## Xem màn hình trực tiếp bằng GPT Live qua WebRTC

1. Dùng Chrome máy tính có H.264. Mở [Recorder](http://127.0.0.1:8104/?view=recorder&lang=vi) và [bảng sự cố](http://127.0.0.1:8104/?view=recorder&sheet=incidents&lang=vi) ở hai tab. Chỉ dùng dữ liệu giả lập.
2. Bấm **Bắt đầu ghi**, chọn **GPT Live · WebRTC**, bấm **Quay một tab hoặc cửa sổ**. Chọn tab bảng sự cố và cho phép mic. Đợi dòng **Đang truyền màn hình và mic**. Giữ âm thanh của Recorder mở.
3. Sang tab bảng sự cố, bấm **Lọc**, nhập `15` và để trống dấu. Không cần nói trước. Khi PA hỏi về mốc 15, nói “Chỉ giữ dòng lớn hơn mười lăm, bỏ dòng bằng mười lăm”. Chọn `>` và bấm **Áp dụng** trên bảng. Người làm mẫu giữ quyền điều khiển tab.
4. Quay lại Recorder và bấm **Dừng ghi**. Xem lại phụ đề, sửa ghi chú và chọn các ảnh cần gửi. Đồng ý rồi bấm **Phân tích bản ghi**. Bản nháp đúng có điều kiện `acknowledged > 15` và hai dòng INC-001, INC-004.
5. Để so sánh, làm lại với **Cho PA xem và hỏi trực tiếp · Sol**. Nếu mạng chặn kết nối ngang hàng hoặc thiếu H.264, bạn vẫn có thể quay cục bộ và tự chọn chế độ gửi ảnh.

Cả hai lựa chọn đều tắt mặc định. Bật WebRTC cho phép truyền liên tục nội dung hiển thị của tab hoặc cửa sổ đã chọn cùng mic đến OpenAI trong lúc ghi. Không gửi âm thanh hệ thống. Màn hình máy tính chỉ hỗ trợ ghi cục bộ. **Tắt xem và thoại** dừng riêng phiên trực tiếp. **Tạm dừng** cũng tắt mic và luồng trực tiếp. Tiếp tục quay không tự chia sẻ lại. Bỏ chọn ảnh lúc xem lại không thu hồi được dữ liệu đã truyền.

[GPT Live qua WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live) nhận video H.264, âm thanh và trả tiếng nói cùng phụ đề. Ứng dụng dùng [chỉ dẫn cho video](https://developers.openai.com/api/docs/guides/live-prompting) và chú giải tên trường của bộ dữ liệu giả lập. GPT Live lấy mẫu và thu nhỏ hình. Khi thử trên VM, PA có lần nhìn mốc 23 thành 15. Với thao tác quan trọng về số, ưu tiên chế độ Sol đọc ảnh. Nếu PA đọc nhầm, nói rõ giá trị đúng và kiểm tra ghi chú, điều kiện cùng các dòng kết quả trước khi duyệt. Chế độ này không có bộ đếm JPEG hay phần diễn giải từng ảnh bằng Sol.

Server test giữ khóa, kiểm tra quyền cho mỗi phiên và chuyển tiếp phần thương lượng kết nối. Mic và video đi từ trình duyệt đến GPT Live qua WebRTC, không đi qua tunnel SSH. Phần thoại không có công cụ sửa dữ liệu. `gpt-6.2-sol` chỉ phân tích bằng chứng đã chọn, đối chiếu graph, chọn skill và đề nghị workflow sau khi bạn gửi. Quy trình duyệt và chạy trong sandbox giữ nguyên.

## Để PA quan sát qua ảnh bằng Sol và đặt câu hỏi

1. Mở [Skill Recorder](http://127.0.0.1:8104/?view=recorder&lang=vi) và [bảng sự cố giả lập](http://127.0.0.1:8104/?view=recorder&sheet=incidents&lang=vi) ở hai tab trên Chrome máy tính. Chỉ dùng dữ liệu giả lập. Đóng nội dung riêng tư và tắt thông báo trong cửa sổ cần quay.
2. Trên Recorder, bấm **Bắt đầu ghi** rồi chọn **Cho PA xem và hỏi trực tiếp**. Lựa chọn này bao gồm mic. Chọn **Quay một tab hoặc cửa sổ**, chia sẻ đúng tab bảng sự cố và cấp quyền mic. Nếu trình duyệt đưa bạn đến tab khác khi đang hỏi quyền, trở lại Recorder để cho phép mic. Khi chưa bật tính năng, hình ảnh chỉ được lưu ở trình duyệt.
3. Không cần nói trước. Trên tab bảng sự cố, bấm **Lọc**, nhập `15` vào ô giá trị và để trống dấu. Đợi vài giây. PA sẽ đọc thay đổi và hỏi cách xử lý các dòng đúng ngưỡng. Trả lời “Mình chỉ muốn các dòng trên mười lăm phút, bỏ dòng bằng mười lăm”. Chọn `>` và bấm **Áp dụng** ở tab nguồn. PA không điều khiển tab đó. Có thể dùng một cửa sổ khác để thử một tác vụ khác.
4. Kiểm tra bộ đếm ảnh và nhận xét gần nhất ở Recorder. **Tắt xem và thoại** ngắt cả mic và phân tích trực tiếp, giữ bản quay cục bộ. **Tạm dừng** cũng ngắt hai luồng này. Khi tiếp tục, bấm **Cho PA xem và hỏi** nếu muốn bật lại. Nếu đang dùng chế độ chỉ nói, tắt hội thoại trước khi chuyển chế độ. Khi bị từ chối quyền mic, bạn vẫn có thể quay cục bộ.
5. Bấm **Dừng ghi**. Xem lại khung hình và sửa phần ghi chú nếu cần. Khi có câu trả lời cho câu hỏi về màn hình, ghi chú kèm nguyên câu hỏi để giữ ngữ cảnh cho các câu trả lời ngắn. Bạn có thể xóa hoặc sửa chúng. Chỉ khi đồng ý lần nữa và bấm **Phân tích bản ghi** thì PA mới lập bản nháp.

### Dữ liệu được gửi khi bật chế độ ảnh

- Mặc định cả hai kênh đều tắt. Khi bật quan sát, các ảnh đã gửi trước khi dừng không thể thu hồi bằng cách bỏ chọn khung hình lúc xem lại. Chỉ dùng tab hoặc cửa sổ mà bạn có quyền chia sẻ. Có thể quay toàn màn hình cục bộ khi tắt chế độ này.
- Trình duyệt so sánh các ảnh thu nhỏ, gửi JPEG khi có thay đổi, tối đa 32 ảnh mỗi lần bật trong bản quay hai phút. Ảnh có thể chứa bất kỳ nội dung nào đang hiển thị trong nguồn đã chọn. Không thu âm hệ thống, DOM, lịch sử phím, URL hay clipboard. Nguồn mic gửi riêng và không nằm trong tệp video tải về.
- `gpt-6.2-sol` nhận ảnh cùng siêu dữ liệu của graph được phép đọc và phần lời nói gần nhất. Mỗi lần phân tích dùng tối đa hai ảnh. Bộ đọc màn hình bỏ kết quả đã lỗi thời và không hỏi lại cùng một lựa chọn. Các thao tác quá nhanh, chữ nhỏ hoặc cửa sổ bị hệ điều hành che có thể không được nhận ra. Bản thử không đọc từng khung video.
- [GPT Live](https://developers.openai.com/api/docs/guides/live) xử lý hội thoại với giọng AI Marin trên [WebSocket](https://developers.openai.com/api/docs/guides/voice-websockets?api=live). Tầng thoại nhận nhận xét và câu hỏi từ tầng đọc ảnh theo [cơ chế cập nhật ngữ cảnh](https://developers.openai.com/api/docs/guides/live-conversations). Ứng dụng tự điều phối phân tích hình [ở backend](https://developers.openai.com/api/docs/guides/live-delegation?delegation-mode=client). Chỉ server test giữ khóa. Không lưu riêng ảnh trực tiếp, tiếng mic hoặc bản chép vào kho dữ liệu trên server. Lời nói và các chi tiết thị giác vẫn có thể bị hiểu sai.

## Chỉ dùng thoại khi làm mẫu, không gửi ảnh trực tiếp

1. Trong [Skill Recorder](http://127.0.0.1:8104/?view=recorder&lang=vi), chọn **Bắt đầu ghi**. Tích **Bật hội thoại trực tiếp** rồi chọn nguồn ghi. Bạn cũng có thể bật hội thoại ngay trong lúc đang ghi. Cho phép dùng mic. Khi chia sẻ tab khác lần đầu, trở lại tab Recorder nếu trình duyệt đang chờ bạn cấp quyền mic. Bạn có thể trả lời hoặc ngắt lời PA mà không phải bấm mic ở từng lượt. Nên dùng tai nghe khi thử ở nơi có tiếng vọng.
2. Với **Làm trên bảng mẫu**, vào bảng sự cố, chọn **Lọc** và nhập `15` vào ô giá trị trước khi chọn dấu. Đợi PA hỏi cách xử lý mốc 15 phút. Thử nói “Chỉ lấy những dòng lớn hơn mười lăm phút, không lấy trường hợp bằng mười lăm.” Kiểm tra dấu `>` rồi bấm **Áp dụng**. Hai dòng đúng là INC-001 và INC-004. Nếu lấy cả mốc 15 phút, cần dùng `>=` và có thêm INC-006.
3. Với **Quay một tab, cửa sổ hoặc toàn màn hình**, chọn nguồn từ hộp thoại trình duyệt. Khi quay cả màn hình, hãy đóng nội dung riêng tư và ẩn thông báo trước. Mở **Xem trước màn hình đang chia sẻ** để kiểm tra. PA hỏi về mục tiêu và điều bạn mô tả bằng lời. Chỉ sau khi dừng, bạn mới chọn ảnh và gửi cho PA phân tích.
4. **Tắt hội thoại** kết thúc riêng phần thoại. **Tạm dừng** tắt mic, giữ nguồn chia sẻ để tiếp tục ghi. Bấm **Bật hội thoại** nếu muốn trò chuyện lại sau khi tiếp tục. **Dừng ghi**, dừng chia sẻ từ trình duyệt hoặc bỏ bản ghi đều tắt mic và loa PA. Không tự kết nối lại khi mất mạng.
5. Kiểm tra phần **Ghi chú kèm bản ghi** trước khi đồng ý phân tích. Chỉ lời bạn nói được chép vào ghi chú. Có thể sửa hoặc xóa. Chú ý số, đơn vị, dấu và từ phủ định. Nếu ghi chú có số khác với số dùng khi lọc, tính toán hoặc giới hạn dòng, trang xem lại sẽ nêu cả hai và cho phép sửa. Phần này dùng một lượt chép trực tiếp, khác với kiểm tra âm thanh hai lượt của ghi âm từng câu. Chỉ các bước đã **Áp dụng** mới có trong nhật ký.

Mic mặc định tắt. Bật hội thoại cho phép chuyển tiếng mic theo thời gian thực đến OpenAI qua server test. Với bảng mẫu, PA nhận tên nguồn, loại thao tác đã áp dụng, tên cột và các giá trị của câu hỏi sau khi bạn ngừng nhập. Không gửi các dòng dữ liệu, video, âm thanh hệ thống hoặc nội dung clipboard trong phiên thoại. Dịch vụ không ghi tệp mic. Bản chat và ghi chú ở trong tab cho tới khi bạn gửi phân tích hoặc bỏ bản ghi. Giới hạn quay 2 phút. Dùng dữ liệu giả lập.

Kênh thoại dùng [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-conversations) qua WebSocket với `gpt-realtime-2.1`, giọng AI Marin, chép lời [`gpt-transcribe`](https://developers.openai.com/api/reference/resources/realtime/subresources/sessions/methods/create). [Phát hiện giọng nói](https://developers.openai.com/api/docs/guides/realtime-vad) quyết định ranh giới lượt. Trước khi trả lời, PA đợi chép xong câu vừa nghe. Nếu có chữ số, PA dùng đúng văn bản hiện trên màn hình thay cho lần tự nghe âm thanh đó. Khi không chép được lời, PA hỏi lại. Cách này giúp giảm sai lệch giữa câu PA nói và ghi chú. Bản chép vẫn có thể sai. Xem [hướng dẫn viết chỉ dẫn hội thoại](https://developers.openai.com/api/docs/guides/voice-prompting). Khi bạn nói xen vào, trình duyệt ngắt phát và báo phần đã phát để bỏ âm thanh còn lại khỏi ngữ cảnh. Mỗi mã mở kênh dùng một lần trong 30 giây và chỉ dành cho cùng nguồn web trên máy cục bộ.

## Tự ghi thao tác

- **Quay tab khác.** Mở [bảng thực hành](http://127.0.0.1:8104/?view=recorder&sheet=services&lang=vi) ở tab thứ hai hoặc chuẩn bị bảng dữ liệu giả lập. Quay về Skill Recorder, chọn **Bắt đầu ghi → Quay một tab, cửa sổ hoặc toàn màn hình**. Chọn đúng tab cần quay trong hộp thoại trình duyệt, thực hiện các thao tác, sau đó dừng chia sẻ hoặc bấm **Dừng ghi**. [Trình duyệt yêu cầu cấp quyền cho từng lần quay](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia). Các nguồn có sẵn và [chuyển tab đang chia sẻ](https://developer.chrome.com/docs/web-platform/screen-sharing-controls) tùy thuộc trình duyệt và hệ điều hành.
- **Ghi kèm nhật ký.** Chọn **Bắt đầu ghi → Làm trên bảng mẫu**. Tích tùy chọn quay video trước khi bắt đầu nếu muốn lưu cả hai. Chọn đúng tab Skill Recorder. Chỉ các bước đã bấm **Áp dụng** mới vào nhật ký. Với ngưỡng số, thử nhập giá trị trước khi chọn dấu. PA hỏi cách xử lý dòng bằng ngưỡng. Bỏ chọn **Gửi kèm thao tác** để kiểm tra riêng video.
- **Dùng file.** Kéo hoặc chọn video MP4 hay WebM mà trình duyệt giải mã được, tối đa 50 MB và 2 phút. Chọn khung có cả tiêu đề bảng, công thức, điều kiện và kết quả. Có thể giữ video trên thiết bị bằng **Lưu video** trước khi gửi. Khi đã phân tích thành công hoặc hủy, bản video trong bộ nhớ tab được giải phóng.
- **Giọng nói.** Bấm mic để ghi tối đa 25 giây, dừng, nghe lại và chọn **Gửi OpenAI để chép lời**. Kiểm tra số và từ phủ định, sửa nội dung rồi chọn **Dùng lời đã kiểm tra** trước khi gửi vào chat hoặc kèm bản ghi. **Đọc bằng giọng AI** gửi câu trả lời cho OpenAI để tạo tiếng nói. Không dùng hội thoại để duyệt thay người dùng.
- **Việc lặp lại.** Chọn **Bật nhật ký**, thao tác trên bảng của mục này và chọn **Xong một lượt**. Lặp lại cùng bộ thao tác, kể cả tham số, để nhận gợi ý. Mở **Xem lại trước khi gửi** nếu muốn dạy trợ lý. Nhật ký lưu tối đa 40 lượt trong tab, tạm dừng khi tải lại. Có thể dừng và xóa. Bản thử nghiệm chưa quan sát hoạt động trong ngày ở ứng dụng khác.

### Dữ liệu, graph và giới hạn

Chỉ dùng dữ liệu giả lập. Video quay màn hình không kèm âm thanh. [Responses API](https://developers.openai.com/api/docs/guides/images-vision) nhận tối đa 12 ảnh JPEG đã chọn, nhật ký tùy chọn và lời nhắn. Model đọc hình độc lập trước khi lập kế hoạch. [Chép lời](https://developers.openai.com/api/docs/guides/speech-to-text) dùng `gpt-transcribe`. [Đọc bằng giọng AI](https://developers.openai.com/api/docs/guides/realtime-conversations) dùng `gpt-realtime-2.1`. Dùng khóa trên VM. Máy khách không nhận khóa. Khi trình duyệt hỗ trợ AudioWorklet, mic tạo WAV mono 24 kHz ngay trên thiết bị. Trình duyệt khác có thể dùng MediaRecorder. Khi bản chép WAV có chữ số, Realtime nghe lại âm thanh độc lập. Model này không nhận ngưỡng gợi ý hoặc bản chép đầu tiên. Nếu hai bên đọc số khác nhau, hộp sửa lời để trống cho đến khi bạn chọn một câu hoặc tự gõ. Khi dịch vụ kiểm tra không khả dụng, bạn vẫn có thể nghe lại và sửa thủ công. Hai lượt nghe cùng kết quả vẫn có thể sai. Điểm tin cậy của từ trong [kết quả chép lời](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create) chỉ dùng để gợi ý nghe lại. Người dùng luôn có câu trả lời dạng chữ trong chat.

Mỗi lần lập, nộp, duyệt hoặc chạy quy trình đều đọc lại graph qua dịch vụ riêng chỉ nhận yêu cầu lấy danh mục. Dịch vụ này gọi hai đường GET cố định qua socket staging, tách khỏi tiến trình có khóa model. Chỉ đối chiếu node và cạnh đã cho phép với bản dữ liệu mô phỏng `ACB-20261222-v1`. API graph trả Neo4j khi khớp với phạm vi PostgreSQL, có thể trả PostgreSQL khi bản chiếu chưa đồng bộ. Xem **Nguồn và skill** để biết nguồn thực tế. Không chuyển tài liệu riêng cho model.

Phép ghép dùng liên kết `Skill:join@1 → Tool:join.keys@1` và quan hệ giữa bản ghi. Đầu ra yêu cầu `Skill:output@1 → Tool:results.show@1`. Các phép bảng `sheet.*` là các hàm được đăng ký trong sandbox. Dữ liệu ngoài tám bảng hoặc dịch vụ chưa cấp quyền cần connector riêng. Video chỉ giúp suy ra quy tắc. Không có thao tác bấm thay người dùng trên website khác. Factory dùng các bộ phận và điểm dừng LangGraph hiện có. Mỗi bước hợp lệ trở thành một nút trong đồ thị chạy bảng.

Mã phiên trình duyệt tách dữ liệu thử nghiệm. Server giữ tối đa 64 phiên chung, xóa sau sáu giờ không hoạt động hoặc khi khởi động lại. Chỉ giữ một bản nháp và một workflow mỗi phiên. Gõ tin nhắn mới từ trang ghi sẽ bắt đầu bản nháp mới. Mở **Bản nháp** để sửa tiếp. Khi hai tab cùng thao tác, tải lại nếu thấy cảnh báo phiên cũ. Bản nháp chỉ giữ quan sát, nội dung trao đổi, tham chiếu và thông số, không lưu video, ảnh hay bản ghi âm.

## Bài hóa đơn có hướng dẫn

Mở [bài hóa đơn](http://127.0.0.1:8104/?view=recorder&recipe=invoice&lang=vi) từ cuối trang. Đây là bài cũ có giao diện chuyên biệt và bộ kiểm thử riêng.

1. Chọn **Bắt đầu ghi**, nhấn mã PO và số tiền trong tin nhắn HD-010, chọn **Tra PO** rồi nhập 0. Hoặc chọn **Dùng bản ghi mẫu** để phát lại đúng chuỗi thao tác này.
2. Khi trợ lý hỏi chiều tính, gõ “Hóa đơn cao hơn thì ghi cộng một, chỉ lấy ngoại lệ.” Với **Sol · LIVE**, bấm gửi sẽ gọi model ở server bằng câu mẫu, tối đa ba câu trước đã che định danh và ngữ cảnh mô phỏng. Bấm **Sol · LIVE** để chuyển sang cục bộ. **Giọng mẫu** đưa lời thoại mẫu vào ô nhập mà không cần mic.
3. Chọn **Lưu dòng và dừng ghi** rồi xem lại quy tắc. Chọn **Tạo bản nháp → Xác nhận nhiệm vụ → Dựng workflow → Kiểm thử 6 hồ sơ**. Xem từng dòng, thử PO-008 hoặc đổi số tiền PO-014. Kết quả chỉ là bản thử đến khi bấm **Duyệt bản thử → Áp dụng tại bàn mẫu → Chạy agent**.
4. Chọn **Sửa bản ghi**, đổi chiều và giữ mọi dòng. Sau khi thử lại, PO-008 chuyển từ +1 sang −1. Phải duyệt lại trước khi áp dụng. Dùng **Ghi mới** để bắt đầu ví dụ khác.

Riêng bài hóa đơn, mỗi hồ sơ trình duyệt giữ một mã phiên cục bộ, gắn với một job test ở bộ nhớ server. Dữ liệu job bị thay khi gửi bản nháp mới, sau sáu giờ không hoạt động, khi vượt giới hạn 96 phiên hoặc khi tiến trình khởi động lại. Các thao tác chưa gửi và lịch sử hội thoại trên trang recorder chỉ ở trong bộ nhớ của tab. Nút quay video tùy chọn chỉ nhận một tab, không âm thanh, tự dừng sau 90 giây. Không có tải video lên, không phân tích hình ảnh hoặc chạy nền ngoài vùng thực hành. Gợi ý theo ngày lấy từ tập sự kiện mô phỏng.

## Ranh giới triển khai

[Hợp đồng HTTP](../../contracts/recorder.md) · [Mã điều phối](../../backend/src/factory/sovereign/recorder.py) · [Cấu hình mẫu](../../infra/atomix/recorder.yaml)

- Dùng checkout đã xác minh tại `/srv/vnpt-agent-factory` trên `phuoc-web-vm`. Tài khoản triển khai là `dev-phuoc`. Giữ checkout trên `main` sạch. Các build nhánh thử dùng snapshot trong `qa/recorder-<sha256>`, không đổi nhánh đang được timer theo dõi.
- Với phiên bản này, trên branch làm việc xuất bản chênh lệch bằng Git, chỉ lấy đường dẫn của tính năng. Mốc được dùng khi triển khai là `64b1fafcc2ee492dc85e506afe5da31bebbe3875`. Nếu main thay đổi, rà soát và đồng bộ lại mốc trước khi phát hành. Chuyển patch qua SSH đã xác minh vào `qa/pa-<sha256>.patch`. Giữ tài liệu, tệp người dùng, khóa và tệp môi trường ngoài patch.
- Sau khi kiểm tra danh sách file trong commit, có thể xuất lại patch qua `git diff --binary --output=recorder.patch 64b1faf HEAD -- backend frontend contracts/recorder.md infra/atomix/recorder.yaml infra/nginx/recorder.inc scripts/vnpt-gcp scripts/recorder-test tests/e2e`. Đặt tệp tạm bên ngoài repo khi thực hiện. Dùng SHA-256 của nội dung patch để đối chiếu trên VM.
- Các lệnh dưới đây chạy trên VM trong thư mục dự án sau khi đặt `h` bằng SHA-256 của patch đã duyệt. Chỉ dùng với nguồn đã rà soát, đích snapshot mới và bộ test 8104 đã khởi tạo. Dùng lại image cùng nguồn nếu hash phần thực thi không đổi. Chỉ container recorder và bài thử âm thanh được cấp khóa qua tệp trên VM. Không truyền giá trị qua CLI.

```bash
set -euo pipefail
umask 077
test "$(hostname -s)" = phuoc-web-vm
test "$(id -un)" = dev-phuoc
test "$(pwd -P)" = /srv/vnpt-agent-factory
test "$(git rev-parse HEAD)" = 64b1fafcc2ee492dc85e506afe5da31bebbe3875
[[ "$h" =~ ^[a-f0-9]{64}$ ]]
echo "$h  qa/pa-$h.patch" | sha256sum --check -
path="qa/recorder-$h"
mkdir -m 700 "$path"
git archive HEAD -- .dockerignore backend frontend assets infra contracts fixtures/calendars tests scripts/vnpt-gcp | tar -xf - -C "$path"
git apply --directory="$path" "qa/pa-$h.patch"
install -m 700 "$path/scripts/vnpt-gcp" "qa/vnpt-gcp-$h"
git rev-parse HEAD > "$path.base"
for step in api compat web display-tools deploy examples surface learn qa regression; do
  bash "qa/vnpt-gcp-$h" "recorder-$step" "$h"
done
```

`recorder-examples` quay 3 clip từ thao tác thật trên dữ liệu giả lập trong Chromium ở VM và kiểm tra byte tải xuống. Các video ở thư mục test trên VM, nằm ngoài Git và image. Khi được phép gọi model thật, chạy thêm các bước `speech`, `dictation`, `learnlive`, `adversarial`, `live` theo thứ tự bằng cùng lệnh. Bước speech tạo các WAV tiếng Việt và tiếng Anh tổng hợp. Bước dictation phát lại từng tệp qua thiết bị mic thử của Chromium. Nếu cần kiểm tra lại một tệp mô phỏng từng gây lỗi, đặt bản sao đã đối chiếu SHA-256 ở `evidence/recorder/<mã>/voice-repro.wav`. Bước learnlive còn kiểm tra ngưỡng nhận dạng qua các dòng kết quả thực tế. Kiểm tra log và ảnh trong `evidence/recorder/<sha256>`. Khi quay về phiên bản recorder trước, dùng lệnh `recorder-deploy` với snapshot cũ còn đủ image đã kiểm tra và cùng mốc main. Khi quay về demo test tiêu chuẩn, dùng `test-stack` theo runbook GCP rồi dừng riêng dịch vụ recorder và pa_graph của test. Không chạm vào dữ liệu hoặc container của dự án khác.

## Cách kiểm tra phần hội thoại

Chạy `recorder-display-tools` để dựng image QA riêng có Openbox và [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) trên màn hình ảo. Sau đó chạy `recorder-surface` để kiểm tra tab, cửa sổ và toàn màn hình. Dùng cùng image QA khi chạy `recorder-learn` và `recorder-realtime`. Để kiểm tra thoại cần cho phép gọi OpenAI với dữ liệu giả lập. Chạy `recorder-speech` tạo WAV mẫu, `recorder-voicecheck` tạo câu trả lời và thử hội thoại với model, rồi `recorder-realtime` để thử trong trình duyệt. Dùng `recorder-dialogue` để thử riêng luồng tiếng Việt có ngắt lời, yêu cầu câu hỏi và tiếng nói mới sau khi nhập ngưỡng. Dùng `recorder-devices` để kiểm tra riêng vòng đời thiết bị. Tất cả dùng cùng đối số SHA-256 qua driver như trên. Với chế độ quan sát, chạy `recorder-livecheck` để thử GPT Live với luồng mic im lặng. Chạy `recorder-sight` với image QA có Chrome, các ảnh chụp và dữ liệu giả lập trên VM, sau khi đã có `voice-answer.wav` của `recorder-voicecheck`. Khi cần so sánh chính xác nhiều build, dùng cùng bộ WAV tổng hợp đã kiểm chứng trong thư mục bằng chứng trên VM.

### Đo ba chế độ

Trên cùng snapshot chạy `recorder-triad` để so ba chế độ với cùng kích thước giao diện, mic tổng hợp và các thao tác giống nhau. Mỗi tình huống dùng ba phiên Chrome riêng và thay đổi thứ tự. Các dòng `MEASURE` chứa thời điểm phát tiếng, nội dung câu hỏi, kết quả Sol và kích thước nguồn, ảnh và luồng H.264. Các dòng `OUTPUT` ghi kết quả kiểm tra tiêu đề WebM, codec và kích thước giải mã từ các phần dữ liệu MediaRecorder trong trình duyệt. Không lưu video thực của người dùng.

`recorder-parallel` cần `voice-answer.wav` từ `recorder-voicecheck`. Kiểm tra trả lời bằng tiếng Việt, nháp nhiều bước, xác nhận riêng và chạy trên hai bộ dữ liệu. Một bài riêng yêu cầu Live chủ ý đọc sai một số để thử đường đính chính. Bài `recorder-corrected` dùng cùng WAV để kiểm tra lời đính chính đi kèm câu trả lời đến lúc dựng workflow. Loại các bài này và lần thử ô chữ nhỏ khỏi số liệu so sánh. Các bài dùng model thật, chỉ chạy với dữ liệu mô phỏng trên server test.

### So sánh WebRTC và chế độ gửi ảnh

Trên VM đã xác minh và cùng snapshot, chạy `recorder-compare` để đo từng cặp bằng Chrome. Chạy `recorder-digits` để thử riêng các ngưỡng 23, 42, 68 với ảnh đối chứng ô nhập. Chạy `recorder-rtc` với WAV của `recorder-voicecheck` để thử thêm phần trả lời bằng tiếng Việt và dựng bản nháp ở cả hai chế độ. Các lệnh này gọi model thật và có tính phí. Chỉ dùng màn hình và tiếng nói giả lập của [bài thử](../../tests/e2e/pa-webrtc.spec.ts).

Đọc các dòng `MEASURE` và tệp `ab-*.json` trong thư mục bằng chứng. Đối chiếu câu nói với màn hình, kiểm tra cả lần im lặng sai và lần nói thừa. `firstMs` tính từ lúc sửa xong đến khi Web Audio nhận tiếng vượt ngưỡng. `connectionMs` đo riêng từ nút quay đến khi kết nối sẵn sàng, gồm cả thời gian trình duyệt tự chọn nguồn. Kiểm tra `micPackets` và `videoPackets` trên WebRTC. Mic giả lập cần nguồn âm chạy liên tục kể cả trước lúc phát câu trả lời. Không dùng số gói nhận làm mốc bắt đầu nghe tiếng.

[OpenAI Agents SDK](https://openai.github.io/openai-agents-python/handoffs/) và [ví dụ lọc ngữ cảnh](https://github.com/openai/openai-agents-python/blob/main/examples/handoffs/message_filter.py) gợi ý giới hạn dữ kiện chuyển sang tác vụ tiếp theo. [Browser Use](https://docs.browser-use.com/open-source/all-parameters) và [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) là tham chiếu cho hợp đồng đầu ra. [Prompt của Aider](https://github.com/Aider-AI/aider/blob/main/aider/coders/base_prompts.py) và [Harness engineering](https://openai.com/index/harness-engineering/) giúp tách phạm vi đề nghị của model khỏi quyền thay đổi trạng thái của phần mềm.

Kiểm tra câu trả lời cùng đầu ra từng dòng qua [video, hội thoại và giọng nói](../../tests/e2e/pa-learning.spec.ts), [bảng độc lập và bằng chứng kết hợp](../../tests/e2e/pa-independent.spec.ts) và [bài hóa đơn](../../tests/e2e/recorder.spec.ts). Model chỉ đề nghị thao tác trong danh mục. Máy chủ kiểm tra bằng chứng, tham số, kiểu cột, đường ghép và phiên bản trước khi dựng đồ thị. Một câu nghe tự nhiên vẫn có thể chọn nhầm dấu hoặc loại mất dòng cần kiểm tra.
