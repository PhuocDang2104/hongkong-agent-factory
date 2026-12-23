import { privateWorkspace } from './deployment'
import { cases, requestFor, type Kind } from './mirror/review'
// Query's closed set of data-only modules. Prompts and records stay in the browser.
export const types = ['text', 'number', 'date', 'status', 'email', 'note', 'priority'] as const
export type Field = { name: string; type: (typeof types)[number] }
export const colors = {
  blue: '#2354df',
  teal: '#02766e',
  green: '#18734b',
  orange: '#bd520d',
  purple: '#6844c7',
  red: '#ba3856',
}
export const layouts = ['Table', 'Board', 'Calculator'] as const
export const formulas = ['Sum', 'Product', 'Difference', 'Average', 'Percentage'] as const
export type Definition = {
  title: string
  fields: Field[]
  layout: (typeof layouts)[number]
  formula: (typeof formulas)[number]
  accent: keyof typeof colors
  search: boolean
  csv: boolean
  summary: boolean
}
export const clean = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
export const field = (name: string, type: Field['type'] = 'text'): Field => ({ name, type })
const templates: [RegExp, string, string][] = [
  [
    /\b(news|headlines?|novelty|rss|atom feed|tin tuc|tin moi|diem tin|scrape)\b/,
    'Industry news digest',
    'Headline,Topic,Source,Date,Notes',
  ],
  [
    /purchase|procure|supplier|vendor|mua hang|nha cung cap/,
    'Purchase requests',
    'Request,Vendor,Owner,Amount,Due date,Status',
  ],
  [
    /inventor|stock|warehouse|kho hang|ton kho|quan ly kho/,
    'Inventory tracker',
    'Item,SKU,Quantity,Unit price,Location,Status',
  ],
  [
    /expense|spending|budget|cost tracker|chi tieu|chi phi|ngan sach/,
    'Expense tracker',
    'Expense,Category,Amount,Date,Notes',
  ],
  [
    /\bcrm\b|contact|customer|leads?|khach hang|lien he/,
    'Customer directory',
    'Name,Company,Email,Phone,Owner,Status',
  ],
  [/ticket|help desk|support|su co|ho tro/, 'Support desk', 'Ticket,Owner,Priority,Status,Notes'],
  [/invoice|hoa don/, 'Invoice register', 'Invoice,Vendor,Amount,Due date,Status'],
  [/habit|thoi quen/, 'Habit tracker', 'Habit,Date,Status,Notes'],
  [/leave|vacation|nghi phep/, 'Leave planner', 'Name,Start date,End date,Status,Notes'],
  [/time ?sheet|time track|hours|cham cong/, 'Time log', 'Project,Owner,Date,Hours,Notes'],
  [/calculator|calculate|may tinh|tinh tong|tinh gia/, 'Calculator', 'Value A,Value B'],
  [/task|todo|to-do|kanban|project|cong viec|du an/, 'Task manager', 'Task,Owner,Due date,Priority,Status'],
]
export const starters = templates.map(([, title]) => title)
function detect(name: string): Field['type'] {
  const key = clean(name)
  if (/status|trang thai/.test(key)) return 'status'
  if (/priority|uu tien/.test(key)) return 'priority'
  if (/date|deadline|ngay|due$/.test(key)) return 'date'
  if (/mail/.test(key)) return 'email'
  if (/note|description|ghi chu|mo ta/.test(key)) return 'note'
  if (
    /amount|price|qty|quantity|hours|count|total|cost|^value|salary|number|budget|score|gia tien|so luong|tien|diem|rate/.test(
      key,
    )
  )
    return 'number'
  return 'text'
}
export function fieldsFor(names: string) {
  return names
    .split(/\s*(?:[,;]|\band\b|\bvà\b)\s*/i)
    .map((x) => x.trim().replace(/^[ "'“]+|[ "'”.!?]+$/g, ''))
    .filter(Boolean)
    .map((n) => {
      const [label, format] = n.split(':')
      const name = label.trim().slice(0, 38)
      const type = types.find((t) => t === format?.trim().toLowerCase())
      return field(name.charAt(0).toUpperCase() + name.slice(1), type ?? detect(name))
    })
}
export function template(prompt: string): Definition {
  const key = clean(prompt)
  const found = templates.find(([pattern]) => pattern.test(key))
  const base = prompt
    .replace(
      /^(?:(?:please|make|a|an|me|create|build|the|tool|app|for|track|manage|tạo|phần mềm|một|quản lý|giúp tôi|công cụ|làm)\s+)+/i,
      '',
    )
    .split(/\s+(?:with|including|có|gồm|với)\s+/i)[0]
    .trim()
    .slice(0, 56)
  const title = found?.[1] || base.charAt(0).toUpperCase() + base.slice(1) || 'My tracker'
  const calc = found?.[1] === 'Calculator'
  return {
    title,
    layout: calc ? 'Calculator' : 'Table',
    fields: fieldsFor(found?.[2] ?? 'Name,Owner,Date,Status,Notes'),
    formula: 'Sum',
    accent: 'blue',
    search: !calc,
    csv: true,
    summary: true,
  }
}
export function issue(d: Definition) {
  if (!d.title.trim() || d.title.length > 64) return 'Choose a title of up to 64 characters.'
  if (!d.fields.length || d.fields.length > 14) return 'Choose between 1 and 14 fields.'
  if (d.fields.some((f) => !f.name.trim() || f.name.length > 38 || !types.includes(f.type)))
    return 'Give every field a valid name and type.'
  if (new Set(d.fields.map((f) => clean(f.name.trim()))).size !== d.fields.length)
    return 'Use a different name for each field.'
  if (!Object.hasOwn(colors, d.accent) || !layouts.includes(d.layout) || !formulas.includes(d.formula))
    return 'Select a supported layout, calculation and color.'
  if (d.layout === 'Board' && !d.fields.some((f) => f.type === 'status'))
    return 'A board needs a status field.'
  if (d.layout === 'Calculator' && d.fields.filter((f) => f.type === 'number').length < 2)
    return 'Add at least two numeric fields for the calculation.'
  return ''
}
export const describe = (d: Definition) => d.fields.map((f) => f.name).join(', ')
export const modules = (d: Definition) =>
  [
    d.layout,
    d.layout === 'Calculator' && d.formula,
    d.search && 'Search',
    d.csv && 'CSV',
    d.summary && 'Summary',
  ]
    .filter(Boolean)
    .join(' · ')
type Reply = { text: string; draft?: Definition }
function explain(d: Definition, q: string): Reply {
  if (/download|tai ve|offline|install/.test(q))
    return {
      text: 'Select Download tool, then open the HTML file in a browser. It runs offline and saves entries in that browser when storage is available.',
    }
  if (/progress|working|task|ready|tien do/.test(q))
    return {
      text: 'Open Agents to run a workflow or Workers to see factory assignments. Activity lists checkpoints for the selected version.',
    }
  if (/upgrade|improve|suggest|nang cap|de xuat/.test(q))
    return {
      text: 'Try “Add a priority field”, “Switch to a board”, “Add fields: Owner, Deadline:date” or “Change the theme to teal”. Edit settings lets you fine-tune types and modules.',
    }
  if (/data|safe|database|privacy|du lieu/.test(q))
    return {
      text: 'Sessions are saved in this browser. Each download contains its definition only. It stores records locally and makes no network requests.',
    }
  return {
    text:
      d.title +
      ' uses ' +
      modules(d) +
      '. Its fields are ' +
      describe(d) +
      '. Open the downloaded HTML file, fill out the form and select Save entry. Select any entry to edit it.',
  }
}
export function query(prompt: string, current?: Definition): Reply {
  const p = prompt.trim()
  const q = clean(p)
  if (!p || p.length > 700) return { text: 'Enter a request of up to 700 characters.' }
  // Match only a complete public demo template. Edits go through the usual Query path.
  if (!privateWorkspace && !current) {
    const kind = (Object.keys(cases) as Kind[]).find(k => p === requestFor(k))
    if (kind) {
      const spec = template(kind === 'invoices' ? 'Calculator' : 'Task manager')
      spec.title = cases[kind][0]
      spec.fields = fieldsFor(cases[kind][4])
      if (kind === 'invoices') spec.formula = 'Difference'
      const problem = issue(spec)
      return problem ? { text: problem } : {
        draft: spec,
        text: 'Mirror · Local draft for human review. Enter sample values manually. No external actions.',
      }
    }
  }
  const question =
    /^(?:what|how|which|why|where|when|who|does|is |explain|help|tell me|goi y|huong dan|tai sao|lam sao|cach |mo ta|co the lam gi|hello|hi\b)/.test(
      q,
    ) ||
    (/\?$/.test(q) && !/^(?:can|could|will|would) you (?:add|build|make|change|remove|create)/.test(q))
  if (question)
    return current
      ? explain(current, q)
      : {
          text: 'Describe what you want to automate. The factory will choose the steps for you.',
        }
  if (
    /\b(?:oauth|webhook|send email|send mail|sms|api integration|sync with|password|deploy to|login|sign in|bank account)\b/.test(
      q,
    )
  )
    return {
      text: 'This builder runs workflows on local sample data. Connected services, authentication and live deployments are unavailable. You can add a field to track the information manually.',
    }
  const d = current ? structuredClone(current) : template(p.replace(/^(?:build|create|make|tạo|làm) (?:an? |một )?(?:new )?(?:agent|(?:service )?worker) (?:to |for )?/i, ''))
  const corrections: string[] = []
  const rename = p.match(
    /(?:\brename(?: (?:it|(?:the|this) (?:tool|agent|worker)))?(?: to)?|\b(?:called|named)|(?:đổi|đặt) tên(?: thành)?)\s+["“]?([^"”,;\n]{1,64})/i,
  )
  if (rename) d.title = rename[1].trim().replace(/[.!?]$/, '')
  for (const key of Object.keys(colors) as Definition['accent'][]) {
    if (new RegExp('\\b' + key + '\\b').test(q)) d.accent = key
  }
  if (q.includes('xanh la')) d.accent = 'green'
  if (q.includes('xanh duong')) d.accent = 'blue'
  if (q.includes('mau tim')) d.accent = 'purple'
  for (const [key, word] of [
    ['csv', 'csv|export|xuat file'],
    ['search', 'search|filter|tim kiem|bo loc'],
    ['summary', 'summary|dashboard|totals?|tong hop|thong ke'],
  ] as const) {
    if (new RegExp(word).test(q))
      d[key] = !new RegExp(
        '(?:remove|no|disable|without|hide|drop|bo|tat|xoa) (?:the )?(?:' + word + ')',
      ).test(q)
  }
  const match = p.match(
    /(?:add|include|with|thêm|gồm|có|với)\s+(?:(?:a|an|the|new)\s+)?(?:(?:custom\s+)?(?:fields?|columns?|cột|trường)\s*[:=]?\s*)?(.+)/i,
  )
  const explicit = /(?:fields?|columns?|cột|trường)\s*[:=]/i.test(p)
  const raw = match?.[1] ?? p.match(/(?:fields?|columns?|cột|trường)\s*[:=]\s*(.+)/i)?.[1]
  if (raw && !rename) {
    if (!current && explicit) d.fields = []
    const candidates = fieldsFor(raw.replace(/\s+(?:fields?|columns?|trường|cột)\b/gi, ''))
    for (const f of candidates) {
      const n = clean(f.name)
      if (
        !explicit &&
        /\b(?:csv|export|search|filters?|summary|dashboard|board|kanban|theme|green|teal|blue|purple|red|orange|totals?|tim kiem|tong hop|xuat file)\b/.test(
          n,
        )
      )
        continue
      if (!d.fields.some((x) => clean(x.name) === n)) d.fields.push(f)
    }
  }
  const remove = q.match(
    /(?:remove|delete|drop|xoa|bo)\s+(?:(?:the|a)\s+)?(?:(?:column|field|cot|truong)\s+)?(.+?)\s*(?:field|column)?[.!]?$/,
  )
  if (remove) d.fields = d.fields.filter((f) => clean(f.name) !== remove[1].trim())
  if (/kanban|\bboard\b|bang trang thai/.test(q)) {
    d.layout = 'Board'
    if (!d.fields.some((f) => f.type === 'status')) d.fields.push(field('Status', 'status'))
  } else if (/\btable\b|dang bang/.test(q)) d.layout = 'Table'
  if (d.layout === 'Calculator') {
    for (const op of formulas) if (q.includes(op.toLowerCase())) d.formula = op
    if (/multiply|nhan|times|price|gia tien/.test(q)) d.formula = 'Product'
    if (/subtract|minus|hieu so/.test(q)) d.formula = 'Difference'
    if (/percent|phan tram/.test(q)) d.formula = 'Percentage'
    if (/average|trung binh/.test(q)) d.formula = 'Average'
  }
  if (current && JSON.stringify(d) === JSON.stringify(current)) {
    if (/upgrade|nang cap/.test(q)) {
      const extra = ['Priority', 'Notes', 'Due date', 'Category'].find(
        (name) => !d.fields.some((f) => clean(f.name) === clean(name)),
      )
      if (extra) d.fields.push(field(extra, detect(extra)))
      d.summary = d.csv = d.search = true
    }
    if (JSON.stringify(d) === JSON.stringify(current))
      return {
        text: 'I did not change this version. Try “Add fields: Budget:number, Owner”, “Rename to Release tracker”, “Use a board” or open Edit settings.',
      }
  }
  const error = issue(d)
  if (error) return { text: error }
  if (current) {
    for (const f of d.fields)
      if (!current.fields.some((old) => old.name === f.name)) corrections.push('Added ' + f.name)
    for (const f of current.fields)
      if (!d.fields.some((next) => next.name === f.name)) corrections.push('Removed ' + f.name)
    if (current.title !== d.title) corrections.push('Renamed to ' + d.title)
    if (current.accent !== d.accent) corrections.push('Changed color to ' + d.accent)
  }
  return {
    draft: d,
    text:
      (corrections.length ? corrections.join('. ') + '. ' : d.title + ' · ' + describe(d) + '. ') +
      modules(d) +
      '.',
  }
}
