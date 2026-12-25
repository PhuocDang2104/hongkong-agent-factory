# ATOMS — Agentic Tool Operations & Manufacturing for Sovereignty

**A Sovereign AI Agents Software Factory for Banking**

> ATOMS Sovereign is a multi-agent software factory that empowers banking teams to build, validate, and deploy their own applications while retaining control over their data, infrastructure, and software.

[Nguyên lý ATOMS từ tạo agent đến vận hành](docs/nguyen-ly-atoms.md) · [Đặc tả sản phẩm và kiến trúc](ATOMS.md) · [Bốn trụ cột](https://atoms-vnpt.duckdns.org/#sovereignty) · [Giao diện BFSI](docs/ATOMS-BFSI.pdf)

**[Đặc tả kỹ thuật LangGraph Factory](docs/langgraph-factory.md)** · [Query và 5 agent phòng ban](docs/langgraph-factory.md#factory) · [Decision Model](docs/langgraph-factory.md#decision) · [Neo4j](docs/langgraph-factory.md#data) · [API](docs/langgraph-factory.md#api) · [Nghiệm thu 40 câu](docs/langgraph-factory.md#tests)

## Bản triển khai

[Ba vị trí ACB và 14 tác vụ BFSI](docs/bfsi-roles.md) · [CI/CD trên phuoc-web-vm](docs/runbooks/gcp.md) · [Theo dõi bản phát hành main](https://github.com/PhuocDang2104/vnpt-agent-factory/actions/workflows/atoms-main.yml)

[Kịch bản nhân viên hạ tầng ACB](docs/acb-workspace.md) · [Đăng nhập tiếng Việt](https://atoms-vnpt.duckdns.org/login?lang=vi) · [Hướng dẫn mua sắm PDF](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/MS-01.pdf) · [Phiếu kiểm soát DOCX](https://atoms-vnpt.duckdns.org/api/v1/acb/documents/MS-01.docx)

| Môi trường | Phạm vi |
| --- | --- |
| Studio Enterprise trên staging | [LangGraph Factory](docs/langgraph-factory.md) · [Hướng dẫn mở và chạy thử](docs/runbooks/sovereign.md) · [Canvas, Graph và nghiệm thu](docs/acceptance.md). LangGraph, checkpoint PostgreSQL, Neo4j và S3 trên stack riêng. Dữ liệu nghiệp vụ giả lập. |
| ATOMS nội bộ | Web riêng, API và PostgreSQL trong mạng cô lập trên VM thuộc VPC Google Cloud. Chỉ truy cập qua socket được bảo vệ. [Triển khai và truy cập](docs/runbooks/gcp.md). |
| On-Premises | [Tải gói Linux x86_64 và SHA-256](https://github.com/PhuocDang2104/vnpt-agent-factory/releases/tag/atoms-on-prem-d408291). [Hướng dẫn cài đặt ngoại tuyến](ATOMS.md#83-cài-tại-chỗ-khi-máy-đích-không-có-internet) dùng cùng web riêng, FastAPI và PostgreSQL 16. |
| VNPT AI Hackathon 2026 | Demo công khai dùng dữ liệu mẫu, cơ sở dữ liệu và mạng riêng biệt với bản nội bộ. Không dùng hồ sơ thật. |

Trong **Skills/Tools → VNPT**, mở **SmartBot · Ingest**, chọn **Create skill set** và thêm **SmartBot · Reply**. Lưu bộ, mở lại từ **Skill sets** rồi bấm **Use in Query**. Thử **Build an expense tracker**. Trong Canvas, chọn kênh ở từng bước và chạy **Run**. Kết quả là bản nháp. Không có tin nhắn nào được gửi đi. Bộ kỹ năng cũng có SmartVoice, SmartReader và vnSocial. Trợ lý chính chỉ được phép nhận nhãn ý định từ SmartBot khi bật gateway riêng.

## Văn phòng và công cụ

[Studio production](https://vnpt-agent-factory.34-87-189-25.sslip.io/?view=agents&lang=en&mode=3d) và [bản demo](https://atoms-vnpt.duckdns.org/) đều mở Pip từ **New Agent**. Chọn **Xem demo** để xem Pip đối soát hóa đơn hoặc [Skill Recorder](https://vnpt-agent-factory.34-87-189-25.sslip.io/?view=recorder&lang=en) để làm mẫu bằng bảng thực hành, bản ghi hoặc video. PA và Skill Recorder giữ thanh điều hướng Studio. Demo mở Workspace toàn màn hình. Mỗi tên miền có vùng lưu trữ riêng. Hãy dùng cùng tên miền để mở lại lịch sử trò chuyện.

[Cài Mirror](https://atoms-vnpt.duckdns.org/?view=mirror-setup) để ATOMS nhận ra việc bạn lặp lại hằng ngày. [Dữ liệu được ghi và cách phát hành](frontend/mirror/README.md)

[Tham quan VNPT Tower](https://atoms-vnpt.duckdns.org/?view=building) · [Danh sách Agents](https://atoms-vnpt.duckdns.org/?view=agents) · [Google Cloud](docs/runbooks/gcp.md) · [VNPT AI](docs/vnpt-ai.md)

Bấm logo **ATOMS** ở đầu trang để trở về tháp VNPT. Thân tháp tròn, kính phản xạ, dải ốp trắng và mái cong được dựng từ ảnh tham chiếu. Cả hai tầng làm việc dùng bán kính 18,4 m, với chiều cao tầng 4,25 m trong mô hình. Kích thước là ước lượng để giữ không gian thao tác trong ứng dụng.

Tại [Archive → Agentic Factory](https://atoms-vnpt.duckdns.org/?view=archive), bấm một nhân sự mặc định để phóng gần và xem hồ sơ chỉ đọc với nhiệm vụ, đầu vào và đầu ra. Chọn logo ATOMS để trở về toàn cảnh. Nút VNPT AI ở góc dưới bên phải mở trợ lý cá nhân cao hết màn hình. Trợ lý mặc định dùng tiếng Anh và theo lựa chọn ngôn ngữ trên landing hoặc trang đăng nhập. Trên web chính, Pip hỗ trợ tiếng Việt và tiếng Anh qua API trợ lý. Lịch sử và bản nháp của từng cuộc trò chuyện được lưu riêng trong trình duyệt. Chỉ dùng dữ liệu mẫu, nhất là trên máy dùng chung.

[Skills/Tools](https://atoms-vnpt.duckdns.org/?view=skills) dùng chung danh mục với **New agent → Skills** trong Query. Bấm một thẻ để xem định nghĩa, đầu vào và đầu ra. Dùng **Edit with Query** để sửa quy tắc hoặc tạo bản sao. **Create skill set** mở hộp chọn và xếp thứ tự. Dùng **Save set** để lưu, mở bộ đã lưu rồi chọn **Use in Query**. Các agent đã dựng nằm trong **Agents**. Trong [Archive](https://atoms-vnpt.duckdns.org/?view=archive), chọn phiên và phiên bản rồi chuyển giữa **Workers** và **Activity**.

Sau khi đăng nhập, camera đi từ tòa nhà vào tầng **Agents** một lần. Chọn **2D** để mở thẻ agent. Trên thanh công cụ 2D, bấm **⋮** để chọn **Canvas**, **Table** hoặc **Graph**. Chuyển sang [3D](https://atoms-vnpt.duckdns.org/?view=agents&mode=3d) để sắp xếp bàn. Chọn agent để xem workflow. **Workflow Assistant** mở Query của agent đó. **Activity** hiển thị từng lần chạy, thời gian và kết quả có thể mở rộng. **+ New Agent** mở cuộc trò chuyện mới với [Pip](https://atoms-vnpt.duckdns.org/?view=pa&lang=vi). Xem lại yêu cầu rồi chọn **Gửi sang Query**. Tại bàn ACB, mở **Company DB** hoặc **Database and infrastructure** để duyệt chứng từ và quy định theo đồ thị. Chuông cạnh **VN/EN** hiển thị các lần tạo và chạy gần đây.

Mã nguồn được sao chép từ cây làm việc `AI_Factory_HongkongBank` trên máy làm việc. Các tên nội bộ như `atomix`, khóa lưu trữ và cấu trúc thư mục được giữ để tương thích với phần mềm gốc. Console Trade Finance nằm ngoài dịch vụ công khai.

[Kịch bản trình diễn 90 giây](docs/demo-90s.md) · [Kiểm tra giao diện](docs/visual-review.md)

## Workspace

[Workspace contract](contracts/atomix.md) · [3D assets and licenses](assets/district/README.md) · [Test record](docs/acceptance.md)

[Tour the factory](https://atoms-vnpt.duckdns.org/) · [Demo login](https://atoms-vnpt.duckdns.org/login) · [3D office](https://atoms-vnpt.duckdns.org/?view=building) · [Canvas](https://atoms-vnpt.duckdns.org/?view=canvas)

Scroll through **Build**, **Office** and **Ship** or choose a chapter. Drag the 3D scene or use the arrow keys to turn it. Press Home to center it. Devices without WebGL show still renders of the same stations.

On **Log in**, use the prefilled employee account and choose **Sign in**. Anyone with the same demo login shares saved agents, Query, Canvas drafts, skills, layouts, schedules and Activity across browsers. Use synthetic data only. Private assistant chats, offline HTML entries and guest sessions stay on the device. To add work created before account sync, sign in on the original browser and select **Settings → Workspace → Import from browser**. Existing account items take precedence. See [Studio storage](contracts/atomix.md).

## Chat Live

Open **Chat Live** beside the text prompt in **Query**. **Workflow Assistant** opens that same conversation for the selected agent. Choose English or Vietnamese, then **Start mic**. Partial speech appears as a preview. Each finished phrase goes directly to the same builder or workflow editor as a typed request. Try “Build an expense tracker” in Query, then “Limit to 2” in the workflow assistant.

The private build disables browser speech recognition and external GoMeet links. On the public demo, voice input requires a supported browser, a secure context and microphone permission. The browser may process speech online. ATOMS keeps the resulting text in the conversation and does not store audio. Speech playback reads English replies and can be muted. Use the text field if voice is unavailable. **End live chat** returns to the conversation.

## Build an automation

1. On the public demo, choose **New Agent**, describe your task to Pip and review the brief before clicking **Send to Query**. The factory chooses rules for calculations and record keeping. Requests for analysis can add simulated model steps. Include “without an LLM” to restrict a build to fixed rules.
2. Open **Skills** on the empty canvas or **Add skill** on a workflow. Search by name or function. Hover over a tile or focus it with the keyboard to read its description. Choose skills before a build, or drag one onto an open graph.
3. Choose **Create**, name a skill **Robotics brief** and enter “Keep only robotics, remove duplicates, then limit to 2”. You can also send “Create a skill to uppercase” in the workflow assistant. Factory supports filtering, limits, sorting, deduplication, text cleanup, case conversion and email extraction. New text skills appear under **Processing**. Copies stay in the original skill’s category. Each workflow retains a copy of the steps it uses.
4. In **Agents**, switch between the card directory and the 3D floor. Each bay holds 15 desks. Drag a robot or name tag to an empty desk or swap two occupants. To move between bays or use the keyboard, focus the agent’s name tag and press **Shift+Enter** to choose a destination. Schedules and history move with the agent.
5. Hover over or select **Company DB** on the right to inspect the published departments, workers and tasks. **Runtime** lists local agent status, scheduled jobs and runs. The standalone build identifies its bundled sample.

## Standalone frontend for synthetic demos

The standalone target is a development and demo build. Use the private stack for a VPC or on-premises workspace. The legacy static hosting manifests are outside the ATOMS private release path.

The standalone entry uses a [bundled sample](frontend/src/features/studio/sample.json) with five departments and ten simulated tasks. The PostgreSQL publication and private console are separate build targets. The previous VNPT deployment is historical.

## Standalone preview on an isolated build host

Use Node 22.13 or later and pnpm 10.28.0. From the repository root, run the following commands.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run build:factory
pnpm run preview
```

Open [the tour](http://127.0.0.1:4173/), [3D Office](http://127.0.0.1:4173/?view=building) or [Canvas](http://127.0.0.1:4173/?view=canvas). Canvas opens with **Build an agent** and **Query**. Select an agent desk from the menu beside **Agent workflow** to see its own process. A new build opens the assigned agent’s graph. This route works without WebGL. For development, use `pnpm dev`. The command `pnpm build` remains the private console build. Run `pnpm lint` and `pnpm test` to check the frontend.

## Explore Industry Radar

Guests arrive in the 3D Agents office with **Industry Radar** at desk 01. Choose **2D** for the directory. Select its card or switch to **3D** and select the robot. The workflow opens with chat closed. Use **Workflow Assistant** to ask about it or request an edit. Choose **Back to agent list** to return to the previous view. Open **Agent settings** next to **Close panel** to configure the agent. Select **Activity** for history. The agent card menu also provides **Agent details**.

1. Press **Run**. The three simulated feeds supply eight items. The workflow merges them, removes two duplicates, checks six headlines against a known story and returns five new items.
2. Click **Computer Vision** or **Novelty agent** to inspect intermediate data. The vision node reads sample image labels. The model node chooses a deterministic response format. No social account or live inference endpoint is connected.
3. Send **Keep only robotics** in the workflow assistant. Drag **LinkedIn** from **Add skill** onto the canvas. Run again to get four robotics items. Drag nodes to arrange them, double-click an edge to disconnect it and drag between compatible ports to reconnect. Use Undo or Reset to restore a working graph.
4. Open a worker from **Archive → Workers → View profile** to inspect its read-only assignment and handoff. Choose a desk to test changes to its output. **Apply workflow** attaches the graph to subsequent runs, including scheduled runs and handoffs. **Use default** restores the original graph. Query edits the tool definition separately.

## Run an agent from its desk

Select **+ New Agent** on the public demo and ask Pip to **Build an industry news agent for robotics**. Review the brief and choose **Send to Query**. Select **Inspect in Agents** once the build finishes. A session gets a numbered desk when its first build starts. Later versions use that same desk. The ten factory workers stay on the original floor.

1. **Run now** filters the local sample. The first run returns two robotics headlines. Repeat the run to see zero new matches. In **Configure**, append a synthetic headline such as `Robotics | Cedar tests a new gripper`, save and run again. Pasted RSS and Atom XML are supported. The agent makes no network requests.
2. For a handoff, create a second session with **Build an agent to summarize by topic**. On the first desk, select the second agent under **Configure → Call after success**. Add a new headline before rerunning. Follow the arrow to inspect the receiving desk’s **History**. The 3D floor draws links within each bay. The directory tracks all bays.
3. For a tracker, choose **Open tool**, enter a synthetic record and return to the desk. **Summarize tool records** counts saved entries and totals numeric fields. The downloadable HTML is independent of records in the site.
4. **Schedule** supports manual runs, every five minutes, hourly or daily at local time. Leave a workspace tab open. A suspended or closed workspace checks for overdue runs on return and runs once per overdue schedule. Studio stores settings and the last 15 receipts per desk in PostgreSQL for signed-in employees. Guests use browser storage.

## Use the factory

1. **3D** starts at the VNPT Tower entrance. After two seconds the camera pulls back to an elevated overview and begins a slow orbit. Camera input suspends automatic rotation for eight seconds. In **Building**, drag horizontally to orbit, vertically to change elevation, or right-drag to pan. Click the scene to focus the camera controls. Use WASD, Q/E, the wheel and Home. Pedestrians walk along the pavement and use the entrance steps. Click the tower or **Agents** to return to the 3D desks. The lower floor opens from **Archive**.
2. On the public demo, **+ New Agent** opens Pip. Choose **Watch demo** to see a worked example or describe a task, review the brief and choose **Send to Query**. Query’s session picker lets you resume a build. On an ACB demo account the directory shows the three agents assigned to that role.
3. Open **Archive** for the 3D factory, **Workers** and **Activity**. Its five departments share the selected build. The ten workers represent tasks in those departments. Select a department and a worker to inspect its assignment. Use **Ctrl K** or **Cmd K** for search.
4. Use the **…** menu on the Agents card to download the tool after the build. Open the standalone HTML file in a browser to enter, edit and export sample records. Each version has its own storage key. Chat history and records are excluded from the file. Open tool in Studio to share records within an employee account and version. Saving a record in the downloaded tool affects only that browser.

Use the sun or moon in the header to switch between light and true black. Each department has one pixel animal on the 3D floor and in **Workers**. Product uses foxes, Architecture owls, Software Engineering cats, Quality raccoons and Operations a penguin. Coat and jacket colors identify the ten workers. Search by name, animal, role or task. Expand a worker to inspect its log. **View profile** opens the read-only input, role and output summary. In **Settings**, enable **Reduce motion** for a static tower overview and seated agents. Preferences are saved in the browser.

See the [Google Cloud deployment guide](docs/runbooks/gcp.md) for the current site.

## Private console · Trade Finance

Văn phòng thử nghiệm cho Hong Kong AI Agents Challenge, Finance & Business #7. Người lập chọn hoặc mô tả quy trình, sửa đồ thị, thử trên bản sao, kích hoạt và chạy ngay. Người kiểm soát kiểm tra tài liệu, trả lại hoặc duyệt một thư vào hộp thử. Toàn bộ hồ sơ đều giả lập.

Quy trình QA và cấu hình triển khai cũ được giữ trong [runbook VNPT](docs/runbooks/vnpt.md). Bản Google Cloud chạy riêng và không sử dụng các tên miền ATOMIX.

## Phiên bản và cấu hình

Node 22.21.1, pnpm 10.28.0, React 19, Vite 7, TypeScript strict, React Flow, Three.js, Blender 4.3.2, Python 3.12.16, uv 0.13.15, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic và PostgreSQL 16. Hai lockfile do VNPT sinh. Dockerfile ghim digest và phiên bản bản vá. Thay đổi base hoặc thư viện yêu cầu kiểm thử lại.

`MODEL_BACKEND=rules` là chế độ mặc định của console nghiệp vụ. ATOMS cho phép đơn vị vận hành lựa chọn mô hình theo chính sách riêng. Các phương án cũ trong [ADR](docs/adr/001-models.md) chỉ là tài liệu lịch sử. Bật 3D trong console cần cả BUILD_OFFICE_3D và OFFICE_3D_ENABLED, manifest khớp và WebGL 2. Bản cơ bản dùng Pixel Harbour Day.

## Đường dẫn

| Nội dung | Vị trí |
|---|---|
| React, router, bố cục, màn hình | [frontend/src/app](frontend/src/app) |
| Văn phòng, trợ lý, Builder, agent, duyệt, lịch sử và cài đặt | [frontend/src/features](frontend/src/features) |
| WebGL và bản dựng nguồn | [office3d](frontend/src/plugins/office3d), [Blender](assets/blender) |
| API, worker, nghiệp vụ và adapter | [backend/src/factory](backend/src/factory) |
| Hợp đồng và DB | [contracts](contracts), [migrations](backend/migrations) |
| Playwright | [tests/e2e](tests/e2e) |
| Kết quả, giới hạn và cách trình diễn | [Nghiệm thu](docs/acceptance.md), [Kiến trúc](docs/architecture.md), [Demo 90 giây](docs/demo-90s.md) |
