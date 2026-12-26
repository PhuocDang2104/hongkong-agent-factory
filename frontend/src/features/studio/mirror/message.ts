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
    item.offer ?? item.human,
  ] : [
    t(`Nãy giờ bạn đã chép thông tin hóa đơn ${pattern.count} lần từ ${path.from} sang ${path.to}.`,
      `You’ve moved invoice details ${pattern.count} times from ${path.from} to ${path.to}.`),
    item.offer ?? item.human,
  ]
}
