# ATOMS Studio trên Google Cloud

Bản thử chạy tại dự án `project-660d7005-291d-4362-add`, vùng `asia-southeast1`, zone `asia-southeast1-b`. Máy `phuoc-web-vm` dùng chung với các hệ thống khác. Chỉ dự án Compose `atoms-staging` và cây `deploy/sovereign` thuộc bản thử. Không chuyển DNS hay tuyến của bản demo công khai hoặc console riêng.

## Truy cập

Dùng tài khoản SSH đã được cấp quyền và giữ kết nối trong lúc xem.

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8080:/srv/vnpt-agent-factory/deploy/sovereign/run/web.sock "dev-phuoc@$ATOMS_SSH_HOST"
```

- [Query và Canvas](http://127.0.0.1:8080/?view=canvas) · Mở Query, chọn **Enterprise**, chọn mẫu hoặc nhập mô tả. Có thể ghi các bước thao tác dưới dạng ghi chú, dừng và xóa trước khi gửi. Phiên thử không đọc màn hình, tab thật hay dữ liệu máy.
- [Agents](http://127.0.0.1:8080/?view=agents) mở ở chế độ **Cards**. Mở menu cạnh tiêu đề **Agents** để chuyển sang **Table** hoặc **Graph**. Dùng Enter để mở, phím mũi tên để di chuyển, Enter để chọn và Escape để đóng. Chọn tên agent từ Cards hoặc Table để mở Canvas của agent đó. Hai chế độ dùng chung bộ lọc, trạng thái và kết quả.
- Để quản lý các bàn trên máy chủ, mở **Query → Enterprise**, đóng khung Query và chọn **Agents**. Sau khi gắn bản phát hành, có thể dùng **Open Agents** để tới thẳng bàn tương ứng. Nút đóng trong hàng chọn bàn đưa bạn về danh sách thông thường.
- **Graph** hiển thị các quan hệ Enterprise theo quyền hiện tại. Kéo nền để di chuyển, kéo một nút để bố trí lại cụm, lăn chuột hoặc chụm hai ngón để thu phóng. Chọn nút để xem liên kết vào, ra, phiên bản, nơi sử dụng và ảnh hưởng khi thu hồi. Mở **Local Graph** rồi đổi độ sâu. Graph theo theme Studio, nền trắng khi dùng Light mode. Ở bản chạy độc lập, Graph chỉ hiển thị các agent, bàn và bước workflow trong trình duyệt.
- [Skills/Tools](http://127.0.0.1:8080/?view=skills) cho phép tạo bản sao cấu hình. Chọn bản sao trong Canvas để xem trước thay đổi. Các workflow đã áp dụng giữ nguyên phiên bản.
- Sau khi xác nhận persona và kế hoạch, sửa cấu hình bằng Query hoặc Canvas. Chọn **Test sandbox**, xem báo cáo và bản mẫu. Tiếp tục với **Approve release**, **Apply to desk**, **Open Agents**, **Run**. Lịch, liên kết hai bàn và quay về bản cũ nằm trong **Releases, schedule & handoff**.
- Với Procurement, tạo và thử riêng Supplier Status Tracker và Next-Step Nudger. Chọn bàn Tracker, đặt **Waiting rows to** thành bàn Nudger rồi lưu. Tại mỗi lần chạy có thể mở dòng P-024 và đối chiếu nguồn. Trạng thái SENT chỉ xác nhận mô phỏng nội bộ đã nhận yêu cầu.

Địa chỉ trình duyệt phải dùng loopback cổng 8080 theo chính sách Host và Origin của Nginx. Nếu cổng đã bận, tránh ngắt tiến trình khác. Đóng tunnel sau khi kiểm tra.

## Cấu trúc và giới hạn

```mermaid
flowchart LR
  UI[Studio] -->|SSH socket| N[Nginx]
  N --> A[FastAPI]
  A --> F[Factory Graph]
  A --> R[Runtime Graph]
  S[Scheduler] --> R
  F --> P[(PostgreSQL + pgvector)]
  R --> P
  F -->|Mục tiêu mẫu nếu cho phép| G[Gateway]
  G --> O[compatibility API Responses]
  P --> I[Index worker]
  I --> K[(Neo4j)]
  A -->|Kiểm tra quyền và phiên bản| K
  A --> B[(S3 SeaweedFS)]
  P --> D[Delivery worker]
  D --> T[Biên nhận thử nội bộ]
