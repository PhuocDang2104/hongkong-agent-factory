import { describe, expect, it } from 'vitest'
import { routeRequest } from '../src/features/studio/factory'
import { template } from '../src/features/studio/composer'
import { craftRecipe, runRecipe, skillRequest } from '../src/features/studio/recipes'
import { defaultWorkflow, desksFor, execute, initialRecord } from '../src/features/studio/operations'
import { evaluate, insertChoice, radar } from '../src/features/studio/pipeline'
import { arrange, baySize, relocate, slots } from '../src/plugins/office3d/atomix/Bays'
import { mascots } from '../src/plugins/office3d/atomix/Mascots'
import { seats } from '../src/plugins/office3d/atomix/Seating'

describe('Factory routing and reusable skills', () => {
  it('selects steps from the requested work and respects explicit model exclusions', () => {
    expect(routeRequest('Build an agent to track inventory')).toMatchObject({ kind: 'worker', automatic: true })
    expect(routeRequest('Build a worker to analyze news').kind).toBe('agent')
    expect(routeRequest('Summarize expense reports')).toMatchObject({ kind: 'agent', automatic: true })
    expect(routeRequest('Tổng hợp tin mới về AI').kind).toBe('agent')
    expect(routeRequest('Collect posts', ['rss', 'model']).kind).toBe('agent')
    expect(routeRequest('Summarize without an LLM', ['rss', 'analyze', 'model'])).toEqual({
      kind: 'worker', automatic: false, skills: ['rss'],
    })
  })

  it('retains the first spelling and position for standalone and recipe line operations', () => {
    const rows = ['Good Service', 'Đúng hạn', 'GOOD SERVICE', 'dung han']
    const expected = rows.slice(0, 2)
    expect(runRecipe({ name: 'Distinct', steps: [{ op: 'unique' }] }, rows)).toEqual(expected)
    const nodes = (['input', 'unique', 'output'] as const).map((skill, x) => ({
      id: skill, type: 'skill' as const, data: { skill, text: x === 0 ? rows.join('\n') : '' }, position: { x, y: 0 },
    }))
    const edges = nodes.slice(1).map(({ id }, i) => ({ id, source: nodes[i].id, target: id }))
    expect(evaluate({nodes, edges}).lines).toEqual(expected)
  })

  it('executes requested transformations in order and keeps the original inputs', () => {
    const rows = ['#Robotics  C', 'Finance', 'Robotics B', 'Robotics C', 'Robotics A']
    const recipe = craftRecipe('Create a skill to clean text, keep only robotics, remove duplicates, sort and top 2')
    expect(runRecipe(recipe, rows)).toEqual(['Robotics A', 'Robotics B'])
    expect(rows[0]).toBe('#Robotics  C')
    expect(runRecipe(craftRecipe('Top 1'), rows)).toEqual(rows.slice(0, 1))
    expect(skillRequest('Tạo skill để lọc robotics')).toBe(true)
    expect(runRecipe(craftRecipe('Tạo skill để lọc robotics, viết hoa'), rows)).toHaveLength(4)
    expect(runRecipe(craftRecipe('Extract emails, lowercase and remove duplicates'),
      ['Contact A@EXAMPLE.test', 'a@example.test'])).toEqual(['a@example.test'])
  })

  it('rejects invalid limits, unsupported steps and malformed stored recipes', () => {
    for (const text of ['limit to 0', 'limit to 101', 'sort, send mail', 'clean,'.repeat(9)]) {
      expect(() => craftRecipe(text)).toThrow()
    }
    expect(() => runRecipe({ name: 'Invalid', steps: [] }, [])).toThrow()
    expect(() => runRecipe(craftRecipe('Sort'), Array(501).fill('test'))).toThrow()
  })

  it('can reuse a saved skill in the demo, a new workflow and a desk run', () => {
    const recipe = craftRecipe('Keep only robotics, remove duplicates, then limit to 2', 'Robotics digest')
    const graph = insertChoice(radar(), recipe)
    expect(evaluate(JSON.parse(JSON.stringify(graph))).lines).toHaveLength(2)
    expect(evaluate(radar()).lines).toHaveLength(5)
    const request = 'Filter RSS news'
    const [desk] = desksFor([{
      ...routeRequest(request, [recipe]), id: 'news', messages: [],
      versions: [{ request, started: 1, spec: template('News'), checkpoints: Array(10).fill(1) }],
    }])
    const record = initialRecord(desk)
    record.settings.source = 'Robotics A\nEnergy A\nRobotics B\nRobotics C'
    const workflow = defaultWorkflow(desk, record)
    expect(workflow.nodes.find(n => n.data.skill === 'recipe')?.data.label).toBe(recipe.name)
    expect(workflow.nodes.some(n => n.data.skill === 'model')).toBe(false)
    const result = execute([desk], { news: record }, desk.id, 3000)
    expect(result.news.history[0].lines).toEqual(['Robotics A', 'Robotics B'])
    const withModel = insertChoice(workflow, 'model')
    expect(withModel.nodes.some(n => n.data.skill === 'analyze')).toBe(true)
    expect(evaluate(withModel, ['Robotics A']).lines).toHaveLength(1)
  })
})

describe('Agent seating and factory identities', () => {
  const desks = Array.from({ length: 16 }, (_, index) => ({ index, id: 'a' + index }))
  it('has 15 spaces per bay, one species per department and a unique coat for each worker', () => {
    expect(baySize).toBe(15)
    expect(new Set(slots.map(s => [s.x, s.z].join())).size).toBe(baySize)
    expect(new Set(seats.map(s => mascots[s.id].animal)).size).toBe(5)
    expect(new Set(seats.map(s => mascots[s.id].fur)).size).toBe(seats.length)
    for (const seat of seats) expect(mascots[seat.id].room).toBe(seat.room)
    for (const s of seats.filter(s => s.room === 'engineering')) expect(mascots[s.id].animal).toBe('Cat')
  })

  it('supports sparse seating, swaps and moving between bays without changing desk identities', () => {
    const original = desks.slice(0, 2)
    const moved = arrange(original, relocate(original, 'a0', 14))
    expect(moved).toEqual([{ id: 'a1', index: 1 }, { id: 'a0', index: 14 }])
    expect(arrange(moved, relocate(moved, 'a1', 14))[0].id).toBe('a0')
    const swap = relocate(desks, 'a0', 15)
    expect(arrange(desks, swap).at(-1)?.id).toBe('a0')
    expect(arrange(desks, swap)[0].id).toBe('a15')
    expect(arrange(original, swap)).toEqual(original)
    expect(() => relocate(original, 'a0', 15)).toThrow()
    expect(() => relocate(original, 'missing', 1)).toThrow()
    expect(arrange(original, { a0: 1, a1: 1 }).map(d => d.index)).toEqual([0, 1])
  })
})
