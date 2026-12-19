import { describe, expect, it } from 'vitest'
import { craftRecipe } from '../src/features/studio/recipes'
import { catalog, type Choice } from '../src/features/studio/pipeline'
import { routeRequest } from '../src/features/studio/factory'
import {
  sameChoice, skillGroups, skillLimit, updateLibrary, validSet, type SkillSet,
} from '../src/features/studio/skillCatalog'

describe('Skills/Tools and Query', () => {
  const recipe = craftRecipe('Keep only robotics, sort, limit to 2', 'Tin nổi bật')
  const set: SkillSet = { name: 'Brief', skills: ['rss', 'unique', recipe, 'model'] }

  it('uses the same categories for planning and rules-only tools', () => {
    const groups = skillGroups([recipe])
    expect(groups.map(group => group.name)).toEqual(['My skills', 'Sources', 'Processing', 'Intelligence', 'VNPT'])
    const items = groups.flatMap(group => group.items)
    expect(items[0]).toBe(recipe)
    expect(items.slice(1).sort()).toEqual(
      Object.keys(catalog).filter(key => !['recipe', 'context', 'operation', 'output'].includes(key)).sort(),
    )
    expect(skillGroups([recipe], true)[3].items).toEqual(['vision'])
    expect(skillGroups([recipe], true).at(-1)?.items).toEqual(['smartbotIn', 'smartbotReply', 'smartbotNotify'])
    expect(skillGroups([recipe], false, 'tin noi bat')[0].items).toEqual([recipe])
    expect(skillGroups([recipe], false, 'repeated rows')[2].items).toEqual(['unique'])
  })

  it('rejects stale changes, conflicting names and invalid stored sets', () => {
    const other = craftRecipe('clean text', 'Cleanup')
    expect(() => updateLibrary([recipe], { ...other, name: recipe.name.toUpperCase() })).toThrow(/name/)
    expect(() => updateLibrary([recipe], other, { ...recipe })).toThrow(/changed/)
    for (const skills of [[], ['output'], ['context'], ['operation'], ['recipe'], ['bogus'], [null],
      [{ ...recipe, steps: [] }], ['rss', 'rss'], [recipe, { ...recipe }],
      Array.from({ length: skillLimit + 1 }, (_, i) => ({ ...recipe, name: 'Skill ' + i }))]) {
      expect(validSet({ name: 'Invalid', skills: skills as Choice[] })).toBe(false)
    }
    expect(validSet({ ...set, name: '  ' })).toBe(false)
  })

  it('keeps a snapshot after edits or deletion and respects a rules-only build', () => {
    const archived: SkillSet = JSON.parse(JSON.stringify(set))
    const revision = craftRecipe('uppercase', recipe.name)
    const updated = updateLibrary([recipe], revision, recipe)
    expect(sameChoice(archived.skills[2], recipe)).toBe(true)
    expect(sameChoice(archived.skills[2], revision)).toBe(false)
    expect(updateLibrary(updated, undefined, revision)).toEqual([])
    expect(validSet(archived)).toBe(true)
    expect(routeRequest('Summarize without an LLM', archived.skills).skills).toEqual(['rss', 'unique', recipe])
    expect(routeRequest('Read news', archived.skills).skills).toEqual(set.skills)
  })
})
