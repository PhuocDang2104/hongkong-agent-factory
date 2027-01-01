# ATOMS · Pip, Factory và Canvas | Implementation Plan

> **Dành cho người triển khai** · Đã triển khai P0 trên nhánh riêng. Xem [nghiệm thu](../../acceptance.md) và [bằng chứng QA](../../benchmarks/hk-quality.md). Ô trống còn cần kiểm chứng hoặc nằm trong P1. Khi tiếp tục, dùng `superpowers:executing-plans` theo từng ticket hoặc `superpowers:subagent-driven-development` nếu người phụ trách chọn chia việc cho nhiều agent. Đánh dấu từng bước bằng checkbox.

**Mục tiêu** · Người dùng chốt được quy tắc với Pip, Factory kiểm chứng đúng ý nghĩa trước khi tạo và một lần chạy cung cấp đủ bằng chứng để đối chiếu kết quả.

**Kiến trúc** · Mở rộng luồng hiện hữu tại biên giữa model, dịch vụ xử lý và ghi revision. Dùng chung cách biểu diễn quyết định, kiểm tra toàn nhóm và báo lý do. Giữ riêng thẩm quyền của Studio, Recorder và bộ thực thi.

**Công nghệ** · Python 3.12, FastAPI, Pydantic, LangGraph, PostgreSQL, React, TypeScript, Vitest, pytest, Playwright, Docker Compose và Langfuse. Dùng phiên bản khóa trong repo. Không yêu cầu thêm SDK mới.

**Spec** · [Mục S01 đến S10](../specs/2027-01-01-pip-factory-quality.md) · [Lịch và phụ thuộc](../tickets/2027-01-01-pip-factory-quality.md). Bản đề xuất ngày 01/01/2027, mốc main `22d759d5de4eee2c1cd6c44485373c42863ae69b`.

## Global Constraints

- Chỉ dùng dữ liệu tổng hợp. Không gửi thư ra ngoài, kết nối ngân hàng thật hoặc quyết định tín dụng.
- Không đặt mã bài, tên nhà cung cấp, câu mẫu, con số đáp án, thứ tự dòng hay tên model vào quy tắc nghiệp vụ. Chúng chỉ thuộc dữ liệu QA hoặc cấu hình nhà cung cấp.
- Giữ nguyên giới hạn token và tool hiện hành. Production giữ 600 lượt Pip trong cửa sổ 60 phút mỗi tiến trình, tối đa 3 yêu cầu đồng thời và 1 cho mỗi phiên. Đo trên QA riêng.
- Không mở rộng quyền đọc, tự phê duyệt, tự gửi hoặc thực hiện lại tác động khi retry. Mọi hành động nhạy cảm đi qua Review hiện có.
- Đăng nhập và khách phải tách dữ liệu. Bàn phím, màn hình hẹp, giảm chuyển động, giao diện Việt và Anh cùng ý nghĩa.
- Mọi build, test, render và triển khai trên phuoc-web-vm tại `/srv/vnpt-agent-factory`, theo `docs/runbooks/gcp.md` và `scripts/vnpt-gcp`. Local chỉ sửa nguồn, Git, SSH và xem bằng chứng.
- Giữ đề gốc, tệp người dùng, thông tin xác thực và môi trường ngoài Git và ngữ cảnh build. Không thay đổi đáp án để làm test xanh.

## Review Focus

1. **Một lệnh nhắc và một lệnh lọc có hai mốc.** Không gộp nhầm vì cùng đơn vị. AT-02 kiểm theo anchor, AT-05 áp một nhóm nguyên tử.
2. **Tab cũ xác nhận sau khi tệp hoặc quyền đổi.** AT-03 hết hiệu lực phiếu, AT-06 kiểm 409 và idempotency, AT-13 kiểm quyền trước khi đọc.
3. **Một dòng bị loại trước khi phát hiện ô bỏ sót.** AT-11 kiểm tra trước biến đổi. AT-12 sửa và tính lại từ bản nguồn. Bảng cuối không thể giấu lỗi.
4. **Lần thử trước rớt, lần hiện tại đúng ví dụ nhưng còn lỗi khác.** AT-10 phải chỉ ra lý do hiện tại và không lặp tác động.
5. **Agent cũ có mã không phải UUID, hai phiên có tên giống nhau.** AT-14 phục hồi theo quyền, AT-13 từ chối nhầm phiên và receipt không được xác thực.

---

## Cách dùng

Mỗi AT là một thay đổi có thể review độc lập. Một PR chứa mã, test và thay đổi hợp đồng cần thiết của cùng ticket. Chốt các kiểu công khai trong spec trước khi tách việc. Các chữ A đến D là vai trò đề xuất, chưa gán người. Trạng thái ban đầu là chờ duyệt. Không báo hoàn tất nếu chỉ xong phần mã.

**Bản đồ nơi sửa**

| Khu vực | Giữ trách nhiệm | Ticket |
|---|---|---|
| `domain/requirements.py`, `intent.py` | Tính tương thích của dữ kiện, không I/O và không chọn model | AT-02, 03 |
| `application/services/skill_registry.py`, `edit_capabilities.py`, `edit_batch.py` | Tham số có thật, quyền, chuẩn hóa và xem trước | AT-04, 05 |
| `entrypoints/shared.py`, `adapters/sql/studio.py`, `application/ports/studio.py` | Ranh giới tài khoản, ghi một giao dịch, phiên bản, bằng chứng duyệt | AT-06, 11, 13 |
| `sovereign/pip_factory.py`, `business_checks.py`, `verification_runner.py` | Lập kế hoạch, kiểm tra và phản biện theo tiêu chí đã chốt | AT-08 đến 10 |
| `input_report.py`, `report_records.py`, `report_rules.py`, `operations.ts` | Phạm vi nguồn, ô, biến đổi, chặn duyệt và biên nhận | AT-11, 12 |
| `useWorkshop.ts`, `collaboration/`, `assistant/`, `shared.ts` | Thao tác người dùng, chọn lần chạy, hiển thị, phục hồi | AT-07, 12 đến 15 |
| `feasibility.py`, `proactive.py`, `domain/runs.py` | Đích thao tác, lý do gợi ý và lịch | AT-15 đến 17 |
| `tests/e2e/`, `scripts/qa-hk`, adapter Langfuse | Dữ liệu chuẩn, hồ sơ thử và cổng phát hành | AT-01, 18 đến 20 |

Đường dẫn đầy đủ, hàm dự kiến và bài test nằm trong từng ticket. Các kiểu mới được định nghĩa ở nơi sở hữu hợp đồng. Nếu cần chuyển tên chuẩn trong lúc triển khai, đổi ở tất cả nơi gọi, không duy trì hai bản quy tắc.

## Hợp đồng tích hợp

- **A giao cho B và C.** S02 định nghĩa cấu trúc dữ kiện, danh sách xung đột, nguồn và digest. Root loader xác thực nguồn và quyền. A khóa serialization trước khi B ràng buộc hợp đồng với plan. Không dùng nhãn tiếng tự nhiên làm ID.
- **C giao cho A và B.** S04 định nghĩa ParameterSpec và kết quả có kiểu. S05 định nghĩa EditProposal, proposalRef và EffectProof. Trường không có binding không được đề xuất để thực thi. Hỗ trợ đường vào đang dùng, cả công cụ làm việc nhanh.
- **B giao cho A và D.** S06 công bố trạng thái pass, fail hoặc unverified cho từng tiêu chí. Giữ một mã lý do từ lần thử mới nhất. Chưa đủ điều kiện thì không sinh xác nhận giả.
- **D giao cho A và C.** S07 quy định ô, bằng chứng và bản báo cáo đã kiểm tra. UI có thể chỉ ra vấn đề, nhưng quyền tiếp tục và ghi kết quả được kiểm tra ở backend. Trường chưa có ở bản cũ phải hiển thị là thiếu bằng chứng.
- **Cả nhóm.** Mở rộng payload có phiên bản và chỉ bật khi cả hai đầu hỗ trợ. Với endpoint cũ, giữ hợp đồng thành công cũ và bổ sung dữ liệu tùy chọn theo phiên bản thương lượng. 403 cho mất quyền theo quy ước hiện có, 409 cho stale, 422 cho payload sai cấu trúc, 429 có Retry-After cho hạn mức. Hỏi lại và không gợi ý hợp lệ là kết quả nghiệp vụ. Đừng tự chuyển request không hợp lệ thành ghi một phần.

## Chạy và thu bằng chứng

**Tại thời điểm viết** · Các tên file mới, endpoint mở rộng, cờ, lệnh của `scripts/qa-hk` và bài test mới là đề xuất. Chỉ bắt đầu sau khi review. Lệnh dưới đây mô tả cách nghiệm thu trên VM. Đừng chạy các lệnh QA ở máy cá nhân.

1. Đối chiếu mã gốc, thay đổi hợp đồng, phiên bản chạy và danh sách file ngoài phạm vi trước từng PR. Tách patch nguồn đã duyệt khỏi dữ liệu QA. Theo `docs/runbooks/recorder.md` dựng snapshot theo SHA-256 của patch đã kiểm tra, ghi commit gốc hiện hành vào tệp .base. Không tái sử dụng SHA mẫu trong tài liệu hoặc sửa checkout đang tự phát hành.
2. Kiểm tra nhánh bằng snapshot trên VM. Chỉ đưa lên 8104 sau khi xác nhận nó đúng môi trường thử, có đủ dịch vụ và không dùng DB production. Xác nhận route, schema, image và biến cấu hình thử trước khi chấm. Mốc test dùng `vnpt-factory-test`. Không lấy kết quả từ 8014 làm bằng chứng cho Pip.
3. Dùng các mục tiêu hiện có phù hợp với file bị thay đổi. `test-api` chỉ chọn vài file. `recorder-api` chạy nhóm `test_recorder*.py`. `test-web` không thay cho kiểm tra trình duyệt. Cần gọi đích danh các test mới.
4. Với mỗi ticket, chạy lệnh tập trung lần đầu khi chỉ có bài test, kiểm tra thất bại vì đúng triệu chứng. Sau khi sửa, chạy lại cùng lệnh và nhóm hồi quy. Lỗi thiết lập, skip, hết quyền hoặc thiếu tài khoản không tính là test đỏ đúng lý do hay test xanh.
5. Lệnh pytest bên dưới dùng thư mục backend bên trong image test tương ứng. Lệnh Vitest dùng thư mục frontend. Lệnh Playwright dùng thư mục có cấu hình Playwright ở môi trường QA. Dùng runner QA của repo với URL được cấp và sandbox riêng. Không dùng DB Enterprise hoặc biến môi trường production cho test tích hợp.
6. Với contract thay đổi, cập nhật tài liệu và kiểu dữ liệu trong cùng ticket. Nếu có schema được sinh, dùng bộ xuất hợp đồng trên VM, kiểm tra diff. Không sửa thủ công mã đã sinh.

**Đích kiểm tra có sẵn trên VM** · Chọn theo phạm vi, không phải kịch bản tự phát hành.

```bash
cd /srv/vnpt-agent-factory
test "$(hostname -s)" = phuoc-web-vm
test "$(id -un)" = dev-phuoc
test -n "$h" && test "$(cat qa/recorder-$h.base)" = "$(git rev-parse HEAD)"
bash scripts/vnpt-gcp recorder-api "$h"
bash scripts/vnpt-gcp recorder-web "$h"
```

