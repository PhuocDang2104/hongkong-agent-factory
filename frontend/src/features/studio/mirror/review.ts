// Only these fixed templates can leave Mirror. The report itself stays in memory.
export const cases = {
  zalo: [
    'Zalo to Excel intake',
    'Nhập yêu cầu từ Zalo vào Excel',
    'Turn sample messages into a table. Check IDs, amounts and duplicates before exporting CSV for Excel.',
    'Tạo bảng nháp từ tin mẫu. Kiểm tra mã, số tiền và dòng trùng trước khi xuất CSV cho Excel.',
    'Request ID,Sender,Amount:number,Review status:status,Notes:note',
  ],
  invoices: [
    'Invoice reconciliation',
    'Đối chiếu hóa đơn',
    'Calculate the difference between two amounts for a matching ID. Review every discrepancy.',
    'Tính chênh lệch hai số tiền cùng mã. Người dùng kiểm tra từng dòng lệch.',
    'Invoice ID,Invoice amount:number,Ledger amount:number,Review notes',
  ],
  transfer: [
    'Cross-app review',
    'Đối chiếu giữa ứng dụng',
    'Compare source and destination values before accepting a draft.',
    'Kiểm tra hai giá trị ở nguồn và đích trước khi nhận bản nháp.',
    'Case ID,Source value,Target value,Status,Notes',
  ],
  search: [
    'Lookup shortlist',
    'Tra cứu và lập danh sách',
    'Review sources and shortlist relevant records.',
    'Duyệt nguồn và chọn các hồ sơ phù hợp.',
    'Reference,Source,Reason,Status',
  ],
  validate: [
    'Pre-save check',
    'Kiểm tra trước khi lưu',
    'List missing fields for review before saving.',
    'Liệt kê trường còn thiếu để kiểm tra trước khi lưu.',
    'Reference,Missing field,Status,Notes',
  ],
  files: [
    'File manifest',
    'Chuẩn bị bộ tệp',
    'Review file names and duplicates before downloading.',
    'Kiểm tên tệp và các bản trùng trước khi tải.',
    'File,Source,Duplicate,Status',
  ],
  compare: [
    'Transfer check',
    'Điền dữ liệu có đối chiếu',
    'Verify the source and destination before copying.',
    'Xác minh nguồn và đích trước khi sao chép.',
    'Reference,Source field,Destination field,Notes',
  ],
  fields: [
    'Entry checklist',
    'Hỗ trợ nhập liệu',
    'Check repeated fields against a draft.',
    'Đối chiếu các trường lặp với bản nháp.',
    'Reference,Field,Expected value,Status',
  ],
  compose: [
    'Message drafts',
    'Soạn nháp để duyệt',
    'Review recipient and wording. Sending is disabled.',
    'Kiểm tra người nhận và nội dung. Đã tắt gửi tự động.',
    'Reference,Recipient,Message:note,Status',
  ],
} as const
export type Kind = keyof typeof cases
export type Idea = { kind: Kind; repeats: number }
export type Day = {
  sample: boolean
  zalo?: { copies: number; rows: number; matches: number }
  from: string
  to: string
  web: number
  mac: number
  errors: number
  gaps: number
  ideas: Idea[]
}
const steps =
  'Chrome · Hóa đơn · Mở chi tiết → Chrome · Hóa đơn · Sao chép → Excel · Ô thay đổi → Chrome · Hóa đơn · Bấm lưu → Chrome · Hóa đơn · Trang báo đã lưu'
const amountSteps = steps
  .replace('Sao chép', 'Sao chép · Số tiền')
  .replace('Ô thay đổi', 'Ô thay đổi · Số tiền')
