# ATOMS | Kiến trúc nền tảng cho ngân hàng

[PDF một trang](diagrams/atoms-platform.pdf) · [PNG 3800 × 4060](diagrams/atoms-platform.png) · [SVG phóng to](diagrams/atoms-platform.svg) · [Bản chỉnh sửa draw.io](diagrams/atoms-platform.drawio)

[![Kiến trúc ATOMS gồm ứng dụng, API, dịch vụ và dữ liệu, điều phối LangGraph. Các khung nét đứt màu cam biểu thị phương án đề xuất.](diagrams/atoms-platform.png)](diagrams/atoms-platform.svg)

**Cách đọc.** Ba khối phía trên mô tả đường đi từ ứng dụng qua API đến dịch vụ và dữ liệu. Khối phía dưới mô tả cách LangGraph điều phối công việc. Mũi tên xanh xám nét đứt chỉ dữ liệu có thể được truy xuất. Viền cam nét đứt đánh dấu đề xuất. Dải AWS và G-AsiaPacific thể hiện phương án hạ tầng, không phải đường truyền hồ sơ cho đối tác.

Sơ đồ đối chiếu [Studio Enterprise](runbooks/sovereign.md) tại [`9c98053`](https://github.com/PhuocDang2104/hongkong-agent-factory/tree/9c98053574735b321ef30e56073f6fa56deb8628). Bản thử chạy trên Google Cloud, dùng dữ liệu mô phỏng. [Demo công khai](runbooks/gcp.md) và Studio Enterprise có phạm vi truy cập riêng. Chưa triển khai AWS, chưa cấp quyền vận hành cho G-AsiaPacific và chưa phát hành ứng dụng Electron.

## Một yêu cầu đi qua bốn tầng

Ví dụ, một chuyên viên muốn tạo agent đọc chứng từ và lập danh sách giấy tờ còn thiếu. Mỗi kết luận cần có nguồn đối chiếu. Chuyên viên giữ quyền quyết định với từng bản nháp.

| Tầng | Cách ATOMS xử lý |
|---|---|
| **1 · Ứng dụng** | Trên Web Studio, chuyên viên mô tả yêu cầu qua Query, chỉnh bằng Canvas và xem kết quả ở bàn. [Electron](../ATOMS.md#7-khi-nào-cần-tải-ứng-dụng) là lựa chọn đề xuất cho máy quét và thư mục được cấp quyền. |
| **2 · Giao tiếp** | NGINX chuyển yêu cầu REST tới FastAPI. Trình duyệt nhận tiến độ qua SSE. Các tiến trình nền chạy lịch, lập chỉ mục và giao kết quả đã được duyệt. [Hợp đồng HTTP](../contracts/sovereign.md) mô tả phiên bản, sự kiện và phê duyệt. |
| **3 · Dịch vụ và dữ liệu** | Dịch vụ tra skill được phép, xác định phiên bản và nguồn. Danh mục AI tools có bản xem trước Speech, Document AI, vnSocial và các thao tác SmartBot. [Phân loại ý định Messaging](langgraph-factory.md#AI) dành cho trợ lý cá nhân khi có cấu hình và sự đồng ý. |
| **4 · Điều phối** | [Factory Graph](../backend/src/factory/sovereign/builder.py) gom công việc của năm phòng ban, chạy thử và đóng gói. Apply tạo release tại bàn. [Runtime Graph](../backend/src/factory/sovereign/graphs.py) ghim release cho từng lượt chạy. Mỗi nháp có luồng duyệt riêng. [Dịch vụ thực thi](../backend/src/factory/sovereign/runtime.py) kiểm tra lại quyền và phiên bản nguồn trước khi giao nội bộ. |

### Tại sao có bốn hình trụ dữ liệu?

- **PostgreSQL** lưu quyền, phiên bản, kết quả, checkpoint và quan hệ gốc. RLS giới hạn các dòng được đọc. Bản phát hành mới chỉ thay thế bản đang dùng sau khi Apply thành công.
- **pgvector và FTS** là hai chỉ mục tìm kiếm trong PostgreSQL. Khi lập kế hoạch, Factory [tìm tối đa ba nguồn theo tiêu đề](../backend/src/factory/sovereign/builder.py#L60-L80). Decision Model chọn chiến lược theo quyền, loại workflow và digest.
- **Neo4j** giữ bản chiếu quan hệ. [Truy xuất](../backend/src/factory/sovereign/knowledge_search.py) có thể mở rộng theo đồ thị với chế độ `kg` hoặc `graphrag`. [Kiểm tra phụ thuộc release](../backend/src/factory/sovereign/knowledge.py#L126-L144) dùng SQL. Nếu bản chiếu chậm hoặc lệch phiên bản, [dịch vụ Graph](../backend/src/factory/sovereign/knowledge_graph.py) đọc từ PostgreSQL.
- **SeaweedFS** cung cấp API tương thích S3 cho tệp có phiên bản. [Kho bằng chứng](../backend/src/factory/sovereign/knowledge_store.py) gắn phiên bản tệp và mã băm với bản ghi. Nguồn chỉ cho phép tham chiếu không được lập chỉ mục nội dung.

## Phương án AWS và G-AsiaPacific

Ưu tiên đưa các dịch vụ hiện có vào tài khoản ngân hàng quản lý. Giữ API, hợp đồng dữ liệu và luồng phê duyệt để có thể chạy tại chỗ. Thử bằng dữ liệu tổng hợp trước khi xem xét kết nối nghiệp vụ.

| Ưu tiên | Dịch vụ đề xuất | Áp dụng cho ATOMS và cách kiểm tra |
|---|---|---|
| **1 · Mạng và tài khoản** | [G-AsiaPacific Secured AWS Landing Zone](https://www.g-asiapac.com/secured-aws-landing-zone/) và [AWS Control Tower](https://docs.aws.amazon.com/controltower/latest/userguide/aws-multi-account-landing-zone.html) | Tách môi trường thử, vận hành và nhật ký kiểm toán. Đặt dịch vụ trong subnet riêng của VPC. Thử truy cập từ ngoài mạng ngân hàng và kiểm tra rằng API nội bộ, DB và worker không mở cổng công khai. |
| **1 · Dịch vụ ứng dụng** | [Amazon ECS trên AWS Fargate](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/getting-started-fargate.html) và [VPC endpoints](https://docs.aws.amazon.com/AmazonECS/latest/bestpracticesguide/security-network.html) | Tách web, API, gateway và từng worker thành dịch vụ có quyền riêng. Kiểm tra thay thế một tác vụ khi đang chờ duyệt, tiếp tục từ checkpoint và không giao trùng phiếu. |
| **1 · Dữ liệu** | [Amazon RDS PostgreSQL với pgvector](https://aws.amazon.com/about-aws/whats-new/2024/11/amazon-rds-for-postgresql-pgvector-080/) và [Multi-AZ](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.html) | Giữ RLS, FTS và pgvector trên cùng cơ sở dữ liệu. Chọn phiên bản hỗ trợ extension trước khi chuyển. Giữ Neo4j trong mạng riêng. Kiểm tra quyền chéo đơn vị, chuyển đổi dự phòng, phục hồi bản sao lưu và dựng lại bản chiếu từ SQL. |
| **1 · Bằng chứng và bí mật** | [Amazon S3 Versioning](https://docs.aws.amazon.com/AmazonS3/latest/userguide/manage-versioning-examples.html), [AWS KMS và chính sách S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html), [Secrets Manager](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-app-secrets-manager.html) | Điều chỉnh `S3Store` để dùng vùng được duyệt và quyền của tác vụ ECS. Tạo bucket qua cấu hình hạ tầng. Kiểm tra đọc đúng phiên bản, khớp mã băm, thu hồi quyền và xoay bí mật. |
| **2 · Vận hành** | [G-AsiaPacific Managed AWS Services](https://www.g-asiapac.com/managed-aws-services/) | Đề xuất đối tác hỗ trợ giám sát độ trễ API, hàng đợi lập chỉ mục, tác vụ lỗi và chi phí theo môi trường. Ngân hàng phê duyệt quyền hỗ trợ có thời hạn. Chỉ hiển thị số liệu đã lược bỏ dữ liệu hồ sơ. |
| **3 · Mô hình tùy chọn** | [Amazon Bedrock qua AWS PrivateLink](https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html) | Bổ sung adapter vào [gateway](../backend/src/factory/sovereign/gateway.py). Chỉ bật khi chính sách cho phép. Xác minh [vùng xử lý của từng mô hình](https://docs.aws.amazon.com/bedrock/latest/userguide/models-region-compatibility.html) riêng với đường kết nối mạng. Kiểm thử chế độ không dùng LLM và từ chối yêu cầu ra ngoài vùng được duyệt. |

**Lựa chọn tại chỗ.** Khi dữ liệu phải ở lại trung tâm dữ liệu của ngân hàng, giữ PostgreSQL, pgvector, Neo4j và kho tương thích S3 trên hạ tầng nội bộ. Tắt kết nối tới mô hình bên ngoài theo chính sách. [Cấu hình Enterprise hiện có](../infra/sovereign/compose.yaml) là cơ sở thử nghiệm. Cần kiểm chứng SSO, dự phòng và phục hồi trước khi vận hành thực tế. Gói máy chủ riêng hiện có phạm vi khác bản Enterprise.

## Tệp thiết kế

Mở [tệp draw.io](diagrams/atoms-platform.drawio) bằng **File → Open from → Device** để thay nội dung từng tầng. Biểu trưng ATOMS, AI tools, AWS và G-AsiaPacific lấy từ [landing kit](../frontend/landing-kit/landing/assets). Biểu tượng kỹ thuật dùng [Lucide](https://lucide.dev/license) và [Devicon](https://github.com/devicons/devicon/tree/v2.17.0) theo [giấy phép đi kèm](diagrams/icon-licenses.txt).