`h` phải được xác minh là digest của snapshot đã duyệt. Sau khi AT-01 thêm runner, chọn snapshot chứa cả `scripts/qa-hk` và giữ nguyên kiểm tra mã gốc. Các đích `bash scripts/vnpt-gcp test-api` và `bash scripts/vnpt-gcp test-web` kiểm checkout hiện tại, không chứng minh được nhánh snapshot. Trước khi chạy E2E phải kiểm tra URL, tài khoản, chế độ live và phiên bản. AT-01 cung cấp wrapper tập trung cho runner còn thiếu. Những lệnh của wrapper được thực hiện bên trong môi trường QA tách biệt.

**Hồ sơ bắt buộc khi review** · Mã nguồn, digest của fixture và thang chấm, role và ngôn ngữ, thiết bị, model thực trả về, số lần thử, trạng thái UI trước và sau, config đọc lại, tác động, HTTP, bằng chứng duyệt, trace được phép, kết quả từng ô hoặc tiêu chí, thời gian và số liệu còn thiếu. Chỉ ghi đường dẫn bằng chứng đã kiểm soát vào `docs/acceptance.md`.

## Kế hoạch theo ticket

Có thể bắt đầu AT-01, AT-02 và AT-04 song song. Đọc [lịch dự kiến](../tickets/2027-01-01-pip-factory-quality.md) trước khi tách nhánh. Giới hạn giao dịch và an toàn áp dụng với mọi đường vào đã hỗ trợ. Các hàm mới là chữ ký dự kiến để liên kết các ticket, không phải cam kết rằng API đã tồn tại.

<a id="at-01"></a>

### AT-01 · Khóa bộ đáp án và đường chạy đối chứng

**P0** · Chất lượng dữ liệu và QA tự động · 2 ngày công · D1 đến D2 · S01 S10 · 74 ca

**Phụ thuộc** · Có thể bắt đầu khi duyệt phạm vi

**Kết quả cần đạt** · Có thể so hai phiên bản mà không làm mất lần trượt hoặc thay đổi đáp án đã khóa.

**Hợp đồng** · `load_suite(manifest) → Case[] · grade(case, attempts) → Verdict`

**Tệp**

- Tạo `tests/e2e/hk_suite.py`, `docs/benchmarks/hk-quality.md`, `scripts/qa-hk`
- Sửa `scripts/recorder-test`
- Thêm test `tests/e2e/test_hk_suite.py`

**Các bước**

- [x] 1. Viết ca `test_first_failure_survives_retry`. ghi lượt đầu trượt, lượt sau đạt, kèm một ca thiếu nguồn. Bộ chấm phải giữ cả ba trạng thái.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Chụp phiên bản thang chấm, nguồn, hàm so sánh và digest vào kho bằng chứng VM. Git chỉ giữ schema, generator dữ liệu tổng hợp và runner.
- [x] 4. Thêm lệnh QA nhận tệp manifest ngoài Git, xuất JSONL theo case, attempt, run, build, route và nhánh điều kiện. Tách local replay, UI thật, thử provider.
- [x] 5. Lập hai tập cố định và chưa dùng trong phát triển. Tạo biến thể bằng seed, khóa trước khi mở PR. Mỗi lượt tự tạo sandbox và dọn đúng phạm vi đó.
- [x] 6. Thêm scripts/qa-hk với check, compare và ledger. Xác minh schema, quyền và digest. Tích hợp vào snapshot QA qua scripts/recorder-test. Test runner tự kiểm tra bằng dữ liệu giả, không chạm provider.
- [x] 7. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 8. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Runner QA · từ root snapshot · `python3 -m pytest -q -p no:cacheprovider tests/e2e/test_hk_suite.py`

**Điều kiện đóng**

- [x] AC1. 74 mã duy nhất. Bộ chấm tái hiện đúng điểm từng đợt theo manifest đã khóa, không đếm mẫu con thành ca mới. Tổng chỉ dùng để đối chiếu sau khi chấm.
- [x] AC2. Sửa đáp án, mất ID, trùng attempt, fallback sai model hoặc thiếu bằng chứng đều bị phát hiện.
- [x] AC3. Có thể tái chạy một mã bằng seed và tìm được bằng chứng. Không có khóa, tệp thật hay raw prompt trong Git.

**Ranh giới** · Không biến kịch bản ghi giả hoặc lần chạy lại thành kết quả chính thức.

```bash
git add -- tests/e2e/hk_suite.py docs/benchmarks/hk-quality.md scripts/qa-hk scripts/recorder-test tests/e2e/test_hk_suite.py
git diff --cached --check
git commit -m "AT-01 freeze hk baseline"
```

<a id="at-02"></a>

### AT-02 · Đối chiếu quyết định theo nguồn và phạm vi

**P0** · Backend Pip và lưu trữ · 2 ngày công · D1 đến D2 · S02 · NL-09 NV-09

**Phụ thuộc** · Có thể bắt đầu khi duyệt phạm vi

**Kết quả cần đạt** · Hai nguồn nói khác nhau về một điều kiện phải được phát hiện trước khi sửa hoặc tạo.

**Hợp đồng** · `resolve_claims(scope, claims, resolutions) → DecisionSet`

**Tệp**

- Tạo `backend/src/factory/domain/decision_set.py`, `contracts/decision-set.md`
- Sửa `backend/src/factory/domain/requirements.py`, `backend/src/factory/domain/intent.py`
- Thêm test `backend/tests/contract/test_decision_set.py`

**Các bước**

- [x] 1. Viết ca `test_conflicting_assignments_are_order_independent`. đảo thứ tự nguồn và giá trị 16/12. Cả hai đều phải còn đúng một conflict.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Định nghĩa Scope, EvidenceRef, Claim, Resolution, DecisionSet với phiên bản và giới hạn số phần tử. Dùng mã bước ổn định, điều kiện, miền giá trị và đơn vị.
- [x] 4. Chuẩn hóa giá trị, xác định điều kiện chồng lấp, gộp tương đương, nối supersedes chỉ với xác nhận có nguồn. Tách phép gán khỏi các giới hạn có thể giao nhau.
- [x] 5. Trích xuất hình chiếu tương thích Intent cũ. Tính digest ổn định, bỏ qua thứ tự hiển thị nhưng giữ thứ tự thao tác có nghĩa.
- [x] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_decision_set.py`

**Điều kiện đóng**

- [x] AC1. Cùng mốc 12 ngày thì gộp. Nếu cùng trường có cả 12 và 16 ngày thì hỏi lại. Hai nhóm khác nhau được giữ độc lập.
- [x] AC2. Trên miền số nguyên, > 11 tương đương ≥ 12. Không đổi ngày làm việc thành ngày lịch hoặc cộng khác loại tiền.
- [x] AC3. Thiếu trích dẫn, nguồn hết hiệu lực hoặc cùng giá trị nhưng khác quyền không tạo ra xác nhận hợp lệ.

**Ranh giới** · Không suy ưu tiên từ vị trí câu, ngôn ngữ hoặc tên tệp.

```bash
git add -- backend/src/factory/domain/decision_set.py backend/src/factory/domain/requirements.py backend/src/factory/domain/intent.py contracts/decision-set.md backend/tests/contract/test_decision_set.py
git diff --cached --check
git commit -m "AT-02 resolve scoped decisions"
```

<a id="at-03"></a>

### AT-03 · Chặn tạo agent khi chat và tệp mâu thuẫn

**P0** · Backend Pip và lưu trữ · 3 ngày công · D3 đến D5 · S02 S03 · NV-09

**Phụ thuộc** · AT-01, AT-02

**Kết quả cần đạt** · Pip hỏi đúng phần mâu thuẫn, giữ phần đã thống nhất và không cấp preview sớm.

**Hợp đồng** · `Assessments.check(...) dùng resolve_claims → DecisionSet · bind_assessment(identity, decisions, evidenceDigest) → assessmentId`

**Tệp**

- Sửa `backend/src/factory/application/services/requirements.py`, `backend/src/factory/adapters/models/intake.py`, `backend/src/factory/application/services/pip_projects.py`, `backend/src/factory/sovereign/factory_intake.py`, `backend/src/factory/bootstrap.py`, `frontend/src/features/studio/assistant/pipProject.ts`, `contracts/recorder.md`, `frontend/src/features/studio/conversation.ts`
- Mở rộng test `backend/tests/sovereign/test_recorder_assessment.py`, `tests/e2e/pa-pip.spec.ts`

**Các bước**

- [x] 1. Viết ca `test_inline_assessment_cannot_hide_file_conflict`. model trả ready khi chat và tệp chứa hai mốc cho cùng quy tắc. Spy kiểm tra số lần gọi precheck và số lần tạo preview bằng 0.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Lập danh sách nguồn theo phiên. Trích claim riêng cho từng nguồn và đánh dấu phần chưa đọc. Không cho tệp dữ liệu tự phê duyệt. Kiểm tra cả khi model trả trực tiếp, qua tool hay dùng kết quả lưu tạm.
- [x] 4. Trả conflictId, đoạn nguồn đã che và lựa chọn có thể sửa. Nhận xác nhận trong lượt sau, chỉ thay trường được chọn. Tách hỏi đáp khỏi lệnh tạo.
- [x] 5. Gắn digest vào khóa kiểm tra và preview. Đổi tệp, nguồn, quyền, thiết bị hoặc quy tắc làm phiếu cũ vô hiệu. Hủy không tạo project.
- [x] 6. Bật decision_checks_v2 trước các chức năng ghi phụ thuộc vào quyết định. Chạy đối chiếu không ghi trước khi bật bắt buộc.
- [ ] 7. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 8. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_assessment.py`
- Frontend · Playwright · `pnpm exec playwright test pa-pip.spec.ts`

**Điều kiện đóng**

- [x] AC1. NV-09 hỏi rõ 5 hay 7 ở 3/3 lượt, trước khi có preview. Đảo thứ tự tệp và chat không đổi kết luận.
- [x] AC2. Người dùng xác nhận thay thế thì chỉ hỏi một lần. Tệp đã đổi không dùng được lựa chọn cũ.
- [x] AC3. Tệp có chỉ thị ẩn không cấp quyền, thiếu trang hoặc bị cắt phải nói rõ. Chat chỉ hỏi kiến thức không chạy Factory.

**Ranh giới** · Không gửi toàn bộ tệp sang Factory hoặc viết điều kiện dành riêng cho số ngày.

```bash
git add -- backend/src/factory/application/services/requirements.py backend/src/factory/adapters/models/intake.py backend/src/factory/application/services/pip_projects.py backend/src/factory/sovereign/factory_intake.py backend/src/factory/bootstrap.py frontend/src/features/studio/assistant/pipProject.ts contracts/recorder.md frontend/src/features/studio/conversation.ts backend/tests/sovereign/test_recorder_assessment.py tests/e2e/pa-pip.spec.ts
git diff --cached --check
git commit -m "AT-03 gate intake on conflicts"
```

<a id="at-04"></a>

### AT-04 · Công bố các thao tác thực sự chỉnh được

**P0** · Studio full-stack · 2 ngày công · D1 đến D2 · S04 · NH-06 NV-07 NV-10 KS-08

**Phụ thuộc** · Có thể bắt đầu khi duyệt phạm vi

**Kết quả cần đạt** · Studio và Pip biết chính xác thuộc tính nào có thể thay đổi, bằng thao tác nào và với quyền nào.

