# ATOMIX | Agentic Tool Operations & Manufacturing for Infrastructure eXecution

[Workspace contract](contracts/atomix.md) · [3D assets and licenses](assets/district/README.md) · [Test record](docs/acceptance.md)

[Tour the factory](https://atomix-factory.duckdns.org/) · [Demo login](https://atomix-factory.duckdns.org/login) · [3D office](https://atomix-factory.duckdns.org/?view=building) · [Canvas](https://atomix-factory.duckdns.org/?view=canvas)

Scroll through **Build**, **Office** and **Ship** or choose a chapter. Drag the 3D scene or use the arrow keys to turn it. Press Home to center it. Devices without WebGL show still renders of the same stations.

Choose **Open factory** to enter as a guest, or use the prefilled demo account on **Log in**. The tab remembers demo sign-in for navigation only. The workspace is public. Use synthetic data only. The hosted workspace reads an office snapshot from the API. Builds, skills, desk layouts and schedules stay in the current browser, including after choosing **Log out** below the sidebar avatar.

## Chat Live

Open **Chat Live** beside the text prompt in **Query** or in an individual workflow's assistant. Choose English or Vietnamese, then **Start mic**. Partial speech appears as a preview. Each finished phrase goes directly to the same builder or workflow editor as a typed request. Try “Build an expense tracker” in Query, then “Limit to 2” in the workflow assistant.

Voice input requires a supported browser, a secure context and microphone permission. The browser may process speech online. ATOMIX keeps the resulting text in the conversation and does not store audio. Speech playback reads English replies and can be muted. Use the text field if voice is unavailable. **End live chat** returns to the conversation.

## Build an automation

1. Open **Query → New agent**. Answer **What would you like to automate?** The factory chooses rules for calculations and record keeping. Requests for analysis can add simulated model steps. Include “without an LLM” to restrict a build to fixed rules.
2. Open **Skills** on the empty canvas or **Add skill** on a workflow. Search by name or function. Hover over a tile or focus it with the keyboard to read its description. Choose skills before a build, or drag one onto an open graph.
3. Choose **Create**, name a skill **Robotics brief** and enter “Keep only robotics, remove duplicates, then limit to 2”. You can also send “Create a skill to uppercase” in the workflow assistant. Factory supports filtering, limits, sorting, deduplication, text cleanup, case conversion and email extraction. Saved skills appear in **My skills**. Each workflow retains a copy of the steps it uses.
4. In **Agents**, switch between the card directory and the 3D floor. Each bay holds 15 desks. Drag a robot or name tag to an empty desk or swap two occupants. **Arrange desks** also supports keyboard navigation and moving between bays. Schedules and history move with the agent.
5. Hover over or select **Company DB** on the right to inspect the published departments, workers and tasks. **Runtime** lists local agent status, scheduled jobs and runs. The standalone build identifies its bundled sample.

## Deploy the standalone frontend on Vercel

Import **PhuocDang2104/atomix-factory**, choose **main**, leave the Root Directory at the repository root and keep the build settings from [vercel.json](vercel.json). If the project already uses **frontend** as its root, [frontend/vercel.json](frontend/vercel.json) supplies the corresponding paths. The [Vercel configuration](https://vercel.com/docs/project-configuration/vercel-json) builds the English ATOMIX site with pnpm 10.28.0. No API key, VM, remote database or environment variable is required.

The standalone entry uses a [bundled sample](frontend/src/features/studio/sample.json) with five departments and ten simulated agents. The PostgreSQL publication and private console are separate build targets. The previous VNPT deployment is historical.

## Local preview

Use Node 22.13 or later and pnpm 10.28.0. From the repository root, run the following commands.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run build:factory
pnpm run preview
```

Open [the tour](http://127.0.0.1:4173/), [3D Office](http://127.0.0.1:4173/?view=building) or [Canvas](http://127.0.0.1:4173/?view=canvas). Canvas opens with **Build an agent** and **Query**. Select a desk or worker from the menu beside **Agent workflow** to see its own process. A new build opens the assigned agent’s graph. This route works without WebGL. For development, use `pnpm dev`. The command `pnpm build` remains the private console build. Run `pnpm lint` and `pnpm test` to check the frontend.

## Explore Industry Radar

The home view opens at **Building**. Select the **Agents** floor and click the robot, its name tag or its directory entry. **Industry Radar** is the single built-in agent at desk 01. Its workflow opens in the main workspace, with a live 3D view of the selected desk in a corner of the canvas. Click the preview to go **Back to 3D** or press **Esc** to return to the floor. **Desk** opens the run controls, schedule and history. Open **Activity** to follow the build tasks.

1. Press **Run workflow**. The three simulated feeds supply eight items. The workflow merges them, removes two duplicates, checks six headlines against a known story and returns five new items.
2. Click **Computer Vision** or **Novelty agent** to inspect intermediate data. The vision node reads sample image labels. The model node chooses a deterministic response format. No social account or live inference endpoint is connected.
3. Send **Keep only robotics** in the workflow assistant. Drag **LinkedIn** from **Add skill** onto the canvas. Run again to get four robotics items. Drag nodes to arrange them, double-click an edge to disconnect it and drag between compatible ports to reconnect. Use Undo or Reset to restore a working graph.
4. Open a worker from **Workers → Workflow** to inspect its assignment. Choose a desk to test changes to its output. **Apply to desk** attaches the graph to subsequent runs, including scheduled runs and handoffs. **Detach** removes the applied graph. Query edits the tool definition separately.

## Run an agent from its desk

Open **Agentic Factory** and ask Query to **Build an industry news agent for robotics**. Select **Inspect in Agents** once the build finishes. A session gets a numbered desk when its first build starts. Later versions use that same desk. The ten factory workers stay on the original floor.

1. **Run now** filters the local sample. The first run returns two robotics headlines. Repeat the run to see zero new matches. In **Configure**, append a synthetic headline such as `Robotics | Cedar tests a new gripper`, save and run again. Pasted RSS and Atom XML are supported. The agent makes no network requests.
2. For a handoff, create a second session with **Build an agent to summarize by topic**. On the first desk, select the second agent under **Configure → Call after success**. Add a new headline before rerunning. Follow the arrow to inspect the receiving desk’s **History**. The 3D floor draws links within each bay. The directory tracks all bays.
3. For a tracker, choose **Open tool**, enter a synthetic record and return to the desk. **Summarize tool records** counts saved entries and totals numeric fields. The downloadable HTML is independent of records in the site.
4. **Schedule** supports manual runs, every five minutes, hourly or daily at local time. Leave a workspace tab open. A suspended or closed workspace checks for overdue runs on return and runs once per overdue schedule. The browser stores settings and the 15 latest receipts per desk. Clearing site data removes them.

## Use the factory

1. **3D** starts at the ATOMIX entrance. After two seconds the camera pulls back to the street view and begins a slow orbit. Camera input suspends automatic rotation for eight seconds. In **Building**, drag horizontally to orbit, vertically to change elevation, or right-drag to pan. Click the scene to focus the camera controls. Use WASD, Q/E, the wheel and Home. Pedestrians walk along the pavement and use the entrance steps. Click the tower or **Go to Agentic Factory** to enter the office and open **Query** automatically.
2. Each page load selects **Industry Radar**. The four-minute simulation loops automatically. Choose a saved session in Query to resume personal work. Its worked example shows how eight inputs become five new stories and includes a **Download example tool** button. To start another session, choose **New agent**. Try “Build an expense tracker”, “Add fields: Project, Budget:number”, “Rename to Travel expenses” and “What changed?”. For exact control, use **Edit settings**. Query uses a built-in template assistant for record tables, boards and calculators. It does not call an external model or run user code.
3. Switch between **3D** and **Canvas** in the header. Canvas shows the inputs, skills, model and output of one selected agent or worker. The icon rail opens **Office**, **Agents**, **Workers**, **Activity** and **Settings**. The right panel provides quick access to activity, agents, workers and Query. Sending a build request opens its workflow in Canvas. Select a department or agent for the assignment and event log. Use **Ctrl K** or **Cmd K** to search. Personal builds progress through local assembly and validation steps.
4. Use **Download tool** after the build. Open the standalone HTML file in a browser to enter, edit and export sample records. Each version has its own storage key. Chat history and records are excluded from the file. Sessions stay in local browser storage, so changing browsers, clearing site data or changing the site origin will change what you see.

Use the sun or moon in the header to switch between light and true black. Each department has one pixel animal on the 3D floor and in **Workers**. Product uses foxes, Architecture owls, Software Engineering cats, Quality raccoons and Operations a penguin. Coat and jacket colors identify the ten workers. Search by name, animal, role or task. Expand a worker to inspect its log and open its workflow. In **Settings**, enable **Reduce motion** for a static street view and seated agents. Preferences are saved in the browser.

For the previous cloud-only setup, see the [VNPT runbook](docs/runbooks/vnpt.md#atomix) and historical tag `atomix-vnpt-42ee3a6`.

## Private console · Trade Finance

Văn phòng thử nghiệm cho Hong Kong AI Agents Challenge, Finance & Business #7. Người lập chọn hoặc mô tả quy trình, sửa đồ thị, thử trên bản sao, kích hoạt và chạy ngay. Người kiểm soát kiểm tra tài liệu, trả lại hoặc duyệt một thư vào hộp thử. Toàn bộ hồ sơ đều giả lập.

## Bản bàn giao VNPT

Tag Git `qa-vnpt-1932e2f` đánh dấu bản giao diện trắng và mô hình Central đã chạy trên VNPT. Từ Git Bash, dùng `bash scripts/vnpt-remote preview 1932e2fd5f5453f0d4dcecca60dd257c6a839be4` để nối SSH tới demo riêng đã chạy. Mở [AI Factory](http://localhost:8080) và chọn **checker → Building**. [Cách sử dụng](docs/runbooks/vnpt.md#dùng-thử-giao-diện-từ-máy-windows) · [Kết quả](docs/acceptance.md) · [Ảnh giao diện](docs/visual-review.md).

Ảnh và báo cáo nằm ngoài Git. Tải bằng `bash scripts/vnpt-remote evidence 1932e2fd5f5453f0d4dcecca60dd257c6a839be4` từ máy đã cấp quyền. Chưa có đường dẫn staging HTTPS.

## Bắt đầu từ bản Git sạch

Máy điều phối cần Git, OpenSSH đã cấu hình alias my-cloud và Bash. GNU Make là giao diện rút gọn. Không cài package, chạy máy chủ ứng dụng hoặc tự động hóa trình duyệt tại máy điều phối. Tất cả các bước ứng dụng chạy trên VM VNPT đã nhận diện.

```sh
make vnpt-preflight
make vnpt-sync
make vnpt-verify
make vnpt-evidence
```

Trên Windows có Git Bash, lệnh tương đương từng bước là `bash scripts/vnpt-remote preflight`, `sync`, `verify`, `evidence` với cùng tiền tố. Chỉ snapshot Git đã commit được chuyển. Xem [runbook VNPT](docs/runbooks/vnpt.md) để biết điều kiện kết nối và cách chạy từng bài kiểm tra.

- QA khép kín dùng `bash scripts/vnpt-remote demo`. PostgreSQL, OIDC thử, worker và web chỉ giao tiếp trong mạng Docker của dự án. Danh tính QA gồm maker, checker, checker_2 và data_owner. Importer chỉ dành cho job nội bộ. Không có mật khẩu mặc định. Tên project là afdemo ghép với 9 ký tự đầu của SHA. `bash scripts/vnpt-remote down` dừng project demo của SHA đang chọn và giữ volume. Mỗi lần chạy verify dùng project afcheck riêng, tự dừng khi qua tất cả bước.
- `bash scripts/vnpt-remote benchmark` đo trên Chromium trong VNPT. Bộ đo riêng không có trong bản phát hành. Báo cáo màn hình, SBOM và kết quả kiểm tra vào thư mục evidence theo SHA. Thư mục này nằm ngoài Git.
- `make vnpt-release` chỉ chuyển route staging khi đã có origin HTTPS, OIDC có MFA, điều khiển hạ tầng và kiểm tra nguồn gốc. `make vnpt-rollback RELEASE=<SHA>` chỉ chấp nhận revision tốt đã ghi nhận tại staging. [Quy trình rollback](docs/runbooks/rollback.md).

## Phiên bản và cấu hình

Node 22.21.1, pnpm 10.28.0, React 19, Vite 7, TypeScript strict, React Flow, Three.js, Blender 4.3.2, Python 3.12.16, uv 0.13.15, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic và PostgreSQL 16. Hai lockfile do VNPT sinh. Dockerfile ghim digest và phiên bản bản vá. Thay đổi base hoặc thư viện yêu cầu kiểm thử lại.

`MODEL_BACKEND=rules` là chế độ mặc định. OpenAI chỉ dành cho test được duyệt tại Việt Nam. Bản đề xuất production dùng hai model DeepSeek. Xem [đề xuất sản phẩm](docs/product-proposal.md) và [ánh xạ model](docs/adr/001-models.md). Bật 3D cần cả BUILD_OFFICE_3D và OFFICE_3D_ENABLED, manifest khớp và WebGL 2. Bản cơ bản dùng Pixel Harbour Day.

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
