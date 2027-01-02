import { systemCopy } from './systemCopy'
import { bankActions, bankAction, reports, reportFor, reportLabelsFor, type BankAction, type Report } from './bank'
import { briefs, extraReports, type Extra } from './bfsi'
import type { Message, Revision, Session } from './factory'

import { procurementAgents } from './procurementWorkflows'
import { supplierId } from './supplier/types'

export const supplierTitle = { vi: 'Theo dõi nhà cung cấp', en: 'Supplier Status Tracker' }

const requests: Record<BankAction, [string, string]> = {
  sourcing: [
    'Đối chiếu PR, hợp đồng, báo giá, PO, GRN và hóa đơn. Đánh dấu hồ sơ cần kiểm tra độc lập.',
    'Review PR, supplier contracts, quotes, PO, GRN and invoices. Flag exceptions for independent review.',
  ],
  banking: [
    'Tổng hợp tin ngân hàng, mua sắm và tài chính từ các nguồn RSS đã duyệt. Ghi nguồn từng tin.',
    'Collect banking, procurement and finance headlines from approved RSS feeds. Cite each source.',
  ],
  signals: [
    'Theo dõi Agentic AI, LLM, RAG và MCP trên X, Facebook và RSS. Đánh dấu tin cần xác minh.',
    'Track agentic AI, LLM, RAG and MCP posts from public X, Facebook and RSS exports. Flag social claims for verification.',
  ],
}

const actionNames: Record<BankAction, string> = {
  sourcing: 'Rà soát hồ sơ mua sắm',
  banking: 'Tin ngân hàng và tài chính',
  signals: 'Tín hiệu Agentic AI',
}

// The UI localizes the built-in definitions, never the persisted spec or the input to classification.
export function deskPresets(tasks: readonly Extra[]) {
  return tasks.length ? tasks.slice(0, 3).map(action => ({
    action, title: extraReports[action][1], request: briefs[action][1],
  })) : procurementAgents
}

function extraFor(id: string) {
  return (Object.keys(extraReports) as Extra[]).find(key => id === 'acb-' + key)
}

export function sessionTitle(s: Session, vi: boolean, rev = s.versions.at(-1)) {
  if (!rev) return vi ? 'Agent mới' : 'New agent'
  const title = rev.spec.title
  if (!vi) return title
  if (s.id === supplierId && title === supplierTitle.en) return supplierTitle.vi
  if (s.id === 'acb-tenders' && title === 'Supplier Pulse') return 'Góc nhìn nhà cung cấp'
  if (s.id === 'acb-calls' && title === 'Call Review') return 'Rà soát cuộc gọi'
  const action = bankAction(s.id)
  if (action && title === bankActions[action]) return actionNames[action]
  const report = extraFor(s.id) ?? reportFor(s.versions[0].request)
  return report && title === reports[report][1] ? reportLabelsFor(report, vi)[1] : title
}

export function sessionRequest(s: Session, vi: boolean, rev: Revision) {
  if (!vi || rev !== s.versions[0]) return rev.request
  const procurement = procurementAgents.find(p => s.id === 'acb-' + p.action)
  if (procurement?.request === rev.request) return s.id === 'acb-tenders'
    ? 'Dùng Apify đọc bài về nhà cung cấp trên X, Facebook và LinkedIn. Tóm tắt và phân tích cảm xúc song song rồi xếp hạng kèm nguồn.'
    : 'Lấy cuộc gọi của tôi, chuyển lời nói thành văn bản bằng ASR. Đánh giá cách xử lý, xếp hạng và đề xuất cải thiện.'
  if (s.id === 'industry-radar') return 'Tạo Industry Radar. Đối chiếu tin từ X, Facebook và RSS, loại tin trùng và tin đã đọc, rồi tổng hợp bản tin hằng ngày.'
  const action = bankAction(s.id)
  const extra = extraFor(s.id)
  const pair = action ? requests[action] : extra ? briefs[extra] : undefined
  return pair && rev.request === pair[1] ? pair[0] : rev.request
}