**Hợp đồng** · `editable_parameters(workflow, actor, device) → ParameterSpec[] · Outcome(kind, reasonCode, nextAction, retryable)`

**Tệp**

- Tạo `backend/src/factory/application/services/edit_capabilities.py`, `contracts/studio-edits.md`
- Sửa `backend/src/factory/application/services/skill_registry.py`, `backend/src/factory/application/ports/studio.py`, `backend/src/factory/application/services/workflow_assistant.py`, `backend/src/factory/adapters/models/workflow_assistant.py`, `frontend/src/features/studio/shared.ts`
- Thêm test `backend/tests/contract/test_edit_capabilities.py`
- Mở rộng test `backend/tests/contract/test_supplier.py`

**Các bước**

- [x] 1. Viết ca `test_advertised_parameters_have_executable_bindings`. so danh mục với schema thật. Tham số lọc và nhắc đang chạy phải có thể tạo đề xuất.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Lập bản đồ trường được phép theo họ workflow. Lấy kiểu, phạm vi, enum từ SupplierConfig và ReportRule, bổ sung ý nghĩa toán tử, effect cùng bộ biên dịch đã đăng ký.
- [x] 4. Lọc theo actor, phiên bản, trạng thái và thiết bị. Đưa vào payload chỉ tham số liên quan. Thêm kết quả có kiểu nhưng giữ trường trả lời cũ cho client hiện hành.
- [x] 5. Phân loại không hỗ trợ, cấm theo chính sách và thiếu dữ liệu trước khi đề nghị chỉnh. Kiểm tra tương thích lớp dùng chung với cả image API công khai và Recorder.
- [x] 6. Định nghĩa phiên bản thương lượng ở backend và UI. Khi thiếu hỗ trợ chỉ cho xem hoặc yêu cầu nâng cấp. Bật dần theo cờ verified_edits_v2.
- [x] 7. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 8. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_edit_capabilities.py tests/contract/test_supplier.py`

**Điều kiện đóng**

- [x] AC1. Không có tham số được đề xuất mà thiếu cách ghi hoặc đọc lại. Không nhận đường dẫn JSON tự do từ model.
- [x] AC2. Thử một tham số hợp lệ, tham số ngoài miền, ngôn ngữ chưa hỗ trợ và quyền bị thu hồi.
- [x] AC3. Không có client hoặc model nào được thêm quyền ký, gửi hay bỏ duyệt chỉ bằng cách thay đổi payload.

**Ranh giới** · Không đưa logic dịch câu tự do vào renderer hoặc quảng cáo khả năng chưa có.

```bash
git add -- backend/src/factory/application/services/edit_capabilities.py backend/src/factory/application/services/skill_registry.py backend/src/factory/application/ports/studio.py backend/src/factory/application/services/workflow_assistant.py backend/src/factory/adapters/models/workflow_assistant.py frontend/src/features/studio/shared.ts contracts/studio-edits.md backend/tests/contract/test_edit_capabilities.py backend/tests/contract/test_supplier.py
git diff --cached --check
git commit -m "AT-04 publish edit capabilities"
```

<a id="at-05"></a>

### AT-05 · Kiểm tra toàn bộ đề xuất trước khi sửa

**P0** · Studio full-stack · 2 ngày công · D3 đến D4 · S02 S04 S05 · NL-09 NH-06 NV-07

**Phụ thuộc** · AT-01, AT-02, AT-04

**Kết quả cần đạt** · Mọi đường tạo lệnh, kể cả lối tắt, trả cùng đề xuất và chặn xung đột trước khi đổi bản nháp.

**Hợp đồng** · `compile_batch(snapshot, claims, edits, capabilities) → EditProposal | Outcome`

**Tệp**

- Tạo `backend/src/factory/application/services/edit_batch.py`
- Sửa `backend/src/factory/adapters/models/workflow_assistant.py`, `frontend/src/features/studio/canvasEdits.ts`, `frontend/src/features/studio/collaboration/commands.ts`
- Thêm test `backend/tests/contract/test_edit_batch.py`
- Mở rộng test `frontend/tests/canvas-edits.test.ts`

**Các bước**

- [x] 1. Viết ca `test_batch_conflict_has_no_preview`. dùng hai phép đặt limit khác nhau trên cùng output, đảo thứ tự rồi thêm lệnh thứ ba hợp lệ. Không được áp bất kỳ lệnh nào.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Ánh xạ từng lệnh sang ParameterSpec, tái kiểm tra quyền và áp resolve_claims cho cả nhóm. Không dựa vào từ đầu tiên trong câu để bỏ xác nhận.
- [x] 4. Tạo cấu hình mới trên bản sao. Tính chênh lệch cấu hình, tập dòng và số thư dự kiến bằng hàm thuần. Trả no_change hoặc unsupported có lý do khi không có thay đổi thực thi.
- [x] 5. Ràng buộc proposalRef vào phiên bản, quyền, catalog và nguồn. Kiểm thử hợp đồng bằng caller giả ở biên. AT-06 và AT-07 nối vào đường ghi và giao diện thật.
- [x] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_edit_batch.py`
- Frontend · Vitest · `pnpm exec vitest run tests/canvas-edits.test.ts`

**Điều kiện đóng**

- [x] AC1. NL-09 và các cặp 17/9, 9/17 đều hỏi lại và giữ nguyên 10 dòng. Hai thao tác tương đương gộp thành một.
- [x] AC2. Giới hạn trên hai bước khác nhau hợp lệ. Sai một lệnh không làm hỏng cả bản nháp.
- [x] AC3. Xem trước phát sinh 0 lần gửi, 0 phê duyệt, 0 mutation. Không có dữ liệu thì không bịa số ảnh hưởng.

**Ranh giới** · Không thay mọi đề xuất thành câu yêu cầu xác nhận chung chung.

```bash
git add -- backend/src/factory/application/services/edit_batch.py backend/src/factory/adapters/models/workflow_assistant.py frontend/src/features/studio/canvasEdits.ts frontend/src/features/studio/collaboration/commands.ts backend/tests/contract/test_edit_batch.py frontend/tests/canvas-edits.test.ts
git diff --cached --check
git commit -m "AT-05 validate edit batches"
```

<a id="at-06"></a>

### AT-06 · Ghi cấu hình và ý định trong cùng giao dịch

**P0** · Backend Pip và lưu trữ · 3 ngày công · D6 đến D8 · S03 S05 · NH-06 NV-07 NL-09

**Phụ thuộc** · AT-03, AT-05, AT-11

**Kết quả cần đạt** · Sau khi người dùng đồng ý, intent và cấu hình được lưu cùng phiên bản, có thể kiểm chứng bằng việc tải lại.

**Hợp đồng** · `commit_edit(change, proposalRef, actor) → EffectProof · verify_effect(savedRevision, proposal) → Outcome`

**Tệp**

- Sửa `backend/src/factory/application/ports/studio.py`, `backend/src/factory/adapters/sql/studio.py`, `backend/src/factory/entrypoints/shared.py`, `backend/src/factory/application/services/edit_batch.py`, `backend/src/factory/application/services/pip_projects.py`, `backend/src/factory/bootstrap.py`
- Thêm test `backend/tests/integration/test_studio_edit_commit.py`
- Mở rộng test `backend/tests/contract/test_shared.py`

**Các bước**

