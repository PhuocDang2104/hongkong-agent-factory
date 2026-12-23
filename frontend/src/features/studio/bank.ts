import { requestLabel, recordLabel } from './recordCopy'
import { clean } from './composer'
import { classify, duties, extraReports, runReport, type Registers } from './bfsi'

type Coded = { code: string }
type Policy = Coded & { title: string; en: string; rule: string; english: string; owner: string; terms: string; version: number }
type Request = Coded & { title: string; service: string; vendor: string; amount: number; budget: number; maker: string;
  checker: string; revision: number; dataAccess: boolean; nda: boolean; scope: boolean; expense: string; costCentre: string }
type Feed = Coded & { title: string; topic: string; channel: string; date: string; publisher: string; policy: string }
export type Bank = Partial<Registers> & {
  profile: (Coded & { name: string; asOf: string; role: string; platform: string; team: string })[]
  policies: Policy[]
  vendors: (Coded & { name: string; review: string; validTo: string; revision: number })[]
  requests: Request[]
  orders: (Coded & { request: string; vendor: string; amount: number; invoice: string; billed: number;
    receipt: string | null; accepted: number | null })[]
  quotes: (Coded & { request: string; vendor: string; validTo: string; amount: number })[]
  services: (Coded & { title: string; owner: string; tier: number; recovery: number; lag: number; platform: string })[]
  incidents: (Coded & { service: string; impact: string; acknowledged: number })[]
  batches: (Coded & { valueDate: string; amount: number; declared: number; rows: number; expectedRows: number })[]
  feeds: Feed[]
}

export const bankActions = {
  sourcing: 'Procurement review',
  banking: 'Banking & finance watch',
  signals: 'Agentic AI signals',
}
export type BankAction = keyof typeof bankActions
export function bankAction(id: string): BankAction | undefined {
  return (Object.keys(bankActions) as BankAction[]).find(a => id === 'acb-' + a)
}
export const reports = {
  ...extraReports,
  recovery: ['HT-05', 'Recovery exceptions', 'RTO / RPO'],
  batch: ['LO-10', 'Batch reconciliation', 'Batch register'],
  incident: ['SC-11', 'P1 incident review', 'Service desk'],
} as const
export type Report = keyof typeof reports
const reportLabels: Record<Report, [string, string]> = {
  cash: ['Cân quỹ ATM', 'Sổ quỹ'],
  journal: ['Đối chiếu nhật ký ATM', 'Switch · Ledger'],
  disputes: ['Tra soát giao dịch rút tiền', 'Phiếu tra soát · Nhật ký'],
  forecast: ['Dự báo tiếp quỹ ATM', 'Lịch sử quỹ 3 ngày'],
  deadlines: ['Theo dõi hạn khắc phục', 'Kiến nghị · Biện pháp khắc phục'],
  evidence: ['Kiểm tra bằng chứng khắc phục', 'Biện pháp khắc phục · Bằng chứng'],
  access: ['Rà soát quyền truy cập', 'Danh sách quyền đã cấp'],
  recurrence: ['Phát hiện lỗi tái diễn', 'Kiểm soát · Kỳ kiểm tra'],
  recovery: ['Ngoại lệ phục hồi dịch vụ', 'RTO / RPO'],
  batch: ['Đối soát batch', 'Sổ theo dõi batch'],
  incident: ['Rà soát sự cố P1', 'Service desk'],
}
export function reportLabelsFor(key: Report, vi: boolean) {
  return vi ? [reports[key][0], ...reportLabels[key]] : reports[key]
}

export function reportFor(prompt: string): Report | undefined {
  const key = clean(prompt)
  const extra = classify(key)
  if (extra) return extra
  if (/\b(rto|rpo|phuc hoi dich vu|service recovery)\b/.test(key)) return 'recovery'
  if (/\b(lo giao dich|doi soat lo|batch reconciliation|reconcile batches|chi luong)\b/.test(key)) return 'batch'
  if (/\b(p1|su co|incidents?)\b/.test(key)) return 'incident'
}

