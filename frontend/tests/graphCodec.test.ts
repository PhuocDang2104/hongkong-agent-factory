import { expect, it } from 'vitest'
import { encode, decode, insert, remove } from '../src/features/builder/graphCodec'
import type { Graph } from '../src/shared/api/client'
it('preserves ports and isolates coordinates', () => {
  const graph: Graph = {
    nodes: ['draft', 'approval'].map((kind) => ({ id: kind, kind, config: {} })),
    edges: [{ source: 'draft', target: 'approval', port: 'next' }],
  }
  const expanded = insert(graph, 'draft', 'brief')
  const view = encode(expanded, { draft: { x: 56, y: 26 } })
  const restored = decode(view.nodes, view.edges)
  expect(restored.graph).toEqual(expanded)
  expect(restored.layout.draft.x).toBe(56)
  expect(remove(expanded, 'brief')).toEqual(graph)
})
