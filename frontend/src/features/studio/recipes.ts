import { clean } from './composer'
import { isAi, type AiSkill } from './aiSkills'

export const sources = ['x', 'facebook', 'linkedin', 'rss', 'apify', 'input', 'imageInput', 'textInput', 'documentInput'] as const
export const processing = ['extract', 'parse', 'merge', 'filter', 'unique', 'limit', 'hitl'] as const
export const intelligence = ['vision', 'analyze', 'model', 'tableReport'] as const
export type NativeSkill = AiSkill | typeof sources[number] | typeof processing[number] | typeof intelligence[number]
const native = new Set<string>([...sources, ...processing, ...intelligence])

type Action = 'unique' | 'upper' | 'lower' | 'sort' | 'clean' | 'email' | 'keep' | 'exclude' | 'limit'
type Step = { op: Action; value?: string }
export type Recipe = { name: string; base?: NativeSkill; steps: Step[] }
import { scoped } from './employee'
export const recipeKey = scoped('atomix.recipes.v1')

const names: Record<Action, string> = {
  unique: 'Remove duplicates', upper: 'Uppercase', lower: 'Lowercase', sort: 'Sort A–Z',
  clean: 'Clean text', email: 'Extract emails', keep: 'Keep', exclude: 'Exclude', limit: 'Limit to',
}

const namesVi: Record<Action, string> = {
  unique: 'Xóa dòng trùng', upper: 'Viết hoa', lower: 'Viết thường', sort: 'Sắp xếp A–Z',
  clean: 'Làm sạch văn bản', email: 'Trích xuất email', keep: 'Giữ lại', exclude: 'Loại trừ', limit: 'Tối đa',
}

export function describeRecipe(recipe: Recipe, vi = false) {
  return recipe.steps.map(({ op, value }) => (vi ? namesVi : names)[op] + (value ? ' ' + value : '')).join(' → ')
}

export function recipePrompt(recipe: Recipe) {
  return recipe.steps.map(step => step.op === 'keep' || step.op === 'exclude'
    ? step.op + ' "' + step.value + '"' : describeRecipe({ name: '', steps: [step] })).join(', ')
}

export function validRecipe(item?: Recipe): item is Recipe {
  return !!item && typeof item.name === 'string' && item.name.length > 0 && item.name.length <= 48 &&
    (item.base === undefined || isAi(item.base) || native.has(item.base)) &&
    Array.isArray(item.steps) && (!!item.base || item.steps.length > 0) && item.steps.length <= 8 &&
    item.steps.every(step => {
      if (!step || typeof step.op !== 'string' || !Object.hasOwn(names, step.op)) return false
      if (step.op === 'limit') return typeof step.value === 'string' && /^(?:[1-9]\d?|100)$/.test(step.value)
      if (step.op === 'keep' || step.op === 'exclude')
        return typeof step.value === 'string' && !!step.value.trim() && step.value.length <= 80
      return step.value === undefined
    })
}

export const skillRequest = (text: string) =>
  /^(?:(?:please|factory|can you|could you)[, ]+)*(?:build|create|make|tao|lam)\s+(?:(?:me|a|an|new|mot|cho toi)\s+)*skill\b/.test(clean(text.trim()))

// Only fixed operations are accepted. Reject unsupported clauses instead of saving partial recipes.
export function craftRecipe(request: string, customName = ''): Recipe {
  const description = request.trim()
    .replace(/^(?:(?:please|factory|can you|could you)[, ]+)*(?:build|create|make|tạo|làm)\s+(?:(?:me|a|an|new|một|cho tôi)\s+)*skill\b\s*/i, '')
    .replace(/^(?:(?:to|that|for|để)\s+|:\s*)/i, '')
    .replace(/[.!]+$/, '')
  const steps: Step[] = description.split(/\s*(?:[,;\n]|\b(?:and then|then|and|sau đó|và)\b)\s*/i)
    .filter(Boolean).map((clause) => {
      const text = clean(clause.trim())
      if (/^(?:dedup(?:e|licate)?|(?:remove|drop|delete|filter out) duplicates?|(?:keep )?unique|(?:loai bo|xoa|loc) trung)(?:\s.*)?$/.test(text)) return { op: 'unique' }
      if (/^(?:sort|alphabetize|sap xep)(?:\s.*)?$/.test(text) && !/desc|z to a|giam dan/.test(text)) return { op: 'sort' }
      if (/^(?:clean|trim|normalize|remove hashtags|strip hashtags|lam sach)(?:\s.*)?$/.test(text)) return { op: 'clean' }
      if (/\bupper ?case\b|viet hoa/.test(text)) return { op: 'upper' }
      if (/\blower ?case\b|viet thuong/.test(text)) return { op: 'lower' }
      if (/^(?:extract|find|get|trich xuat) (?:all )?e-?mail/.test(text)) return { op: 'email' }
      const limit = text.match(/^(?:(?:keep|take|show|return) )?(?:the )?(?:limit(?: to)?|top|first|toi da|lay) (\d+)(?: (?:items|rows|lines|results|stories|records|dong))?$/)
      if (limit) return { op: 'limit', value: limit[1] }
      const terms = clause.match(/^(keep|filter|include|exclude|skip|remove|chỉ giữ|lọc|bỏ)\s+(?:(?:only|out|by|for)\s+)?(?:(?:items|rows|lines|posts|stories|records)\s+(?:with|containing|matching|about)\s+)?(.+?)(?:\s+(?:items|posts|stories))?$/i)
      if (terms) return { op: /^(?:exclude|skip|remove|bo)|^filter out/.test(text) ? 'exclude' : 'keep', value: terms[2].replace(/^["']|["']$/g, '').trim() }
      throw Error('Try “Keep only robotics, remove duplicates, then limit to 3”. You can also clean text, sort A–Z, change case or extract emails.')
    })
  const recipe = { steps, name: customName.trim() || describeRecipe({ name: '', steps }).slice(0, 48) }
  if (!validRecipe(recipe)) throw Error('Use 1–8 steps, keywords up to 80 characters and limits from 1 to 100.')
  return recipe
}

// Compare by normalized key, keeping both the position and spelling of the first row.
export function distinctLines(rows: string[]) {
  const seen = new Set<string>()
  return rows.filter(row => {
    const key = clean(row).trim()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function runRecipe(recipe: Recipe, rows: string[]) {
  if (!validRecipe(recipe)) throw Error('This skill is incomplete. Create it again in Skills.')
  for (const { op, value } of recipe.steps) {
    switch (op) {
      case 'keep':
      case 'exclude':
        rows = rows.filter(row => clean(row).includes(clean(value!)) === (op === 'keep'))
        break
      case 'limit': rows = rows.slice(0, Number(value)); break
      case 'clean': rows = rows.map(row => row.replace(/#/g, '').trim().replace(/\s+/g, ' ')).filter(Boolean); break
      case 'upper': rows = rows.map(row => row.toUpperCase()); break
      case 'lower': rows = rows.map(row => row.toLowerCase()); break
      case 'unique': rows = distinctLines(rows); break
      case 'sort': rows = [...rows].sort((a, b) => a.localeCompare(b, 'en')); break
      case 'email': rows = rows.flatMap(row => row.match(/[\w.+-]{1,64}@[\w.-]{1,190}\.[a-z]{2,24}/gi) ?? []); break
    }
    if (rows.length > 500) throw Error('This skill produced over 500 rows. Limit the input first.')
  }
  return rows
}
