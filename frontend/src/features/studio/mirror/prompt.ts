import { briefLimit } from '../assistant/queryProject'
import type { Suggestion } from './analysis'
import { ask, type Context, type Place, type Report, type Step } from './bridge'
import { place as service } from './labels'

// What a recorded step did, with and without the column or field it used. Anything else is left out.
const verbs: Record<string, [vi: string, en: string, viAt?: string, enAt?: string]> = {
  search: ['tìm mục cần xử lý', 'search for the item I need'], filter: ['lọc danh sách', 'filter the list'],
  sort: ['sắp xếp danh sách', 'sort the list'], open: ['mở mục cần xử lý', 'open the item I need'],
  create: ['tạo một mục mới', 'create a new entry'],
  select: ['chọn giá trị có sẵn', 'choose an available value', 'chọn giá trị ở', 'choose a value in'],
  edit: ['sửa nội dung', 'edit the content', 'sửa', 'edit'],
  copy: ['sao chép phần cần dùng', 'copy the part I need', 'sao chép', 'copy'],
  paste: ['dán phần vừa sao chép', 'paste what I copied', 'dán vào', 'paste into'],
  export: ['xuất dữ liệu ra file', 'export the data to a file'], download: ['tải file xuống', 'download the file'],
  upload: ['tải file lên', 'upload the file'], import: ['nhập file vừa có', 'import the file'],
  compose: ['soạn nội dung mới', 'write a new message'], reply: ['trả lời', 'reply'], send: ['gửi đi', 'send it'],
  save: ['lưu lại', 'save'], submit: ['nộp biểu mẫu', 'submit the form'],
}

