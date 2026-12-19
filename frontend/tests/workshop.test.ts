import { describe, expect, it } from 'vitest'
import { query, issue, template } from '../src/features/studio/composer'
import { advance, packageTool, project, type Session } from '../src/features/studio/factory'
import type { Studio } from '../src/features/studio/model'
import sample from '../src/features/studio/sample.json'
const agents = ['iris', 'ava', 'owen', 'atlas', 'mia', 'kai', 'nova', 'theo', 'zara', 'jude']
const rooms = ['product', 'architecture', 'engineering', 'quality', 'operations']
const data: Studio = {
  schema_version: 1,
  started: 1000,
  now: 1000,
  duration: 240,
  project: 'Sample',
  rooms: rooms.map((id) => ({ name: id, id, responsibility: id })),
  agents: agents.map((id, i) => ({ id, name: id, role: id, room: rooms[[0, 0, 1, 1, 2, 2, 2, 3, 3, 4][i]] })),
  tasks: agents.map((agent, i) => ({
    id: String(i),
    agent,
    title: 'Sample',
    start: i * 20,
    end: i * 20 + 10,
    detail: '',
    artifact: '',
  })),
}
describe('Query tool definitions', () => {
  it('routes every standalone task to a member of the expected department', () => {
    expect(sample.rooms.map((room) => room.id)).toEqual(rooms)
    expect(sample.agents.map((agent) => agent.id)).toEqual(agents)
    expect(sample.agents.map((agent) => agent.room)).toEqual(data.agents.map((agent) => agent.room))
    expect(sample.tasks.map((task) => task.agent)).toEqual(agents)
    for (const task of sample.tasks) {
      expect(task.start).toBeGreaterThanOrEqual(0)
      expect(task.start).toBeLessThan(task.end)
      expect(task.end).toBeLessThanOrEqual(sample.duration)
    }
  })
  it('revises a copy, accepts bilingual changes and keeps questions read-only', () => {
    const initial = query('Build an expense tracker').draft!
    const draft = query('Thêm cột Priority', initial).draft!
    expect(draft.fields.at(-1)).toEqual({ name: 'Priority', type: 'priority' })
    expect(initial.fields).toHaveLength(5)
    const board = query('Switch to a board', draft).draft!
    expect(board.layout).toBe('Board')
    expect(board.fields.at(-1)?.type).toBe('status')
    expect(query('How do I use this?', board).draft).toBeUndefined()
    expect(query('Add a login', board).draft).toBeUndefined()
    expect(query('Remove priority', draft).draft?.fields).toEqual(initial.fields)
    expect(query('Rename to Staff costs', draft).draft?.title).toBe('Staff costs')
  })
  it('keeps explicit field names and numeric types', () => {
    const d = query('Create a tracker with fields: Item, Count:number, Sent:date').draft!
    expect(d.fields.map((f) => f.type)).toEqual(['text', 'number', 'date'])
    expect(issue({ ...d, fields: [d.fields[0], d.fields[0]] })).toMatch(/different name/)
    expect(query('Build a product calculator').draft?.formula).toBe('Product')
  })
  it('exports only the definition as data', () => {
    const title = '</script><b>Marker</b>'
    const html = packageTool({ ...template('inventory'), title }, 'synthetic', 2)
    expect(html).not.toContain(title)
    expect(html.split('</script>')).toHaveLength(3)
    expect(html).not.toContain('fetch(')
    expect(JSON.parse(html.split('application/json">')[1].split('</script>')[0]).spec.title).toBe(title)
  })
  it('keeps the same assignments and build events in every projection', () => {
    const old: Session = {
      id: 'one',
      messages: [],
      versions: [
        { request: 'Create an inventory', spec: template('inventory'), started: 1, checkpoints: [] },
      ],
    }
    let next = old
    for (let i = 0; i < 10; i++) {
      const run = project(data, next, 1, 20)
      expect(run.active[0].id).toBe(agents[i])
      expect(run.done).toEqual(i)
      expect(run.stages.reduce((sum, s) => sum + s.done, 0)).toEqual(i)
      expect(run.ready).toBe(false)
      next = advance(next, i + 2)
    }
    expect(project(data, next, 1, 20).events).toHaveLength(20)
    expect(project(data, next, 1, 20).ready).toBe(true)
    expect(advance(next, 21)).toBe(next)
    expect(project(data, old, 1, 20).done).toBe(0)
  })
})