export function sessionMessage(s: Session, m: Message, vi: boolean) {
  if (!vi && m.role === 'You') return m.text
  const rev = s.versions[0]
  if (m.role === 'You') {
    return m === s.messages[0] && rev && m.text === rev.request ? sessionRequest(s, vi, rev) : m.text
  }
  // Earlier sessions refer to runtime slots as desks. Preserve stored messages and prompts.
  const text = m.text
    .replace('A desk is reserved in Agents. Run it there or set a schedule.', 'Open Manage agent to run it or set a schedule.')
    .replace('Open the desk to run it or set a schedule.', 'Open Manage agent to run it or set a schedule.')
    .replace('Open Manage agent to run it or set a schedule.', 'Select Run or open Agent settings to schedule it.')
  const current = s.versions[m.version - 1]
  if (current && m.text.startsWith(current.spec.title + ' uses ') && m.text.includes('. Its fields are ')) {
    if (m.version === 1 && (bankAction(s.id) || extraFor(s.id) || procurementAgents.some(p => s.id === 'acb-'+p.action))) return sessionRequest(s, vi, current)
    if (!vi) return text
    return sessionTitle(s, vi, current) + ' · ' + current.spec.fields.map(f => f.name).join(', ') +
      '. Mở tệp HTML đã tải, điền biểu mẫu rồi chọn Save entry để lưu. Chọn một bản ghi để chỉnh sửa.'
  }
  if (!vi) return text
  if (current && text.startsWith('Building v' + m.version + '. ')) {
    const title = sessionTitle(s, vi, current)
    const prior = s.versions[m.version - 2]?.spec
    const fields = current.spec.fields.map(f => f.name)
    const changes = []
    if (prior) {
      const before = prior.fields.map(f => f.name)
      for (const f of fields) if (!before.includes(f)) changes.push('Thêm trường “' + f + '”.')
      for (const f of before) if (!fields.includes(f)) changes.push('Xóa trường “' + f + '”.')
    }
    const layout = { Table: 'bảng dữ liệu', Board: 'bảng trạng thái', Calculator: 'máy tính' }[current.spec.layout]
    const report = reportFor(current.request)
    return ['Đang tạo phiên bản ' + m.version + ' cho ' + title + '.', ...changes,
      'Bố cục ' + layout + ' gồm ' + fields.length + ' trường.',
      report && reportLabelsFor(report, vi).join(' · ')].filter(Boolean).join(' ')
  }
  return systemCopy(text, vi)
    .replace('Select Run or open Agent settings to schedule it.', 'Chọn Chạy hoặc mở Cài đặt agent để đặt lịch.')
    .replace(/ It compares sample RSS, Atom or pasted headlines locally\./, ' Công cụ đối chiếu RSS, Atom mẫu hoặc các tiêu đề bạn dán trên máy.')
    .replace(/^(\d+) of 10 tasks complete for /, 'Đã hoàn tất $1/10 việc cho ')
    .replace(/The package is ready to download\.$/, 'Gói đã sẵn sàng để tải xuống.')
    .replace(/^Compared with v/, 'So với v')
    .replace(/^Added (.+)$/gm, 'Thêm trường “$1”')
    .replace(/^Removed (.+)$/gm, 'Xóa trường “$1”')
    .replace(/No changes to the field list or modules\.$/, 'Danh sách trường và module không thay đổi.')
    .replace(/^Version (\d+) is ready\./, 'Phiên bản $1 đã sẵn sàng.')
}

const actionIO: Record<BankAction, [string, string, string, string]> = {
  sourcing: ['PR, hợp đồng, báo giá, PO, GRN và hóa đơn', 'Các hồ sơ cần rà soát', 'PR, contracts, quotes, PO, GRN and invoices', 'Requests requiring review'],
  banking: ['Nguồn RSS đã duyệt', 'Bản tin kèm nguồn', 'Approved RSS feeds', 'Brief with sources'],
  signals: ['X, Facebook và RSS', 'Bản tin AI kèm các mục cần xác minh', 'X, Facebook and RSS', 'AI digest with items to verify'],
}

export function presetIO(s: Session, vi: boolean) {
  if (s.versions.length !== 1) return
  if (s.id === 'acb-tenders') return vi ? ['Bài đăng', 'Xếp hạng nhà cung cấp'] : ['Supplier posts', 'Supplier ranking']
  if (s.id === 'acb-calls') return vi ? ['Cuộc gọi của tôi', 'Kinh nghiệm'] : ['My recordings', 'Coaching report']
  const action = bankAction(s.id)
  if (action) return actionIO[action].slice(vi ? 0 : 2, vi ? 2 : 4)
  const key = extraFor(s.id)
  if (key) {
    const [code, title, source] = reportLabelsFor(key, vi)
    return [code + ' · ' + source, title]
  }
}

