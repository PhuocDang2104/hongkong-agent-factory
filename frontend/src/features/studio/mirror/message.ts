import type { Suggestion } from './analysis'
import type { Report } from './bridge'
import { sampleActivity } from './sampleActivity'

// The built-in sample knows its fictional files, so Pip can name them.
// Messages about a real session arrive ready to read from the analysis API.
export function sampleMessage(item: Suggestion, report: Report, vi: boolean): [string, string] | undefined {
  const t = (vn: string, en: string) => vi ? vn : en
  const ref = item.evidence[0] ?? ''
  const pattern = ref.startsWith('P') ? report.patterns[Number(ref.slice(1)) - 1] : undefined
  const path = sampleActivity(ref, vi)
  if (!pattern || !path?.mapping || item.action !== 'extract') return
  return ref === 'P1' ? [
    t(`Mình thấy bạn đã chép tin nhắn từ ${path.from} sang ${path.to} ${pattern.count} lần rồi.`,
      `I noticed you’ve copied messages from ${path.from} into ${path.to} ${pattern.count} times.`),
    t('Để mình theo dõi nhóm giúp bạn nhé? Mỗi khi có tin mới về một yêu cầu, mình sẽ tìm đúng dòng trong Excel rồi cập nhật tiến độ và người phụ trách.',
      'Want me to take it from here? Whenever someone posts an update in the group, I’ll find the matching request in Excel and fill in the status and the name of the person handling it.'),
  ] : [
    t(`Nãy giờ bạn đã chép thông tin hóa đơn ${pattern.count} lần từ ${path.from} sang ${path.to}.`,
      `You’ve moved invoice details ${pattern.count} times from ${path.from} to ${path.to}.`),
    t('Phần này mình làm thay bạn được đấy. Hễ có hóa đơn mới, mình sẽ tự điền tên nhà cung cấp, số tiền và hạn trả vào bảng thanh toán. Hóa đơn nào đã có rồi thì mình bỏ qua nhé.',
      'I can keep the payment sheet up to date for you. As soon as a new invoice appears, I’ll add the supplier, amount and due date. I’ll skip any invoices already on the sheet.'),
  ]
}
