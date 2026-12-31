# ATOMS landing kit

Thư mục này chứa mã trang giới thiệu và giao diện đăng nhập công khai của ATOMS, hình ảnh, font, thư viện hiệu ứng, skill và công cụ đóng gói. Có thể sao chép nguyên thư mục để chỉnh phần giới thiệu độc lập. Phiên demo, Factory và các công cụ đã lưu vẫn thuộc ứng dụng chính.

## Chỉnh trang

| Tệp | Dùng khi cần |
| --- | --- |
| [skills/atoms-landing/SKILL.md](skills/atoms-landing/SKILL.md) | Hướng dẫn cho người hoặc agent tiếp tục phát triển trang |
| [index.html](index.html) | Chỉnh nội dung tiếng Anh, cấu trúc trang, liên kết và thứ tự tải |
| [login.html](login.html), [login.ts](login.ts), [login.css](landing/login.css) và [atom-orbit.js](landing/assets/atom-orbit.js) | Chỉnh giao diện đăng nhập và hiệu ứng logo |
| [landing/app.js](landing/app.js) | Chỉnh điều hướng, thời gian chuyển cảnh, trạng thái Prompt và lịch chạy thử |
| [landing/cards.js](landing/cards.js) và [landing/scene.js](landing/scene.js) | Chỉnh thẻ xoay, biểu tượng, ánh sáng, chuyển cảnh xanh và hình minh hoạ bốn trụ cột |
| [landing/assets/figure.js](landing/assets/figure.js) và [landing/assets/studio.js](landing/assets/studio.js) | Chỉnh góc nhân vật, lớp WebGL, vị trí màn hình và giao diện laptop |
| [landing/style.css](landing/style.css), [glass.css](landing/glass.css), [layout.css](landing/layout.css) | Chỉnh kiểu chữ, các lớp nền, nút, thẻ và bố cục theo kích thước màn hình |
| [runtime.json](runtime.json) | Khai báo từng tài nguyên được phép phục vụ và MIME type |
| [mount.ts](mount.ts) và [vite.ts](vite.ts) | Tích hợp vào frontend hiện tại |

## Bản tích hợp

Từ thư mục gốc của repo, đọc `AGENTS.md`, `frontend/AGENTS.md` và [runbook Google Cloud](../../docs/runbooks/gcp.md). Dự án dùng Node 22 và pnpm 10.28.0. Chạy kiểm tra trong checkout đã đồng bộ trên `phuoc-web-vm` theo runbook.

```sh
bash scripts/vnpt-gcp test-web
```

Lệnh này kiểm tra lint, Vitest, TypeScript và Vite của frontend. Playwright cho trang công khai chạy thủ công bằng `scripts/vnpt-gcp e2e` trên bản đã phát hành. Xem [public-office.spec.ts](../../tests/e2e/public-office.spec.ts), [atoms.spec.ts](../../tests/e2e/atoms.spec.ts) và [workshop.spec.ts](../../tests/e2e/workshop.spec.ts) để biết các tình huống cần kiểm tra.

Trong chế độ `standalone` và `atomix` công khai, [atomix.tsx](../src/atomix.tsx) nạp tour tại trang chủ và form đăng nhập tại `/login`. Trình duyệt lấy các tài nguyên từ `/landing/`. Liên kết `/login` và `/?view=building` giữ nguyên origin của môi trường đang chạy. Bản riêng sử dụng `VITE_ATOMS_PRIVATE=true` và giữ tour văn phòng. Khi thay ảnh hoặc thêm mã, cập nhật `runtime.json` cùng chỗ sử dụng.

Trên trang chủ, các liên kết **Open Factory** đều mở trang đăng nhập. Trang này dùng [tài khoản demo của ứng dụng](../src/features/studio/DemoAccount.ts). Bấm **Sign in** để vào Factory. Trang chủ và trang đăng nhập chỉ hiển thị tiếng Anh, kể cả khi mở liên kết cũ có `?lang=vi`. [google.ts](google.ts) hỏi máy chủ rồi mới tải nút của Google. Khi máy chủ chưa bật hoặc Google không tải được, nút giữ trạng thái khóa. Nút Microsoft hiển thị “Coming soon”.

## Xem riêng và đóng gói

Trang giới thiệu dùng Inter Variable của Factory. Chữ ATOMS ở đầu trang và khi tải giữ FK Grotesk. Bản tích hợp nạp Inter qua `src/atomix.tsx`. Hai công cụ bên dưới đọc cùng gói `@fontsource-variable/inter` từ `frontend/node_modules` và kèm giấy phép khi đóng gói. Nếu chưa cài các phụ thuộc của frontend, hai công cụ sẽ cảnh báo và dùng font hệ thống cho phần chữ Inter.

Với repo này, chạy từ gốc repo trên máy chủ dự án được chỉ định.

```sh
node frontend/landing-kit/scripts/preview.mjs 4173
node frontend/landing-kit/scripts/pack.mjs qa
```

Lệnh đầu phục vụ trang tại `http://127.0.0.1:4173/`. Dừng bằng Ctrl+C. Bản xem riêng chỉ mô phỏng các bước trên trang. Kiểm tra luồng từ **Open Factory** đến **Sign in** trong bản tích hợp. Lệnh thứ hai tạo thư mục mới trong `qa/` và in đường dẫn. Nếu bỏ đối số, công cụ dùng thư mục tạm của hệ điều hành. Phục vụ nội dung thư mục đầu ra ở gốc một HTTP origin để các đường dẫn `/landing/` hoạt động.

## Tài nguyên

Logo cuộc thi lấy từ [Hong Kong AI Agent Challenge](https://www.cyberport.hk/file/news/hong-kong-ai-agent-challenge-agents-in-actions/) của Cyberport. Ba ảnh PNG trong `landing/assets/hk-*-logos.png` giữ nguyên bố cục gốc. Mỗi `viewBox` trong `index.html` hiển thị một logo. Khi thay bộ ảnh, kiểm tra lại vị trí cả 31 logo.

Thẻ trong cảnh Connect dùng biểu trưng [SCNet.AI](https://cdn.scnet.cn/assets/images/scnet_global_v2.svg) và các tệp `kimi-color.svg`, `qwen-color.svg`, `openrouter.svg` của [LobeHub Icons](https://github.com/lobehub/lobe-icons) theo [giấy phép MIT](landing/LOBE-ICONS-LICENSE.txt).

GSAP 3.15.1 giữ thông báo bản quyền và [điều khoản sử dụng](https://gsap.com/standard-license/) trong tệp phân phối. Three.js r180 của tour đi kèm [giấy phép MIT](landing/THREE-LICENSE.txt). Phiên bản này tách khỏi Three.js của văn phòng. Ảnh minh hoạ nhân vật hư cấu được tạo cho bản demo. Giữ các thông báo bản quyền và kiểm tra quyền phân phối font `grotesk.woff2` trước khi phát hành ra ngoài dự án.