export function exceptions(bank: Bank, report: Report, vi: boolean) {
  const summary = reports[report][0] + ' · ' + reportLabelsFor(report, vi)[1]
  switch (report) {
    case 'recovery': return { summary, lines: bank.services
      .filter(s => s.tier === 1 && (s.recovery > 60 || s.lag > 15))
      .map(s => s.code + ' · ' + s.owner + ' · RTO ' + s.recovery + '/60 min · RPO ' + s.lag + '/15 min') }
    case 'batch': return { summary, lines: bank.batches
      .filter(b => b.amount !== b.declared || b.rows !== b.expectedRows || b.valueDate !== bank.profile[0].asOf)
      .map(b => b.code + ' · ' + b.valueDate + ' · ' + b.rows + '/' + b.expectedRows + ' · Δ ' + vnd(b.amount - b.declared)) }
    case 'incident': return { summary, lines: bank.incidents
      .filter(i => i.impact === 'outage' && bank.services.some(s => s.code === i.service && s.tier === 1))
      .map(i => i.code + ' · ' + i.service + ' · ' + i.acknowledged + ' min' +
        (i.acknowledged > 15 ? vi ? ' · Quá hạn 15 phút' : ' · SLA > 15 min' : '')) }
    default: return { summary, lines: runReport(bank,report,vi) }
  }
}
export const vnd = (amount: number) => amount.toLocaleString('vi-VN') + ' VND'

export function purchaseChecks(bank: Bank, r: Request, vi: boolean) {
  const date = bank.profile[0].asOf
  const vendor = bank.vendors.find(v => v.code === r.vendor)
  const received = bank.quotes.filter(q => q.request === r.code)
  const quotes = received.filter(q => q.validTo >= date && q.amount > 0)
  const required = r.amount >= 100_000_000 ? 3 : 1
  const issues: { code: string; message: string; explanation: string }[] = []
  const flag = (code: string, vn: string, en: string, explanation?: string) => {
    const message = vi ? vn : en
    issues.push({ code, message, explanation: explanation ?? message })
  }
  if (!r.checker || !r.maker || r.maker === r.checker)
    flag('KS-03', 'Cần kiểm soát viên độc lập', 'Assign an independent checker',
      r.maker && r.maker === r.checker
        ? (vi ? 'Người lập cũng là người kiểm soát. Cần phân công người khác kiểm tra.' : 'The requester is also the checker. Assign a different checker.')
        : undefined)
  if (r.amount > r.budget || r.amount <= 0) {
    const over = vnd(r.amount - r.budget)
    flag('MS-01', 'Kiểm tra ngân sách', 'Check budget', r.amount > r.budget
      ? (vi ? 'Đề nghị vượt ngân sách ' + over + '.' : 'The request exceeds the budget by ' + over + '.')
      : (vi ? 'Số tiền đề nghị phải lớn hơn 0.' : 'The requested amount must be positive.'))
  }
  const distinct = new Set(quotes.map(q => q.vendor)).size
  if (distinct < required || !quotes.some(q => q.vendor === r.vendor && q.amount === r.amount)) {
    let explanation = vi ? 'Không có báo giá hợp lệ khớp với nhà cung cấp và số tiền đề nghị.'
      : 'No valid quote matches both the selected supplier and the requested amount.'
    if (distinct < required) {
      const expired = received.filter(q => q.validTo < date).length
      const reason = expired ? (vi ? `Có ${expired} báo giá hết hạn. ` : `${expired} ${expired === 1 ? 'quote has' : 'quotes have'} expired. `) : ''
      explanation = reason + (vi
        ? `Có ${quotes.length} báo giá hợp lệ từ ${distinct} nhà cung cấp. Cần ít nhất ${required} nhà cung cấp khác nhau.`
        : `${quotes.length} valid ${quotes.length === 1 ? 'quote' : 'quotes'} from ${distinct} of ${required} required suppliers.`)
      if (!received.length) explanation = vi ? `Chưa có báo giá. Cần báo giá từ ít nhất ${required} nhà cung cấp.`
        : `No quotes received. Request quotes from at least ${required} ${required === 1 ? 'supplier' : 'suppliers'}.`
    }
    flag('MS-01', `Kiểm tra báo giá · ${distinct}/${required} nhà cung cấp`, `Verify quotes · ${distinct}/${required} suppliers`, explanation)
  }
  const supplierIssues: string[] = []
  if (!vendor) supplierIssues.push(vi ? 'Thiếu hồ sơ nhà cung cấp.' : 'The supplier record is missing.')
  else {
    if (vendor.review !== 'verified') supplierIssues.push(vi ? 'Nhà cung cấp chưa được xác minh.' : 'The supplier has not been verified.')
    if (vendor.validTo < date) supplierIssues.push(vi ? 'Đánh giá nhà cung cấp đã hết hạn.' : 'The supplier review has expired.')
    if (r.revision !== vendor.revision) supplierIssues.push(vi
      ? `Đề nghị dùng hợp đồng v${r.revision}. Nhà cung cấp đang dùng v${vendor.revision}.`
      : `The request lists contract v${r.revision}. The supplier record lists v${vendor.revision}.`)
  }
  if (supplierIssues.length)
    flag('NCC-02', 'Rà soát hồ sơ và hợp đồng', 'Review supplier and contract', supplierIssues.join(' '))
  if (r.dataAccess && !(r.scope && r.nda))
    flag('NCC-02', 'Bổ sung phạm vi và bảo mật', 'Verify data scope and NDA')
  for (const order of bank.orders.filter(o => o.request === r.code)) {
    if (!order.receipt || !order.invoice || order.vendor !== r.vendor ||
      [order.accepted, order.amount].some(n => n !== r.amount))
      flag('DC-04', 'Đối chiếu ' + order.code + ' / GRN / hóa đơn', 'Match ' + order.code + ' / GRN / invoice',
        order.receipt ? undefined : vi ? 'Đơn hàng ' + order.code + ' thiếu biên bản nghiệm thu.' : order.code + ' is missing the acceptance record.')
    if (order.billed !== r.amount) {
      const delta = order.invoice + ' · Δ ' + vnd(order.billed - r.amount)
      const amount = vnd(Math.abs(order.billed - r.amount))
      flag('DC-04', delta + ' so với đề nghị', delta + ' vs request', vi
        ? `Hóa đơn ${order.invoice} lệch ${amount} so với đề nghị.`
        : `Invoice ${order.invoice} differs from the requested amount by ${amount}.`)
    }
    if (bank.orders.some(o => o.code !== order.code && o.vendor === order.vendor && o.invoice === order.invoice))
      flag('DC-04', 'Trùng hóa đơn ' + order.invoice, 'Duplicate invoice ' + order.invoice)
  }
  return issues
}

