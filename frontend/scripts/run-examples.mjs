import { readFileSync } from 'node:fs'
import { evaluate } from '../src/features/studio/pipeline'

const { graph, batches } = JSON.parse(readFileSync(0, 'utf8'))
const outcomes = batches.map(rows => {
  const nodes = graph.nodes.map(n => n.data.skill === 'input'
    ? { ...n, data: { ...n.data, text: rows.join('\n') } } : n)
  const approved = []
  const reviews = []
  for (;;) {
    const state = evaluate({ ...graph, nodes }, rows, undefined, approved)
    if (state.sheet) return state.sheet
    if (!state.waiting) return { rows: state.lines, reviews }
    if (state.lines.length || approved.length >= nodes.length || approved.includes(state.waiting))
      throw new Error('Invalid approval boundary')
    reviews.push(state.values[state.waiting])
    // Simulate approval only in this isolated pure evaluation. Never invoke a real approval handler.
    approved.push(state.waiting)
  }
})
process.stdout.write(JSON.stringify(outcomes))