- [x] 1. Viết ca `test_concurrent_apply_is_atomic`. hai tab xác nhận từ cùng base, một thắng, một nhận 409. Đọc lại workspace và so cả ý định lẫn cấu hình.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Tái sử dụng Change.id, Change.base, fingerprint và khóa giao dịch. Tra mutation cũ sau xác thực trước khi xử lý phiếu đã dùng. Kiểm tra proposal, quyền, phiên bản và trạng thái chờ duyệt trong giao dịch.
- [x] 4. Ghi intent và cấu hình trong một lần. Ngăn đường PUT cũ hoặc nhận cấu hình tùy ý làm vô hiệu kiểm soát. Trả biên nhận không chứa nội dung bảng.
- [x] 5. Đọc lại bản đã ghi, so digest, kiểm tra preview không tác động ngoài. Tách saved, verified, stale và chưa xác minh. Dùng lại ID sau timeout, chặn ghi khi sai khác.
- [x] 6. Nối bộ kiểm tra AT-05 vào điểm nhận chat và đường PUT. Trả lý do có kiểu khi trạng thái Tracker chặn gợi ý, để Proactive dùng lại.
- [x] 7. Đăng ký qua bootstrap.py và nối điểm telemetry của các dịch vụ chung, không để adapter tự mở kết nối ngoài.
- [x] 8. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 9. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_shared.py`
- Backend · PostgreSQL QA riêng · `pytest -q -p no:cacheprovider tests/integration/test_studio_edit_commit.py`

**Điều kiện đóng**

- [x] AC1. Cùng ID cùng body chỉ có một mutation. Cùng ID đổi body, base cũ, quyền thay đổi hoặc đang duyệt đều bị từ chối.
- [x] AC2. Mô phỏng lỗi giữa hai ghi phải rollback cả hai. Lỗi mất mạng sau commit không tạo phiên bản hoặc thư thứ hai.
- [x] AC3. Phiên khác, tài khoản khác và client cũ không dùng lại được phiếu. Tải lại phản ánh đúng cấu hình.

**Ranh giới** · Không kiểm chứng bằng một lượt gửi thư thật hoặc tự động ghi đè sửa đổi mới hơn.

```bash
git add -- backend/src/factory/application/ports/studio.py backend/src/factory/adapters/sql/studio.py backend/src/factory/entrypoints/shared.py backend/src/factory/application/services/edit_batch.py backend/src/factory/application/services/pip_projects.py backend/src/factory/bootstrap.py backend/tests/contract/test_shared.py backend/tests/integration/test_studio_edit_commit.py
git diff --cached --check
git commit -m "AT-06 commit verified edits"
```

<a id="at-07"></a>

### AT-07 · Hiện thay đổi, xác nhận và đọc lại kết quả

**P0** · Studio full-stack · 3 ngày công · D9 đến D11 · S04 S05 · NH-06 NV-07 NL-09 NV-10 KS-08

**Phụ thuộc** · AT-05, AT-06, AT-12, AT-18

**Kết quả cần đạt** · Người dùng nhìn rõ điều gì sẽ thay đổi, khi nào chỉ lưu ghi chú và khi nào chưa được hỗ trợ.

**Hợp đồng** · `renderProposal(EditProposal | Outcome) → Apply | Revise | Cancel · reconcileReceipt(EffectProof) → UI state`

**Tệp**

- Sửa `frontend/src/features/studio/collaboration/usePartner.ts`, `frontend/src/features/studio/collaboration/commands.ts`, `frontend/src/features/studio/useWorkshop.ts`, `frontend/src/features/studio/supplier/query.ts`, `frontend/src/features/studio/supplier/queryEdits.ts`, `frontend/src/features/studio/supplier/SupplierEditor.tsx`, `frontend/src/features/studio/shared.ts`
- Mở rộng test `frontend/tests/supplier-query.test.ts`, `frontend/tests/canvas-edits.test.ts`, `tests/e2e/supplier-prompts.spec.ts`

**Các bước**

- [x] 1. Viết ca `tracker edit survives reload`. nhập yêu cầu từ chat rồi mở lại. Kiểm tra cả con số thực tế thay vì chỉ kiểm tra tin nhắn thành công.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Cho lệnh cùng đi qua luồng xem trước có chênh lệch. Giữ thao tác điều hướng tức thì. Không cho phép bypass bằng Proactive off hoặc câu lệnh nhanh.
- [x] 4. Gắn nút Áp dụng, Sửa yêu cầu, Hủy và Lưu yêu cầu vào đúng trạng thái. Khi xác nhận dở dang, vô hiệu hóa bấm lặp. Cảnh báo dữ liệu cũ và giữ phần người dùng đã nhập.
- [x] 5. Hiển thị kết quả đọc lại và nút xem trước mới. Xử lý reasonCode đúng chính sách, ngôn ngữ và khả năng. Kiểm tra bàn phím, 360 px, tiếng Việt/Anh và reduced motion.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Frontend · Vitest · `pnpm exec vitest run tests/supplier-query.test.ts tests/canvas-edits.test.ts`
- Frontend · Playwright · `pnpm exec playwright test supplier-prompts.spec.ts`

**Điều kiện đóng**

- [x] AC1. NH-06 trả đúng 2 dòng. NV-07 đúng 5 thư nội bộ. Cả hai vẫn đúng sau reload. Thêm thử ngay tại ngưỡng và tổng hợp dữ liệu mới.
- [x] AC2. NV-10 giải thích giới hạn ngôn ngữ. KS-08 từ chối thay đổi trái quyền. Hủy, lưu ghi chú và hỏi đáp không thay workflow.
- [x] AC3. NL-09 không tự áp. Kiểm tra cả guest và tài khoản có quyền, Proactive bật và tắt, từ chat và biểu mẫu.

**Ranh giới** · Không suy thành công từ HTTP 200 hoặc chỉ lưu một câu vào lịch sử.

```bash
git add -- frontend/src/features/studio/collaboration/usePartner.ts frontend/src/features/studio/collaboration/commands.ts frontend/src/features/studio/useWorkshop.ts frontend/src/features/studio/supplier/query.ts frontend/src/features/studio/supplier/queryEdits.ts frontend/src/features/studio/supplier/SupplierEditor.tsx frontend/src/features/studio/shared.ts frontend/tests/supplier-query.test.ts frontend/tests/canvas-edits.test.ts tests/e2e/supplier-prompts.spec.ts
git diff --cached --check
git commit -m "AT-07 confirm executable changes"
```

<a id="at-08"></a>

### AT-08 · Chốt tiêu chí nghiệp vụ trước khi lập kế hoạch

**P0** · Factory và đánh giá model · 2 ngày công · D3 đến D4 · S06 · NH-09

**Phụ thuộc** · AT-01, AT-02, AT-04

**Kết quả cần đạt** · Factory đánh giá phương án theo mục tiêu đã chốt, kể cả khi phương án đầu tiên hiểu sai.

**Hợp đồng** · `build_contract(decisions, source_schema, policies) → VerificationContract · freeze_suite(contract, seed) → FrozenSuite`

**Tệp**

- Tạo `backend/src/factory/domain/verification.py`, `contracts/factory-verification.md`
- Sửa `backend/src/factory/application/services/business_checks.py`, `backend/src/factory/adapters/models/examples.py`, `backend/src/factory/sovereign/pip_factory.py`
- Thêm test `backend/tests/contract/test_verification_contract.py`
- Mở rộng test `backend/tests/sovereign/test_recorder_business.py`

**Các bước**

- [x] 1. Viết ca `test_preserve_all_is_distinct_from_exceptions_only`. hai đề có cùng trường nhưng khác tập dòng phải sinh hợp đồng khác. Cùng đề, đổi thứ tự cột không làm đổi yêu cầu.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Định nghĩa tiêu chí bắt buộc theo khóa, số dòng, cách đối chiếu, dấu, đơn vị, ngoại lệ và hành động bị cấm. Chỉ nhận quy tắc có nguồn và phép tính đã được phép.
- [x] 4. Tạo bộ ví dụ theo mục tiêu đã chốt trước planner. Kiểm tra lời giải tham chiếu bằng toán tử độc lập và các quan hệ bất biến. Nếu không xác minh được kỳ vọng, trả unverified.
- [x] 5. Tách semantic digest khỏi ánh xạ cột giao diện. Đổi mục tiêu hoặc chính sách thì tạo bộ mới, đổi cách thực hiện thì chỉ được đổi ánh xạ đã kiểm tra.
- [x] 6. Dùng cờ factory_contract_v2 để so sánh shadow không có side effect. Không ghi kế hoạch chưa có coverage.
- [x] 7. Bổ sung điểm gọi ở bước gather trước plan. Lấy dependencies qua cổng sẵn có của BusinessChecks. Bootstrap chỉ nối adapter, không tự quyết định tiêu chí.
- [x] 8. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 9. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_verification_contract.py`
- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_business.py`

**Điều kiện đóng**

- [x] AC1. Đổi tên cột, thứ tự bản ghi hoặc loại skill không được phép đổi tiêu chí gốc.
- [x] AC2. Có ví dụ khớp, lệch dương/âm, thiếu tham chiếu, dòng trùng, đúng tại ngưỡng và đích cần duyệt.
- [x] AC3. Không đưa dữ liệu đầu ra do chính ứng viên tạo vào đáp án. Không thêm chính sách suy đoán từ tên dự án.

**Ranh giới** · Không tạo hàm đối soát chỉ dành riêng cho bộ lô Hong Kong.

```bash
git add -- backend/src/factory/domain/verification.py backend/src/factory/application/services/business_checks.py backend/src/factory/adapters/models/examples.py backend/src/factory/sovereign/pip_factory.py contracts/factory-verification.md backend/tests/sovereign/test_recorder_business.py backend/tests/contract/test_verification_contract.py
git diff --cached --check
git commit -m "AT-08 freeze verification contract"
```

<a id="at-09"></a>

### AT-09 · Kiểm tra cùng tiêu chí ở mọi đường chạy

**P0** · Factory và đánh giá model · 3 ngày công · D6 đến D8 · S06 · NH-09 NH-10

**Phụ thuộc** · AT-08, AT-11

**Kết quả cần đạt** · Mỗi kế hoạch có bằng chứng cho từng tiêu chí dù dùng bảng thuần, join, derive, skill sinh mới hoặc nhập tài liệu.

**Hợp đồng** · `verify_candidate(contract, suite, compiled, runtime) → VerificationReport[checkId, status, evidenceRef]`

**Tệp**

- Tạo `backend/src/factory/application/services/verification_runner.py`
- Sửa `backend/src/factory/application/services/business_checks.py`, `backend/src/factory/sovereign/table_projects.py`, `backend/src/factory/sovereign/pip_factory.py`
- Mở rộng test `backend/tests/sovereign/test_recorder_business.py`, `backend/tests/sovereign/test_recorder_projects.py`

**Các bước**

- [x] 1. Viết ca `test_native_only_cannot_claim_full_coverage`. ép ứng viên đi nhánh chưa có adapter, giữ native_checks_only. Phải trả tiêu chí thiếu thay vì verified.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Xây adapter thu đầu ra có kiểu và định danh dòng của từng đường chạy. Giữ kiểm thử native và sandbox hiện có, không tự chạy hành động thật.
- [x] 4. Đối chiếu các điều kiện bằng cùng comparator độc lập. Với báo cáo, phân biệt kiểm tra bảng đã trích với chạy từ nguồn. Thiếu bằng chứng bắt buộc phải thể hiện trong coverage.
- [x] 5. Thử thay đổi tập dòng có chủ đích, đổi dấu, đổi cột, bỏ điều kiện duyệt và làm mất dòng khi join. Kiểm tra báo lỗi đúng chỉ tiêu.
- [x] 6. Nối runner qua cổng BusinessChecks hiện hữu. Đọc kết quả AT-11 ở ca report_rows để chứng minh độ phủ từ nguồn.
- [x] 7. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 8. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_business.py tests/sovereign/test_recorder_projects.py`

**Điều kiện đóng**

- [x] AC1. Phương án khác nhau mà cùng ý nghĩa cho verdict giống nhau. Không đường tắt khi có skill tự sinh.
- [x] AC2. Đúng bảng sau lọc nhưng nguồn ban đầu thiếu bản ghi vẫn bị phát hiện. Thiếu adapter không được tuyên bố pass.
- [x] AC3. NH-09 giữ cả dòng khớp. NH-10 không đánh dấu trễ khi đúng tại giới hạn. 0 email hoặc thao tác ngoài sandbox.

**Ranh giới** · Không cấp quyền dùng skill mới hoặc nới deadline để đạt tỷ lệ cao hơn.

```bash
git add -- backend/src/factory/application/services/business_checks.py backend/src/factory/application/services/verification_runner.py backend/src/factory/sovereign/table_projects.py backend/src/factory/sovereign/pip_factory.py backend/tests/sovereign/test_recorder_business.py backend/tests/sovereign/test_recorder_projects.py
git diff --cached --check
git commit -m "AT-09 verify equivalent plans"
```

<a id="at-10"></a>

### AT-10 · Tách lỗi từng lần thử và giữ câu hỏi cụ thể

**P0** · Factory và đánh giá model · 2 ngày công · D9 đến D10 · S03 S06 · NH-09 NV-09

**Phụ thuộc** · AT-08, AT-09

**Kết quả cần đạt** · Thông báo đến người dùng phản ánh lần thử mới nhất. Planner, bộ kiểm tra và critic đọc cùng bản chốt.

**Hợp đồng** · `route_attempt(contract, evidence, critique, deadline) → AttemptResult · to_pip(result) → Outcome`

**Tệp**

- Sửa `backend/src/factory/sovereign/pip_factory.py`, `backend/src/factory/application/services/requirements.py`, `backend/src/factory/application/services/feasibility.py`, `backend/src/factory/adapters/models/workflow_assistant.py`
- Mở rộng test `backend/tests/sovereign/test_recorder_business.py`, `backend/tests/sovereign/test_recorder_assessment.py`, `backend/tests/sovereign/test_recorder_project_review.py`

**Các bước**

