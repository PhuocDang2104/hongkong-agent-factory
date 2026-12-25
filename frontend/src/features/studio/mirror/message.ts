import type { Suggestion } from './analysis'
import type { Report } from './bridge'
import { field, place, step } from './labels'
import { sampleActivity } from './sampleActivity'

// Use the exact signal selected by Mirror. Never infer a copy from an app switch.
export function suggestionMessage(item: Suggestion, report: Report, vi: boolean, sample = false) {
  const t = (vn: string, en: string) => vi ? vn : en
  const ref = item.evidence[0] ?? ''
  const index = Number(ref.slice(1)) - 1
  const pattern = ref.startsWith('P') ? report.patterns[index] : undefined
  const swap = ref.startsWith('S') ? report.switches[index] : undefined
  const path = sample ? sampleActivity(ref, vi) : undefined
  let noticed = ''
  if (swap) {
    const { count, between } = swap
    const pair = path ? [path.from, path.to].join(t(' và ', ' and ')) : between.map(key => key === 'pdf' ? t('trình đọc PDF', 'a PDF reader')
      : key === 'invoice' ? t('trang hóa đơn', 'the invoices page') : place(key, vi)).join(t(' và ', ' and '))
    noticed = t(`Bạn vừa chuyển qua lại giữa ${pair} ${count} lần.`,
      `I noticed you switched between ${pair} ${count} times.`)
  } else if (pattern && path?.mapping) {
    noticed = ref === 'P1'
      ? t(`Mình thấy bạn đã chép tin nhắn từ ${path.from} sang ${path.to} ${pattern.count} lần rồi.`,
          `I noticed you’ve copied messages from ${path.from} into ${path.to} ${pattern.count} times.`)
      : t(`Nãy giờ bạn đã chép thông tin hóa đơn ${pattern.count} lần từ ${path.from} sang ${path.to}.`,
          `You’ve moved invoice details ${pattern.count} times from ${path.from} to ${path.to}.`)
  } else if (pattern) {
    const { count } = pattern
    const copy = pattern.steps.findIndex(code => code.endsWith('.copy'))
    const paste = pattern.steps.findIndex((code, i) => i > copy && code.endsWith('.paste'))
    if (copy >= 0 && paste > copy) {
      const origin = pattern.steps[copy].split('.')[0]
      const source = place(origin, vi)
      const target = place(pattern.steps[paste].split('.')[0], vi)
      if (origin === 'chat') {
        const saved = pattern.steps[paste + 1] === pattern.steps[paste].replace('.paste', '.save')
        noticed = t(`Trong ca này, mình thấy bạn chép tin nhắn sang ${target}${saved ? ' rồi lưu lại' : ''} ${count} lần.`,
          `I noticed you copied messages from chat into ${target}${saved ? ' and saved it' : ''} ${count} times this session.`)
      } else if (origin === 'invoice') {
        noticed = t(`Bạn đã chép thông tin từ hóa đơn sang ${target} ${count} lần`,
          `You copied invoice details into ${target} ${count} times`) + (pattern.cases
          ? t(`, liên quan đến ${pattern.cases} mã hồ sơ.`, ` across ${pattern.cases} identified ${pattern.cases === 1 ? 'case' : 'cases'}.`) : '.')
      } else {
        noticed = t(`Bạn đã chép dữ liệu từ ${source} sang ${target} ${count} lần.`,
          `You copied data from ${source} into ${target} ${count} times.`)
      }
    } else {
      const sequence = pattern.steps.map(code => step(code, vi)).join(t(', rồi ', ', then '))
      noticed = t(`Mình thấy bạn lặp lại các bước “${sequence}” ${count} lần.`,
        `I noticed you repeated these steps ${count} times — ${sequence}.`)
    }
  }
  if (item.decision !== 'create' || !item.prompt.trim()) {
    return [noticed, swap
      ? t('Có thể bạn chỉ đang so hai bên với nhau. Mình sẽ để nguyên mọi thứ nhé.',
          'You might just be checking something. I can’t tell from those switches alone what you’d like me to copy, so I’ll leave things as they are.')
      : item.reason + ' ' + item.human]
  }
  if (!noticed || !item.action) {
    return [noticed || item.reason, t(`Mình có thể giúp bạn với việc “${item.title}”. ${item.human}`,
      `I can help with “${item.title}”. ${item.human}`)]
  }
  if (item.action === 'tracker') {
    return [noticed, t('Hay mình lập cho bạn một sổ theo dõi nhé? Bạn nhập từng dòng, cần tìm hồ sơ nào thì tra ngay trong sổ. Kiểm tra xong là có thể xuất CSV.',
      'How about a searchable register? You can add entries as you go, look them up later and export a CSV once you’ve checked them.')]
  }
  if (path?.mapping && ref === 'P1') {
    return [noticed, t('Để mình theo dõi nhóm giúp bạn nhé? Mỗi khi có tin mới về một yêu cầu, mình sẽ tìm đúng dòng trong Excel rồi cập nhật tiến độ và người phụ trách.',
      'Want me to take it from here? Whenever someone posts an update in the group, I’ll find the matching request in Excel and fill in the status and the name of the person handling it.')]
  }
  if (path?.mapping && ref === 'P2') {
    return [noticed, t('Phần này mình làm thay bạn được đấy. Hễ có hóa đơn mới, mình sẽ tự điền tên nhà cung cấp, số tiền và hạn trả vào bảng thanh toán. Hóa đơn nào đã có rồi thì mình bỏ qua nhé.',
      'I can keep the payment sheet up to date for you. As soon as a new invoice appears, I’ll add the supplier, amount and due date. I’ll skip any invoices already on the sheet.')]
  }
  if (swap) {
    return [noticed, t('Nếu bạn thường đưa nội dung vào bảng tính, mình có thể xếp phần bạn chọn thành từng dòng để bạn kiểm tra. Thử nhé?',
      'If you’re moving information into a spreadsheet, I can turn content you choose into rows for you to review. Want to try it?')]
  }
  const sites = pattern?.steps.map(code => code.split('.')[0]) ?? []
  const fields = pattern?.fields?.filter(key => ['subject','code','vendor','amount','date','owner','due','status','note'].includes(key))
  const columns = new Intl.ListFormat(vi ? 'vi' : 'en').format((fields ?? []).map(key => field(key, vi)))
  if (sites.includes('mail')) {
    return [noticed, t(`Để mình xử lý phần nhập liệu nhé? Mình có thể lấy ${columns || 'thông tin cần thiết'} từ email và điền vào bảng cho bạn.`,
      `Want me to handle the data entry? I can pull the ${columns || 'details'} from the emails and fill in the table for you.`)]
  }
  if (sites.includes('chat')) {
    return [noticed, t(`Mình có thể đọc từng tin nhắn rồi điền ${columns || 'thông tin cần thiết'} vào đúng dòng trong bảng. Để mình làm giúp nhé?`,
      `Want me to handle that? I can read each message and fill in the ${columns || 'details'} on the right row.`)]
  }
  if (sites.includes('invoice')) {
    return [noticed, t(`Phần nhập bảng cứ để mình lo nhé. Mình có thể lấy ${columns || 'thông tin trên hóa đơn'} và ghi rõ nguồn từng dòng để bạn dễ đối chiếu.`,
      `I can handle the data entry for you. I’ll pull out the ${columns || 'details'} and link each row to the original invoice.`)]
  }
  return [noticed, columns
    ? t(`Mình có thể gom nội dung bạn chọn thành bảng, điền ${columns} rồi chờ bạn duyệt. Thử nhé?`,
        `I can put the content you choose into a table and fill in the ${columns} for you to review. Want me to set that up?`)
    : t('Bạn muốn mình gom nội dung bạn chọn thành bảng để bạn kiểm tra từng dòng không?',
        'Want me to turn the content you choose into a table so you can check each row?')]
}