export const maxSize = 128 * 1024
function record(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('shape')
  return v as Record<string, unknown>
}
function count(n: unknown) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || n > 1000000) throw Error('count')
  return n
}
function time(h: unknown) {
  if (typeof h !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h)) throw Error('time')
  return h
}
export function readDay(input: unknown): Day {
  const r = record(input)
  if (r.schema === 'mirror.zalo-excel/1') {
    const copies = count(r.copies), rows = count(r.rows), matches = count(r.matches)
    if (r.state !== 'stopped' || rows > 12 || matches > Math.min(copies, rows)) throw Error('session')
    return {
      sample: false, from: time(r.from), to: time(r.to), web: 0, mac: rows,
      zalo: { copies, rows, matches }, gaps: 0, errors: copies + rows - 2 * matches,
      ideas: matches >= 2 ? [{ kind: 'zalo', repeats: matches }] : [],
    }
  }
  if (
    r.state !== 'stopped' ||
    !Array.isArray(r.proposals) ||
    r.proposals.length > 3 ||
    !Array.isArray(r.linked) ||
    !Array.isArray(r.quiet)
  )
    throw Error('report')
  const web = count(r.webMarks),
    mac = count(r.macChanges),
    errors = count(r.errors)
  const linked = r.linked.map(record)
  const ideas: Idea[] = []
  for (const p of r.proposals) {
    const row = record(p),
      n = count(row.n)
    if (n < 2 || n * 2 > web + mac) continue
    let kind: Kind | undefined
    if (row.agent === 'Đối chiếu hồ sơ giữa các ứng dụng') {
      if (row.source !== 'Theo mã hồ sơ trong ca' || typeof row.steps !== 'string' || n > mac) continue
      const path = row.steps.split(' → ')
      if (path.length < 2 || path.length > 64) continue
      const link = linked.find((x) => {
        if (x.n !== n || typeof x.steps !== 'string') return false
        const expected = x.steps.split(' → ')
        return (
          expected.length === path.length &&
          expected.every(
            (step, i) => step.length > 0 && (path[i] === step || path[i].startsWith(step + ' · ')),
          )
        )
      })
      if (!link) continue
      if (row.steps === amountSteps) {
        if (!linked.some((x) => x.steps === steps && x.n === n) || web < 4 * n) continue
        kind = 'invoices'
      } else kind = 'transfer'
    } else {
      kind = (Object.keys(cases) as Kind[]).find(
        (k) => k !== 'zalo' && k !== 'invoices' && k !== 'transfer' && cases[k][1] === row.agent,
      )
    }
    if (kind && !ideas.some((i) => i.kind === kind)) ideas.push({ kind, repeats: n })
  }
  return { sample: false, from: time(r.from), to: time(r.to), web, mac, errors, gaps: r.quiet.length, ideas }
}
// The four outcomes are from an isolated replay of the Chrome and NOCA collectors.
export const rows = [
  ['08:42', 'INV-3141', 12480000],
  ['10:15', 'INV-3142', 8650000],
  ['13:20', 'INV-3143', 15600000],
  ['15:36', 'INV-3144', 7290000],
] as const
export function sampleDay(selected: boolean[]): Day {
  const n = rows.slice(0, 3).filter((_, j) => selected[j]).length
  return {
    sample: true,
    from: '08:00',
    to: '17:00',
    web: 16,
    mac: 4,
    errors: 1,
    gaps: 5,
    ideas: n >= 2 ? [{ kind: 'invoices', repeats: n }] : [],
  }
}
export function requestFor(kind: Kind) {
  const [name, , purpose, , fields] = cases[kind]
  return (
    'Build a draft ' +
    name +
    ' tool. ' +
    purpose +
    ' Use sample records only. No payments or ledger writes. Fields: ' +
    fields
  )
}
export function brief(day: Day, idea: Idea, confirmed: boolean) {
  if (
    !confirmed ||
    !day.ideas.some((i) => i.kind === idea.kind && i.repeats === idea.repeats) ||
    idea.repeats < 2 ||
    !Object.hasOwn(cases, idea.kind)
  )
    throw Error('approval')
  return {
    schema: 'mirror.design/1',
    template: idea.kind,
    mode: 'draft-only',
    origin: day.sample ? 'simulation' : 'reviewed-summary',
    matches: idea.repeats,
    exceptions: day.errors,
    request: requestFor(idea.kind),
    permissions: { reviewRequired: true, readExternal: false, post: false, pay: false, send: false },
  }
}