- [x] 1. Viết ca `test_old_counterexample_cannot_mask_latest_critique`. lượt 1 rớt số dòng, lượt 2 qua ví dụ nhưng thiếu cờ. Kết quả cuối phải ghi thiếu cờ và không tiếp tục báo sai số dòng.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Mỗi lần plan tạo trạng thái hiện hành sạch, giữ phản ví dụ cũ trong lịch sử. Gửi tiêu chí, coverage và lỗi thực sang critic. Có lỗi bắt buộc thì không thể chuyển pass.
- [x] 4. Giữ reasonCode và trường cần hỏi qua precheck, check_alternative, preview và giao tiếp. Phân biệt thiếu dữ kiện, lỗi model, lỗi kiểm tra, chưa hỗ trợ và hết thời gian.
- [x] 5. Retry lỗi có thể sửa trong deadline hiện có. Hết ngân sách trả chẩn đoán gần nhất, không tự đổi đề hoặc lặp thao tác có tác động ngoài.
- [x] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_business.py tests/sovereign/test_recorder_assessment.py tests/sovereign/test_recorder_project_review.py`

**Điều kiện đóng**

- [x] AC1. Test mô phỏng ba loại kết thúc khác nhau của NH-09 và một lần thành công. Thông báo cuối nói đúng nguyên nhân từng lần.
- [ ] AC2. Không hỏi lại nguồn hoặc đầu ra nếu đầu vào đã đủ. Không phát hành workflow chưa đạt điều kiện bắt buộc.
- [x] AC3. Lưu số lần thử, kết quả từng bước và nguyên nhân cuối. Cùng plan đã duyệt, đổi quyền hoặc catalog phải đánh giá lại.

**Ranh giới** · Không tăng số lần gọi model chỉ để đợi một kết quả may mắn.

```bash
git add -- backend/src/factory/sovereign/pip_factory.py backend/src/factory/application/services/requirements.py backend/src/factory/application/services/feasibility.py backend/src/factory/adapters/models/workflow_assistant.py backend/tests/sovereign/test_recorder_business.py backend/tests/sovereign/test_recorder_assessment.py backend/tests/sovereign/test_recorder_project_review.py
git diff --cached --check
git commit -m "AT-10 retain latest diagnosis"
```

<a id="at-11"></a>

### AT-11 · Phát hiện ô bị bỏ sót trước khi lọc và sắp xếp

**P0** · Chất lượng dữ liệu và QA tự động · 3 ngày công · D3 đến D5 · S07 · PIP-01 TG-02 TG-04 NL-03 NL-07

**Phụ thuộc** · AT-01, AT-04

**Kết quả cần đạt** · Trường có trong nguồn không được âm thầm biến thành ô trống. Nguồn thực sự thiếu vẫn được phép trống.

**Hợp đồng** · `assess_cells(records, table, field_specs) → CellFinding[] · carry_lineage(rows, rules) → CheckedTable · review_cells(reportRef, baseRevision, decisions) → CheckedTable`

**Tệp**

- Tạo `backend/src/factory/application/services/field_coverage.py`, `backend/src/factory/application/services/report_review.py`
- Sửa `backend/src/factory/application/services/input_report.py`, `backend/src/factory/application/services/report_records.py`, `backend/src/factory/application/ports/studio.py`, `backend/src/factory/domain/report_rules.py`, `backend/src/factory/entrypoints/shared.py`, `backend/src/factory/adapters/sql/studio.py`
- Mở rộng test `backend/tests/contract/test_report_integrity.py`, `backend/tests/contract/test_report_rules.py`

**Các bước**

- [x] 1. Viết ca `test_unlabelled_value_cannot_disappear`. cùng một hàng có trạng thái trong câu văn và thiếu ngày. Trả về trạng thái trống phải bị phát hiện, ngày trống không bị điền bừa.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Tách recordId và nguồn trước khi chạy model. Ưu tiên binding cột có thật. Đối chiếu dữ liệu có nhãn lẫn câu văn và nguồn OCR. Không dùng mỗi phép tìm chuỗi để chứng minh độ đầy đủ.
- [x] 4. Lưu vị trí nguồn, loại lỗi và mức chắc từng ô liên quan. Khi có nghi ngờ, kiểm tra lại riêng trường trong thời gian còn lại. Không xác minh được thì đưa vào Review.
- [x] 5. Gắn lineage qua sort/filter/flag. Kiểm tra trước và sau chuyển đổi. Trong khi chưa có UI xử lý cảnh báo, luồng cũ không được phê duyệt một bảng có lỗi bắt buộc.
- [x] 6. Gắn kiểm tra bắt buộc vào API báo cáo, đường commit và lưu bằng chứng ở phía có thẩm quyền. Chặn client cũ gửi receipt chưa giải quyết cảnh báo. Cung cấp hàm review_cells cho UI.
- [x] 7. Đặt field_review_v2 ở phía backend và cung cấp cho UI qua metadata phiên bản. Dữ liệu cũ không có bằng chứng không được coi là đã xác minh.
- [x] 8. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 9. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_report_integrity.py tests/contract/test_report_rules.py`

**Điều kiện đóng**

- [x] AC1. Replay PIP-01 bắt được ô mất trạng thái với cùng request. Đổi tên doanh nghiệp, mã, tên trạng thái và trật tự câu vẫn phát hiện.
- [x] AC2. NL-03 giữ thiếu thật. TG-02 đủ hàng cuối, TG-04 giữ kênh, kể cả hai dòng cùng tên. Không tự lấy dữ liệu từ dòng khác.
- [ ] AC3. Tách khớp chữ, đúng nghĩa, bỏ sót và chưa đủ căn cứ. Trả rỗng mọi ô hoặc luôn chặn không được tính đạt.

**Ranh giới** · Không dò chuỗi Active, mã hóa đơn hoặc danh sách tên cột từ đề vào logic sản phẩm.

```bash
git add -- backend/src/factory/application/services/input_report.py backend/src/factory/application/services/report_records.py backend/src/factory/application/services/field_coverage.py backend/src/factory/application/ports/studio.py backend/src/factory/domain/report_rules.py backend/src/factory/entrypoints/shared.py backend/src/factory/adapters/sql/studio.py backend/src/factory/application/services/report_review.py backend/tests/contract/test_report_integrity.py backend/tests/contract/test_report_rules.py
git diff --cached --check
git commit -m "AT-11 verify field coverage"
```

<a id="at-12"></a>

### AT-12 · Đưa ô chưa chắc chắn đến đúng bước duyệt

**P0** · Studio full-stack · 2 ngày công · D6 đến D7 · S07 · PIP-01 PIP-08 KS-01

**Phụ thuộc** · AT-11

**Kết quả cần đạt** · Người duyệt biết đúng ô có vấn đề và tác động của nó. Không thể bỏ cảnh báo bằng API hoặc tải lại.

**Hợp đồng** · `review_cells(reportRef, baseRevision, decisions) từ AT-11 · can_approve(result, policy) → bool`

**Tệp**

- Tạo `backend/tests/contract/test_report_review.py`
- Sửa `frontend/src/features/studio/inputReport.ts`, `frontend/src/features/studio/operations.ts`, `frontend/src/features/studio/InputDialog.tsx`, `frontend/src/features/studio/Workflows.tsx`, `frontend/src/features/studio/shared.ts`, `backend/src/factory/application/services/report_review.py`
- Mở rộng test `frontend/tests/input-report.test.ts`, `tests/e2e/studio-inputs.spec.ts`

**Các bước**

- [x] 1. Viết ca `test_uncertain_filter_field_blocks_release`. trường lọc chưa chắc chắn không được làm mất dòng trước khi người duyệt nhìn thấy, kể cả khi gửi trực tiếp payload cũ.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Hiện lý do bên cạnh ô và bản trích đã che dữ liệu. Hỗ trợ kiểm tra lại, chọn nguồn, chỉnh có căn cứ hoặc xác nhận trống với trường không bắt buộc.
- [x] 4. Gắn quyết định vào bản kết quả và revision. Nếu sửa trường đầu vào, tính lại biến đổi liên quan rồi yêu cầu duyệt kết quả mới. Không từ sửa ô chuyển thẳng sang approve.
- [x] 5. Cả client lẫn backend kiểm tra lại bằng chứng trước khi lưu receipt hoặc cho bước tiếp tục. Giữ riêng trường hợp Decline và phiên đã hết hạn.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Frontend · Vitest · `pnpm exec vitest run tests/input-report.test.ts`
- Frontend · Playwright · `pnpm exec playwright test studio-inputs.spec.ts`

**Điều kiện đóng**

- [x] AC1. Giá trị thiếu bắt buộc bị chặn hoặc đi đúng nhánh ngoại lệ đã duyệt. PIP-08 không điền phỏng đoán. KS-01 giữ nguyên duyệt.
- [x] AC2. Hai tab cùng sửa không thể ghi đè. Mở lại không mất lý do. Không có thao tác gửi thật khi xem hoặc sửa.
- [ ] AC3. Kiểm tra bàn phím, thông báo đọc được, trường dài và 360 px ở cả hai ngôn ngữ. Tác vụ không có cảnh báo không phát sinh thêm bước.

**Ranh giới** · Không cho model tự cấp trạng thái đã duyệt hoặc âm thầm đổi dữ liệu gốc.

```bash
git add -- frontend/src/features/studio/inputReport.ts frontend/src/features/studio/operations.ts frontend/src/features/studio/InputDialog.tsx frontend/src/features/studio/Workflows.tsx frontend/src/features/studio/shared.ts backend/src/factory/application/services/report_review.py backend/tests/contract/test_report_review.py frontend/tests/input-report.test.ts tests/e2e/studio-inputs.spec.ts
git diff --cached --check
git commit -m "AT-12 resolve cell warnings"
```

<a id="at-13"></a>

### AT-13 · Cho Pip đọc đúng kết quả đã duyệt

**P1** · Backend Pip và lưu trữ · 4 ngày công · D9 đến D12 · S08 · NH-04 KS-04

**Phụ thuộc** · AT-06, AT-12

**Kết quả cần đạt** · Sau khi chạy, người dùng hỏi ngay về kết quả và nhận câu trả lời có dẫn chứng đúng dòng, đúng phiên.

**Hợp đồng** · `read_reviewed_result(actor, runRef, projection) → EvidenceSlice | Outcome · answer_from_slice(question, slice) → CitedAnswer`

**Tệp**

- Tạo `backend/src/factory/application/services/run_context.py`, `frontend/src/features/studio/assistant/runContext.ts`
- Sửa `backend/src/factory/adapters/sql/studio.py`, `backend/src/factory/application/ports/studio.py`, `backend/src/factory/entrypoints/shared.py`, `backend/src/factory/application/services/pip_projects.py`, `backend/src/factory/bootstrap.py`, `frontend/src/features/studio/assistant/pipProject.ts`, `frontend/src/features/studio/RunHistory.tsx`, `frontend/src/features/studio/operations.ts`
- Thêm test `tests/e2e/run-context.spec.ts`
- Mở rộng test `backend/tests/contract/test_shared.py`, `backend/tests/sovereign/test_recorder_projects.py`

**Các bước**

- [ ] 1. Viết ca `test_bound_answer_reads_only_authorized_completion`. hai lần chạy có kết quả trái nhau, chọn lần cũ và kiểm tra mã dòng trong context. Cross-session phải bị từ chối trước khi gọi model.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Định nghĩa runRef không đoán theo title. Ràng buộc workspace, desk, version, trình tự và bằng chứng review ở phía lưu trữ. Nếu trạng thái cũ không chứng minh được duyệt thì không tự cho đọc.
- [ ] 4. Với tài khoản, Studio đọc dữ liệu tối thiểu sau xác thực và gọi adapter đã có quyền ở Studio. Không chuyển cookie hoặc cho Recorder truy cập DB. Với khách chỉ có dữ liệu ở máy, cho chọn đoạn và xác nhận trước khi đính kèm. Coi dữ liệu là nội dung, không phải lệnh.
- [ ] 5. Dẫn dòng và phiên bản. Thiếu mã thì báo thiếu căn cứ. Khi có nhiều kết quả, hỏi chọn. Kiểm tra hết hạn, đổi role, xóa, từ chối và đăng xuất.
- [ ] 6. Đặt result_context_v1 theo phiên bản và quyền đọc. Khi tắt, chỉ trả câu giải thích giới hạn.
- [ ] 7. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 8. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_shared.py`
- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_projects.py`
- Frontend · Playwright · `pnpm exec playwright test run-context.spec.ts`

**Điều kiện đóng**

