# ATOMS · Nghiệm thu New Agent và workspace Procurement

> [Báo cáo mới nhất về tạo, sửa, nâng cấp và chạy agent](agent-lifecycle-benchmark.md) cập nhật Supplier Pulse và Call Review. Trang này lưu nguyên số đo của bản trước.

Ngày 25/12/2026 · Google Cloud `phuoc-web-vm` · [Bản chạy benchmark 713f6fd](https://github.com/PhuocDang2104/vnpt-agent-factory/commit/713f6fd) · [Giao diện 00e029e](https://github.com/PhuocDang2104/vnpt-agent-factory/commit/00e029e) · [Mở danh sách agent](https://atoms-vnpt.duckdns.org/?view=agents&mode=2d&lang=en)

**Trung bình 5.198 token cho một lần tạo agent**, tính từ yêu cầu đầu tiên đến khi Factory trả bản nháp `TESTED`. Lượt nghiệm thu gồm 12 yêu cầu tiếng Việt và tiếng Anh. 11 yêu cầu hoàn thành ngay, một yêu cầu RSS cần hỏi lại. Cả 12 bản nháp có đủ các skill bắt buộc. Đây là phép đo luồng tạo, chưa bao gồm chi phí chạy agent về sau.

## Ba agent trong workspace Procurement

| Agent | Xử lý | Kết quả cần kiểm tra |
| --- | --- | --- |
| **Supplier Status Tracker** | Đối chiếu hợp đồng SAP Ariba, đánh giá rủi ro, danh sách nhà cung cấp và luồng trao đổi trong Mail inbox. Tổng hợp bảng có link nguồn. | Giữ bản nháp và các bước duyệt. Run mở lại bước đang chờ hoặc tạo bản xem thử nếu chưa có lượt chạy. Người dùng kiểm bảng và từng thư nhắc. |
| **Tender Radar** | Apify đọc [bảng mời thầu ATOMS](https://atoms-vnpt.duckdns.org/tenders.html). Sắp xếp theo hạn, loại trùng mã, qua VNPT Extract, lọc gói còn mở trong 7 ngày và qua VNPT Summary. | 9 dòng nguồn, 8 mã riêng, 4 gói đủ điều kiện. [NET-108](https://atoms-vnpt.duckdns.org/tenders.html#notice-9), OPS-212, IT-104 và SEC-418 theo thứ tự hạn. Loại gói đóng, hủy và quá 7 ngày. |
| **Call Review** | VNPT SmartVoice cung cấp transcript mẫu. Khử trùng, phân tích cảm xúc, lọc sự cố, tóm tắt theo mã và người phụ trách. | Từ 7 dòng xuống 6 dòng riêng, còn 3 việc. SR-118 thuộc Infrastructure, SR-120 thuộc Field service, SR-122 thuộc IT support. |

Apify gọi dịch vụ thật trên trang công khai có dữ liệu tổng hợp. Các skill VNPT dùng chức năng mô phỏng sẵn có trong Studio. Không gửi dữ liệu ngân hàng, email hay audio thật. Xem [giới hạn và cách nhận diện nguồn](runbooks/gcp.md#nguồn-mời-thầu-apify). Khi API ngoài gián đoạn, nhãn **Sample board** phân biệt dữ liệu dự phòng với **Apify · live** và **Apify · cached**.

Giới hạn ba agent chỉ áp dụng cho danh sách ban đầu của tài khoản Procurement dùng chung. Các dự án mới do người dùng tạo vẫn được lưu. Thao tác dọn được thực hiện một lần sau khi sao lưu và so khớp phiên bản, giữ nguyên Supplier Status Tracker cùng trạng thái chờ duyệt. Không có lệnh tự xóa khi đăng nhập hoặc triển khai.

## Trải nghiệm tạo và chạy

1. Mở **New Agent**, mô tả yêu cầu cho Pip, rà lại bản tóm tắt rồi bấm **Create agent**. Trên trình duyệt hỗ trợ View Transitions, hội thoại thu về khung Query kèm nội dung vừa xác nhận.
2. Sau khi nhận đồ thị, Canvas lần lượt hiển thị các khối và cạnh theo quan hệ phụ thuộc. Con trỏ Proactive mặc định bật. Đây là cách trình bày đồ thị đã biên dịch, không phải luồng báo tiến độ trực tiếp của model. Có thể ngắt hiệu ứng bằng thao tác bàn phím, chuột hoặc tùy chọn giảm chuyển động.
3. Tên mới ưu tiên cụm danh từ theo nghiệp vụ và giới hạn 18 ký tự trong luồng Pip. Nhãn chữ trên bàn 3D rộng tối đa 100 px. Tên gốc của Supplier Status Tracker vẫn giữ trong danh sách.
4. Cả thẻ và bảng 2D đều dùng **Run**. Với agent cần đầu vào, Run mở phần nhập và rà soát. Với tác vụ đang chờ người duyệt, Run mở đúng bước dở dang. Sau khi kết thúc có thể chạy lại.

## Số liệu tạo agent

| Chỉ số | Kết quả |
| --- | ---: |
| Yêu cầu đạt `TESTED` ngay, không hỏi thêm | 11/12 |
| Đạt `TESTED` sau tối đa một lần làm rõ | 12/12 |
| Có đủ tập skill tối thiểu theo đề bài, bao gồm output | 12/12 |
| Gửi lại cùng project và brief trả cùng kết quả, không gọi lại model | 12/12 |
| Lượt gọi model có usage | 25 |
| Input, gồm 14.278 token cache | 58.884 |
| Output | 3.494 |
| Tổng token | 62.378 |
| Trung bình 11 bài không cần làm rõ | 4.928 |
| Trung bình 12 bài, kể cả làm rõ | 5.198 |
| Trung vị / p95 token | 4.932 / 8.169 |
| Trung vị / p95 thời gian tạo | 5,37 s / 6,48 s |

Pip dùng **42.260 token** trong 13 lượt gọi, chiếm gần 68%. Factory dùng **20.118 token** trong 12 lượt dựng. Với mẫu này, có thể ưu tiên giảm phần ngữ cảnh lặp ở Pip và đo lại tỷ lệ yêu cầu cần làm rõ. Chỉ lược bỏ thông tin sau khi kiểm tra ảnh hưởng đến điều kiện duyệt, nguồn và loại đầu ra.

### Chi tiết 12 bài

| Yêu cầu | Tên do hệ thống đặt | Pip | Factory | Tổng | ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Nhập báo giá, theo dõi hạn, xuất CSV | Hạn báo giá | 3.248 | 1.674 | 4.922 | 6.086 |
| Sổ chi phí VND có tìm kiếm | Expense Register | 3.225 | 1.643 | 4.868 | 4.807 |
| Ảnh PNG hóa đơn, soát chữ và lập bảng có nguồn | Sổ hóa đơn | 3.306 | 1.781 | 5.087 | 6.421 |
| Bảng công việc theo trạng thái | Ticket Board | 3.203 | 1.587 | 4.790 | 4.117 |
| Biên lai JPEG hoặc text, tách số tiền và ngày | Receipt Review | 3.240 | 1.702 | 4.942 | 5.527 |
| Apify đọc gói sắp hết hạn | Tender Watch | 3.215 | 1.630 | 4.845 | 4.663 |
| SmartVoice, khử trùng và phân loại cảm xúc | Cảm xúc thoại | 3.288 | 1.756 | 5.044 | 6.479 |
| Lập bảng trả kho từ CSV | Returned Stock | 3.220 | 1.642 | 4.862 | 4.744 |
| RSS, loại trùng, tìm Energy, tối đa 3 tin | Energy Digest | 6.529 | 1.640 | 8.169 | 6.429 |
| Bàn giao ca, tìm kiếm và xuất CSV | Sổ bàn giao | 3.260 | 1.686 | 4.946 | 5.089 |
| Kiểm tra đầu vào và duyệt riêng bảng hóa đơn | Invoice Review | 3.232 | 1.649 | 4.881 | 5.210 |
| SmartVoice và tóm tắt hội thoại | Biên bản thoại | 3.294 | 1.728 | 5.022 | 5.918 |

### Điều đã sửa qua các lượt thử

| Lượt thử 12 bài | Đạt TESTED | Đạt và có đủ skill yêu cầu | Phát hiện |
| --- | ---: | ---: | --- |
| Ban đầu | 11 | 10 | Gói thầu có thể bị dựng thành bảng nhập tay. Bài báo giá chưa được dựng. |
| Thêm mô tả nguồn Apify | 11 | 11 | Đã chọn nguồn và bộ lọc. Bài báo giá vẫn cần làm rõ. |
| Chỉnh hướng dẫn nhập tay | 11 | 11 | Bài ảnh hóa đơn cần thêm thông tin. |
| Thử lại trên nhiều đầu vào | 9 | 9 | CSV trả hàng, RSS và hai bước duyệt cần làm rõ ở Factory. |
| Phân biệt soát đầu vào và duyệt kết quả | 11 | 11 | RSS còn hỏi lại phạm vi khớp từ khóa tại Factory. |
| Làm rõ giới hạn RSS ngay ở Pip | 11 | 11 | Pip hỏi phạm vi ở bước hội thoại. |
| Nghiệm thu có phản hồi khi cần | 12 | 12 | Một lần xác nhận phạm vi RSS và 11 lượt tạo trực tiếp. |

Bài RSS có chi phí cao nhất. Người dùng đồng ý tìm trên cả chủ đề và tiêu đề, loại trùng cả dòng và giữ thứ tự nguồn. Agent có đủ `rss → unique → filter → limit → output`. Bài Invoice Review giữ bước duyệt sau khi đã tạo bảng. Bước người dùng soát dữ liệu đầu vào vẫn độc lập. Đối với ảnh, kết quả trên chỉ kiểm tra việc lập luồng và chọn skill. Chất lượng nhận dạng ký tự cần bộ ảnh có nhãn riêng.

Các lượt thử dùng cùng nhóm yêu cầu, có thay đổi hướng dẫn và kịch bản trả lời câu hỏi. Những con số này mô tả quá trình sửa lỗi. Chúng không đo riêng tác động nhân quả của từng thay đổi.

## Phương pháp và phạm vi

Kiểm thử trình duyệt trên bản `00e029e` đạt 2/3 ngay lần đầu và 3/3 sau khi chạy lại bài danh sách. Một lượt Apify vượt 20 giây. Giao diện chuyển sang Sample board đúng thiết kế nhưng không thỏa tiêu chí nguồn trực tiếp. Sau khoảng chờ, lần chạy lại trả `provider=Apify` và 9 dòng với `cached=false`, lần tiếp theo giữ 9 dòng và `cached=true`. Bài Pip kiểm tra một con trỏ khi ráp và hai lượt Run với dữ liệu khác nhau. Bài giao diện kiểm tra tiếng Việt ở chiều rộng 390 px, ba bàn 3D, giới hạn 100 px và việc loại bỏ thanh lối tắt.

- [Kịch bản benchmark](../scripts/benchmark-new-agent.py) chạy trong container QA tách biệt trên VM, với danh mục công khai và phiên độc lập cho từng bài. Dùng FastAPI TestClient đi qua `/api/pa/learn/chat` rồi `/api/pa/learn/project`. Model trả usage thật với định danh `gpt-6.2-sol`. Phản hồi làm rõ được định sẵn cho các tình huống cụ thể. Không ghi nội dung yêu cầu thật hoặc thông tin xác thực.
- Lấy tổng `usage.total_tokens` của tất cả lượt trong từng bài rồi chia tổng 62.378 cho 12 agent. Token đã cache nằm trong input. Thời gian từ yêu cầu đầu đến phản hồi dựng cuối cùng. Không tính thời gian con người suy nghĩ, trình duyệt vẽ Canvas hay yêu cầu phát lại. p95 dùng hạng gần nhất, với 12 mẫu là giá trị lớn nhất.
- Chạy `python scripts/benchmark-new-agent.py` trong môi trường QA của PA trên VM đã gắn nguồn, thư viện kiểm thử và khóa model qua tệp bí mật. Có thể thêm tên bài như `rss review` để chỉ chạy hai bài. Kịch bản phát sinh lượt dùng model. Kết quả là JSON Lines. Mỗi lần gọi model có thể cho kết quả khác.
- [Bài trình duyệt](../tests/e2e/procurement-agents.spec.ts) dùng phiên thử riêng trên HTTPS, kiểm tra danh sách và chạy lặp, tiếng Việt trên điện thoại, tầng 3D, gửi brief từ Pip, con trỏ ráp node, số cạnh và chạy hai bộ CSV khác nhau. [Bài workflow](../frontend/tests/procurement-agents.test.ts) kiểm tra lọc, giữ nguồn, khử trùng và tiếp tục từ dữ liệu chụp tại thời điểm chờ duyệt. [Bài adapter](../backend/tests/contract/test_tender_board.py) kiểm tra định dạng, nguồn ngoài phạm vi, timeout và cache.
- `TESTED` là trạng thái bản nháp của Factory. Chỉ số đủ skill không bảo đảm mọi tham số, mọi kết quả nghiệp vụ hay mọi tích hợp bên ngoài đều đúng. Các bài đo token không tự phê duyệt hay phát hành agent vào tài khoản dùng chung.
