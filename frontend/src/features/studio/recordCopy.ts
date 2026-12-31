import { localTenderSource } from './origins'
import type { Field } from './composer'

// Match the register prompts in either language. Only the summary uses plural nouns.
const trackedFields = [
  ['mã hồ sơ', 'case id', 'case IDs'],
  ['hạn xử lý', 'due date', 'due dates'],
  ['người phụ trách', 'owner', 'owners'],
  ['tên', 'name', 'names'],
  ['ngày', 'date', 'dates'],
  ['trạng thái', 'status', 'statuses'],
  ['ghi chú', 'notes', 'notes'],
]
const fieldLists = { vi: new Intl.ListFormat('vi'), en: new Intl.ListFormat('en') }

export function trackingDescription(fields: readonly Field[], vi: boolean) {
  const names = fields.slice(0, 3).map(({ name }) => {
    const key = name.trim().normalize().toLowerCase()
    const term = trackedFields.find(([vn, en]) => key === vn || key === en)
    return term ? term[vi ? 0 : 2] : name
  })
  return (vi ? 'Theo dõi ' + fieldLists.vi.format(names) : 'Tracks ' + fieldLists.en.format(names)) + '.'
}

// Known labels in the synthetic ACB edition. Keep original record keys, evidence and feed text intact.
const requests = new Map([
  ['Mở rộng lưu trữ S3', 'S3 storage expansion'], ['Gia hạn kết nối DR', 'DR connectivity renewal'],
  ['Giám sát nhật ký', 'Log monitoring'], ['Đánh giá mô hình', 'Model evaluation'],
  ['Dung lượng sao lưu', 'Backup capacity'], ['Bản quyền cơ sở dữ liệu', 'Database licensing'],
  ['Cổng truy cập', 'Access gateway'], ['Máy chủ đối soát', 'Reconciliation server'],
  ['Băng thông dự phòng', 'Backup bandwidth'], ['Gia hạn giám sát', 'Monitoring renewal'],
  ['Lưu trữ đối tượng', 'Object storage'], ['Dịch vụ kiểm thử tải', 'Load testing services'],
  ['Đánh giá độ trễ', 'Latency assessment'], ['Khôi phục dữ liệu', 'Data recovery'],
  ['Gia hạn hỗ trợ IAM', 'IAM support renewal'], ['Bảo trì mạng', 'Network maintenance'],
])
export const requestLabel = (title: string, vi: boolean) => vi ? title : requests.get(title) ?? title

const labels = new Map([
  ['open', 'Đang mở'], ['closed', 'Đã đóng'], ['submitted', 'Đã gửi'], ['high', 'Cao'], ['medium', 'Trung bình'],
  ['low', 'Thấp'], ['unknown', 'Chưa rõ'], ['verified', 'Đã xác minh'], ['pending', 'Đang chờ'],
  ['degraded', 'Suy giảm hiệu năng'], ['outage', 'Gián đoạn'], ['owner', 'Phụ trách'], ['policy', 'Quy định'],
  ['zone', 'Khu vực'], ['terminal', 'Máy ATM'], ['date', 'Ngày'], ['opening', 'Tồn đầu kỳ'], ['load', 'Tiếp quỹ'],
  ['dispensed', 'Tiền đã chi'], ['counted', 'Kiểm đếm'], ['journal', 'Nhật ký'], ['debit', 'Ghi nợ'],
  ['reversed', 'Hoàn tiền'], ['postings', 'Bút toán'], ['transaction', 'Giao dịch'], ['opened', 'Ngày mở'],
  ['state', 'Trạng thái'], ['evidence', 'Chứng từ'], ['unit', 'Đơn vị'], ['control', 'Kiểm soát'],
  ['cycle', 'Kỳ kiểm tra'], ['severity', 'Mức độ'], ['finding', 'Kiến nghị'], ['due', 'Hạn xử lý'],
  ['revision', 'Phiên bản'], ['action', 'Biện pháp'], ['reviewer', 'Người kiểm tra'], ['validTo', 'Hiệu lực đến'],
  ['holder', 'Người được cấp quyền'], ['scope', 'Phạm vi'], ['system', 'Hệ thống'], ['duty', 'Nhiệm vụ'],
  ['revoked', 'Đã thu hồi'],
])
export const recordLabel = (value: string, vi: boolean) => vi ? labels.get(value) ?? value : value

