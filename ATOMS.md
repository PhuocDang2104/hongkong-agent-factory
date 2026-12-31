# ATOMS — Agentic Tool Operations & Manufacturing for Sovereignty

**A Sovereign AI Agents Software Factory for Banking**

> ATOMS Sovereign is a multi-agent software factory that empowers banking teams to build, validate, and deploy their own applications while retaining control over their data, infrastructure, and software.

**ATOMS · Kéo thả để tạo agent** · Hong Kong · No-Code Agent Studio · Cập nhật 31/12/2026

[Xem video giới thiệu](docs/images/header/tour.gif) · [Kiến trúc Hong Kong dạng PDF](docs/ATOMS-Hong-Kong.pdf) · [Quy trình phát hành](docs/runbooks/gcp.md) · [Nghiệm thu](docs/acceptance.md) · [Mã nguồn](https://github.com/PhuocDang2104/hongkong-agent-factory)

| Tôi muốn tìm hiểu | Mục liên quan |
| --- | --- |
| Sơ đồ kiến trúc nền tảng | [Bốn tầng ATOMS và phương án AWS với G-AsiaPacific](docs/atoms-platform.md) · [PDF một trang](docs/diagrams/atoms-platform.pdf) · [draw.io](docs/diagrams/atoms-platform.drawio) |
| Bản thử Studio Enterprise | [LangGraph Factory](docs/langgraph-factory.md) · [Vận hành](docs/runbooks/sovereign.md) · [Decision Model, SkillLock và ví dụ](docs/sovereign-execution.md) · [Nghiệm thu và ảnh Graph](docs/acceptance.md) |
| Nguyên lý cốt lõi | [Từ Agentic Factory đến agent nghiệp vụ, Skills/Tools và ví dụ đọc chứng từ](docs/nguyen-ly-atoms.md) |
| Giá trị cho ngân hàng | [Bài toán và bốn trụ cột](#1-bài-toán-và-lựa-chọn-sản-phẩm) · [Kịch bản BFSI](#3-luồng-nghiệp-vụ-bfsi) · [Đo hiệu quả](#9-kế-hoạch-kiểm-chứng-sản-phẩm) |
| Cách dùng ATOMS | [Tạo công cụ](#2-người-dùng-và-vòng-đời-công-cụ) · [Kỹ năng AI](#4-kỹ-năng-ai-trên-canvas) · [Pip](#5-pip-và-quản-lý-hội-thoại) |
| Triển khai và vận hành | [Kiến trúc](#6-kiến-trúc-chạy-trên-google-cloud) · [Web và Electron](#7-khi-nào-cần-tải-ứng-dụng) · [Cài đặt trong mạng riêng](#8-phát-hành-và-vận-hành) |

![Trang giới thiệu ATOMS](docs/images/atoms-landing.png)

## 1. Bài toán và lựa chọn sản phẩm

Một nhóm tài trợ thương mại có thể mất thời gian đối chiếu cùng một bộ chứng từ qua nhiều lần cập nhật. Chuyên viên đã soạn thư yêu cầu bổ sung nhưng trong lúc chờ duyệt, tệp còn thiếu lại đến. Nếu công cụ chỉ biết soạn nội dung, kiểm soát viên vẫn có thể duyệt nhầm thư cũ.

ATOMS cho phép nhóm nghiệp vụ mô tả công việc, chọn kỹ năng có sẵn, xem luồng dữ liệu, chạy với hồ sơ mẫu và bàn giao một phiên bản có thể tái sử dụng. Người dùng cần thấy đầu vào, lý do rẽ nhánh, phiên bản đã chạy và kết quả đã ghi. Ngân hàng quyết định nơi vận hành và phạm vi mà mỗi công cụ được phép tác động.

**Tình huống ưu tiên** là kiểm tra tính đầy đủ của hồ sơ tài trợ thương mại trước khi yêu cầu bổ sung. Người kiểm soát vẫn chịu trách nhiệm duyệt từng hành động. Bản thử chỉ xử lý dữ liệu tổng hợp, không gửi thư hay tin nhắn thật, không kết nối ngân hàng và không ra quyết định tín dụng.

### Phạm vi hiện tại

| Thành phần | Trạng thái | Có thể kiểm chứng |
| --- | --- | --- |
| Web trình diễn | Đang chạy trên HTTPS | Hero 3D, bốn trụ cột, văn phòng ATOMS, Query, Canvas, Skills/Tools, Agents, trợ lý cá nhân và Archive |
| ATOMS nội bộ | Đã triển khai trên VM thuộc VPC mặc định của Google Cloud | Web riêng, API chỉ đọc và PostgreSQL 16. Không mở cổng container trên máy chủ. Chỉ tiếp cận UI qua Unix socket trong thư mục được bảo vệ |
| Bộ cài tại chỗ | Gói Linux x86_64 dành cho máy đã có Docker và Compose | Nạp image từ tệp và khởi động cùng cấu hình riêng. Chưa nghiệm thu tại cơ sở ngân hàng |
| Kỹ năng AI | 11 nút trong danh mục và đồ thị | Thử với văn bản và kịch bản mô phỏng. Các nút này không gọi dịch vụ tính phí |
| Gateway AI | Có mã và kiểm thử hợp đồng bằng dữ liệu giả lập | STT, OCR và giao diện nhận nhãn ý định. Gateway không bật trên hai bản đang chạy |
| Console Trade Finance | Ứng dụng riêng trong repo | Quy trình, phân quyền, sự kiện, xử lý chứng từ đến muộn và biên nhận. Không được công bố qua API văn phòng |
| Electron, SSO ngân hàng, quản lý phát hành tập trung | Thiết kế mục tiêu | Chưa có bộ cài Electron hay kết nối hệ thống ngân hàng |

### Bốn trụ cột

| Trụ cột | Ý nghĩa | Cách kiểm chứng trong thí điểm |
| --- | --- | --- |
| **Data Sovereignty** | Ngân hàng kiểm soát dữ liệu và nơi xử lý dữ liệu. | Lập danh mục nguồn, phân loại, quyền truy cập, thời hạn lưu và vùng xử lý. Kiểm tra khả năng thu hồi quyền và xóa dữ liệu. |
| **Infrastructure Sovereignty** | Triển khai trên On-Premises hoặc Private Cloud do ngân hàng kiểm soát. | Dựng hệ thống từ gói ngoại tuyến, kiểm tra không có cổng công khai và thử khôi phục trên máy khác. |
| **AI Sovereignty** | Chủ động lựa chọn mô hình AI, nhà cung cấp và chính sách thực thi. | Vô hiệu hóa nhà cung cấp, kiểm tra đường xử lý dự phòng, giới hạn chi phí và dữ liệu ra ngoài. |
| **Software Sovereignty** | Ngân hàng sở hữu, quản lý và tái sử dụng các công cụ được AI tạo ra. | Kiểm tra khả năng xuất công cụ, truy nguyên phiên bản, phục hồi và thay thế dịch vụ. Xác nhận quyền sử dụng thư viện, tài sản và mô hình theo hợp đồng. |

Bốn trụ cột là tiêu chí thiết kế và nghiệm thu. Việc chạy một bản demo trong VPC chưa chứng minh hệ thống đã đáp ứng tiêu chuẩn vận hành của một ngân hàng. Hạ tầng nhà cung cấp, quyền sở hữu công cụ, giấy phép và chính sách lưu dữ liệu cần được thẩm định riêng.

## 2. Người dùng và vòng đời công cụ

| Vai trò | Việc thực hiện | Giới hạn |
| --- | --- | --- |
| Chuyên viên nghiệp vụ | Mô tả đầu vào, chọn skill, thử công cụ, xem ngoại lệ | Dùng nguồn đã cấp quyền. Không tự duyệt phiếu mình lập |
| Trưởng nhóm | Chốt tiêu chí, kiểm tra dữ liệu mẫu, đề nghị phát hành, quản lý thay đổi | Duyệt một phiên bản quy trình không thay thế quyết định trên từng hồ sơ |
| Kiểm soát viên độc lập | Mở bằng chứng, so sánh phiên bản, duyệt hoặc trả lại có lý do | Chỉ ghi quyết định tại Review khi phiếu còn hợp lệ và kết nối ổn định |
| Quản trị nền tảng | Quản lý môi trường, danh mục, phiên bản, quyền, ngân sách AI và phục hồi | Tách quyền vận hành khỏi quyền duyệt nghiệp vụ |
| Kiểm toán nội bộ | Đối chiếu sự kiện, phiên bản và biên nhận theo phạm vi được cấp | Hạn chế xuất nội dung gốc, tách log vận hành và bằng chứng nghiệp vụ |

Phân quyền này là đích triển khai cho ngân hàng. Tài khoản trình diễn trên web chỉ chọn trạng thái giao diện ở tab hiện tại. Không dùng tài khoản đó làm cơ chế xác thực.

### Trải nghiệm hiện tại

1. Trên trang chủ công khai, chọn **How it works** để xem ATOMS kết nối với công việc của bạn. Tại gợi ý trên laptop, **View workflow** mở phần xác nhận yêu cầu. Chọn **Yes, preview** để xem workflow. **Menu → Sovereignty** mở phần bảo mật. **Open Factory** mở trang đăng nhập. Sau khi đăng nhập, camera đi từ tháp vào văn phòng tròn trên tầng Agents. Tầng Agentic Factory mở từ **Archive**. Bạn cũng có thể vào thẳng Canvas (`/?view=canvas`).
2. Bấm **+ New Agent** để mô tả mục tiêu với Pip (`/?view=pa&lang=vi`). Xem lại hoặc sửa yêu cầu rồi chọn **Gửi sang Query**. Kiểm tra phương án trước khi xác nhận tạo agent. Chọn **Xem demo** để xem Pip học đối soát hóa đơn hoặc **Skill Recorder** để làm mẫu.
3. Trong Skills/Tools (`/?view=skills`), chọn một thẻ để xem định nghĩa và cặp đầu vào, đầu ra. **Edit with Query** nhận quy tắc xử lý văn bản. **Create a copy** giữ nguyên bản gốc. Mở **Agents** để xem các agent đã dựng. Chọn **Create skill set** để ghép các kỹ năng theo thứ tự, đặt tên rồi bấm **Save set**. Mở bộ đã lưu và chọn **Use in Query**. Bản sao trong bộ và quy trình đã lưu vẫn giữ cấu hình cũ khi kỹ năng gốc thay đổi.
4. Trong **Canvas**, chọn nút để xem đầu vào, cấu hình và đầu ra. Bấm **Run** để chạy bản nháp, rồi mở **Workflow Assistant → Activity** xem kết quả. Chọn biểu tượng **Agent settings** cạnh **Close panel** để đặt lịch. Dùng **Apply workflow** khi muốn áp dụng bản nháp cho các lượt chạy tiếp theo. **Use default** khôi phục quy trình mặc định tại bàn. Lịch và lịch sử di chuyển theo agent khi đổi bàn.
5. Trong Agents (`/?view=agents&mode=2d`), lọc theo tên từ thanh trên, bấm **Run** để chạy và bấm thời điểm chạy để xem kết quả gần nhất. Mở Canvas từ tiêu đề thẻ. Menu **…** cho phép mở bàn làm việc 3D, đặt lịch tại bàn, sửa trong Query hoặc tải công cụ. **Archive → Workers** hiển thị người thực hiện, **Activity** hiển thị từng lượt chạy theo thời gian, nguồn kích hoạt và phiên bản. Bấm thẻ để đọc kết quả.
6. Khi bấm vào một nhân sự mặc định trong **Agentic Factory**, camera tiến đến chỗ ngồi và khung bên trình bày chức năng, đầu vào, đầu ra, nhiệm vụ cùng nhật ký. Hồ sơ này chỉ cho phép xem. Danh sách trong Canvas chỉ chứa agent được gán bàn.
7. Tải tệp HTML nếu cần dùng công cụ ngoài văn phòng. Tệp chứa định nghĩa công cụ và mã chạy cố định. Lịch, bản ghi trong trình duyệt, lịch sử chat và kết nối nhà cung cấp không đi kèm tệp.

| Không gian | Dữ liệu được dùng | Tác động |
| --- | --- | --- |
| Trợ lý chính | Câu hỏi và lịch sử cuộc trò chuyện cá nhân đang chọn | Hỗ trợ sử dụng ATOMS, lập kế hoạch, soạn nháp, tóm tắt. Nút AI tools ở góc dưới bên phải mở lịch sử riêng |
| Query và Workflow Assistant | Một cuộc trò chuyện theo phiên agent, gồm yêu cầu, kỹ năng và đồ thị đang mở | Hỏi về agent, sửa quy trình, lọc dữ liệu hoặc tạo phiên bản mới |
| Review của console | Hồ sơ, quyền hạn, phiếu và bằng chứng từ máy chủ | Nơi duy nhất ghi quyết định nghiệp vụ trong kịch bản riêng |

### Các màn hình vận hành

Giao diện Agents ở chế độ tối với bốn agent dùng dữ liệu kiểm thử

Mỗi thẻ hiển thị trạng thái theo phiên và kết quả gần nhất của bàn. **Never run** cho biết chưa có lượt chạy trong không gian đang mở. Ba agent bổ sung trong ảnh dùng dữ liệu kiểm thử. Khách có sẵn **Industry Radar**. Tài khoản nhân viên ACB có ba agent mặc định.

[Hồ sơ Iris trên máy tính](docs/images/factory-profile.png) · [Hồ sơ trên điện thoại](docs/images/factory-profile-mobile.png) · Chỉnh bản sao OCR · Trợ lý cá nhân

### Mô hình đa tác tử

Văn phòng hiện có năm phòng và mười nhân vật mô phỏng. [Bản chiếu trạng thái](frontend/src/features/studio/factory.ts) tính tiến độ từ phiên bản, mốc thời gian và công việc. Bản web mô phỏng phân công và chưa chạy dịch vụ mô hình riêng cho từng nhân vật.

| Nhóm | Kết quả bàn giao trong quy trình mẫu |
| --- | --- |
| Product & Business | Xác định nhu cầu, phạm vi và tiêu chí nghiệm thu |
| Solution Architecture | Chọn trường dữ liệu, cấu trúc và thành phần |
| Software Engineering | Dựng bố cục, biểu mẫu và xử lý dữ liệu |
| Quality & Risk | Kiểm thử dữ liệu mẫu, quyền và giới hạn |
| Platform Operations | Ghi nhận phiên bản hoàn tất và công cụ có thể tải |

## 3. Luồng nghiệp vụ BFSI

Kịch bản riêng lấy từ [workflow v3](fixtures/trade_hk/workflow.v3.json), [bốn hồ sơ](fixtures/trade_hk/cases.json) và [chứng từ bổ sung](fixtures/trade_hk/late/TF-1041.json). Giờ HKT và hai loại chứng từ thuộc bộ mẫu. Khi triển khai ở Việt Nam cần cấu hình lịch, ngày nghỉ, múi giờ và danh mục chứng từ của đơn vị.

```mermaid
flowchart TB
    S["09:00 HKT"] --> I["Nạp hồ sơ"]
    I --> V{"Đủ hóa đơn và chứng từ vận tải?"}
    V -->|Đủ| R["Giao kiểm tra nội dung"]
    V -->|Thiếu| C{"Được liên hệ?"}
    C -->|Không| T["Tạo việc nội bộ"]
    C -->|Có| D["Soạn nháp"]
    D --> A["Kiểm soát viên độc lập"]
    A -->|Duyệt hợp lệ| B["Hộp thư thử và biên nhận"]
```

| Hồ sơ | Lúc 09:00 | Kết quả cần đạt |
| --- | --- | --- |
| TF-1041 v3 | Hóa đơn INV-72, thiếu chứng từ vận tải | 09:04 nhận tệp. Chuyển sang v4 và giao kiểm tra. Lệnh duyệt v3 trả `409 STALE_CASE` |
| TF-1044 v3 | Hóa đơn INV-77, đủ điều kiện lập nháp | Hai người duyệt đồng thời chỉ có một quyết định thành công và một biên nhận. Lệnh kia trả `409 ALREADY_DECIDED` |
| TF-1047 v2 | Đủ hai đầu mục | Chuyển chuyên viên kiểm tra nội dung |
| TF-1050 v1 | Thiếu hóa đơn, chặn liên hệ | Chỉ tạo việc nội bộ |

[Quy tắc duyệt](backend/src/factory/domain/approvals.py) kiểm tra người lập, phiên bản, trạng thái, hạn phiếu, mã băm bản nháp, quyền liên hệ và lý do trả lại. [Luồng ghi quyết định](backend/src/factory/application/commands/decide_approval.py) và [thêm tài liệu](backend/src/factory/application/commands/add_document.py) cùng khóa hồ sơ trong giao dịch. Gửi lại cùng lệnh với cùng khóa và nội dung phải trả về cùng kết quả. Dùng lại khóa với nội dung khác bị từ chối. Kiểm thử tham chiếu nằm trong [trade.spec.ts](tests/e2e/trade.spec.ts).

Trong console riêng, [RunPage](frontend/src/app/pages/RunPage.tsx) giữ một kết nối sự kiện cho mỗi trang. SSE chỉ báo thay đổi, REST tải nội dung theo quyền. [runStream](frontend/src/shared/events/runStream.ts) xử lý thứ tự sự kiện. Mất kết nối hoặc thiếu thứ tự làm khóa lệnh ghi cho tới khi đồng bộ. Chỉ hiển thị thành công sau khi kiểm tra được biên nhận từ máy chủ. Văn phòng 3D chỉ hiển thị tiến độ. Biên nhận máy chủ là căn cứ đối chiếu.

## 4. Kỹ năng AI trên Canvas

Kéo một skill từ thư viện vào Canvas, nối đầu ra với đầu vào phù hợp rồi đặt bước duyệt lên nút cần kiểm tra. Hai nhánh độc lập có thể chạy song song. Nút hợp nhất chờ đủ đầu vào và ghép theo khóa. Mỗi bản phát hành giữ lại phiên bản skill để truy vết kết quả.

| Nhóm | Ví dụ | Kiểm tra trước khi dùng |
| --- | --- | --- |
| Giọng nói | Chuyển âm thanh thành bản ghi bằng ASR | Nghe lại phần có ngày, số tiền và tên riêng |
| Tài liệu | Trích xuất văn bản và trường thông tin bằng OCR | So khớp với bản gốc và chuyển sai lệch cho người duyệt |
| Tra cứu | Tìm quy định, chính sách và liên kết nguồn | Giới hạn theo quyền của từng người và phiên bản nguồn |
| Phân tích | Tóm tắt và phân loại cảm xúc theo hai nhánh | Đối chiếu các nhận xét với dữ liệu đầu vào |

![Danh mục kỹ năng](docs/images/ai-skill-library.png)

## 5. Pip và quản lý hội thoại

Pip dùng yêu cầu, lịch sử hội thoại và đồ thị đang mở để phân biệt câu hỏi, thay đổi trên Canvas và yêu cầu tạo agent. Khi mục tiêu hoặc điều kiện còn mơ hồ, Pip hỏi lại trước khi chuyển yêu cầu đã xác nhận cho Agentic Factory.

![Điều phối từ Pip tới năm phòng ban của Factory](docs/images/overview/03-pip-and-agentic-factory.png)

Qwen và DeepSeek được cấu hình riêng trên máy chủ. Xem [quy tắc định tuyến](docs/model-routing.md) và [cấu hình dịch vụ](docs/model-providers.md). Các luồng thử trên dữ liệu tổng hợp vẫn dùng cùng bước duyệt và cùng cách hiển thị kết quả.

## 6. Kiến trúc chạy trên Google Cloud

### 6.1. Hai môi trường đang hoạt động

```mermaid
flowchart TB
    demo["Trình duyệt khách"] -->|HTTPS| tls["Caddy"]
    staff["Máy của người được cấp SSH"] -->|SSH tunnel| sock["Unix socket"]
    subgraph vm["phuoc-web-vm · VPC mặc định"]
        subgraph pub["ATOMS · Studio demo"]
            tls -->|127.0.0.1:8103| w["Nginx + Web"]
            w --> a["FastAPI · Office và Studio"]
            a --> d[("PostgreSQL 16 · dữ liệu mẫu và workspace theo tài khoản")]
        end
        subgraph prv["atoms-private · nội bộ"]
            sock --> pw["Nginx + Web riêng"]
            pw --> pa["FastAPI chỉ đọc"]
            pa --> pd[("PostgreSQL 16 · mẫu nội bộ")]
        end
    end
```

Hai dự án Compose có bộ mật khẩu, mạng ứng dụng và volume PostgreSQL riêng. Bản nội bộ không công bố cổng TCP của container trên máy chủ. Đường truy cập người dùng là socket `deploy/private/run/web.sock`. Mạng `office` nối web tới API, mạng `data` nối API tới cơ sở dữ liệu. Cả hai là mạng nội bộ của Docker. Proxy công khai chỉ chuyển tiếp tới giao diện demo.

**Giới hạn cô lập hiện tại.** Hai bản cùng dùng một hệ điều hành và Docker daemon trên máy chủ có IP công khai. Quản trị viên máy chủ có quyền với cả hai bản. Đường hầm SSH kiểm soát truy cập ở mức máy chủ. Bản nội bộ dùng cho kiểm thử với dữ liệu mẫu. Cần một môi trường do ngân hàng quản lý trước khi mở rộng phạm vi dữ liệu hoặc người dùng.

| Lớp | Cách vận hành | Điểm cần kiểm tra khi thay đổi |
| --- | --- | --- |
| React, TypeScript, Vite | Dùng chung giao diện và trình dựng. Bản nội bộ được biên dịch với `VITE_ATOMS_PRIVATE=true` | Không mở GoMeet hoặc gọi dịch vụ nhận dạng giọng nói của trình duyệt trong bản nội bộ. Không nhúng bí mật vào ứng dụng |
| 3D trên trình duyệt | Tải mô hình theo chế độ xem, có hình dựng sẵn khi thiếu WebGL | Đường dẫn trực tiếp, bàn phím, thiết bị hẹp và tắt chuyển động |
| API văn phòng | Đọc ảnh chụp dữ liệu qua `GET /api/v1/office` | Trường được công bố, quyền đọc, tình trạng PostgreSQL. Không mở API ghi nghiệp vụ |
| PostgreSQL 16 | Tạo hoặc cập nhật dữ liệu mô phỏng trong giao dịch, phân quyền đọc qua view | Xác nhận 5 phòng, 10 agent và 10 nhiệm vụ. Giữ volume và thông tin xác thực theo môi trường |
| Gateway AI tùy chọn | Tiến trình FastAPI và proxy riêng, giới hạn yêu cầu và loại dữ liệu | Mặc định tắt. Cần kiểm tra cấu hình và quyền sử dụng dịch vụ trước khi thử |
| Console Trade Finance | Quy trình nhập, kiểm tra, lập phiếu, duyệt, ghi nhận và đồng bộ sự kiện riêng | Chạy trong môi trường riêng khi được cấp quyền. Không ghép route của console vào demo |

### 6.2. Dữ liệu nằm ở đâu?

| Dữ liệu | Vị trí ở bản hiện tại | Hệ quả vận hành |
| --- | --- | --- |
| Phòng, agent và nhiệm vụ mẫu | PostgreSQL qua API chỉ đọc, hoặc JSON đi cùng bản standalone | Dựng lại được từ seed. Không có hồ sơ khách hàng |
| Query, phiên bản, đồ thị, kỹ năng và bố cục | `shared.item` qua [Studio API](contracts/atomix.md). Khách dùng bộ nhớ trình duyệt | Ghi theo phiên bản. Khi hai máy cùng sửa một mục, Studio báo xung đột và tải lại bản trên máy chủ |
| Lịch sử trợ lý cá nhân | Trình duyệt theo hồ sơ | Lưu tách khỏi Query |
| Lịch và lần chạy | Cấu hình trong `shared.item`, tối đa 15 lượt mỗi bàn trong `shared.run`. Khách dùng IndexedDB | Web demo cần một tab đang mở để kích hoạt lịch |
| Công cụ mở trên web | `shared.item` theo mã agent và phiên bản trong tài khoản | Ghi cho phiên bản đã dựng xong. Từng dòng phải có đúng số cột, kể cả cột kết quả của máy tính |
| HTML xuất ra | Tệp do người dùng lưu | Quản lý như một bản sao độc lập. Kiểm tra nội dung trước khi chia sẻ |
| Dữ liệu console, sự kiện, biên nhận | Kho nghiệp vụ riêng của console khi được triển khai | Không thể suy ra kết quả nghiệp vụ từ trạng thái hiển thị trên web demo |

Đăng xuất thu hồi phiên máy chủ đang dùng. Dữ liệu đã lưu theo tài khoản vẫn có trên các máy đăng nhập cùng tài khoản. Trên máy dùng chung, chọn hồ sơ trình duyệt tạm. [Cách nhập dữ liệu cũ và giới hạn của tài khoản diễn tập](docs/acb-workspace.md#cộng-tác-bằng-tài-khoản-diễn-tập).

### 6.3. Mô hình đích cho ngân hàng

```mermaid
flowchart TB
    user["Web hoặc Electron được quản lý"] -->|Mạng riêng| ingress
    subgraph bank["VPC riêng hoặc mạng tại chỗ do ngân hàng kiểm soát"]
        ingress["Cổng nội bộ + SSO"] --> api["API + kiểm tra quyền"]
        api --> reg["Kho công cụ và phiên bản"]
        api --> queue["Hàng đợi và lịch máy chủ"]
        queue --> worker["Tiến trình thực thi cô lập"]
        worker --> gate["Cổng chính sách AI"]
        gate --> models["Mô hình được duyệt trong mạng riêng"]
        worker --> review["Phiếu cần kiểm soát"]
        api --> review
        review --> evidence[("Nhật ký và biên nhận")]
        review --> integration["Vùng tích hợp có kiểm soát"]
    end
```

1. **Mạng và danh tính.** Dùng VPC chuyên biệt hoặc mạng tại trung tâm dữ liệu của ngân hàng, máy chủ không có IP công khai, phân vùng truy cập ứng dụng, thực thi và lưu trữ. Kiểm tra quyền theo tổ chức, vai trò, hồ sơ và hành động ở máy chủ. Demo nằm ngoài môi trường này.
2. **Đưa công cụ vào vận hành.** Ghi chủ sở hữu, mục đích, phiên bản, nguồn dữ liệu, quyền đọc và ghi, giới hạn chi phí, bộ kiểm thử và người phê duyệt. Mỗi lần chạy gắn với một phiên bản bất biến. Thay đổi quyền, mô hình hay đầu ra phải được đánh giá lại.
3. **Tự chủ mô hình.** Khai báo loại dữ liệu được xử lý, vùng, mô hình, nhà cung cấp, hạn mức và chính sách khi lỗi. Chỉ chấp nhận đầu ra đúng kiểu. Nếu không có mô hình được phép, chuyển sang xử lý thủ công hoặc quy tắc cục bộ phù hợp. Không tự chuyển sang mô hình ngoài mạng.
4. **Tự chủ phần mềm.** Bàn giao mã nguồn hoặc định nghĩa có thể dựng lại, phiên bản phụ thuộc, danh mục giấy phép, bộ dữ liệu thử và quy trình khôi phục. Bản xuất HTML hiện tại phục vụ thử nghiệm. Kho phát hành có kiểm soát và chữ ký gói là phần cần bổ sung.
5. **Phục hồi và giám sát.** Định nghĩa thời gian khôi phục, mức mất dữ liệu chấp nhận được, lịch sao lưu, diễn tập khôi phục và thời hạn lưu bằng chứng. Theo dõi độ trễ, tỷ lệ lỗi và chi phí theo phiên bản. Tách nhật ký kỹ thuật khỏi nội dung hồ sơ.

Trong mạng đóng, các dịch vụ AI phải được cung cấp trong phạm vi được phép. Tích hợp mạng xã hội chỉ hoạt động khi có tuyến đã phê duyệt qua vùng tích hợp. Những điều kiện này là yêu cầu triển khai đề xuất cho thí điểm.

## 7. Khi nào cần tải ứng dụng?

| Công việc | Web hiện có | Electron đề xuất |
| --- | --- | --- |
| Duyệt danh mục, tạo agent, kiểm tra đồ thị, xem Archive | Mở bằng trình duyệt được cấp quyền | Dùng lại cùng giao diện và API |
| Xử lý một tệp mẫu do người dùng chọn | Có thể tải lên khi gateway được bật | Dùng cùng hợp đồng và quy tắc xác nhận |
| Theo dõi thư mục chứng từ, kết nối máy quét hoặc ứng dụng tại quầy | Cần dịch vụ được phê duyệt trên máy trạm | Cài ứng dụng bằng công cụ quản lý thiết bị của ngân hàng khi có nhu cầu này |
| Lịch chạy liên tục hoặc duyệt quyết định tập trung | Hiện chỉ có lịch trong trình duyệt. Console là ứng dụng tách biệt | Giao lịch cho tiến trình máy chủ. Quyền và biên nhận luôn do máy chủ xác nhận |

**Hiện chưa có trình cài đặt Electron.** Gói Linux tại mục 8 là bộ cài máy chủ. Trải nghiệm đề xuất ở [hồ sơ UI/UX](docs/ATOMS-Hong-Kong.pdf) giữ giao diện nhất quán giữa hai kênh. Nếu cần phần cứng hoặc quyền tệp cục bộ, hiển thị lý do, phạm vi quyền và liên kết đến kho ứng dụng nội bộ. Khi người dùng từ chối, giữ phiên trên web và cho phép chọn tệp thủ công nếu chính sách cho phép.

Thiết kế dự kiến tách [tiến trình hiển thị và tiến trình chính](https://www.electronjs.org/docs/latest/tutorial/process-model). Preload chỉ cung cấp các thao tác đã duyệt. Mỗi [thông điệp IPC](https://www.electronjs.org/docs/latest/tutorial/ipc) cần được kiểm tra nguồn và dữ liệu. Tách ngữ cảnh, tắt Node.js trong giao diện, giới hạn điều hướng, [rà soát an toàn](https://www.electronjs.org/docs/latest/tutorial/security) và [ký bộ cài](https://www.electronjs.org/docs/latest/tutorial/code-signing) trước khi phân phối. Khi mất mạng, chỉ cho lưu nháp theo chính sách. Đọc lại phiên bản từ máy chủ trước khi thực hiện lệnh có tác động.

## 8. Phát hành và vận hành

### 8.1. Từ GitHub đến Google Cloud

Nhánh chính là `main` trong [PhuocDang2104/hongkong-agent-factory](https://github.com/PhuocDang2104/hongkong-agent-factory). Máy phát triển chỉ sửa mã, làm việc với Git, chuyển tệp và rà soát bằng chứng. Các lệnh build, chạy kiểm thử và triển khai thực hiện trên `phuoc-web-vm` trong `/srv/vnpt-agent-factory`.

1. Kiểm tra thay đổi, tài sản và dữ liệu mẫu trước khi commit. Loại tệp môi trường, mã truy cập, tài liệu nguồn của người dùng và hồ sơ thật. Đẩy nhánh đã kiểm tra lên GitHub.
2. Tại thư mục repo trên máy phát triển, chạy `bash scripts/gcp-pull` trong Git Bash. Script [gcp-pull](scripts/gcp-pull) fetch lại nhánh từ GitHub, so sánh với HEAD, chuyển phần lịch sử còn thiếu qua Git bundle tạm trên SSH và kiểm tra tổng kiểm. VM cập nhật `/srv/vnpt-agent-factory` bằng `git pull --ff-only`, đối chiếu commit và mã cây. VM không cần lưu token GitHub.
3. Trên VM, mã nguồn và `.git` nằm ngay ở gốc. Chuyển vào `/srv/vnpt-agent-factory`. Dùng [vnpt-gcp](scripts/vnpt-gcp) theo trình tự dưới đây. Image dùng mã cây Git của HEAD làm nhãn phiên bản. Mọi lần phát hành dùng chung một checkout. Quy trình build dùng lockfile và base image theo digest. Phiên bản bản vá Alpine phụ thuộc chỉ mục tại thời điểm dựng.
4. Ghi commit, mã cây, kết quả, SHA-256 của gói và các giới hạn vào [biên bản nghiệm thu](docs/acceptance.md). Chỉ chọn bản đã qua kiểm tra đúng môi trường làm mốc khôi phục.

```bash
bash scripts/vnpt-gcp test-api
bash scripts/vnpt-gcp test-web
bash scripts/vnpt-gcp build
bash scripts/vnpt-gcp private
bash scripts/vnpt-gcp verify-private
bash scripts/vnpt-gcp package-private
bash scripts/vnpt-gcp verify-package
```

**Bản công khai cho Hackathon** có quy trình riêng. Chỉ khi muốn cập nhật demo, tiếp tục chạy `bash scripts/vnpt-gcp deploy` và `bash scripts/vnpt-gcp smoke`. Không trỏ tên miền demo vào giao diện nội bộ. [Runbook Google Cloud](docs/runbooks/gcp.md) ghi rõ cách kết nối, kiểm tra và quay lui.

### 8.2. Truy cập bản nội bộ đang chạy

Máy đã có quyền SSH tới VM có thể mở đường hầm chỉ trên loopback. Vào [http://127.0.0.1:4180](http://127.0.0.1:4180) trong khi kết nối còn hoạt động. Ngắt tiến trình SSH sau khi sử dụng.

```bash
ssh -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes \
  -L 127.0.0.1:4180:/srv/vnpt-agent-factory/deploy/private/run/web.sock \
  "dev-phuoc@$ATOMS_SSH_HOST"
```

Đường hầm không thay thế hệ thống xác thực người dùng của ngân hàng. Khi chuyển sang VPC riêng cần cổng truy cập nội bộ, SSO, kiểm soát thiết bị và ghi nhận truy cập theo chính sách đơn vị.

### 8.3. Cài tại chỗ khi máy đích không có Internet

[Tải gói cài và tổng kiểm trên GitHub Releases](https://github.com/PhuocDang2104/hongkong-agent-factory/releases/tag/atoms-on-prem-d408291) · Bản thử cho máy chủ Linux x86_64 · Cần quyền đọc repo.

**Điều kiện.** Máy Linux x86_64 riêng đã có Docker Engine, Compose v2 hỗ trợ `--wait` và `--pull never`, Bash, OpenSSL, Python 3, curl hỗ trợ Unix socket, tar, gzip, coreutils và flock. Cần đủ đĩa chứa tệp nén, các image, volume PostgreSQL và bản sao lưu. Chọn tài khoản triển khai có quyền vận hành Docker. Dùng đúng một thư mục trạng thái cho mỗi dự án Compose.

Gói `ATOMS-on-prem-<tree>.tar.gz` và tệp `.sha256` nằm trong `qa/` sau bước đóng gói. Gói chứa ba image, mã phiên bản, mã định danh image, manifest SHA-256, hai tệp Compose, tập lệnh khởi tạo và dữ liệu mẫu. Không sao chép volume đang chạy, mật khẩu hoặc thông tin đăng nhập GitHub. Lưu gói và tổng kiểm qua kênh phân phối đã phê duyệt. Đối chiếu tổng kiểm với biên bản phát hành độc lập trước khi giải nén.

Ví dụ dưới đây dùng tên rút gọn `ATOMS-on-prem-linux-amd64.tar.gz` của bản bàn giao. Đặt biến `ATOMS_SHA256` bằng tổng kiểm của đúng phiên bản được ghi ở [biên bản](docs/acceptance.md).

```bash
set -euo pipefail
umask 077
archive=ATOMS-on-prem-linux-amd64.tar.gz
printf '%s  %s\n' "${ATOMS_SHA256:?Missing trusted release checksum}" "$archive" | sha256sum -c -
release_dir=$(mktemp -d "$HOME/atoms-release.XXXXXXXX")
tar -xzf "$archive" -C "$release_dir"
cd "$release_dir"
export ATOMS_STATE="$HOME/.local/state/atoms-private"
bash infra/deploy/private/offline
curl --fail --unix-socket "$ATOMS_STATE/run/web.sock" http://localhost/api/v1/office
```

[offline](infra/deploy/private/offline) kiểm tra manifest, nạp image từ `images.tar` rồi đối chiếu mã định danh. [start](infra/deploy/private/start) khóa thư mục trạng thái, kiểm tra nhãn image riêng, tạo hai bí mật lần đầu, chờ PostgreSQL, nạp mẫu và chờ API cùng web. Tập lệnh kiểm tra mạng, cổng, socket, số lượng bản ghi và việc chặn đường dẫn ngoài phạm vi. Khi cập nhật, giữ nguyên `ATOMS_STATE`, tên dự án và volume. Giữ thư mục đã giải nén vì Compose dùng tệp khởi tạo PostgreSQL trong đó.

### 8.4. Kiểm tra và phục hồi

| Hiện tượng | Kiểm tra trước | Hành động |
| --- | --- | --- |
| Tổng kiểm sai, image không khớp hoặc thiếu nhãn riêng | Tên phiên bản, nguồn gói và mã băm tin cậy | Dừng cài, nhận lại đúng gói |
| Không mở được giao diện nội bộ | Trạng thái ba container, đường dẫn socket, quyền thư mục, cổng cục bộ | Kiểm tra bằng curl trên máy chủ rồi mở lại tunnel. Giữ cổng host ở trạng thái đóng |
| API không đọc được dữ liệu | PostgreSQL đã sẵn sàng, quyền vai trò `studio_reader`, volume đi kèm thư mục trạng thái | Xem lỗi khởi tạo và phục hồi đúng cặp volume, bí mật. Không khởi tạo lại mật khẩu tùy tiện |
| Mất phiên hoặc không thấy lịch | Trình duyệt, origin, hồ sơ người dùng và quyền lưu trữ | Kiểm tra đúng hồ sơ. Không thể khôi phục phiên cục bộ bằng bản sao DB văn phòng |
| Trợ lý không dùng Messaging | Bản dựng, cấu hình proxy, capabilities, đồng ý chia sẻ và hạn mức | Tiếp tục xử lý cục bộ. Không đưa token vào frontend hoặc mở API công khai |

Mỗi lần nâng cấp cần giữ bản cài trước, sao lưu phù hợp và kiểm tra tương thích schema. Trên VM, `deploy/current` và `deploy/private/current` ghi mã cây đã triển khai của từng môi trường. Để quay lui, hoàn tác thay đổi ứng dụng bằng `git revert`, đẩy lên GitHub, đồng bộ và dựng lại trong checkout cố định, phát hành cho đúng môi trường rồi kiểm thử lại. Tách việc phục hồi dữ liệu khỏi quay lui phiên bản ứng dụng. Không xóa volume để xử lý lỗi nâng cấp.

## 9. Kế hoạch kiểm chứng sản phẩm

### Tiêu chí kỹ thuật

| Phạm vi | Bằng chứng cần thu |
| --- | --- |
| Tên sản phẩm và bốn trụ cột | Hero đúng tên, trụ cột ở mục kế tiếp, hỗ trợ hai ngôn ngữ, bàn phím và màn hình 320, 390 px |
| Trợ lý | Hai nút mở cùng lịch sử cá nhân. Không làm mất bản nháp Query. Kiểm tra cả từ chối chia sẻ, đồng ý chia sẻ và nhãn không hợp lệ |
| Kỹ năng AI | 12 lựa chọn, lưu bộ qua tải lại, đưa vào Query, kiểm tra nguồn của Knowledge Q&A, chọn kênh độc lập và nhận bản nháp không gửi ra ngoài |
| Môi trường nội bộ | Không có cổng host, hai mạng nội bộ, không mở GoMeet và nhận dạng qua trình duyệt, chặn route ghi của console và gateway |
| Bộ cài | So tổng kiểm, nạp đủ ba image, cài trên volume mới trong môi trường tạm, chạy lại với cùng volume và đối chiếu dữ liệu |
| Nghiệp vụ trước thí điểm | Chạy lại console riêng với chứng từ đến muộn, duyệt đồng thời, sai người, mất kết nối và gửi lệnh trùng. Đối chiếu biên nhận ở máy chủ |

### Đo giá trị với người dùng

Đây là **mục tiêu thử nghiệm**, chưa có số liệu thử với nhân sự ngân hàng. Dùng 10 người nghiệp vụ, hai bộ hồ sơ giả lập có độ khó tương đương. Đảo thứ tự giữa thao tác hiện tại và ATOMS cho hai nhóm. Ghi mốc bắt đầu, lần phân loại đầu tiên, lần yêu cầu trợ giúp và các lần sửa. Báo cáo cả số mẫu, trung vị và ngoại lệ.

| Chỉ số | Cách tính | Mục tiêu thử |
| --- | --- | --- |
| Tự tạo được agent | Số người hoàn tất đúng luồng trong 10 phút, không cần gợi ý | Ít nhất 8/10 |
| Thời gian chờ phân loại | Mức giảm trung vị so với cách làm thủ công trên hồ sơ tương đương | Ít nhất 20% |
| Khả năng truy vết | Quyết định có đủ người thực hiện, phiên bản và biên nhận hợp lệ trên tổng quyết định đã ghi | 100% |
| Sai phạm trong bộ ca kiểm soát | Số lần ghi sai quyền, ghi theo phiên bản cũ, ghi trùng hoặc gửi ra ngoài | 0 |

Dừng thử khi có sai phạm hoặc không xác định được kết quả một lệnh ghi. Chỉ mở rộng khi đã xử lý nguyên nhân và chạy lại tình huống lỗi. Ưu tiên tiếp theo là đưa phiên bản, quyền, lịch và bằng chứng về máy chủ. Khi đã xác nhận nhu cầu ở quầy, thử Electron với một máy quét và một thư mục được cấp phép. Chỉ bật từng dịch vụ AI sau khi đối chiếu tài liệu, quyền truy cập, chính sách dữ liệu và kết quả trên mẫu tổng hợp.

### Bản đồ mã nguồn và kiểm thử

| Phần | Điểm bắt đầu |
| --- | --- |
| Landing, Query, bộ dựng | [Trang chủ và bộ công cụ](frontend/landing-kit/README.md), [đăng nhập công khai](frontend/landing-kit/login.ts), [tour và đăng nhập bản riêng](frontend/src/features/studio/Landing.tsx), [useWorkshop](frontend/src/features/studio/useWorkshop.ts), [hợp đồng workspace](contracts/atomix.md) |
| Trợ lý và bộ kỹ năng | [personalChat](frontend/src/features/studio/personalChat.ts), [skillCatalog](frontend/src/features/studio/skillCatalog.ts), [aiSkills](frontend/src/features/studio/aiSkills.ts) |
| Đồ thị và lịch | [Workflows](frontend/src/features/studio/Workflows.tsx), [pipeline](frontend/src/features/studio/pipeline.ts), [useOperations](frontend/src/features/studio/useOperations.ts) |
| Dịch vụ văn phòng | [FastAPI](backend/src/factory/entrypoints/atomix.py), [Compose](infra/atomix/compose.yaml), [SQL](infra/atomix/seed.sql) |
| Vận hành nội bộ | [Cấu hình bổ sung](infra/deploy/private/compose.yaml), [khởi động](infra/deploy/private/start), [cài ngoại tuyến](infra/deploy/private/offline) |
| Hợp đồng AI | [Cấu hình](backend/src/factory/bootstrap.py), [gateway](backend/src/factory/entrypoints/ai_tools.py), [kiểm thử](backend/tests/contract/test_ai_tools.py) |
| Kiểm thử trình duyệt | [ATOMS](tests/e2e/atoms.spec.ts), [điều hướng](tests/e2e/workspace-nav.spec.ts), [xưởng công cụ](tests/e2e/workshop.spec.ts), [workflow](tests/e2e/workflows.spec.ts), [HTTPS](tests/e2e/public-office.spec.ts) |

Các tên thư mục, entrypoint, khóa lưu và tên image có chứa `atomix` hoặc `AI` được giữ ở lớp kỹ thuật để tương thích với mã và dữ liệu sẵn có. Tên hiển thị của sản phẩm là **ATOMS**.
