import type { Pattern } from './bridge'

type Copy = Record<string, [vi: string, en: string]>
const places: Copy = {
  mail: ['email', 'email'], sheet: ['bảng tính', 'a spreadsheet'], drive: ['Drive', 'Drive'],
  doc: ['tài liệu', 'a document'], issue: ['ticket', 'a ticket'], crm: ['CRM', 'the CRM'],
  invoice: ['hóa đơn', 'invoices'], calendar: ['lịch', 'the calendar'], chat: ['chat', 'chat'],
  assistant: ['trợ lý AI', 'an AI assistant'], design: ['công cụ thiết kế', 'a design tool'], web: ['trang web', 'a web page'],
  excel: ['Excel', 'Excel'], word: ['Word', 'Word'], powerpoint: ['PowerPoint', 'PowerPoint'],
  outlook: ['Outlook', 'Outlook'], mailapp: ['Mail', 'Mail'], zalo: ['Zalo', 'Zalo'], teams: ['Teams', 'Teams'],
  slack: ['Slack', 'Slack'], telegram: ['Telegram', 'Telegram'], notion: ['Notion', 'Notion'],
  code: ['VS Code', 'VS Code'], files: ['thư mục', 'the file manager'], pdf: ['PDF', 'a PDF reader'],
  notes: ['ghi chú', 'notes'], browser: ['trình duyệt', 'the browser'], other: ['ứng dụng khác', 'another app'],
  idle: ['không thao tác', 'idle'],
}
const verbs: Copy = {
  visit: ['mở trang', 'visit'], focus: ['chọn ô', 'select a field'], navigate: ['chuyển trang', 'move between pages'],
  search: ['tìm kiếm', 'search'], filter: ['lọc', 'filter'], open: ['mở mục', 'open an item'],
  edit: ['sửa', 'edit'], create: ['tạo mới', 'create'], select: ['chọn', 'select'], sort: ['sắp xếp', 'sort'],
  copy: ['sao chép', 'copy'], paste: ['dán', 'paste'], export: ['xuất file', 'export'], download: ['tải xuống', 'download'],
  upload: ['tải lên', 'upload'], import: ['nhập file', 'import'], compose: ['soạn', 'write'], reply: ['trả lời', 'reply'],
  send: ['gửi', 'send'], save: ['lưu', 'save'], submit: ['nộp', 'submit'], saved: ['đã lưu', 'saved'],
  error: ['gặp lỗi', 'hit an error'], dialog: ['mở hộp thoại', 'open a dialog'], click: ['bấm', 'click'],
}
const pick = (copy: Copy, code: string, vi: boolean) => copy[code]?.[vi ? 0 : 1] ?? code
export const place = (code: string, vi: boolean) => pick(places, code, vi)
export function step(code: string, vi: boolean) {
  const [service, action] = code.split('.')
  return pick(verbs, action, vi) + (vi ? ' trong ' : ' in ') + place(service, vi)
}
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function brief({ steps }: Pattern, vi: boolean) {
  const list = steps.map(s => step(s, vi)).join(vi ? ', rồi ' : ', then ')
  return vi
    ? `Tôi thường lặp lại việc này: ${list}. Hãy tạo agent làm thay các bước đó và chờ tôi duyệt trước khi lưu hoặc gửi.`
    : `I often repeat this: ${list}. Build an agent that does these steps and waits for my approval before saving or sending.`
}

const fields: Copy = {
  amount: ['số tiền', 'amount'], due: ['hạn xử lý', 'due date'], date: ['ngày', 'date'],
  vendor: ['nhà cung cấp', 'supplier'], code: ['mã hồ sơ', 'reference'], status: ['trạng thái', 'status'],
  owner: ['người phụ trách', 'owner'], recipient: ['người nhận', 'recipient'], subject: ['tiêu đề', 'subject'],
  attachment: ['tệp đính kèm', 'attachment'], note: ['ghi chú', 'note'], prompt: ['yêu cầu', 'prompt'],
  body: ['nội dung', 'body'], cell: ['ô bảng tính', 'cell'], search: ['tìm kiếm', 'search'], filter: ['bộ lọc', 'filter'],
}
export const field = (code: string, vi: boolean) => pick(fields, code, vi)
export const placeName = (code: string, vi: boolean) => capital(place(code, vi).replace(/^(a |the )/, ''))