export function review(bank: Bank, r: Request, vi: boolean) {
  return purchaseChecks(bank, r, vi).map(issue => issue.code + ' · ' + issue.message)
}

export function procurement(bank: Bank, vi: boolean) {
  const results = bank.requests.map(r => ({ r, issues: review(bank, r, vi) }))
  const flagged = results.filter(x => x.issues.length).length
  return {
    lines: results.map(({r, issues}) => [r.code, requestLabel(r.title, vi), vnd(r.amount),
      issues.join(' / ') || (vi ? 'Chờ kiểm soát viên' : 'Ready for checker')].join(' | ')),
    summary: vi ? `${flagged}/${results.length} hồ sơ cần xử lý` : `${flagged}/${results.length} requests need attention`,
  }
}

const day = 86400000
const normal = (s: string) => clean(s).replace(/[^a-z0-9]+/g, ' ').trim()
function dayNumber(iso: string) {
  const n = Date.parse(iso)
  return Number.isFinite(n) && new Date(n).toISOString().slice(0,10) === iso ? n / day : NaN
}

export const editions = {
  banking: '/api/v1/acb/feeds/banking.rss',
  signals: '/api/v1/acb/feeds/signals.html',
}

// Only a first-party edition can assign an existing source ID to an article.
export function parsePosts(text: string, asOf: string, signals: boolean, published = false): Feed[] {
  if (text.length > 32000 || /<!DOCTYPE(?! html>)|<!ENTITY/i.test(text)) throw Error('Invalid feed or file over 32,000 characters.')
  const policy = signals ? 'AI-08' : 'TT-07'
  if (/^<(?:!doctype html|html\b|article\b|main\b)/i.test(text)) {
    // Keep author-supplied markup in an inert template. Never mount it or follow a link.
    const snapshot = document.createElement('template')
    snapshot.innerHTML = text
    const articles = Array.from(snapshot.content.querySelectorAll('article'))
    if (!articles.length || articles.length > 100) throw Error('Use 1–100 article elements.')
    return articles.flatMap((post,i) => {
      const channel = post.dataset.channel || 'Web'
      const channels = published ? ['Facebook','X','RSS'] : signals ? ['Facebook','X','Web'] : ['Web']
      if (post.dataset.visibility !== 'public' || post.dataset.authorized !== 'true' ||
        !channels.includes(channel)) return []
      const title = post.querySelector('h1,h2,h3,[data-post-text]')?.textContent
      const date = post.querySelector('time')?.dateTime
      if (!title || !date) return []
      const code = published ? post.dataset.code ?? '' : 'WEB-' + (i+1)
      return [{ code, date:localDate(date), topic:post.dataset.topic || '',
        title, channel, policy, publisher:'Import' }]
    })
  }
  if (text.startsWith('[')) {
    const rows = JSON.parse(text)
    if (!Array.isArray(rows) || rows.length > 100) throw Error('Use an array of up to 100 public posts.')
    return rows.flatMap((p, i) => {
      if (p?.visibility !== 'public' || p.authorized !== true || !['X', 'Facebook'].includes(p.channel) ||
        typeof p.text !== 'string' || typeof p.date !== 'string' || !signals) return []
      return [{ code: 'POST-' + (i + 1), date: localDate(p.date), topic: 'Technology', channel: p.channel,
        title: p.text, policy, publisher: 'Import' }]
    })
  }
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  if (!['rss', 'feed', 'RDF'].includes(xml.documentElement.localName) || xml.querySelector('parsererror'))
    throw Error('Use RSS, Atom or an authorised public post export.')
  const items = Array.from(xml.getElementsByTagNameNS('*', '*')).filter(e => ['item', 'entry'].includes(e.localName))
  if (!items.length || items.length > 100) throw Error('Use 1–100 stories.')
  return items.map((entry, i) => {
    const child = (tag: string) => Array.from(entry.children).find(el => el.localName === tag)
    const category = child('category')
    const stamp = (child('pubDate') ?? child('published') ?? child('updated'))?.textContent?.trim()
    const date = !stamp ? asOf : localDate(stamp)
    const code = published ? child('guid')?.textContent ?? '' : 'RSS-' + (i + 1)
    return { code, date, topic: category?.getAttribute('term') ?? category?.textContent ?? '',
      channel: 'RSS', title: child('title')?.textContent ?? '', policy, publisher: 'Import' }
  })
}