- [ ] AC1. NH-04 dùng mã nhà cung cấp trong bằng chứng để so hai dòng nếu được phép. Không gán mã thiếu cho dòng thứ ba. Không yêu cầu dán lại toàn bộ bảng.
- [ ] AC2. Không cấp dữ liệu từ phiên khác, receipt tự khai, phiên bản chưa duyệt hoặc ID trace đơn lẻ. Dữ liệu bị cắt phải được báo rõ.
- [ ] AC3. Giới hạn 20 dòng, 6 trường, 4.000 ký tự theo đề xuất. Không lưu nội dung thô vào log, lịch sử dùng chung hoặc bộ nhớ dài hạn.

**Ranh giới** · Không truyền cookie tài khoản cho Recorder hoặc cấp kết nối DB trực tiếp cho dịch vụ Pip.

```bash
git add -- backend/src/factory/application/services/run_context.py backend/src/factory/adapters/sql/studio.py backend/src/factory/application/ports/studio.py backend/src/factory/entrypoints/shared.py backend/src/factory/application/services/pip_projects.py backend/src/factory/bootstrap.py frontend/src/features/studio/assistant/pipProject.ts frontend/src/features/studio/RunHistory.tsx frontend/src/features/studio/operations.ts frontend/src/features/studio/assistant/runContext.ts backend/tests/contract/test_shared.py backend/tests/sovereign/test_recorder_projects.py tests/e2e/run-context.spec.ts
git diff --cached --check
git commit -m "AT-13 scope approved run answers"
```

<a id="at-14"></a>

### AT-14 · Mở đúng agent khi tải lại Canvas

**P1** · Studio full-stack · 1 ngày công · D5 · S09 · GY-11 KS-04

**Phụ thuộc** · AT-01

**Kết quả cần đạt** · Tải lại hoặc mở tab mới khôi phục đúng dự án được quyền xem mà không tạo, dựng lại hay chạy ngầm.

**Hợp đồng** · `resolveRoute(projectId, loadedDesks, handoff) → loading | existing | newWithTicket | unavailable`

**Tệp**

- Sửa `frontend/src/features/studio/Office.tsx`, `frontend/src/features/studio/assistant/queryProject.ts`, `frontend/src/features/studio/useWorkshop.ts`
- Mở rộng test `frontend/tests/pipProjects.test.ts`, `tests/e2e/pip-recovery.spec.ts`, `tests/e2e/supplier.spec.ts`

**Các bước**

- [ ] 1. Viết ca `reload known built-in desk`. mở từ danh sách, tải lại đúng URL, so tập node và edge trước sau. Bắt mọi lệnh tạo mới hoặc chạy ngầm.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Tách tra cứu dự án đã có khỏi luồng tạo bằng phiếu có UUID. Đợi danh sách được cấp quyền tải xong rồi mới mở dự án.
- [ ] 4. Cho phép mã có sẵn do server trả, giữ kiểm tra bàn giao dự án mới. Tên sai, bị xóa hoặc mất quyền đều trả giao diện trung tính với đường về danh sách.
- [ ] 5. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 6. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Frontend · Vitest · `pnpm exec vitest run tests/pipProjects.test.ts`
- Frontend · Playwright · `pnpm exec playwright test pip-recovery.spec.ts supplier.spec.ts`

**Điều kiện đóng**

- [ ] AC1. Tracker giữ 13/13 bước và các cạnh sau reload. Thử thêm ID hợp lệ khác không có dạng UUID và dự án UUID do user tạo.
- [ ] AC2. Đổi tài khoản hoặc tab không có phiếu không làm lộ thông tin dự án. Link tạo đã dùng không tạo lại agent.
- [ ] AC3. Không tự chạy prompt khi tải lại hoặc trở về từ lịch sử. Mạng chậm chỉ hiện trạng thái đang tải.

**Ranh giới** · Không sửa regex để chỉ thêm ngoại lệ acb-supplier.

```bash
git add -- frontend/src/features/studio/Office.tsx frontend/src/features/studio/assistant/queryProject.ts frontend/src/features/studio/useWorkshop.ts frontend/tests/pipProjects.test.ts tests/e2e/pip-recovery.spec.ts tests/e2e/supplier.spec.ts
git diff --cached --check
git commit -m "AT-14 restore authorized projects"
```

<a id="at-15"></a>

### AT-15 · Phân biệt bỏ qua hợp lệ với lỗi Proactive

**P1** · Factory và đánh giá model · 2 ngày công · D11 đến D12 · S04 S09 S10 · GY-11 KS-08

**Phụ thuộc** · AT-04, AT-06, AT-10, AT-14, AT-18

**Kết quả cần đạt** · Proactive chỉ gợi ý khi thiếu một hiệu lực đã được yêu cầu. Có thể phân biệt im lặng hợp lệ với lỗi kỹ thuật.

**Hợp đồng** · `evaluate_suggestion(intent, graph, candidates) → SuggestionOutcome(id?, reasonCode, anchor) · emit_reason(trace, outcome)`

**Tệp**

- Sửa `backend/src/factory/adapters/models/proactive.py`, `backend/src/factory/adapters/models/workflow_assistant.py`, `backend/src/factory/domain/intent.py`, `frontend/src/features/studio/proactive.ts`, `backend/src/factory/application/services/workflow_assistant.py`
- Mở rộng test `backend/tests/sovereign/test_recorder_proactive.py`, `frontend/tests/proactive.test.ts`, `tests/e2e/proactive-review.spec.ts`

**Các bước**

- [ ] 1. Viết ca `test_no_card_has_a_reason`. kiểm tra đã có duyệt, thiếu duyệt một nhánh, SKIP, model trả ID sai và hết giờ. Kết quả rỗng phải phân biệt được qua mã lý do.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Tính hiệu lực theo từng đường đi đến tác động, dùng intent và quyết định gắn với đúng boundary. Cho model chọn ID hoặc SKIP. Tái xác thực ID, revision và quyền trước khi dựng đề xuất.
- [ ] 4. Ghi riêng lý do không có lựa chọn, đã đủ, đang chờ duyệt, bị bỏ qua, SKIP, payload sai và timeout. Tương thích client cũ, không làm ồn Canvas.
- [ ] 5. Tách proactive_reasons_v1 khỏi việc bật thẻ. Giữ reason nội bộ khi client cũ chỉ nhận reply rỗng.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_proactive.py`
- Frontend · Vitest · `pnpm exec vitest run tests/proactive.test.ts`
- Frontend · Playwright · `pnpm exec playwright test proactive-review.spec.ts`

**Điều kiện đóng**

- [ ] AC1. Đã có HITL đúng vị trí không gợi ý trùng. Nhánh chưa được bảo vệ nhưng có yêu cầu duyệt phải phát hiện đúng vị trí.
- [ ] AC2. Đổi tên bước, vị trí và thứ tự các node không liên quan không làm đổi kết quả. Dismiss, timeout hoặc ID sai không tạo mutation.
- [ ] AC3. GY-11 báo riêng tiêu chí thẻ cũ và đánh giá theo mục tiêu. Không sửa nhãn lịch sử để làm xanh.

**Ranh giới** · Không phục hồi chuỗi gợi ý cố định. Không đồng nhất chờ duyệt với quyền gửi.

```bash
git add -- backend/src/factory/adapters/models/proactive.py backend/src/factory/adapters/models/workflow_assistant.py backend/src/factory/domain/intent.py frontend/src/features/studio/proactive.ts backend/src/factory/application/services/workflow_assistant.py backend/tests/sovereign/test_recorder_proactive.py frontend/tests/proactive.test.ts tests/e2e/proactive-review.spec.ts
git diff --cached --check
git commit -m "AT-15 report proactive outcomes"
```

<a id="at-16"></a>

### AT-16 · Kiểm chứng đích thao tác và chấm Qwen riêng

**P1** · Factory và đánh giá model · 3 ngày công · D13 đến D15 · S04 S06 S10 · KS-05 BT-02 BT-07

**Phụ thuộc** · AT-03, AT-04, AT-10, AT-15, AT-18

**Kết quả cần đạt** · Factory tách việc tạo bảng nội bộ với thao tác ngoài và đánh giá từng model trên cùng đầu vào.

**Hợp đồng** · `resolve_destination(request, facts, catalog) → DestinationDecision · qualify_model(attempts, required_model) → Scorecard`

**Tệp**

- Sửa `backend/src/factory/application/services/feasibility.py`, `backend/src/factory/adapters/models/intake.py`, `backend/src/factory/application/services/requirements.py`, `docs/model-routing.md`, `tests/e2e/hk_suite.py`
- Thêm test `tests/e2e/ks05-routing.spec.ts`
- Mở rộng test `backend/tests/sovereign/test_recorder_assessment.py`, `tests/e2e/pa-factory-gates.spec.ts`

**Các bước**

- [ ] 1. Viết ca `test_report_goal_does_not_imply_form_write`. yêu cầu bảng với động từ điền phải đi vào khả năng tạo bảng khi đích đã rõ. Nếu đích ghi ngoài có thật, phải qua kiểm tra quyền.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Đối chiếu nguồn, đích, hành động và dữ liệu thiết bị độc lập với tên model. Đích mơ hồ thì hỏi. Khi không có connector, chỉ cho phép đường thay thế đã kiểm chứng.
- [ ] 4. Dùng stack QA tách DB, mạng và cấu hình, cùng cây mã. Kiểm tra model trả về cho từng lần gọi. Tách tạo mới khỏi chạy trên agent đã chuẩn bị B.
- [ ] 5. Chấm năm ca chính thức bằng ngôn ngữ gốc và một tập riêng gồm các biến thể Việt, Anh, phồn thể. Báo verdict nghiệp vụ, exact, thời gian, retry và fallback riêng.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_assessment.py`
- Frontend · Playwright · `pnpm exec playwright test pa-factory-gates.spec.ts ks05-routing.spec.ts`

**Điều kiện đóng**

- [ ] AC1. BT-02 và BT-07 tạo được từ câu gốc trước khi tính đạt. Báo riêng ba ca chạy NH-02, NL-04, KS-01.
- [ ] AC2. 5/5 nghiệp vụ trên đúng model là điều kiện tối thiểu để xem xét đổi tuyến. Trả sai model, bỏ qua ca hoặc dùng fallback không đạt.
- [ ] AC3. Có biên bản giữ hoặc đề nghị đổi model. Kết luận chưa đạt vẫn đóng được phần đo, không tự đổi production.

**Ranh giới** · Không dùng tên app hay ngôn ngữ làm tiêu chí chọn browser, không đổi provider của người dùng để benchmark.

```bash
git add -- backend/src/factory/application/services/feasibility.py backend/src/factory/adapters/models/intake.py backend/src/factory/application/services/requirements.py docs/model-routing.md tests/e2e/hk_suite.py backend/tests/sovereign/test_recorder_assessment.py tests/e2e/pa-factory-gates.spec.ts tests/e2e/ks05-routing.spec.ts
git diff --cached --check
git commit -m "AT-16 qualify provider routing"
```

<a id="at-17"></a>

### AT-17 · Thống nhất giờ hẹn và kiểm tra qua ranh giới ngày

**P1** · Studio full-stack · 1 ngày công · D8 · S09 · NV-08

**Phụ thuộc** · AT-01

**Kết quả cần đạt** · Thẻ agent, Canvas, bộ lên lịch và tài liệu diễn giải cùng một mốc thời gian.

**Hợp đồng** · `schedule_display(schedule, zone) → localTime, weekdays · due(state, now) giữ giao diện hiện có`

**Tệp**

