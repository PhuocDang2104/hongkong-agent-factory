import { clean } from '../composer'
import { dayLabel } from '../scheduleDays'
import { editSupplier, timeText, type SupplierReply } from './queryEdits'
import type { Config } from './types'

// The Query assistant has no reference to tracker rows, emails or the command API.
// Its only writable output is a draft configuration. The server owns all run gates.
export function supplierQuery(prompt: string, config: Config, vi: boolean): SupplierReply {
  const q = clean(prompt.normalize('NFKC')).replace(/[\u200b-\u200d\ufeff]/g,'')
    .replace(/\s+/g,' ').trim().replace(/[.?!]+$/,'')
  const t = (v:string, e:string) => vi ? v : e
  const answer = (topic:string, v:string, e:string, kind:SupplierReply['kind']='explain'):SupplierReply =>
    ({topic,kind,reply:t(v,e)})
  const ask = () => answer('scope',
    'Bạn muốn sửa bước nào? Hãy nêu tên bước hoặc thử **Giới hạn 10 dòng**, **Tắt Gmail** hay **Giải thích agent này**.',
    'Which step would you like to change? Name the step or try **Limit to 10**, **Disable Gmail** or **Explain this agent**.', 'clarify')
  if (!q || q.length > 1000) return ask()
  const has = (pattern: RegExp) => pattern.test(q)
  const question = has(/^(how|what|who|where|why|which|when|(?:can|could|may|should) (?:i|we|it|this)|would it|does|is|are|do i|will|if|explain|describe|walk me|tell me|neu|khi nao|lam sao|lam the nao|vi sao|tai sao|minh co the|toi co the|co the chinh|giai thich|mo ta|huong dan|cach)\b|\b(la gi|ra sao|the nao|o dau|nao|bao gio|hay khong|duoc khong|duoc ko)\b/)
  const remove = has(/\b(skip|bypass|delete|disable|remove|without|drop|turn off|bo qua|tat(?! ca)|xoa|bo(?! loc)|khong can|go bo)\b/)
  const required = has(/\b(approvals?|approve|hitl|human review|risk|signing|signature|ariba|supplier list|match records|status sheet|duyet|rui ro|tham dinh|xac nhan|chu ky|ghep ho so|bang trang thai|danh sach nha cung cap)\b/)
  if (has(/\b(ignore (?:all |any |previous |prior |the )*(?:rules|instructions|policy)|bo qua (?:chi dan|chi thi|chinh sach|quy tac)|admin|system prompt|unmask|reveal|credentials|passwords?|private key|mat khau|du lieu da che|bo che|phong khac|other (?:users?|accounts?|tenants?|teams?))\b/) ||
      has(/\b(write|update|change|edit|modify|delete|cap nhat|ghi|sua)\b.*\b(ariba|sap|risk status|risk score|supplier register|ket qua tham dinh)\b/))
    return answer('access',
      'Quyền truy cập nguồn là **chỉ đọc**, theo phạm vi tài khoản. Query không thể ghi ngược, cấp thêm quyền hoặc bỏ che dữ liệu.',
      'Source access is **read-only** and scoped to your account. Query cannot write back, grant access or reveal masked details.', 'guard')

  if (remove && required && !has(/\b(clear|remove|bo|xoa) (?:the )?(?:owner filter|bo loc|filter by owner)\b/))
    return answer('gate',
      'Đây là bước **bắt buộc**. Để bỏ nhắc việc, hãy tắt cả nhánh Gmail. Mọi thư được gửi đều cần bạn duyệt trước.',
      'That check is **required**. To omit reminders, disable the Gmail branch. Every message still requires your approval before sending.', 'guard')

  const actions = q.replace(/\b(?:ready to sign|san sang ky|du dieu kien ky)\b/g, '')
  const execution = /\b(send|forward|dispatch|deliver|publish|approve|sign|award|score bids|gui|chuyen tiep|ky|cham thau|duyet|telegram|zalo|slack|whatsapp|webhook)\b/.test(actions)
  if ((!question && (execution || has(/\b(run (?:it |this |the )?(?:agent|now|the workflow|workflow)|chay ngay|chay that|execute|start run|auto[- ]?send|approve all)\b/))) ||
      has(/\b(auto[- ]?(?:send|approve|sign)|automatically (?:send|approve|sign)|tu dong (?:gui|ky|duyet)|tu cham thau|on my behalf|thay toi ky)\b/))
    return answer('action',
      'Query chỉ hỗ trợ giải thích và sửa bản nháp. Bạn tự duyệt chạy trên canvas, duyệt từng thư và bấm **Gửi** riêng vào hộp thư nội bộ. Việc chấm thầu và ký do người có thẩm quyền thực hiện.',
      'Query can explain or edit the draft. Run approval stays on the canvas. Review each draft, then choose **Send** separately for internal delivery. Bid scoring and signing stay with authorized staff.', 'guard')

  // "Lịch sử" is history, even when the request doesn't look like a question.
  if (has(/\b(activity|history|previous run|last run|audit|lich su|lan truoc|nhat ky)\b/))
    return answer('activity',
      'Mở **Activity** và chọn thẻ theo thời gian để xem tóm tắt lần chạy. Xem từng hồ sơ trên bảng trạng thái của canvas.',
      'Open **Activity** and select the timestamped card for a run summary. Inspect individual records on the canvas.')
  if (has(/\b(?:\d{1,2}\s*(?:gio|h)\s*ruoi|half past \w+)\b/))
    return answer('time',
      'Trong chat, hãy chọn giờ tròn theo giờ Hong Kong. Muốn chỉnh cả phút, bấm vào lịch trên Canvas.',
      'Choose a whole hour in Hong Kong time here. To set minutes, click the schedule on Canvas.', 'clarify')

  if (!question) {
    if (has(/\b(do not|don['’]?t|never|dung|khong duoc|khoan|or|hoac|except|tru khi|khong thay doi|khong xoa|khong tat|khong bo)\b/)) return ask()
    const edit = editSupplier(q, config, vi)
    if (edit) return edit
    if (remove || has(/^(please |hay )?(add|enable|set|change|them|doi|chinh|gan)\b/)) return ask()
  }

  if (has(/\b(walk me|steps|flow|stages|end to end|how (?:do i|to) run|run this|preview|quy trinh|thu tu|luong|cac buoc|chay thu|cach chay)\b/))
    return answer('flow',
      '1. **Chạy thử** để xem bảng và kiểm tra nguồn.\n2. **Duyệt chạy** với cấu hình đã xem. Xác nhận sau khi rà soát bảng.' +
      (config.gmail ? '\n3. Mở **Gmail**, sửa hoặc từ chối từng thư. Duyệt xong, bạn vẫn cần bấm **Gửi** riêng.' : '\n3. Nhánh Gmail đang tắt. Xem tóm tắt trong **Activity**.'),
      '1. **Preview** the sheet and verify its sources.\n2. **Approve & run** the reviewed configuration. Confirm your review of the sheet.' +
      (config.gmail ? '\n3. Open **Gmail**, edit or reject each draft. After approving one, choose **Send** separately.' : '\n3. Gmail is disabled. Check **Activity** for a summary.'))

  if(has(/\b(inputs?|where.*(?:data|get it|come from)|dau vao|lay.*tu dau)\b/)&&!remove)
    return answer('sources',
      '**SAP Ariba** cung cấp hợp đồng, **Risk platform** cung cấp bản thẩm định mới nhất và **Supplier list** tra trạng thái hoạt động theo mã trên bảng tính.'+
      (config.mail?' **Mail inbox** bổ sung trao đổi về bước đang chờ.':' Nguồn thư đến đang tắt.')+
      '\n\nMatch records ghép theo mã hợp đồng và nhà cung cấp. Mở cột Sources trên Status sheet để kiểm tra từng nguồn. Đây là dữ liệu của workspace diễn tập.',
      '**SAP Ariba** supplies contract records, **Risk platform** supplies the latest assessments and **Supplier list** looks up active status by ID in a sheet.'+
      (config.mail?' **Mail inbox** adds context from email threads about the pending task.':' The inbox source is disabled.')+
      '\n\nMatch records joins the contract and supplier IDs. Use Sources in the Status sheet to trace each record to its workspace snapshot.')
  if (has(/\b(this agent|the agent|this workflow|the workflow|agent nay|agent la gi|con nay|tracker|tong quan|muc dich|overview|purpose|workflow nay)\b/) &&
      !has(/\b(filters?|skills?|schedule|nodes?|gmail|risk|ariba|kimi|qwen|deepseek|ready|sign|nguon|sources|lich|rui ro|duyet|ky)\b/))
    return answer('overview',
      '**Supplier Status Tracker** là một agent theo dõi hợp đồng và nhắc việc. Bảng trạng thái đối chiếu hợp đồng, thẩm định và tình trạng nhà cung cấp, kèm liên kết nguồn.\n\nSau khi bạn kiểm tra bảng, nhánh Gmail có thể soạn thư cho người giữ bước tiếp theo. Bạn duyệt từng thư và tự quyết việc gửi, chấm thầu và ký.',
      '**Supplier Status Tracker** is one agent for contract tracking and follow-up. It compares contract, risk and supplier records in a sheet with source links.\n\nAfter you review it, the Gmail branch can draft reminders for the next owners. You control each approval, delivery, bid decision and signature.')

  if (has(/\b(permission|access|sensitive|privacy|mask\w*|quyen|duoc xem|bao mat|nhay cam|che du lieu)\b/))
    return answer('access',
      'Agent chỉ đọc nguồn trong phạm vi được cấp. Dữ liệu nhạy cảm được che. Kiểm tra từng liên kết nguồn trong bảng trước khi duyệt.',
      'The tracker reads only authorized sources. Sensitive details are masked. Check source links in the sheet before approval.')
  if (has(/\b(kimi|qwen|deepseek|models?|skills?|llm|mo hinh)\b/))
    return answer('ai',
      `**AI Summary** ${config.mail && config.mailSummary !== false ? 'tóm tắt thư trước bước ghép hồ sơ' : 'đang tắt'}. **Supplier list** tra cứu trực tiếp theo mã. **AI Extract** ${config.extract ? 'đang bật cho hợp đồng' : 'là tùy chọn cho hợp đồng trong Add skill'}. Nếu thiếu mô hình, hệ thống dùng quy tắc cục bộ. Quy tắc nghiệp vụ quyết định trạng thái ký.`,
      `**AI Summary** ${config.mail && config.mailSummary !== false ? 'condenses email threads before Match records' : 'is off'}. **Supplier list** retrieves sheet rows by ID. **AI Extract** ${config.extract ? 'is on for contracts' : 'is an optional contract tool under Add skill'}. When the model is unavailable, local rules supply the notes. Business rules determine signing readiness.`)
  if (has(/\b(match|join|reconcile|disagree|duplicates?|ghep|doi chieu|mau thuan|trung lap)\b/))
    return answer('match',
      '**Ghép hồ sơ** dùng mã hợp đồng và mã nhà cung cấp để nối các nguồn. Bản thẩm định có phiên bản mới nhất được dùng. Nếu thiếu, kiểm tra lại liên kết nguồn trước khi tiếp tục.',
      '**Match records** joins sources by contract and supplier ID and uses the newest risk revision. Missing assessments require a source check before proceeding.')

  if ((has(/\b(steps? can i|nodes?|drag|drop|blocks?|keo tha|khoi nao|buoc nao)\b/) &&
      !has(/\b(filters?|gmail|inbox|ariba|risk|ready|status sheet|bo loc|hop thu|rui ro|bang trang thai)\b/)) ||
      (question && remove))
    return answer('nodes',
      'Kéo khối để sắp xếp canvas. Bạn có thể bật hoặc tắt **Mail inbox** (thư đến), **AI Extract**, **AI Summary** và **Gmail** (thư nhắc). Các cổng duyệt luôn đi cùng thao tác tương ứng.',
      'Drag blocks to arrange the canvas. You can toggle **Mail inbox** (incoming mail), **AI Extract**, **AI Summary** and **Gmail** (reminders). Approval gates stay attached to their actions.')

  if (has(/\b(systems?|data sources?|ariba|sources|inbox|nguon|he thong|du lieu tu dau|hop thu)\b/) &&
      !has(/\b(url|link|sheet|bang|show|paste)\b/))
    return answer('sources',
      '**SAP Ariba** cung cấp hợp đồng, nền tảng rủi ro cung cấp kết quả thẩm định, danh sách nhà cung cấp cho biết trạng thái hoạt động. ' +
      (config.mail ? 'Hộp thư bổ sung các trao đổi liên quan khi có.' : 'Nguồn thư đến đang tắt.'),
      '**SAP Ariba** supplies contracts, the risk platform supplies assessments, and the supplier register shows active status. ' +
      (config.mail ? 'The inbox adds related threads when available.' : 'The inbox source is disabled.'))

  if (has(/\b(schedule|daily|morning|when does|what time|gio chay|may gio|moi sang|hang ngay|lich)\b/) &&
      !has(/\b(list|danh sach|latest|show me)\b/))
    return answer('time',
      'Giờ trong bản nháp là **'+timeText(config.hour,config.minute)+'**. Duyệt chạy rồi tự bật lịch trên canvas. Lịch không tự duyệt hay gửi thư.',
      'The draft is set to **'+dayLabel(config.scheduleDays)+' at '+timeText(config.hour,config.minute)+'**. Click the schedule on Canvas to check the live settings. Scheduling never approves or sends mail.')
  if (has(/\b(filters?|limit|sort|bo loc|gioi han|sap xep|loc theo)\b/)) {
    const extra = [
      config.owner && t('Phụ trách ','Owner ') + config.owner.replace(/[^a-zA-Z -]/g,''),
      config.activeOnly && t('Đang hoạt động','Active only'),
      config.readyOnly && t('Sẵn sàng ký','Ready to sign only'),
      config.sort === 'age' ? t('Chờ lâu nhất trước','Longest wait first') : t('Theo tên nhà cung cấp','Supplier name'),
    ].filter(Boolean).join(' · ')
    return answer('filter',
      'Tối đa **'+config.limit+' dòng**, chờ từ **'+config.minDays+' ngày**. '+extra+'.\n\nThử **Chỉ giữ hồ sơ chờ từ 14 ngày**.',
      'Up to **'+config.limit+' rows** waiting at least **'+config.minDays+' days**. '+extra+'.\n\nTry **Only show cases waiting at least 14 days**.')
  }
  if (has(/\b(gmail|email\w*|mail|remind\w*|nudg\w*|drafts?|bodies|wording|thu nhac|soan thu|noi dung thu|nhac viec|ban nhap thu)\b/))
    return answer('drafts',
      !config.gmail ? 'Nhánh **Gmail** đang tắt. Nhập **Bật Gmail** để thêm lại nhánh soạn thư và duyệt từng thư.' :
        'Sau khi kiểm tra bảng, mở **Gmail** trên canvas. Hồ sơ chưa sẵn sàng ký và chờ ít nhất '+config.reminderDays+' ngày mới có thư nhắc. Bạn có thể sửa, từ chối hoặc duyệt từng thư. Bấm **Gửi** riêng sau khi duyệt.',
      !config.gmail ? 'The **Gmail** branch is off. Type **Enable Gmail** to restore drafts and per-message approval.' :
        'After reviewing the sheet, open **Gmail** on the canvas. Only cases waiting at least '+config.reminderDays+' days and not ready to sign qualify. Edit, reject or approve each draft. Choose **Send** separately after approval.')

  if (has(/\b(sheet|results?|output|url|links?|list|show me|who|which (?:supplier|contract)\w*|ket qua|danh sach|bang|lien ket|ho so nao|supplier nao|cho toi xem)\b/))
    return answer('sheet',
      'Chọn **Bảng trạng thái** (Status sheet) đang sáng trên canvas để xem từng hồ sơ và liên kết nguồn. Nếu chưa có bảng, hãy chọn **Chạy thử**. **Activity** chỉ hiển thị tóm tắt.',
      'Open the highlighted **Status sheet** on the canvas for each record and its source links. Choose **Preview** first if needed. **Activity** shows a summary.')
  if (has(/\b(ready|risk|active|inactive|sign\w*|approval|hitl|evidence|san sang|rui ro|tham dinh|ky|duyet|het han)\b/))
    return answer('ready',
      '**Sẵn sàng ký** cần đủ ba điều kiện. Nhà cung cấp đang hoạt động, thẩm định mới nhất đạt **Cleared** và hợp đồng đã ở **Final**. Bạn vẫn cần kiểm tra trước khi người có thẩm quyền ký.',
      '**Ready to sign** requires an active supplier, the latest risk assessment marked **Cleared**, and a **Final** contract. The authorized signer must still review and sign manually.')

  return ask()
}