const labels = new Map<string, string>([
  ['Verify calls','Xác minh cuộc gọi'], ['Verify sources','Xác minh nguồn'],
  ['My recordings','Bản ghi của tôi'], ['Unique calls','Lọc trùng cuộc gọi'],
  ['Unique posts','Lọc trùng bài đăng'], ['Pool mentions','Gộp bài đăng'],
  ['Rank suppliers','Xếp hạng NCC'], ['Score calls','Chấm điểm'],
  ['Coaching checks','Đánh giá kỹ năng'], ['Supplier ranking','Xếp hạng NCC'], ['Coaching report','Gợi ý cải thiện'],
  ['Open · 7 days','Còn hạn · 7 ngày'], ['Escalations','Sự cố'], ['Follow-up queue','Việc cần làm'],
  ['Tender brief','Tin mời thầu'], ['New headlines', 'Tin mới'], ['Prepare digest', 'Soạn bản tin'], ['News digest', 'Bản tin tổng hợp'],
  ['Topic counts', 'Số tin theo chủ đề'], ['Summarize topics', 'Tóm tắt chủ đề'], ['Topic summary', 'Tóm tắt theo chủ đề'],
  ['Record totals', 'Tổng số bản ghi'], ['Prepare report', 'Lập báo cáo'], ['Records summary', 'Tổng hợp bản ghi'],
  ['HTML package', 'Gói HTML'], ['List contents', 'Liệt kê nội dung'], ['Package summary', 'Tổng quan gói'],
  ['Process input', 'Xử lý đầu vào'], ['Send result', 'Gửi kết quả'],
  ['Banking RSS', 'RSS ngân hàng'], ['Review queue', 'Hồ sơ cần rà soát'],
  ['Banking brief', 'Bản tin ngân hàng'], ['AI digest', 'Bản tin AI'],
  ['Format checks', 'Chuẩn hóa kết quả'], ['Format stories', 'Chuẩn hóa tin'],
  ['Format rows', 'Chuẩn hóa dữ liệu'], ['Industry Radar workflow', 'Workflow Industry Radar'],
  ['Find new headlines', 'Tìm tin mới'], ['Summarize by topic', 'Tổng hợp theo chủ đề'],
  ['Summarize records', 'Tổng hợp bản ghi'], ['Build offline app', 'Tạo ứng dụng ngoại tuyến'],
])
for (const key of Object.keys(actionNames) as BankAction[]) labels.set(bankActions[key], actionNames[key])
for (const key of Object.keys(reports) as Report[]) {
  const [code, name, source] = reports[key]
  labels.set(name, reportLabelsFor(key, true)[1])
  labels.set(code + ' · ' + source, code + ' · ' + reportLabelsFor(key, true)[2])
}

export function historySummary(summary: string, vi: boolean) {
  const board = /^(?:Apify · (live|cached)|Sample board) · Workflow output (\d+)$/.exec(summary)
  if (!board) return { label: receiptSummary(summary, vi) }
  const [, edition, count] = board
  const provider = edition ? 'Apify' : vi ? 'bảng mẫu' : 'the sample board'
  const label = vi ? count + ' kết quả từ ' + provider
    : count + (count === '1' ? ' result from ' : ' results from ') + provider
  return { label, edition }
}

export function receiptSummary(summary: string, vi: boolean) {
  // Translate the original message before attaching the workflow count. Exact
  // messages and end-anchored patterns must also match saved Canvas receipts.
  const output = / · Workflow output (\d+)$/.exec(summary)
  const body = output ? summary.slice(0, output.index) : summary
  const suffix = output ? (vi ? ' · ' + output[1] + ' kết quả' : output[0]) : ''
  return receiptBody(body, vi) + suffix
}

function receiptBody(summary: string, vi: boolean) {
  const board = /^(Apify · live|Apify · cached|Sample board) · (\d+) notices$/.exec(summary)
  if (vi && board) {
    const label = board[1] === 'Sample board' ? 'Bảng mẫu' :
      board[1] === 'Apify · live' ? 'Apify · Trực tiếp' : 'Apify · Bộ nhớ đệm'
    return label + ' · ' + board[2] + ' tin mời thầu'
  }
  const [code, label] = summary.split(' · ')
  const report = (Object.keys(reports) as Report[]).find(key => reports[key][0] === code)
  if (report) {
    const title = reportLabelsFor(report, vi)[1]
    if (label === reports[report][1] || label === reportLabelsFor(report, true)[1]) {
      summary = summary.replace(code + ' · ' + label, code + ' · ' + title)
    }
  }
  return vi ? systemCopy(summary, vi)
    .replace(/^Human approval required · (\d+) items$/, 'Cần phê duyệt · $1 mục')
    .replace(/^Human approval recorded · (\d+) items$/, 'Đã phê duyệt · $1 mục')
    .replace(/^Human review declined$/, 'Đã từ chối phê duyệt')
    .replace(/^(\d+\/\d+) requests need attention$/, '$1 hồ sơ cần xử lý')
    .replace(/^(\d+\/\d+) stories · 7 days to /, '$1 tin · 7 ngày đến ')
    .replace(/^Daily brief\b/, 'Bản tin hằng ngày')
    .replace(/^Local report · v/, 'Báo cáo trên máy · v')
    .replace(/^Workspace report\b/, 'Báo cáo chung')
    .replace(/^HTML built · ([\d,]+) bytes/, 'Đã tạo tệp HTML · $1 byte')
    .replace(/^(\d+) new · (\d+) matches · (\d+) scanned$/, '$1 mới · $2 khớp · $3 đã quét')
    .replace(/^(\d+) unique items · (\d+) topics$/, '$1 mục riêng biệt · $2 chủ đề')
    : summary.replace(/^(\d+\/\d+) hồ sơ cần xử lý$/, '$1 requests need attention')
      .replace(/^(\d+\/\d+) tin · 7 ngày đến /, '$1 stories · 7 days to ')
}

export function builtInLabel(label: string, vi: boolean) {
  return vi ? labels.get(label) ?? label : label
}
