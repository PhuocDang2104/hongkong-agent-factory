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
    t(`Trong ví dụ này, thao tác chép tin nhắn từ ${path.from} sang ${path.to} lặp lại ${pattern.count} lần.`,
      `In this example, messages were copied from ${path.from} into ${path.to} ${pattern.count} times.`),
    item.offer ?? item.human,
  ] : [
    t(`Trong ví dụ này, thao tác chuyển thông tin hóa đơn từ ${path.from} sang ${path.to} lặp lại ${pattern.count} lần.`,
      `In this example, invoice details were copied from ${path.from} to ${path.to} ${pattern.count} times.`),
    item.offer ?? item.human,
  ]
}
