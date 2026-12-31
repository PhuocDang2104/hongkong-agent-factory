import type { Session } from './factory'
import { teamLabel } from './factoryCopy'
import type { Receipt } from './operations'
import { policyTitle } from './policyBrief'
import { sessionTitle, supplierTitle } from './presets'
import { supplierBlocks } from './supplier/flow'
import { defaults, type ReviewStep } from './supplier/types'

// The bell accepts copy in both languages. Raw receipts belong in Activity.
export type NoticeCopy = { vi: string; en: string }
const copy = (vi: string, en: string): NoticeCopy => ({ vi, en })
const update = copy('Bấm để xem cập nhật mới của agent.', 'Open this notification to see what’s new.')
const jobs = new Map([
  supplierTitle, copy('Theo dõi thông tin trên web', 'Web Knowledge Monitor'),
  copy('Nhắc việc tiếp theo', 'Next-Step Nudger'), copy('Danh sách kiểm tra hồ sơ', 'Document Checklist'),
  copy('Chọn chức năng', 'Select a capability'),
].map(name => [name.en, name] as const))

export function jobName(name: string): NoticeCopy {
  return jobs.get(name) ?? copy(name, name)
}

export function agentName(s: Session, rev = s.versions.at(-1)): NoticeCopy {
  const title = rev?.spec.title
  if (s.id === 'industry-radar' && title === 'Industry Radar') return copy('Theo dõi tin ngành', title)
  if (rev?.policy && title === policyTitle(rev.policy.lang)) return copy(policyTitle('vi'), policyTitle('en'))
  return copy(sessionTitle(s, true, rev), sessionTitle(s, false, rev))
}

const runStates = {
  COMPLETED: copy('Bạn đã có thể xem kết quả của lần chạy này.', 'Your results are ready to view.'),
  FAILED: copy('Mở lịch sử để xem vì sao agent không chạy được.', 'Check the run history to see why your agent couldn’t finish.'),
  REVIEW: copy('Kết quả đang chờ bạn kiểm tra.', 'Your results are ready for review.'),
  REJECTED: copy('Yêu cầu này đã bị từ chối.', 'This request was declined.'),
} satisfies Record<NonNullable<Receipt['status']>, NoticeCopy>

const events = new Map([
  ['RUNNING', copy('Đang xử lý', 'In progress')], ['DONE', copy('Đã hoàn tất', 'Completed')],
  ['WAITING', copy('Đang chờ xác nhận', 'Waiting for confirmation')],
  ['APPLIED', copy('Đã áp dụng thay đổi', 'Changes applied')],
  ['REJECTED', runStates.REJECTED], ['REVIEW', runStates.REVIEW], ['FAILED', runStates.FAILED],
  ['OK', runStates.COMPLETED], ['COMPLETED', runStates.COMPLETED],
  ['PARTIAL', copy('Agent mới hoàn thành một phần công việc.', 'Your agent finished part of the job.')],
  ['NO_CHANGE', copy('Không có thay đổi mới.', 'No changes found.')],
])

export function serverNotice(status: string, department = '', name = ''): NoticeCopy {
  const state = events.get(status) ?? update
  const room = department === 'product_business' ? 'product' : department === 'quality_risk' ? 'quality' : department
  const vi = teamLabel(room, 0, '', true)
  return vi && name ? copy(vi + ' · ' + state.vi, name + ' · ' + state.en) : state
}

const mailActions = new Map([
  ['Sheet reviewed', copy('Đã kiểm tra xong danh sách hợp đồng', 'The contract list has been reviewed')],
  ['Draft approved', copy('Bản nháp đã được duyệt', 'The draft was approved')],
  ['Delivery approved', copy('Thư đã được duyệt để gửi', 'The message was approved for sending')],
  ['Draft declined', copy('Bản nháp đã bị từ chối', 'The draft was declined')],
])

function outbox(sent: string, pending: string): NoticeCopy {
  if (pending === '0') {
    if (sent === '1') return copy('Đã chuyển thư nhắc vào hộp thư đi nội bộ.', 'Your reminder is in the internal outbox.')
    return copy('Đã chuyển cả ' + sent + ' thư nhắc vào hộp thư đi nội bộ.',
      'All ' + sent + ' reminders are in the internal outbox.')
  }
  return copy('Đã chuyển ' + sent + ' thư nhắc vào hộp thư đi nội bộ, còn ' + pending + ' thư chờ xử lý.',
    sent + (sent === '1' ? ' reminder is' : ' reminders are') + ' in the internal outbox and ' +
    pending + (pending === '1' ? ' is' : ' are') + ' still pending.')
}

