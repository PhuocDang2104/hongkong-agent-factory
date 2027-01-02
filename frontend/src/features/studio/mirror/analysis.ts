import type { Report } from './bridge'
// @ts-expect-error The same plain JavaScript module is shipped in the Chrome ZIP.
import { services, apps, actions, validContext } from '../../../../mirror/chrome/vocabulary.js'

type Aggregates = Pick<Report, 'steps' | 'tabs' | 'errors' | 'sites' | 'apps' | 'patterns' | 'switches'>
export type Summary = Aggregates & { lang: 'vi' | 'en'; reviewed: true; turn: number }
export type Suggestion = {
  evidence: string[]; decision: 'create' | 'wait'; title: string; reason: string; human: string; prompt: string
  action?: 'extract' | 'tracker' | 'wait'
  offer?: string
  // A built-in example can illustrate the expected row without reading a user's message.
  exampleRow?: { columns: string[]; values: string[] }
  // Factory found no reason to refuse, but Pip has to settle something with the person before building.
  ask?: boolean
  continuous?: boolean
  // The lines of the prompt that this device may rewrite with links, names and the recorded order, see prompt.ts.
  open?: { source?: string; target?: string; routine?: string; columns?: string; rules?: string; take?: string; fill?: string; hand?: string }
}
export type Analysis = { source: 'ai' | 'rules'; model: string | null; suggestions: Suggestion[] }

export function scopeNote(item: Suggestion, t: (vi: string, en: string) => string) {
  if (item.continuous) return t(
    'Yêu cầu này cần theo dõi nền. Factory hiện chỉ chạy từng lượt. Bạn có thể xem đề bài và trao đổi với Pip.',
    'This request needs background monitoring. Factory currently runs one pass at a time. Review the request and discuss it with Pip.')
  return t('Pip sẽ hỏi bạn thêm vài chi tiết trước khi tạo agent.', 'Pip will ask you for a few details before building this agent.')
}

export function canAutomate(item: Suggestion) {
  return item.decision === 'create' && item.action !== 'wait' && !!item.prompt?.trim()
}

// Project nested objects as well. Never forward an extension message, even with a newer schema.
function checked(ok: boolean) {
  if (!ok) throw Error('Invalid Mirror summary')
}
function number(value: number) {
  checked(Number.isFinite(value) && value >= 0)
  return value
}
function totals(data: Record<string, number>, allowed: string[]) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => {
    checked(allowed.includes(key))
    return [key, number(value)]
  }))
}
// turn changes with every analysis, so asking again does not repeat the same sentences.
export function summary(report: Report, lang: Summary['lang'], turn = 0): Summary {
  checked(report.schema === 'atoms.mirror/1')
  return {
    lang, reviewed: true, turn: Math.min(turn, 99), steps: number(report.steps), errors: number(report.errors), tabs: number(report.tabs),
    sites: totals(report.sites, services), apps: totals(report.apps, [...apps, 'idle']),
    patterns: report.patterns.map(({ steps, count, cases, fields }) => {
      for (const code of steps) {
        const parts = code.split('.')
        checked(parts.length === 2 && services.includes(parts[0]) && actions.includes(parts[1]))
      }
      if (fields) checked(fields.every(f => typeof f === 'string' && f !== 'none' && validContext('form.' + f)))
      return { steps: [...steps], count: number(count), cases: number(cases), ...(fields && { fields: [...fields] }) }
    }),
    switches: report.switches.map(({ between, count }) => {
      checked(between.every(key => apps.includes(key) || services.includes(key)))
      return { between: [...between], count: number(count) }
    }),
  }
}

export const sampleReport: Report = {
  schema: 'atoms.mirror/1', started: 0, ended: null, steps: 86, tabs: 7, errors: 1,
  sites: {sheet: 36, chat: 24, invoice: 16, mail: 10},
  apps: {browser: 32, excel: 21.5, zalo: 12, pdf: 6},
  patterns: [
    { steps: ['chat.copy', 'sheet.paste', 'sheet.save'], count: 9, cases: 0, fields: ['status', 'owner'] },
    { steps: ['invoice.copy', 'sheet.paste'], count: 5, cases: 4, fields: ['vendor', 'amount', 'due'] },
  ],
  switches: [{ between: ['excel', 'zalo'], count: 12 }, { between: ['invoice', 'pdf'], count: 4 }],
  recent: ['mail.open', 'chat.copy', 'sheet.paste', 'sheet.save', 'invoice.open', 'invoice.copy', 'sheet.paste'],
}
