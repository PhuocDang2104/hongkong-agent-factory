import { describe, expect, it } from 'vitest'
import {
  addSkill,
  checkWorker,
  workerSteps,
  deskGraph,
  evaluate,
  promptChange,
  radar,
  wire,
  workerGraph,
} from '../src/features/studio/pipeline'
import { defaultWorkflow, desksFor, execute, initialRecord, publishWorkflow } from '../src/features/studio/operations'
import { template } from '../src/features/studio/composer'

describe('Workflow canvases', () => {
  it('merges three sample feeds, removes repeats and checks a known story', () => {
    const graph = radar()
    const run = evaluate(graph)
    expect(run.values.merge).toHaveLength(8)
    expect(run.values.unique).toHaveLength(6)
    expect(run.lines).toHaveLength(5)
    expect(run.lines.join(' ')).not.toContain('North Pier')
    expect(run.order).toHaveLength(graph.nodes.length)
  })
  it('edits the graph without altering the original', () => {
    const initial = radar()
    const [filtered] = promptChange(initial, 'Keep only robotics')
    expect(evaluate(filtered).lines).toHaveLength(3)
    const added = addSkill(filtered, 'linkedin', { x: 50, y: 600 })
    const results = evaluate(added)
    expect(results.lines).toHaveLength(4)
    expect(results.lines.every((line) => line.startsWith('Robotics'))).toBe(true)
    const [limited] = promptChange(added, 'Limit to 2')
    expect(evaluate(limited).lines).toHaveLength(2)
    expect(evaluate(initial).lines).toHaveLength(5)
  })
  it('rejects loops, disconnected steps and unsupported prompts', () => {
    const graph = radar()
    expect(() => evaluate({ ...graph, edges: [...graph.edges, wire('unique', 'merge')] })).toThrow(/circular/)
    expect(() => evaluate({ ...graph, edges: graph.edges.slice(1) })).toThrow()
    expect(() => promptChange(graph, 'Upload my data')).toThrow()
  })
  it('binds the selected worker context and scopes the result', () => {
    const graph = workerGraph('zara', 'Zara')
    checkWorker(graph)
    expect(evaluate(graph, ['Verify permissions']).lines).toEqual(['Verify permissions', 'Check permissions'])
    expect(graph.nodes.at(-1)?.data.label).toBe('Risk review')
  })
  it('shows role-specific inputs, operations and outputs without changing another graph', () => {
    const iris = workerGraph('iris', 'Iris')
    const test = workerGraph('theo', 'Theo')
    const report = deskGraph('Report', 'report')
    expect(iris.nodes[0].data.label).toBe('User request')
    expect(test.nodes[0].data.label).toBe('Test inputs')
    expect(test.nodes.at(-1)?.data.label).toBe('Test plan')
    expect(report.nodes.at(-1)?.data.label).toBe('Records summary')
    const [updated] = promptChange(report, 'Show original text')
    expect(evaluate(updated, ['Total | 3']).lines).toEqual(['Total | 3'])
    expect(evaluate(report, ['Total | 3']).lines).toEqual(['Total — 3'])
    const [topics] = promptChange(updated, 'Group by topic')
    expect(evaluate(topics, ['Costs | 7', 'Costs | 8']).lines).toEqual(['Costs · 2 items'])
  })

  it('retains non-model branches in a saved worker and rejects LLM publication or execution', () => {
    const [desk] = desksFor([{
      id: 'service',
      kind: 'worker',
      messages: [],
      versions: [{
        spec: template('News'),
        started: 15,
        checkpoints: Array.from({ length: 10 }, (_, i) => i),
        request: 'Build a worker to filter RSS headlines',
      }],
    }])
    const record = initialRecord(desk)
    checkWorker(defaultWorkflow(desk, record))
    const old = addSkill(deskGraph('News'), 'limit', undefined, '2')
    const restored = workerSteps(old)
    expect(restored.nodes.map((n) => n.data.skill)).toContain('limit')
    const published = publishWorkflow(desk, {}, 0, restored)
    expect(execute([desk], published, desk.id, 21).service.history[0].lines).toHaveLength(2)
    expect(() => publishWorkflow(desk, {}, 0, old)).toThrow(/Workers use rules/)
    const invalid = { service: { ...record, workflow: old, due: 20 } }
    expect(() => execute([desk], invalid, desk.id, 25, true)).toThrow(/Workers use rules/)
    expect(invalid.service.history).toHaveLength(0)
  })

  it('applies validated edits to actual desk runs only after publication', () => {
    const desks = desksFor([
      {
        id: 'news',
        messages: [],
        versions: [
          {
            spec: template('News'),
            started: 7,
            checkpoints: Array.from({ length: 10 }, (_, i) => i),
            request: 'Build a news agent',
          },
        ],
      },
    ])
    const [draft] = promptChange(deskGraph('News'), 'Limit to 2')
    expect(execute(desks, {}, 'news', 9).news.history[0].lines).toHaveLength(4)
    const published = publishWorkflow(desks[0], {}, 0, draft)
    expect(execute(desks, published, 'news', 10).news.history[0].lines).toHaveLength(2)
    expect(() => publishWorkflow(desks[0], published, 0, draft)).toThrow(/changed/)
  })
})
