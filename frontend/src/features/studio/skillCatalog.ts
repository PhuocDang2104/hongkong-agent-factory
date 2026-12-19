import { clean } from './composer'
import { catalog, modelSkill, type Choice } from './pipeline'
import { describeRecipe, validRecipe, sources, processing, intelligence, type Recipe } from './recipes'
import { isVnpt, skillInfo, vnptKeys } from './vnptSkills'

const sections = [
  ['Sources', sources],
  ['Processing', processing],
  ['Intelligence', intelligence],
  ['VNPT', vnptKeys],
] as const

type BuiltIn = typeof sections[number][1][number]
const tips = {
  x: 'Read sample X posts, one per line. Edit the sample text in the inspector.',
  facebook: 'Read sample Facebook posts with image annotations.',
  linkedin: 'Read sample company updates and product announcements.',
  rss: 'Start with sample feed items, each containing a topic and a title.',
  input: 'Provide your own sample rows, one per line.',
  vision: 'Read the demo labels attached to image posts. No images are uploaded.',
  extract: 'Strip hashtag symbols and collapse repeated spaces.',
  parse: 'Normalize the spacing around topic and title separators.',
  filter: 'Keep rows matching any of your comma-separated keywords.',
  unique: 'Collapse repeated rows, ignoring case and accents.',
  merge: 'Combine the connected branches into a single list of rows.',
  limit: 'Keep the first 1 to 100 results. Set the count in the inspector.',
  analyze: 'Match incoming stories against known items and keep the new ones.',
  model: 'Use simulated model output to format a brief or count stories by topic.',
}

export type Tool = BuiltIn | Recipe
export const pickName = (item: Choice) => typeof item === 'string' ? catalog[item][0] : item.name
export const glyphName = (item: Choice) => typeof item === 'string' ? item : item.base ?? 'recipe'
export const description = (item: Tool) => typeof item !== 'string' ? [item.base && catalog[item.base][0], describeRecipe(item)].filter(Boolean).join(' → ')
  : isVnpt(item) ? skillInfo(item) : tips[item]
export const sameChoice = (a: Choice, b: Choice) => typeof a === 'string' || typeof b === 'string'
  ? a === b
  : a.name === b.name && a.base === b.base && JSON.stringify(a.steps) === JSON.stringify(b.steps)

export function skillGroups(recipes: Recipe[], rulesOnly = false, search = '') {
  const query = clean(search.trim())
  const group = (name: string, items: readonly Tool[]) => ({
    name,
    items: items.filter(item =>
      (!rulesOnly || !modelSkill(glyphName(item))) &&
      clean(pickName(item) + ' ' + description(item)).includes(query)),
  })
  return [group('My skills', recipes), ...sections.map(([name, items]) => group(name, items))]
}

export const skillLimit = 16
export const setKey = 'vnpt.skill-sets.v1'
export type SkillSet = { name: string; skills: Choice[] }

export function validSet(value: SkillSet): boolean {
  return !!value && typeof value.name === 'string' && !!value.name.trim() && value.name.length <= 48 &&
    Array.isArray(value.skills) && value.skills.length > 0 && value.skills.length <= skillLimit &&
    value.skills.every((item, i, all) =>
      (typeof item === 'string' ? isVnpt(item) || Object.hasOwn(tips, item) : validRecipe(item)) &&
      !all.slice(0, i).some(other => sameChoice(item, other)))
}

export function updateLibrary<T extends { name: string }>(items: T[], next?: T, previous?: T) {
  if (previous && !items.includes(previous)) throw Error('The library changed. Reopen the item and try again.')
  const rest = items.filter(item => item !== previous)
  if (!next) return rest
  if (rest.some(item => item.name.toLowerCase() === next.name.toLowerCase())) {
    throw Error('This name is already in use. Choose another name.')
  }
  return [next, ...rest]
}