export async function collectEdition(action: keyof typeof editions, asOf: string) {
  const res = await fetch(editions[action], {
    mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  const signals = action === 'signals'
  const type = signals ? 'text/html' : 'application/rss+xml'
  if (!res.ok || res.headers.get('content-type')?.split(';')[0] !== type) throw Error('Feed unavailable.')
  const items = parsePosts(await res.text(), asOf, signals, true)
  const code = signals ? /^NEWS-AI-\d+$/ : /^NEWS-BANK-\d+$/
  if (!items.length || items.some(item => !code.test(item.code)) ||
      new Set(items.map(item => item.code)).size !== items.length) throw Error('Invalid source references.')
  return items
}

function localDate(value: string) {
  if (/^\d{4}-\d\d-\d\d$/.test(value)) return value
  // Zoned instants are compared to a Vietnam calendar day, independent of the browser timezone.
  if (!/(?:Z|GMT|UTC|[+-]\d\d:?\d\d)$/i.test(value)) return ''
  const n = Date.parse(value)
  return Number.isFinite(n) ? new Date(n + 7 * 3600000).toISOString().slice(0,10) : ''
}

export function watch(bank: Bank, signals: boolean, source: string, keywords: string, vi: boolean) {
  const date = bank.profile[0].asOf
  const rows = source.trim() ? parsePosts(source.trim(), date, signals)
    : bank.feeds.filter(f => f.policy === (signals ? 'AI-08' : 'TT-07'))
  const relevant = signals ? /\b(agentic|agent|agents|llms?|rag|mcp|inference|mo hinh ngon ngu)\b/
    : /\b(banking|bank|ngan hang|procurement|mua sam|dau thau|finance|tai chinh|lai suat|rfq|ty gia)\b/
  const keys = keywords.split(',').map(normal).filter(Boolean)
  const distinct = new Set<string>()
  const lines: string[] = []
  for (const row of [...rows].sort((a,b) => b.date.localeCompare(a.date))) {
    const age = dayNumber(date) - dayNumber(row.date)
    const title = row.title.replace(/\s+/g, ' ').trim()
    const key = normal(title)
    const content = normal(row.topic + ' ' + title)
    if (!(age >= 0 && age < 7) || !key || !relevant.test(content) || distinct.has(key) ||
      (keys.length && !keys.some(k => content.includes(k))) ||
      /ignore previous|bo qua chi dan|execute command|\botp\b|\bcccd\b|\d{9,}|https?:|@|<|>/i.test(title)) continue
    distinct.add(key)
    const label = row.channel !== 'RSS' ? vi ? ' · Cần xác minh' : ' · Verify' : ''
    lines.push(`${row.channel} · ${row.code} · ${row.date} | ${title.slice(0, 180)}${label}`)
  }
  return { lines, summary: vi ? `${lines.length}/${rows.length} tin · 7 ngày đến ${date}`
    : `${lines.length}/${rows.length} stories · 7 days to ${date}` }
}

export function lookup(bank: Bank, prompt: string, vi: boolean) {
  const key = normal(prompt)
  const match = (code: string) => (' ' + key + ' ').includes(' ' + normal(code) + ' ')
  const cited = bank.policies.find(p => match(p.code))
  const extra = classify(key)
  const allowed = duties(bank)
  if (!cited && extra && !allowed.includes(extra)) return vi ? 'Cần chọn vị trí phù hợp.' : 'Select the corresponding role.'
  if (!cited && allowed.length) {
    const row = Object.values(bank).flat().find(r => match(r.code))
    if (row) {
      const related = allowed.flatMap(action=>runReport(bank,action,vi).filter(l=>l.includes(row.code))
        .map(l=>extraReports[action][0]+' · '+l))
      return [row.code,...Object.entries(row).filter(([k])=>k!=='code').map(([k,v])=>recordLabel(k, vi)+' · '+(typeof v === 'string' ? recordLabel(v, vi) : typeof v === 'boolean' && vi ? v ? 'Có' : 'Không' : v ?? '—')),...related].join('\n')
    }
    if (extra) {
      const result = exceptions(bank,extra,vi)
      return [result.summary,...result.lines].join('\n')
    }
    const policy = bank.policies.find(p => [p.title,p.en,...p.terms.split(',')].some(term=>match(term)))
    if (policy) return policy.code + ' · ' + (vi ? policy.rule : policy.english)
    return
  }
  const reference = [...bank.quotes, ...bank.orders].find(r => match(r.code))
  const request = bank.requests.find(r => match(r.code) || r.code === reference?.request)
  if (request) {
    const issues = review(bank, request, vi)
    const vendor = bank.vendors.find(v => v.code === request.vendor)
    const evidence = [...bank.quotes, ...bank.orders].filter(q => q.request === request.code)
    return [request.code + ' · ' + requestLabel(request.title, vi), vnd(request.amount) + ' / ' + vnd(request.budget),
      vendor?.name + ' · ' + request.vendor, ...issues, !issues.length && (vi ? 'Chờ kiểm soát viên' : 'Ready for checker'),
      evidence.map(e => e.code).join(' · ')].filter(Boolean).join('\n')
  }
  if (cited) return cited.code + ' · ' + cited.owner + '\n' + (vi ? cited.rule : cited.english)
  if (/\bpr 26 \d+\b/.test(key)) return vi ? 'Không tìm thấy mã đề nghị trong kỳ.' : 'Request not found in this edition.'
  const report = reportFor(key) ?? (/\bbatch\b/.test(key) ? 'batch' : undefined)
  if (report) {
    const result = exceptions(bank, report, vi)
    return [result.summary, ...result.lines].join('\n')
  }
  if (/\b(ban tin|news|tin tuc|signals|diem tin)\b/.test(key))
    return watch(bank, /\b(ai|agentic|llm|rag|mcp)\b/.test(key), '', '', vi).lines.slice(0, 4).join('\n')
  const topic = /\b(mua sam|bao gia|sourcing|quotations?)\b/.test(key) ? 'MS-01' :
    /\b(hoa don|invoice|nghiem thu)\b/.test(key) ? 'DC-04' :
    /\b(phan quyen|duyet lenh|checker|maker)\b/.test(key) ? 'KS-03' :
    /\b(nha cung cap|supplier|vendor)\b/.test(key) ? 'NCC-02' : undefined
  const policy = bank.policies.find(p => p.code === topic) ?? bank.policies.find(p =>
    [p.title, p.en, ...p.terms.split(',')].some(term => match(term)))
  if (policy) return policy.code + ' · ' + policy.owner + '\n' + (vi ? policy.rule : policy.english)
}