// Names come from other sites. Accept a web link and one short line of text, nothing else.
const line = (text: unknown, length: number) => typeof text === 'string'
  ? text.replace(/[\p{C}\s“”"]+/gu, ' ').trim().slice(0, length) : ''
function checked(value: unknown): Place | undefined {
  const { link, name, sheet } = (value ?? {}) as Partial<Place>
  if (typeof link !== 'string' || link.length > 500 || !/^https?:\/\/[^\s"<>]+$/.test(link)) return
  return { link, name: line(name, 120), sheet: line(sheet, 60) }
}
const list = (value: unknown, length: number): unknown[] => Array.isArray(value) ? value.slice(0, length) : []
const letters = /^([A-Z]{1,3})(?::([A-Z]{1,3}))?$/

// Rewrites the lines the server left open with what Mirror kept on this device: links, files, sheets, columns and
// the order of steps. The extension is asked only when the person wants the prompt, and the result waits in the
// editable box until they send it.
export async function withContext(item: Suggestion, report: Report, vi: boolean) {
  const ref = item.evidence.find(key => key.startsWith('P'))
  const steps = ref && report.patterns[Number(ref.slice(1)) - 1]?.steps
  const open = item.open
  if (!steps || !open || !report.started) return item.prompt
  const context = (await ask('context', { steps, started: report.started }))?.context as Partial<Context> | null | undefined
  if (!context) return item.prompt

  const t = (a: string, b: string) => vi ? a : b
  const source = list(context.source, 3).flatMap(p => checked(p) ?? [])
  const target = list(context.target, 3).flatMap(p => checked(p) ?? [])
  const moves = list(context.moves, 12).map(m => {
    const { from, to, count } = (m ?? {}) as Partial<Context['moves'][number]>
    return { from: line(from, 60), to: line(to, 60), count: Number.isInteger(count) ? count as number : 0 }
  }).filter(m => m.count > 0 && (m.from || m.to))
  const routine = list(context.routine, 24).flatMap(value => {
    const { action, service, place, spot } = (value ?? {}) as Partial<Step>
    return action && Object.hasOwn(verbs, action) && typeof service === 'string' && /^[a-z]+$/.test(service)
      ? [{ action, service, place: checked(place), spot: line(spot, 60) }] : []
  })

  const quoted = (name: string) => '“' + name + '”'
  const called = (p: Place) => p.name ? quoted(p.name) + (p.sheet ? ', sheet ' + quoted(p.sheet) : '') : ''
  // A column has only a letter in spreadsheets that draw their cells. Everything else has the name shown on the page.
  function spot(name: string) {
    const [, first, last] = letters.exec(name) ?? []
    return last ? t(`các cột ${first} đến ${last}`, `columns ${first} to ${last}`)
      : first ? t('cột ', 'column ') + first : t('ô ', '') + quoted(name) + t('', ' field')
  }
  const joined = (parts: string[]) => parts.length < 2 ? parts.join('')
    : parts.slice(0, -1).join(', ') + t(' và ', ' and ') + parts.at(-1)
  const each = (end: 'from' | 'to') => [...new Set(moves.map(m => m[end]))].filter(Boolean).map(spot)

  const lines: Partial<Record<keyof typeof open, string>> = {}
  const places = (found: Place[]) => found.map(p => (called(p) && called(p) + ', ') + p.link).join('; ')
  // These lines end with a request to ask. Everything before the last colon names the place.
  const kept = (text = '') => text.slice(0, text.lastIndexOf(':') + 2)
  if (source.length) lines.source = kept(open.source) + places(source)
  if (target.length) lines.target = kept(open.target) + places(target)

  // One full pass, told in order. A place gets its link the first time and a short name after that.
  if (routine.some(s => s.place || s.spot)) {
    const told: string[] = [], seen = new Set<string>()
    let at: string | undefined
    for (const { action, service: kind, place, spot: name } of routine) {
      const key = place ? place.link + '\n' + place.sheet : kind
      const where = (place && called(place)) || service(kind, vi)
      if (place && !seen.has(key)) told.push(t(`Vào ${where}: ${place.link}`, `Go to ${where}: ${place.link}`))
      const [plainVi, plainEn, atVi, atEn] = verbs[action]
      const done = name && atVi && atEn ? t(atVi, atEn) + ' ' + spot(name) : t(plainVi, plainEn)
      const back = at !== undefined && at !== key && seen.has(key)
      const location = back ? t(`Quay lại ${where}, `, `Back in ${where}, `)
        : !place && at !== key ? t(`Trong ${where}, `, `In ${where}, `) : ''
      told.push(location + done + '.')
      seen.add(key)
      at = key
    }
    lines.routine = [t('Một lượt làm trọn vẹn, đúng thứ tự Mirror ghi được trên máy tôi:', 'One full pass, in the order Mirror recorded on my computer:'),
      ...told.map((text, i) => `${t('Bước', 'Step')} ${i + 1}. ${text[0].toUpperCase() + text.slice(1)}`)].join('\n')
  }

  // The work steps keep the number the server gave them.
  const numbered = (text = '') => text.slice(0, text.indexOf('. ') + 2)
  const touched = [...new Set(routine.filter(s => ['edit', 'select'].includes(s.action) && s.spot).map(s => s.spot))]
  if (!moves.length && touched.length) lines.columns = t(
    `- Các cột cần có: Mirror thấy tôi cập nhật ${joined(touched.map(spot))}. ${touched.some(s => letters.test(s)) ? 'Hãy hỏi tôi tên tiêu đề của từng cột và còn cột nào nữa.' : 'Hãy hỏi tôi còn cột nào nữa.'}`,
    `- Columns: Mirror saw me update ${joined(touched.map(spot))}. ${touched.some(s => letters.test(s)) ? 'Ask me for the header of each column and any others.' : 'Ask me if there are more.'}`)
  if (moves.length) {
    const unnamed = moves.some(m => letters.test(m.from) || letters.test(m.to))
    const incomplete = moves.some(m => !m.from || !m.to)
    lines.columns = [t('- Các cột cần có, đúng thứ tự tôi chép:', '- Columns, in the order I copy them:'),
      ...moves.map(({ from, to, count }, i) => `  ${i + 1}) ` + t(
        `${from ? spot(from) : 'phần tôi chọn'} ở nguồn → ${to ? spot(to) : 'chỗ tôi chọn'} ở nơi nhận, ${count} lần`,
        `${from ? spot(from) : 'the part I select'} in the source → ${to ? spot(to) : 'the spot I select'} in the destination, ${count} times`)),
      incomplete ? t('  Hỏi tôi xác nhận các cột nguồn và cột đích còn thiếu trước khi ghép dữ liệu.',
        '  Ask me to confirm the missing source and destination fields before mapping values.')
      : unnamed ? t('  Mirror chỉ thấy chữ cái của cột. Hãy hỏi tôi tên tiêu đề của từng cột, đừng tự đặt tên.',
        '  Mirror only sees column letters. Ask me for the header of each column and do not make up names.')
        : t('  Dùng đúng các tên này. Còn cột nào nữa thì hỏi tôi.', '  Use exactly these names. Ask me if there are more.')].join('\n')
    const from = each('from'), to = each('to'), origin = source[0] && called(source[0])
    const rows = moves.every(m => letters.test(m.from))
    if (open.take && from.length && moves.every(m=>m.from) && source.length<=1) lines.take = t(
      `${numbered(open.take)}Khi tôi bấm Run, hiện ô để tôi dán ${joined(from)}${origin ? ' lấy từ ' + origin : ''}.${rows ? ' Mỗi dòng dán vào là một dòng của bảng.' : ''}`,
      `${numbered(open.take)}When I press Run, show a box where I paste ${joined(from)}${origin ? ' from ' + origin : ''}.${rows ? ' Each pasted line is one row.' : ''}`)
    const pairs = moves.filter(m => m.from && m.to)
    if (open.fill && pairs.length && !incomplete) lines.fill = t(
      `${numbered(open.fill)}Xếp bảng theo thứ tự ở nơi nhận: ${joined(pairs.map(m => `${spot(m.to)} lấy từ ${spot(m.from)}`))}. Giữ nguyên chữ, số và định dạng như trong nguồn.`,
      `${numbered(open.fill)}Lay out the table in the order of the destination: ${joined(pairs.map(m => `${spot(m.to)} from ${spot(m.from)}`))}. Keep words, numbers and formats exactly as in the source.`)
    if (open.hand && to.length && moves.every(m=>m.to) && target.length===1 && called(target[0])) lines.hand = t(
      `${numbered(open.hand)}Sau khi tôi duyệt, giữ bảng trong kết quả của lần chạy. Tôi tự dán vào ${joined(to)} ở ${called(target[0])}.`,
      `${numbered(open.hand)}After my approval, keep the table in the run result. I will paste it into ${joined(to)} in ${called(target[0])} myself.`)
  }

  const habits = [['filter', t('lọc danh sách', 'filter the list')], ['sort', t('sắp xếp', 'sort')], ['edit', t('sửa lại nội dung', 'edit the content')]]
    .filter(([action]) => routine.some(s => s.action === action)).map(([, text]) => text)
  if (habits.length && open.rules) lines.rules = t(
    `- Quy tắc riêng: Mirror thấy tôi có ${joined(habits)}. Hãy hỏi tôi làm vậy theo điều kiện nào.`,
    `- My own rules: Mirror saw me ${joined(habits)}. Ask me which conditions I follow.`)

  let prompt = item.prompt
  for (const [key, text] of Object.entries(lines)) {
    const next = open[key as keyof typeof open] ? prompt.replace(open[key as keyof typeof open]!, () => text) : prompt
    // A very long link must not push the rest of the request out of the box.
    if (next.length <= briefLimit) prompt = next
  }
  return prompt
}