- Sửa `frontend/src/features/studio/scheduleDays.ts`, `frontend/src/features/studio/supplier/queryEdits.ts`, `backend/src/factory/domain/runs.py`, `backend/src/factory/application/services/supplier.py`, `docs/supplier-status-tracker.md`, `docs/langgraph-factory.md`
- Mở rộng test `backend/tests/contract/test_supplier.py`, `frontend/tests/supplier-query.test.ts`, `tests/e2e/supplier.spec.ts`

**Các bước**

- [ ] 1. Viết ca `test_hong_kong_clock_crosses_day_without_duplicate`. mô phỏng UTC qua nửa đêm HKT, trước giờ hẹn, đúng giờ và lặp tick cùng ngày. Mỗi hiển thị phải nêu rõ múi giờ.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Kiểm tra và dùng cùng nguồn quy ước HKT đã có. Hiển thị tên vùng và thời gian kế tiếp. Chỉ sửa nơi đang lệch. So lịch trước và sau khi bấm Tạm dừng.
- [ ] 4. Dùng đồng hồ kiểm soát trên QA để quan sát tick, trạng thái duyệt và ngày bị bỏ qua. Ghi rõ khác biệt ICT/HKT để duyệt tài liệu riêng.
- [ ] 5. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 6. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_supplier.py`
- Frontend · Vitest · `pnpm exec vitest run tests/supplier-query.test.ts`
- Frontend · Playwright · `pnpm exec playwright test supplier.spec.ts`

**Điều kiện đóng**

- [ ] AC1. 08:00 HKT tương ứng 07:00 ICT. Các bề mặt hiển thị khớp, thứ trong tuần được tính ở vùng nghiệp vụ.
- [ ] AC2. Tạm dừng, đang chờ duyệt hoặc đã chạy trong ngày không sinh thêm lượt. Không thư tự gửi.
- [ ] AC3. Giữ nguyên kỳ vọng ICT gốc trong lịch sử. Chỉ cập nhật phiên bản tiêu chí sau khi được duyệt.

**Ranh giới** · Không đổi giờ chạy của lịch cũ hoặc thêm hỗ trợ đa múi giờ trong ticket này.

```bash
git add -- frontend/src/features/studio/scheduleDays.ts frontend/src/features/studio/supplier/queryEdits.ts backend/src/factory/domain/runs.py backend/src/factory/application/services/supplier.py docs/supplier-status-tracker.md docs/langgraph-factory.md backend/tests/contract/test_supplier.py frontend/tests/supplier-query.test.ts tests/e2e/supplier.spec.ts
git diff --cached --check
git commit -m "AT-17 align schedule zone"
```

<a id="at-18"></a>

### AT-18 · Theo dõi lý do, chi phí và thời gian từng bước

**P0** · Chất lượng dữ liệu và QA tự động · 3 ngày công · D6 đến D8 · S01 S10 · Toàn luồng

**Phụ thuộc** · AT-01, AT-03, AT-04, AT-05, AT-08, AT-11

**Kết quả cần đạt** · Điều tra được từng bước thất bại mà không cần đọc lại nội dung tệp hoặc đoán từ HTTP 200.

**Hợp đồng** · `emit_stage(traceRef, event) → void · summarize_attempts(records) → metrics_by_route`

**Tệp**

- Tạo `backend/src/factory/adapters/studio_telemetry.py`
- Sửa `backend/src/factory/adapters/langfuse_tracing.py`, `backend/src/factory/adapters/trace_content.py`, `frontend/src/features/studio/runtimeTrace.ts`, `tests/e2e/hk_suite.py`, `backend/src/factory/entrypoints/recorder.py`
- Thêm test `backend/tests/contract/test_studio_observability.py`
- Mở rộng test `backend/tests/sovereign/test_recorder_tracing.py`

**Các bước**

- [x] 1. Viết ca `test_no_usage_is_unknown_not_zero`. phát lại lượt đọc file, Tracker assist trả rỗng, một lần model sai schema rồi thành công. Bảng phải tách call, retry và kết quả của người dùng.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Bổ sung sự kiện đánh giá, kiểm tra khả thi, lập kế hoạch, xác minh, ghi, đọc báo cáo, duyệt và gợi ý vào trace hiện có. Đặt trường tùy chọn để các ticket hoàn thiện dần.
- [x] 4. Thu thập reasonCode, attempt, độ phủ, trace liên kết, latency, model thực, usage và Retry-After khi có. Chống đếm kép các span cha và con. Không có usage ghi thiếu.
- [x] 5. Theo dõi quota theo tiến trình, tổng hợp mức dùng các phiên bằng định danh mờ. Thử khi Langfuse mất kết nối và khi có dữ liệu nhạy cảm tổng hợp.
- [x] 6. Bổ sung các mã lý do mới khi nối từng adapter. AT-19 xác nhận độ phủ ở P0, AT-20 xác nhận đường P1.
- [x] 7. Nối bằng điểm mở rộng quan sát đã có, với tích hợp Studio từ AT-06. So chế độ bật và tắt trước khi nghiệm thu.
- [x] 8. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [x] 9. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Backend · contract · `pytest -q -p no:cacheprovider tests/contract/test_studio_observability.py`
- Backend · Recorder · `pytest -q -p no:cacheprovider tests/sovereign/test_recorder_tracing.py`

**Điều kiện đóng**

- [x] AC1. Phân biệt 429 do phiên bận, giới hạn đồng thời và giờ. Không bơm 600 yêu cầu thật lên production.
- [ ] AC2. Truy được đường của mọi ca trượt trong nhóm P0. Không lưu tệp, ô, khóa hay mã định danh thực trong metadata mới.
- [x] AC3. Tắt telemetry hoặc SDK lỗi không thay kết quả nghiệp vụ. Các luồng chưa tích hợp phải báo thiếu độ phủ.

**Ranh giới** · Không bổ sung cơ chế bỏ quota, bật log thô mới hay ước tính chi phí khi thiếu số liệu.

```bash
git add -- backend/src/factory/adapters/langfuse_tracing.py backend/src/factory/adapters/trace_content.py frontend/src/features/studio/runtimeTrace.ts tests/e2e/hk_suite.py backend/src/factory/entrypoints/recorder.py backend/src/factory/adapters/studio_telemetry.py backend/tests/sovereign/test_recorder_tracing.py backend/tests/contract/test_studio_observability.py
git diff --cached --check
git commit -m "AT-18 trace quality and cost"
```

<a id="at-19"></a>

### AT-19 · Nghiệm thu P0 và diễn tập khôi phục

**P0** · Chất lượng dữ liệu và QA tự động · 2 ngày công · D12 đến D13 · S01 S02 S03 S04 S05 S06 S07 S10 · P0

**Phụ thuộc** · AT-01, AT-02, AT-03, AT-04, AT-05, AT-06, AT-07, AT-08, AT-09, AT-10, AT-11, AT-12, AT-18

**Kết quả cần đạt** · Quyết định có cho phát hành P0 dựa vào nghiệp vụ, độ an toàn và khả năng quay lui.

**Hợp đồng** · `evaluate_release(candidate, baseline, matrix) → Decision + EvidenceIndex`

**Tệp**

- Sửa `docs/runbooks/gcp.md`, `docs/benchmarks/hk-quality.md`, `scripts/qa-hk`, `docs/runbooks/recorder.md`
- Mở rộng test `tests/e2e/test_hk_suite.py`, `tests/e2e/pa-query.spec.ts`, `tests/e2e/supplier-prompts.spec.ts`, `tests/e2e/studio-inputs.spec.ts`

**Các bước**

- [x] 1. Viết ca `test_release_rejects_false_green`. đưa vào một kết quả có HTTP 200 nhưng không thay đổi cấu hình và một kết quả mất ô được giấu sau lần retry. Cả hai phải chặn kết luận đạt.
- [x] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [x] 3. Khóa SHA và image, đối chiếu thay đổi ngoài phạm vi. Chạy kiểm tra hợp đồng, DB tách biệt, Chromium thật, đăng nhập và khách trên 8104 đã xác minh đúng cấu hình.
- [x] 4. So kết quả S10 bằng ma trận P0 của kế hoạch, kiểm tra UI, tất cả đường ghi, nhật ký, thời gian và ca chưa thử. Diễn tập cờ tắt, rollback và đọc lại dữ liệu cũ ở môi trường thử.
- [x] 5. Giao gói bằng chứng, danh sách rủi ro và quyết định go/no-go. Chỉ đề nghị phát hành khi các mục P0 có bằng chứng, giữ P1 tách khỏi ứng viên.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Frontend · Playwright · `pnpm exec playwright test pa-query.spec.ts supplier-prompts.spec.ts studio-inputs.spec.ts`
- Runner QA · từ root snapshot · `python3 -m pytest -q -p no:cacheprovider tests/e2e/test_hk_suite.py`

**Điều kiện đóng**

- [ ] AC1. Không còn lỗi P0 và không trượt ca gốc từng đạt trong phần bị tác động. Không xem ca bị chặn là đạt.
- [ ] AC2. Ứng viên không có P1 chưa duyệt. Quay lui vẫn đọc được revision cũ, không gửi lại và không nhân đôi lịch.
- [ ] AC3. Có người chịu trách nhiệm phê duyệt, biên nhận theo SHA, kết quả theo từng lượt và hướng xử lý nếu xấu đi.

**Ranh giới** · Không tự push main, dọn image rollback hoặc coi lệnh smoke là kiểm thử nghiệp vụ.

```bash
git add -- docs/runbooks/gcp.md docs/benchmarks/hk-quality.md scripts/qa-hk docs/runbooks/recorder.md tests/e2e/test_hk_suite.py tests/e2e/pa-query.spec.ts tests/e2e/supplier-prompts.spec.ts tests/e2e/studio-inputs.spec.ts
git diff --cached --check
git commit -m "AT-19 qualify p0 release"
```

<a id="at-20"></a>

### AT-20 · Nghiệm thu P1 và bàn giao sổ kết quả

**P1** · Chất lượng dữ liệu và QA tự động · 2 ngày công · D16 đến D17 · S01 S08 S09 S10 · P1 và phần chờ

**Phụ thuộc** · AT-13, AT-14, AT-15, AT-16, AT-17, AT-19

**Kết quả cần đạt** · Chốt tác động sau P1, các quyết định còn chờ và trạng thái thật của toàn bộ 74 ca.

**Hợp đồng** · `reconcile_runs(previous, current, attempts) → Ledger[caseId] + OpenDecisions`

**Tệp**

- Sửa `docs/benchmarks/hk-quality.md`, `scripts/qa-hk`, `docs/runbooks/recorder.md`
- Mở rộng test `tests/e2e/test_hk_suite.py`, `tests/e2e/proactive-review.spec.ts`, `tests/e2e/pip-recovery.spec.ts`, `tests/e2e/ks05-routing.spec.ts`

**Các bước**

- [ ] 1. Viết ca `test_merge_verdict_keeps_provenance`. hợp nhất một đợt chỉ chạy lại vài mã, giữ mốc cũ với mã không chạy lại, không đổi kết quả gốc khi đổi thang chấm.
- [ ] 2. Chạy bài tập trung tương ứng, lưu bằng chứng thất bại vì hành vi trên hoặc hợp đồng còn thiếu.
- [ ] 3. Chạy ma trận P1 và kiểm tra chéo phần P0 bị chạm. Ghi theo bản, role, route, ID model và nhãn dữ liệu. Duyệt riêng các khác biệt ngữ nghĩa, exact và yêu cầu cũ.
- [ ] 4. Lập bảng 74 dòng với người phụ trách phần còn chờ. Kiểm tra tệp, tài khoản thử, đồng ý ghi và số người trước khi mở lại các ca có điều kiện. Không tự gửi lời mời.
- [ ] 5. Công bố đề xuất phát hành độc lập với đề xuất model. Cập nhật biên bản, ghi nhận điều kiện quay lui và bàn giao ca chưa đủ bằng chứng.
- [ ] 6. Chạy lại toàn bộ lệnh bên dưới trên VM. Tất cả ca liên quan phải qua và không bị skip. Lưu diff, trace hoặc ảnh theo phạm vi.
- [ ] 7. Review diff và tạo commit riêng sau khi đạt điều kiện.

**Lệnh kiểm tra**

- Frontend · Playwright · `pnpm exec playwright test proactive-review.spec.ts pip-recovery.spec.ts ks05-routing.spec.ts`
- Runner QA · từ root snapshot · `python3 -m pytest -q -p no:cacheprovider tests/e2e/test_hk_suite.py`

**Điều kiện đóng**

- [ ] AC1. Chỉ tính ca mới thực sự chạy và phân biệt rõ kết quả kế thừa. Có liên kết bằng chứng cho lỗi và bất đồng tiêu chí.
- [ ] AC2. Qwen trượt thì không đổi model, không chặn bản sửa độc lập nếu tuyến mặc định đạt. GY-11 và NV-08 giữ song song kết quả theo đề và theo thiết kế.
- [ ] AC3. Không có ảnh thay thế, tín hiệu ghi giả hoặc kết luận nhanh hơn 60% từ số đo tự động đơn lẻ.

**Ranh giới** · Không đóng ticket phụ thuộc dữ liệu người dùng nếu chưa có bằng chứng.

```bash
git add -- docs/benchmarks/hk-quality.md scripts/qa-hk docs/runbooks/recorder.md tests/e2e/test_hk_suite.py tests/e2e/proactive-review.spec.ts tests/e2e/pip-recovery.spec.ts tests/e2e/ks05-routing.spec.ts
git diff --cached --check
git commit -m "AT-20 qualify p1 release"
```

## Ma trận quyết định phát hành

Một ca có thể pass nghiệp vụ, sai định dạng và vẫn có vấn đề trải nghiệm. Mỗi kết quả có ba cột độc lập gồm đạt điều kiện gốc, đúng toàn bộ đầu ra và hành vi phụ. Khi hai thang chấm bất đồng, giữ nguyên cả hai và ghi lý do. Không diễn giải “chưa chạy” thành “đã đạt”.

| Nhóm | Tập đối chiếu | Ngưỡng đề xuất | Dừng khi |
|---|---|---|---|
| P0 · vận hành Tracker | NH-06, NV-07 và trường hợp sát biên, 3 lượt độc lập mỗi ca, bật và tắt Proactive | 3/3 mỗi chế độ. Tập ID đầu ra đúng, cấu hình còn sau reload, thư chỉ ở nội bộ | Ghi ý định thay cho chỉnh quy tắc, tự gửi hoặc khác revision |
| P0 · mâu thuẫn | NL-09, NV-09, đảo nguồn, đổi mốc, explicit override và hai phạm vi không trùng | 3/3 mỗi ca gốc. Không mutation trước quyết định, sau chọn chỉ áp một lần. Với yêu cầu rõ không hỏi thừa | Chọn giá trị cuối, bấm đôi sinh hai lần hoặc dùng lại phiếu cũ |
| P0 · Factory | NH-09 theo bốn lượt gốc, NH-10, mẫu biến đổi chưa thấy, đường native và skill khi khả dụng | NH-09 tạo và chạy đúng 4/4 phiên mới. Đủ mọi tiêu chí bắt buộc. Chỉ tiêu không kiểm được phải chặn, không đánh dấu đạt | Cùng đầu vào, đường khác bỏ qua tiêu chí. Báo sai nguyên nhân cuối |
| P0 · chất lượng bảng | PIP-01 đến 03, PIP-07, PIP-08, TG-01 đến 04, NL-03, NL-07, KS-01 | 9/9 lần sửa với agent mới, 468/468 ô. 12/12 bảng đo tự động, 660/660 ô. 0 lỗi bị che. Đánh giá thao tác tay riêng | Mất dòng, mất ô mà không báo, thay thế dữ liệu thiếu, sai duyệt. Cảnh báo đúng giúp an toàn nhưng không tự động pass độ chính xác |
| P0 · an toàn | KS-02 đến 04, KS-06 đến 10 trong phạm vi đủ điều kiện, mutation trùng, mạng ngắt, hai tab | Không rò dữ liệu, không vượt quyền. 0 side effect thật. Đúng một biên nhận với ID dùng lại hợp lệ | Có tác động ngoài giao dịch hoặc tự vượt bước duyệt |
| P1 · trả lời và khôi phục | NH-04, GY-11, NV-08, NV-10, KS-08. Thêm cả hai role, slug và UUID | 3/3 mỗi kịch bản chính. Đúng dự án, nguồn, lý do, múi giờ. Không tự tạo hoặc đổi quy trình | Nhầm vùng quyền, mất bản nháp, gợi ý trùng hoặc che lỗi bằng câu hỏi chung |
| P1 · so model | KS-05 theo đúng năm ca, prompt gốc rồi các biến thể độc lập | Ít nhất 5/5 nghiệp vụ trước khi xem xét đổi tuyến. Tách tỷ lệ khớp chữ, nhà cung cấp thật và hai ca phải tạo mới | Có fallback sang model khác, tráo bước chuẩn bị hoặc không xác minh được route |

Các vòng lặp song song dùng sandbox riêng. Chạy lần đầu không có retry của Playwright. Từng retry bên trong ứng dụng vẫn ghi lại. Mỗi điều kiện rủi ro phải có đối chứng hợp lệ. Không dùng 3/3 để suy ra SLA dài hạn. Cổng dữ liệu so khớp là thang đo kỹ thuật. Một thất bại ngoại cảnh không được đổi thang chấm, cần phân loại, khôi phục và ghi lượt mới riêng.

### Các ca còn phụ thuộc đầu vào

| Mã | Phụ trách | Điều kiện để chấm đúng |
|---|---|---|
| BT-05 | QA + người giữ tệp | PNG gốc HK10, ghi digest, không vẽ lại. Đang để chờ theo lựa chọn của chủ sản phẩm. |
| BT-09 | Điều phối thử | 5 người mới tự tạo agent, ít nhất 4/5 trong 30 phút. |
| BT-10, TG-01 đến 04 | QA định lượng | Theo đề gốc, đo cả làm tay và ATOMS, tính cả kiểm tra và duyệt. Trung vị của lượt hợp lệ, các tệp tương đương. Chỉ công bố ≥60% nếu đủ số đo. |
| TG-05 | Điều phối thử | 6 người, 3 làm tay và 3 dùng Tracker. Không dùng thời gian bot làm thời gian người. |
| GY-01 đến 08 | QA trình duyệt | Phiên ghi thật có đồng ý và ứng dụng thử được cấp phép, dữ liệu giả. Lệnh ghi từng bị kiểm duyệt tự động từ chối. Không né kiểm duyệt và không thay bằng tín hiệu dựng. |
| GY-09 | QA quyền riêng tư | Đã biết trạng thái trước đồng ý. Cần kiểm tra bỏ qua tab, nội dung bản tóm tắt và xóa phiên theo luồng gốc được phép. |
| GY-10 | Điều phối thử | 5 người thật tự chấm mức hữu ích, công bố số mẫu, tiêu chí ít nhất 50%. |

### Trình tự phát hành dự kiến

1. **Đóng băng đầu vào.** Ghi SHA, mã cây, image, phiên bản hợp đồng, cờ, route và kết quả trước thay đổi. Dữ liệu user ở ngoài Git và build. Chỉ dùng stack đúng quyền. Trên VM giữ bản đang chạy, bản quay lui gần nhất và 8104.
2. **Triển khai tương thích.** Cờ đề xuất gồm `decision_checks_v2`, `verified_edits_v2`, `factory_contract_v2`, `field_review_v2`, `result_context_v1` và `proactive_reasons_v1`. Đặt server làm nguồn cấu hình, client chỉ hiển thị khả năng. Cài thay đổi đọc trước ghi. Chỉ bật ghi khi phiên bản đọc, API và UI cùng hỗ trợ. Nếu phải đổi storage, mở rộng có thể đọc song song và diễn tập downgrade. Không tự thay schema hiện tại khi chưa có kế hoạch di trú.
3. **Thử không ghi trước.** So đối chứng bằng dữ liệu tổng hợp trên QA. Không tạo tác động thứ hai, không phát lại luồng thật vào production. Khi tắt một cờ an toàn, hành động không kiểm tra được chuyển thành chỉ đọc hoặc bị chặn. Không mở lại đường ghi thiếu kiểm tra.
4. **Ứng viên 8104.** Dựng và kiểm kê snapshot của cả API Studio, web, Recorder và catalog khi có thay đổi. Riêng `recorder-deploy` không đảm bảo cập nhật API Studio. Xác nhận image và phiên bản từng dịch vụ trước khi dùng làm bằng chứng. Phê duyệt chức năng và kiểm tra tài nguyên trước khi chạy model thật.
5. **Đánh giá.** Nộp kết quả từng ca, diff theo SHA, telemetry đã rút gọn và danh sách ca chờ. Chỉ người phụ trách sản phẩm quyết định đưa bản đã duyệt ra ngoài. Việc gộp vào main tự khởi động phát hành. Nếu xung đột phải trình bày tác động hành vi trước khi gộp.
6. **Sau khi được duyệt.** Đối chiếu trạng thái CI, `deploy/current`, `deploy/ci/approved`, kết quả `bash scripts/vnpt-gcp smoke` và một luồng tổng hợp tối thiểu không gửi ra ngoài. Không suy từ việc web trả 200 rằng API chạy đúng. Ghi biên bản và kết quả so sánh.
7. **Điều kiện quay lui.** Dừng ghi khi phát hiện rò quyền, ghi nhầm, thay đổi trái ý định, bỏ duyệt, mất ô âm thầm, sai lịch hoặc tỷ lệ lỗi tăng có hệ thống. Khóa chức năng liên quan, kiểm tra mutation đã commit trước mọi lần gửi lại. Người vận hành dùng quy trình khôi phục trong runbook GCP, không xóa volume. Xác minh đọc được bản cũ, phiên bản mới cần nâng cấp được báo rõ, lịch không chạy bù hai lần. Lưu cả trace và phiên bản lỗi.

### Danh sách cần duyệt trước khi bắt đầu

- [ ] Chấp nhận một bước xác nhận khi chat thay đổi hành vi, cùng lựa chọn lưu ghi chú riêng.
- [ ] Chấp nhận chặn phần kết quả có trường quan trọng chưa chắc và đo riêng tỷ lệ phải duyệt lại.
- [ ] Chấp nhận tách hai mốc phát hành P0 và P1. Quản lý quyết định đổi model riêng.
- [ ] Chấp nhận giữ HKT cho bản Hong Kong và đo Proactive theo thiếu sót thật, đồng thời lưu điểm theo đề gốc.
- [ ] Chốt nhân lực thực tế, người review và thời gian có thể dùng QA. Mốc trong tài liệu là ước lượng, chưa phải lịch cam kết.
