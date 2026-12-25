# ATOMS · Pip và Agentic Factory

Pip là một trợ lý xuyên suốt từ New Agent đến Query trên Canvas. Pip có thể thảo luận, giải thích hoặc đề xuất chỉnh sửa. Khi người dùng xác nhận yêu cầu tạo agent, Pip gọi **Agentic Factory** dưới dạng subgraph LangGraph. Kết quả là bản nháp có thể kiểm thử.

## Luồng nhà máy

[Phóng to SVG](diagrams/pip-factory.svg) · [PDF một trang](diagrams/pip-factory.pdf) · [PNG 2×](diagrams/pip-factory.png) · [Chỉnh sửa trong draw.io](diagrams/pip-factory.drawio) · [Mã Mermaid đầy đủ](diagrams/pip-factory.mmd)

[![Luồng nhà máy ATOMS qua bốn giai đoạn. Pip tiếp nhận yêu cầu, Factory lập và kiểm tra kế hoạch, các phòng ban dựng và thử agent. Studio public lưu bản nháp trên Canvas. Studio Enterprise cần phê duyệt trước khi phát hành.](diagrams/pip-factory.svg)](diagrams/pip-factory.svg)

**Từ kế hoạch đến bản dựng.** Trong [`FactoryState`](../backend/src/factory/sovereign/pip_factory.py), Pip giữ yêu cầu, ngữ cảnh được phép đọc, kế hoạch và lỗi cần sửa. Nếu cần điều chỉnh, `refine` gọi lại bộ lập kế hoạch một lần rồi chuyển về `critique`. Khi kế hoạch đạt, các phòng ban dùng chung [`BuildState`](../backend/src/factory/sovereign/departments.py). Ba nhánh giao diện, logic và kết nối là ba đầu việc của Software Engineering.

**Sau `TESTED`**, mỗi môi trường có một đường đi riêng.

- [Studio public](../backend/src/factory/sovereign/studio.py) trả bản dựng về Canvas. Canvas chạy thử trên hai bộ dữ liệu mẫu trước khi lưu bản nháp và các skill mới. Người dùng chọn **Run** để chạy agent.
- [Studio Enterprise](../backend/src/factory/sovereign/builder.py) chờ người có quyền phê duyệt. Platform Operations đóng gói `ReleaseManifest`. Khi người dùng chọn **Apply**, hệ thống kiểm tra lại quyền, bản đã thử và phiên bản tại bàn. Nếu kiểm tra thất bại, bản đang chạy vẫn giữ nguyên.

<details>
<summary><strong>Xem Mermaid rút gọn cho New Agent trên Studio public</strong></summary>

```mermaid
flowchart TB
  U([Người dùng]) --> P{"Pip · Người dùng muốn gì?"}
  P -->|Trao đổi| Q["Trả lời hoặc hỏi rõ một điểm"]
  P -->|Sửa agent| E["Đọc Canvas · đề xuất thay đổi"]
  E --> C{"Cần xác nhận?"}
  C -->|Có| A["Xem thay đổi và quyết định"]
  C -->|Không| W["Cập nhật bản nháp"]
  A -->|Đồng ý| W
  P -->|Xác nhận tạo agent| R
  K[("Danh mục đã cấp quyền<br/>Schema · chính sách · skill")] -.-> R

  subgraph F["Agentic Factory · LangGraph subgraph"]
    direction TB
    R["Retrieve · tạo FactoryState"] --> L["Plan · thiết kế các nhánh và điều kiện"]
    L --> S{"Đã có skill phù hợp?"}
    S -->|Có| B["Biên dịch DAG và kiểm tra kiểu dữ liệu"]
    S -->|Thiếu phép xử lý văn bản| N["Tạo skill bằng các phép được hỗ trợ"]
    N --> B
    B --> V{"Critique · khớp yêu cầu?"}
    V -->|Cần sửa lần đầu| X["Refine · sửa theo lỗi cụ thể"]
    X --> S
    V -->|Đạt| T["Kiểm thử và khóa cấu hình từng node"]
  end

  S -->|Thiếu kết nối hoặc quyền| Q
  V -->|Cần hỏi hoặc vẫn sai| Q
  T --> D{"Canvas chạy thử đạt?"}
  D -->|Có| H(["Lưu agent và skill mới"])
  D -->|Không| Z["Báo lỗi · giữ nguyên phiên bản trước"]

  classDef assistant fill:#eef4ff,stroke:#3667dc,color:#10275a
  classDef decision fill:#fff7e5,stroke:#bc7316,color:#713d04
  classDef storage fill:#f4efff,stroke:#7358bd,color:#35256c
  classDef success fill:#e8faf5,stroke:#14856b,color:#074d40
  class P,S,V,C,D decision
  class R,L,B,X,T,N,Q,E assistant
  class K storage
  class H,W success
  style F fill:#f8faff,stroke:#a9bfe9
```

</details>

## Hợp đồng kỹ thuật