// Old receipts store formatted text. Only relabel known ACB output rows, without re-running
// the report against newer data or changing a saved receipt, source story or user input.
const resultLabels = [
  ...requests.entries(),
  ['Cần kiểm soát viên độc lập', 'Assign an independent checker'],
  ['Kiểm tra ngân sách', 'Check budget'], ['Kiểm tra báo giá', 'Verify quotes'],
  [' nhà cung cấp', ' suppliers'], ['Rà soát hồ sơ và hợp đồng', 'Review supplier and contract'],
  ['Bổ sung phạm vi và bảo mật', 'Verify data scope and NDA'], ['Đối chiếu ', 'Match '],
  [' / GRN / hóa đơn', ' / GRN / invoice'], [' so với đề nghị', ' vs request'],
  ['Trùng hóa đơn ', 'Duplicate invoice '], ['Chờ kiểm soát viên', 'Ready for checker'],
  ['Thiếu kiểm đếm', 'Missing count'], ['Cần xác minh số dư', 'Verify balances'],
  ['Dự kiến thiếu ', 'Expected shortfall '], ['Thiếu nhật ký', 'Missing journal'],
  ['Ghi sổ lặp', 'Duplicate posting'], [' ngày làm việc', ' business days'],
  ['Thiếu chứng từ', 'Missing evidence'], ['Thiếu giao dịch', 'Missing transaction'],
  [' · Cao · ', ' · high · '], [' · Trung bình · ', ' · medium · '], [' ngày trễ', ' days overdue'],
  ['Thiếu bằng chứng', 'Missing proof'], ['Cần kiểm tra độc lập', 'Independent review required'],
  ['Sai phiên bản', 'Wrong revision'],
  ['Sai đơn vị', 'Unit mismatch'], ['Quá hạn 15 phút', 'SLA > 15 min'],
]

// Format the two preview schemas only at read time. Keep the original receipt and source text intact.
export function procurementItem(line: string, vi: boolean) {
  const bid = /^(?:Document|Tài liệu) · Case = ([A-Z]{2,5}-\d{3}) \| Due this week \| (\d)d \| ([^|]+) \| ([^|]+) \| (\/tenders\.html#notice-\d{1,3})$/.exec(localTenderSource(line))
  if (bid) {
    const [, id, days, topic, detail, source] = bid
    const due = days === '0' ? (vi ? 'Hết hạn hôm nay' : 'Due today') :
      vi ? `Còn ${days} ngày` : `Due in ${days} day${days === '1' ? '' : 's'}`
    return {title: [id, topic, due].join(' · '), detail, source}
  }
  const call = /^(?:Conversation · Negative|Hội thoại · Tiêu cực) · (SR-\d+) \| ([^|]+) \| ([^|]+) \| (.+)$/.exec(line)
  if (call) return {title: call[1] + ' · ' + call[2], detail: call[3] + ' · ' + call[4], source: ''}
}

export function resultLine(line: string, action: string, vi: boolean) {
  const item = procurementItem(line, vi)
  if (item) return item.title + ' — ' + item.detail + (item.source ? ' | ' + item.source : '')
  if (action === 'signals' || action === 'banking') {
    return vi ? line.replace(/ · Verify$/, ' · Cần xác minh') : line.replace(/ · Cần xác minh$/, ' · Verify')
  }
  if (action !== 'sourcing' && action !== 'report') return line
  if (!/^(?:PR-26|CASH|ACT|GRT|TX|TSO|TMN|INC)-[\w-]+ (?:·|\||—) /.test(line)) return line
  if (vi) line = line.replace(/ · Expired(?= · |$)/g, line.startsWith('GRT-') ? ' · Quá hạn' : ' · Hết hiệu lực')
  else line = line.replace(/ · (?:Quá hạn|Hết hiệu lực)(?= · |$)/g, ' · Expired')
  for (const [vn, en] of resultLabels) {
    line = vi ? line.replaceAll(en, vn) : line.replaceAll(vn, en)
  }
  return line
}