function supplierNotice(summary: string): NoticeCopy | undefined {
  const [action, extra, days] = summary.split(' · ')
  const mail = / · (\d+) reminders open · (\d+) in local outbox$/.exec(summary)
  if (mail) {
    const [, pending, sent] = mail
    if (action === 'Sent to local outbox') return outbox(sent, pending)
    const label = mailActions.get(action)
    if (!label) return
    if (pending === '0') return copy(label.vi + '.', label.en + '.')
    return copy(label.vi + ', còn ' + pending + ' thư nhắc chờ xử lý.',
      label.en + ' and ' + pending + (pending === '1' ? ' reminder is' : ' reminders are') + ' still pending.')
  }
  const rows = / · (\d+) contracts · (\d+) ready$/.exec(summary)
  if (!rows) return
  if (action === 'Schedule enabled' && /^\d{2}:\d{2} HKT$/.test(extra)) {
    const selected = days && /^[A-Z][a-z]{2}(, [A-Z][a-z]{2})*$/.test(days)
    return copy('Lịch chạy theo giờ Hong Kong · ' + (selected ? days : 'Hằng ngày') + ' · ' + extra,
      (selected ? days : 'Daily') + ' at ' + extra + '.')
  }
  if (action === 'Schedule enabled' && /^\d{2}:\d{2} ICT$/.test(extra)) {
    return copy('Agent sẽ tự chạy lúc ' + extra.slice(0, 5) + ' hằng ngày theo giờ Việt Nam.', 'Your agent will run daily at ' + extra + '.')
  }
  if (action === 'Task approved' || action === 'Task declined') {
    const step = extra as ReviewStep
    const vi = supplierBlocks(defaults, v => v)[step]?.title
    const en = supplierBlocks(defaults, (_, e) => e)[step]?.title
    const approved = action === 'Task approved'
    if (vi && en) return copy('Bước “' + vi + (approved ? '” đã được duyệt.' : '” đã bị từ chối.'),
      'The “' + en + (approved ? '” step was approved.' : '” step was declined.'))
  }
  if (action === 'Schedule paused') return copy('Lịch chạy tự động đã tạm dừng.', 'Automatic runs are paused.')
  if (!['Run', 'Daily run', 'Scheduled run', 'Preview'].includes(action)) return
  const [, total, ready] = rows
  if (total === '0') return copy('Không tìm thấy hợp đồng nào cần kiểm tra.', 'No contracts were found for review.')
  if (ready === '0') return copy('Chưa có hợp đồng nào sẵn sàng để trình ký.', 'No contracts are ready for signature yet.')
  return copy(ready + ' trong số ' + total + ' hợp đồng đã sẵn sàng để trình ký.',
    ready + ' of ' + total + ' contracts ' + (ready === '1' ? 'is' : 'are') + ' ready for signature.')
}

export function runNotice({ summary, status }: Pick<Receipt, 'summary' | 'status'>): NoticeCopy {
  if (status === 'FAILED') return runStates.FAILED
  const [body, output] = summary.split(/ · Workflow output (\d+)$/)
  const tracker = supplierNotice(body)
  if (tracker) return tracker
  if (body === 'No entries yet. Open tool to add sample data.') {
    return copy('Bạn có thể thêm dữ liệu mẫu vào công cụ để chạy thử agent.', 'Add sample data to the tool to try out your agent.')
  }
  const approval = /^Human approval (required|recorded) · (\d+) items$/.exec(body)
  if (approval) {
    const [, decision, n] = approval
    const items = n + (n === '1' ? ' item' : ' items')
    return decision === 'required'
      ? copy('Có ' + n + ' mục đang chờ bạn duyệt.', items + (n === '1' ? ' needs' : ' need') + ' your approval.')
      : copy('Đã duyệt ' + n + ' mục.', items + (n === '1' ? ' was' : ' were') + ' approved.')
  }
  if (body === 'Human review declined') return runStates.REJECTED
  if (status === 'REVIEW' || status === 'REJECTED') return runStates[status]
  const news = /^(\d+)\/(\d+) (?:stories · 7 days to|tin · 7 ngày đến) \d{4}-\d{2}-\d{2}$/.exec(body)
  if (news) {
    const [, n, total] = news
    if (n === '0') return copy('Không tìm thấy tin nào phù hợp trong 7 ngày qua.', 'No matching stories were found for the week.')
    return copy('Tìm thấy ' + n + ' tin phù hợp trong số ' + total + ' tin đã kiểm tra.',
      n + ' of ' + total + ' stories matched your criteria.')
  }
  const review = /^(\d+\/\d+) (?:requests need attention|hồ sơ cần xử lý)$/.exec(body)
  if (review) return copy('Có ' + review[1] + ' hồ sơ cần xử lý.', review[1] + ' requests need attention.')
  const headlines = /^(\d+) new · \d+ matches · \d+ scanned$/.exec(body)
  if (headlines) return copy('Tìm thấy ' + headlines[1] + ' tin mới.',
    'Found ' + headlines[1] + ' new ' + (headlines[1] === '1' ? 'story.' : 'stories.'))
  const topics = /^(\d+) unique items · (\d+) topics$/.exec(body)
  if (topics) return copy('Đã nhóm ' + topics[1] + ' mục theo ' + topics[2] + ' chủ đề.',
    'Grouped ' + topics[1] + (topics[1] === '1' ? ' item' : ' items') + ' into ' + topics[2] + (topics[2] === '1' ? ' topic.' : ' topics.'))
  if (body === 'Daily brief') return copy('Bản tin hôm nay đã sẵn sàng.', 'Your daily brief is ready.')
  if (/^HTML built · [\d,]+ bytes$/.test(body)) return copy('Công cụ đã sẵn sàng để tải xuống.', 'Your tool is ready to download.')
  if (/^(Local|Workspace) report · v\d+$/.test(body)) return copy('Báo cáo đã sẵn sàng.', 'Your report is ready.')
  if (output === '0') return copy('Agent không tìm thấy kết quả nào.', 'Your agent found no results.')
  if (output) return copy('Agent đã tìm thấy ' + output + ' kết quả.', 'Your agent found ' + output + (output === '1' ? ' result.' : ' results.'))
  return status ? runStates[status] ?? update : update
}