| Thành phần | Hành vi |
| --- | --- |
| Hội thoại | Tối đa 30 cặp hỏi đáp gần nhất. Phần cũ giữ mục tiêu đầu và những điều chỉnh gần đây trong tối đa 2.400 ký tự. Đoạn trao đổi trước khi tạo agent chỉ lưu trong trình duyệt theo người dùng. |
| Lập kế hoạch | Yêu cầu đã xác nhận tối đa 12.000 ký tự. Mỗi lần lập hoặc sửa kế hoạch có tối đa 8.192 token đầu ra. Chỉnh Canvas có tối đa 4.096 token. |
| Suy luận | Mặc định `medium`. Chuyển `high` với yêu cầu dài, nhiều nhánh, xếp hạng, kiểm chứng, Canvas từ 8 node hoặc khi sửa kế hoạch. Bộ đánh giá dùng `medium`. |
| Truy xuất | Xếp hạng từ khóa và vector cục bộ Việt–Anh, chọn 12 skill rồi bổ sung phụ thuộc. Đưa vào ngữ cảnh schema, quan hệ và trích đoạn chính sách từ danh mục huấn luyện được phép đọc. Không gửi bản ghi nghiệp vụ cho planner. |
| Tạo skill | Ưu tiên tái sử dụng bộ quy tắc trùng khớp. Mỗi bản nháp tạo tối đa 4 skill, mỗi skill gồm 1–8 phép xử lý dòng. Có thể yêu cầu Pip thêm skill vào luồng văn bản đang mở và xác nhận trước khi áp dụng. |
| Kiểm thử | DAG có 2–32 node, tối đa 64 cạnh và một đầu ra. Kiểm tra kiểu nguồn, điều kiện ghép, đường tới đầu ra và cấu hình từng node. Cho phép một lượt sửa. Canvas chạy hai bộ dữ liệu tổng hợp trước khi lưu. |

Skill mới hỗ trợ làm sạch, đổi hoa/thường, loại trùng, sắp xếp, lọc giữ hoặc loại bỏ, giới hạn số dòng và trích email. Pip hỏi lại nếu cần API mới, quyền mới hoặc thuật toán ngoài tập này. Mô hình không thể tự cài mã thực thi.

## Hai agent được dựng bằng Factory

```mermaid
flowchart LR
  subgraph S["Supplier Pulse"]
    direction LR
    X["Apify · X"] --> M["Gộp và loại trùng<br/>theo đường dẫn"]
    FB["Apify · Facebook"] --> M
    LI["Apify · LinkedIn"] --> M
    M --> B["VNPT Summary"]
    M --> T["VNPT Sentiment"]
    M --> V["Xác minh nguồn"]
    B & T & V --> R["Ghép theo bài đăng<br/>Xếp hạng nhà cung cấp"]
    R --> O[/"Sheet · nguồn và điểm"/]
  end
  subgraph C["Call Review"]
    direction LR
    I[("Kho bản ghi cá nhân")] --> ST["VNPT SmartVoice<br/>Loại trùng theo mã"]
    ST --> CB["VNPT Summary"]
    ST --> CT["VNPT Sentiment"]
    ST --> CV["Xác minh bản ghi"]
    ST --> G["Chấm 4 tiêu chí"]
    CB & CT & CV & G --> CR["Ghép theo mã cuộc gọi<br/>Kiểm tra lại điểm"]
    CR --> CO[/"Sheet · điểm và gợi ý"/]
  end
  style S fill:#f5f9ff,stroke:#98b4ed
  style C fill:#f8f6ff,stroke:#b2a4e5
```

- **Supplier Pulse** làm tròn điểm `50 + 50 × (tích cực − tiêu cực) / (số bài + 2)`. Điểm thể hiện phản hồi trong tập bài đã đọc. Người dùng tự đánh giá nhà cung cấp.
- **Call Review** cộng 25 điểm cho mỗi hành vi có bằng chứng trong lời thoại gồm ghi nhận vấn đề, nhận trách nhiệm, hẹn thời hạn và xác nhận bước tiếp theo. Cảm xúc của khách là thông tin tham khảo.

Các nhánh độc lập dùng cùng tập đầu vào. Studio tính theo thứ tự phụ thuộc và ghép theo khóa. Hai mẫu trên hiển thị kết quả trực tiếp. Khi người dùng yêu cầu duyệt, luồng chạy có thêm trạng thái chờ.

```mermaid
flowchart LR
  J["Kết quả bước trước"] --> H{"Human-in-the-loop"}
  H -->|Duyệt| O[/"Tiếp tục đến đầu ra"/]
  H -->|Từ chối| R["Dừng lượt chạy · Revise"]
  R -.-> U(["Sửa bản nháp với Pip"])
  style H fill:#fff5cd,stroke:#ce8f04
```

Bản demo sử dụng nguồn tổng hợp. Apify đọc trang huấn luyện và các skill VNPT chạy ở chế độ mô phỏng. Thử nói với Pip “Tạo một agent đọc RSS mẫu. Tạo skill Clean Feed để bỏ dấu #, viết hoa, loại trùng rồi sắp xếp A–Z. Đợi tôi duyệt trước khi hiển thị.”

[Mã dựng sơ đồ](diagrams/pip-factory.mjs) · [Truy xuất](../backend/src/factory/application/services/factory_context.py) · [Trình biên dịch](../backend/src/factory/application/services/studio_dag.py) · [Hai đồ thị thực tế](../frontend/src/features/studio/procurementGraphs.ts) · [Nghiệm thu cloud](acceptance.md#pip-factory-dag)
