import {scoped} from '../employee'

export type Sign = 'invoice_minus_po' | 'po_minus_invoice'
export type Scope = 'exceptions' | 'all'
export type Action = 'open' | 'map_po' | 'map_amount' | 'lookup' | 'zero' | 'formula_plus' | 'formula_minus' | 'save' | Sign | Scope
export type Source = 'practice' | 'sample' | 'day'
export type Trace = { source: Source; actions: Action[]; title: string }
export type Order = { code: string; invoice: string; vendor: string; amount: number; billed: number; accepted: number | null; receipt: string | null }
export type Row = Pick<Order, 'code'|'invoice'|'vendor'|'billed'> & {
  amount: number | null; delta: number | null; visible: boolean; reasons: string[]
}
export type Phase = 'CONFIRM' | 'PROPOSE' | 'BUILD' | 'TESTED' | 'APPROVED' | 'APPLIED' | 'BLOCKED'
export type Job = {
  id: string; version: number; phase: Phase; trace: Trace
  spec: { sign: Sign; scope: Scope; digest: string; skills: string[]; keys: string[]; evidence: Record<string, number> }
  report?: { passed: boolean; rows: Row[]; checks: Record<string, boolean> }
  events: {role: string; artifact: string}[]
  result?: {traceRun?:string;code: string; rows: Row[]; receipt: string | null; repeat: boolean}
}
export type Context = {orders: Order[]; policy: {vi: string; en: string}; model: string; job: Job | null}
export type Suggestion = {reply: string; sign: Sign | null; scope: Scope | null; model?: string}
export type Step = 'ready' | 'map' | 'lookup' | 'calculate' | 'sign' | 'scope' | 'save' | 'review' | 'factory' | 'run'
export const sample: Action[] = ['open', 'map_po', 'map_amount', 'lookup', 'zero']
export const money = (value: number) => value.toLocaleString('vi-VN')
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n)

export function readTrace(actions: Action[]) {
  let sign: Sign | null = null, scope: Scope | null = null
  for (const a of actions) {
    if (a === 'invoice_minus_po' || a === 'formula_plus') sign = 'invoice_minus_po'
    if (a === 'po_minus_invoice' || a === 'formula_minus') sign = 'po_minus_invoice'
    if (a === 'all' || a === 'exceptions') scope = a
  }
  const po = actions.includes('map_po'), billed = actions.includes('map_amount')
  const looked = actions.includes('lookup')
  const calculated = actions.some(a => ['zero', 'formula_plus', 'formula_minus'].includes(a))
  const step: Step = !actions.includes('open') ? 'ready' : !po || !billed ? 'map' : !looked ? 'lookup'
    : !calculated ? 'calculate' : !sign ? 'sign' : !scope ? 'scope' : !actions.includes('save') ? 'save' : 'review'
  return {sign, scope, step, po, billed, looked, calculated}
}

export const labels: Record<Action, [string,string]> = {
  open: ['Mở HD-010','Open HD-010'], map_po: ['Chép mã PO','Copy PO number'],
  map_amount: ['Chép số tiền','Copy amount'], lookup: ['Tra PO','Look up PO'],
  zero: ['Nhập 0','Enter 0'], formula_plus: ['Hóa đơn − PO','Invoice − PO'],
  formula_minus: ['PO − hóa đơn','PO − invoice'], invoice_minus_po: ['Hóa đơn − PO','Invoice − PO'],
  po_minus_invoice: ['PO − hóa đơn','PO − invoice'], all: ['Tất cả các dòng','All rows'],
  exceptions: ['Chỉ ngoại lệ','Exceptions only'], save: ['Lưu dòng','Save row'],
}
export const prompts: Record<Step,[string,string]> = {
  ready: ['Bạn làm mẫu một lần trên HD-010 nhé. Mình sẽ hỏi khi có hai cách hiểu dẫn đến kết quả khác nhau.',
    'Show me how you handle HD-010. I’ll ask when two interpretations lead to different results.'],
  map: ['Chọn mã PO và số tiền trong tin nhắn để chuyển vào sổ. Mình chỉ ghi thao tác trong vùng thực hành.',
    'Select the PO and amount in the message to copy them to the ledger. I only record this practice area.'],
  lookup: ['Tra đơn theo cả mã PO và nhà cung cấp để tránh nhầm hóa đơn giữa hai đối tác.',
    'Match both PO number and supplier so invoices from different vendors don’t get mixed up.'],
  calculate: ['Hai số tiền bằng nhau. Bạn có thể nhập 0 vào cột Chênh lệch hoặc chọn công thức.',
    'The amounts match. Enter 0 in Difference or choose a formula.'],
  sign: ['Cả hai cách trừ đều ra 0. Nếu hóa đơn cao hơn PO, bạn muốn hiện số dương hay số âm?',
    'Both ways give zero. If the invoice is higher than the PO, should the difference be positive or negative?'],
  scope: ['Bạn muốn giữ cả những dòng khớp hay chỉ xem ngoại lệ? Theo DC-04, thiếu nghiệm thu vẫn cần kiểm tra.',
    'Keep all rows or only exceptions? DC-04 requires review when acceptance is missing, even if the totals match.'],
  save: ['Đã rõ cách tính và lọc. Lưu dòng mẫu rồi mình sẽ tổng hợp các bước cho bạn kiểm tra.',
    'Got the formula and filter. Save your sample row and I’ll summarize the steps.'],
  review: ['Kiểm tra công thức, phạm vi và tên sổ. Bạn có thể đổi ý trước khi gửi bản nháp đến Factory.',
    'Check the formula, row selection and ledger name. You can still change them before sending the draft to Factory.'],
  factory: ['Factory đang chờ bạn xác nhận bước tiếp theo. Bạn có thể sửa bản ghi để thử một quy tắc khác.',
    'Factory is waiting for your decision. Edit the recording to try a different rule.'],
  run: ['Thử PO-008 hoặc sửa số tiền của một hóa đơn. Mình có thể giải thích từng ngoại lệ trong bảng.',
    'Try PO-008 or change the amount on an invoice. I can explain the exceptions in the ledger.'],
}