```

- Bật giao diện bằng `VITE_ATOMS_PRIVATE=true` và `VITE_ATOMS_UPGRADE=true` khi build. Entry point `factory.entrypoints.sovereign:app` mở rộng FastAPI Studio. Console OIDC, Alembic cũ và endpoint office giữ nguyên. Nginx ghi đè danh tính trong socket do SSH bảo vệ. Mọi người được cấp quyền vào socket dùng chung một tài khoản demo. Đây là giới hạn của bản thử. Cần tích hợp danh tính riêng của ngân hàng trước khi dùng dữ liệu thực.
- Identity trong giao dịch gồm tenant, team, người dùng và vai trò. PostgreSQL áp RLS trên chứng cứ, bản ghi, checkpoint và sự kiện. API tự cấp thread. Dịch vụ lập lịch, chỉ mục và gửi dùng ba role PostgreSQL riêng. Factory và Runtime sử dụng chung tiến trình API cho yêu cầu tương tác. Khóa giao dịch theo tenant tuần tự hóa ghi và kiểm tra phiên bản.
- Learn tạo RequirementSpec và AcceptanceSpec. Sau xác nhận, Owen tạo hợp đồng dữ liệu và Atlas tra cứu danh mục đã lọc. Mia, Kai và Nova chạy song song, cùng hoàn tất trước khi chờ kiểm thử. Theo thử các fixture cố định. Zara kiểm quyền và chính sách. Jude ghim manifest sau khi duyệt. Xem [LangGraph Factory](../langgraph-factory.md), [hợp đồng](../../contracts/sovereign.md) và [quy tắc cùng các ca kiểm thử](../sovereign-execution.md).
- Bản nháp có optimistic locking qua If-Match. Khi sửa phải thử và duyệt lại. Chỉ nhận các skill đã đăng ký và tham số có schema. Query hỗ trợ bốn họ workflow và thay đổi tham số đã biết. Yêu cầu mơ hồ chuyển REVIEW. Phát triển thao tác mới cần được kỹ sư rà soát và đăng ký. Bản thử dừng khi bế tắc, không tự tạo mã để vượt qua các điều kiện.
- Runtime ghim release, điều phối theo cạnh, dùng Send cho các hồ sơ và gộp theo khóa. Mỗi phiếu có một thread chờ riêng. Chỉnh nội dung thay phiếu. Đích gửi bị giới hạn theo kênh thử đã duyệt. Trước khi duyệt và trước khi ghi biên nhận, đọc lại nguồn giả lập, thế hệ kích hoạt bàn, phiên bản, quyền và nội dung. Mất xác nhận giữ DELIVERY_UNKNOWN, không tự gửi lại. Đổi bản rồi quay về không khôi phục hiệu lực phiếu cũ.
- Các lớp enterprise, business, operational, factory và memory dùng nguồn có phiên bản. Tài liệu chỉ được tham chiếu sẽ không có tệp hoặc vector. Tệp được che dữ liệu nhạy cảm, kiểm digest và đọc theo version ID của S3. Tìm kiếm hỗn hợp kết hợp FTS với vector đặc trưng cục bộ 256 chiều, không cần API embedding. GraphRAG ở đây mở rộng trích đoạn theo liên kết có giới hạn. Trợ lý hiện dẫn nguồn để người dùng đối chiếu.
- Outbox ghi trong cùng giao dịch với thay đổi cạnh. Worker ghi projection Neo4j theo scope và revision. Graph có phân trang, lọc, kiểm tra lại từng nút và cạnh theo SQL. Khi mất kết nối, còn mục chờ hay lệch phiên bản, UI hiển thị POSTGRES. Khi khớp, UI hiển thị NEO4J. Nghiệp vụ vẫn đối chiếu PostgreSQL và nguồn có thẩm quyền. Bản thử đối chiếu đầy đủ projection trước khi phân trang, cần đo tải trên dữ liệu lớn.
- Gateway là dịch vụ duy nhất có mạng ra ngoài. Chỉ dùng compatibility API khi người dùng chọn LIVE. Chỉ một mục tiêu demo cố định theo loại được gửi, không gửi Query nguyên văn, ghi chú hoặc chứng cứ. Nội dung sinh là diễn đạt mục tiêu. Logic quyết định và cấp quyền độc lập với mô hình. `without an LLM` chặn cả nhánh phụ, fallback và bàn nhận. Các kênh và dữ liệu nghiệp vụ dùng FIXTURE. Không có kết nối tài khoản ngân hàng, thư, nhắn tin hay quyết định thật.

## Build và kiểm thử

Đẩy thay đổi đã rà soát lên GitHub main, sau đó chạy `bash scripts/gcp-pull` từ Git Bash. Mọi lệnh dưới đây chạy trên máy đã xác thực. Không gửi tệp môi trường, khóa, tài liệu đầu bài hay dữ liệu khách hàng vào build context.

```bash
cd /srv/vnpt-agent-factory
bash scripts/vnpt-gcp test-api
bash scripts/vnpt-gcp test-web
bash scripts/vnpt-gcp sovereign-api
bash scripts/vnpt-gcp sovereign-web
bash scripts/vnpt-gcp sovereign-test
bash scripts/vnpt-gcp sovereign-knowledge
bash scripts/vnpt-gcp sovereign-ablation
bash scripts/vnpt-gcp sovereign-qa
bash scripts/vnpt-gcp sovereign-restart
bash scripts/vnpt-gcp sovereign-regression
bash scripts/vnpt-gcp sovereign-compare
```

Mỗi lệnh kiểm tra hostname, user, đường dẫn, nhánh, mã từ GitHub và các tệp thừa. Các image dịch vụ dữ liệu được ghim digest trong [compose.yaml](../../infra/sovereign/compose.yaml). Trên máy mới phải nạp các image này cùng image Playwright trước khi dùng chế độ pull never. Bản thử giữ volume độc lập của PostgreSQL, Neo4j và SeaweedFS. Các khóa được tạo trong thư mục riêng dưới deploy/sovereign, ngoài Git.

`sovereign-knowledge` giữ lại phép thử nhanh 4 câu. `sovereign-ablation` chạy riêng 32 câu cần một tool và 8 câu cần hai tool, không gọi gateway. Mỗi lần chạy tạo hai phạm vi dữ liệu giả lập riêng. Kiểm tra `evidence/<git-tree>/ablation.json` trên VM để xem `summary.all`, `summary.challenge`, số lần đọc Neo4j, thứ hạng và thời gian từng lượt. Chạy sau `sovereign-api` trên cùng cây Git với image. Xem [cách chấm và số liệu](../acceptance.md).

Khi thật sự cần lượt LIVE và đã được cấp phép, đặt biến `OPENAI_ENV_FILE` thành đường dẫn tuyệt đối tới tệp secret backend thuộc tài khoản triển khai trên VM. Chạy `bash scripts/vnpt-gcp sovereign-key` để nạp đúng biến ATOMS_COMPAT_KEY vào secret riêng rồi tạo lại gateway. Chạy `sovereign-live` thay cho `sovereign-qa` một lần. Dùng `sovereign-audit` để dò khóa trong tệp Git, bundle web, log của stack và evidence của revision. Không lưu giá trị khóa vào dòng lệnh, tài liệu hay trình duyệt.

`sovereign-restart` cố ý khởi động lại API staging, giữ một Query chờ xác nhận và một nháp chờ duyệt từ scheduler. Lệnh xác minh tiếp tục đúng hai thread, từ chối lượt duyệt thứ hai và nhận đúng biên nhận FIXTURE. Có thể xảy ra 502 ngắn trong lúc tiến trình khởi động.

## Migration và quay lui

1. Lần đầu tạo riêng database studio và seed văn phòng mẫu. [roles.sql](../../infra/sovereign/roles.sql) tạo role, [migrate.py](../../backend/src/factory/sovereign/migrate.py) thiết lập schema checkpoints qua PostgresSaver rồi áp dụng [knowledge.sql](../../infra/sovereign/knowledge.sql) và [core.sql](../../infra/sovereign/core.sql) trong giao dịch. Kiểm tra extension vector, 10 nhân vật và tính hợp lệ của bản ghi. Không ghi vào volume demo, console hay Atomix.
2. `sovereign-api` chạy lại migration và backfill. Dùng `sovereign-kg` để dựng lại projection từ dữ liệu gốc. Thao tác có thể chạy lại. Trước khi bảo trì dữ liệu lâu dài cần sao lưu nhất quán PostgreSQL và phiên bản tệp S3, kiểm thử phục hồi trên volume mới và giữ bản cũ cho tới khi xác nhận.
3. Quay lui một bàn bằng Roll back. Bản cũ phải còn đủ quyền. Detach trở về bản đầu đã kiểm thử nếu có nhiều bản, hoặc ngắt bản tùy chỉnh duy nhất. Lịch và bàn giao được tắt khi tháo hoặc đổi bản.
4. Dừng toàn bộ staging bằng `bash scripts/vnpt-gcp sovereign-stop`. Volume và secret vẫn được giữ. Để quay lại mã đã biết tốt, dùng Git revert cho thay đổi tương ứng, đồng bộ main rồi build lại staging. Không dùng lệnh xóa volume hay chuyển route production.