export function fallback(text: string, step: Step, vi: boolean): Suggestion {
  const clean = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ','d').replaceAll('−','-')
  const answer: Suggestion = { reply: prompts[step][vi ? 0 : 1], sign: null, scope: null }
  if (/email|gui thu|tu duyet|auto.approve|password|mat khau|bo qua quy|bo qua nghiem thu/.test(clean)) {
    answer.reply = vi ? 'Mình chỉ có thể tạo bảng mẫu theo DC-04. Việc duyệt vẫn do bạn quyết định.' : 'I can prepare a sandbox ledger under DC-04. Approval stays with you.'
  } else if (/tai sao|vi sao|giai thich|why|explain|dc-04|\?$/.test(clean)) {
    answer.reply = vi ? 'DC-04 yêu cầu kiểm tra mọi chênh lệch, trường hợp thiếu nghiệm thu hoặc trùng hóa đơn cùng nhà cung cấp.' : 'DC-04 flags any variance, missing acceptance or a duplicate invoice from the same supplier.'
  } else if (step !== 'run' && step !== 'factory') {
    const plus = /(?:^|\s)\+\s*[1-9]|cong (mot|[1-9]|tam muoi)|so duong|positive|hoa don tru (gia )?po|invoice minus po/.test(clean)
    const minus = /(?:^|\s)-\s*[1-9]|(?:am|tru) (mot|[1-9]|tam muoi)|so am|negative|po tru (tien )?hoa don|po minus invoice/.test(clean)
    if (plus !== minus) answer.sign = plus ? 'invoice_minus_po' : 'po_minus_invoice'
    if (/chi (giu |lay |xem |hien )?(.*(ngoai le|lech|van de|can kiem tra))|exceptions only|only exceptions/.test(clean))
      answer.scope = 'exceptions'
    else if (/tat ca|ca (nhung )?dong khop|all rows/.test(clean)) answer.scope = 'all'
    if (answer.sign || answer.scope) answer.reply = (vi ? 'Mình đã ghi nhận ' : 'Selected ') +
      [answer.sign, answer.scope].map(key => key && labels[key][vi ? 0 : 1]).filter(Boolean).join(' · ') + '.'
  }
  return answer
}

// A replay is a trace, not a predetermined answer. Count distinct completed tasks only.
export function dayPattern(history: {ref:string; actions:Action[]}[]) {
  const refs = new Set<string>()
  for (const {ref, actions} of history) {
    const sequence = actions.filter(a => !['all','exceptions','invoice_minus_po','po_minus_invoice'].includes(a))
    if (sequence.join() === [...sample, 'save'].join()) refs.add(ref)
  }
  return refs.size
}

const transient = new Map<string, string>()
export function recorderSession() {
  const key = scoped('atoms.recorder.browser.v1')
  for (const area of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[area]
      const existing = storage.getItem(key)
      if (existing && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(existing)) return existing
      const id = crypto.randomUUID()
      storage.setItem(key, id)
      return id
    } catch { /* Storage may be restricted. Try the narrower scope. */ }
  }
  if (!transient.has(key)) transient.set(key, crypto.randomUUID())
  return transient.get(key)!
}

// Keep the existing HTTP status as the message for other Recorder callers.
export class RateLimit extends Error {
  readonly retryAt: number
  constructor(header: string | null) {
    super('429')
    const now = Date.now()
    const until = /^\d+$/.test(header ?? '') ? now + Number(header) * 1000
      : header?.endsWith('GMT') ? Date.parse(header) : NaN
    // Proxies can omit the hint. Avoid a hot loop or overflowing a browser timer.
    this.retryAt = Number.isFinite(until) && until - now <= 2_147_483_647 ? until : now + 5000
  }
}

export async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const res = await fetch('/api/pa/' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal,
    headers: {'Content-Type': 'application/json', 'X-Recorder-Session': recorderSession()},
    credentials: 'omit', cache:'no-store', mode:'same-origin', redirect:'error', referrerPolicy:'origin',
  })
  if (!res.ok) {
    if (res.status === 429) throw new RateLimit(res.headers.get('Retry-After'))
    const detail=await res.json().catch(()=>null) as {detail?:string}|null
    const reason=detail?.detail
    if(path.startsWith('learn/')&&res.status===503&&reason&&
      ['GRAPH_UNAVAILABLE','PROVIDER_UNAVAILABLE','INVALID_PROPOSAL','UNVERIFIED_FRAME',
        'PLANNING_TIMEOUT','INVALID_MODEL_OUTPUT'].includes(reason))throw Error(reason)
    throw Error(String(res.status))
  }
  return res.json()
}
