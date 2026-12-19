import type { Graph, Schema } from '@/shared/api/client'
import type { Node, Edge } from '@xyflow/react'
type Layout = Record<string, { x: number; y: number }>
const positions: Record<string, [number, number]> = {
  schedule: [180, 0],
  source: [180, 110],
  verify: [180, 220],
  contact: [22, 345],
  draft: [22, 460],
  brief: [22, 570],
  approval: [22, 685],
  inbox: [22, 795],
  review_task: [348, 345],
  internal_task: [348, 465],
  overdue: [180, 220],
  skip: [22, 345],
}
export function encode(graph: Graph, layout: Layout) {
  return {
    nodes: graph.nodes.map((n) => {
      const [x, y] = positions[n.kind] ?? [180, 0]
      return { id: n.id, position: layout[n.id] ?? { x, y }, data: { ...n } }
    }),
    edges: graph.edges.map((e) => ({
      id: e.source + '-' + e.port,
      source: e.source,
      target: e.target,
      data: { port: e.port },
    })),
  }
}
export function decode(nodes: Node[], edges: Edge[]) {
  return {
    graph: {
      nodes: nodes.map((n) => n.data as Schema['Node']),
      edges: edges.map((e) => ({ source: e.source, target: e.target, port: String(e.data?.port) })),
    },
    layout: Object.fromEntries(nodes.map((n) => [n.id, n.position])),
  }
}
export function insert(g: Graph, id: string, kind: string): Graph {
  if (g.nodes.some((n) => n.kind === kind)) return g
  const node = {
    id: kind,
    kind,
    config:
      kind === 'schedule'
        ? { time: '09:00' }
        : kind === 'source'
          ? { dataset: 'trade_hk' }
          : kind === 'verify'
            ? { required: ['invoice', 'transport'] }
            : kind === 'overdue'
              ? { days: 9 }
              : {},
  }
  const parents: Record<string, [string, string][]> = {
    source: [['schedule', 'next']],
    verify: [['source', 'next']],
    overdue: [['source', 'next']],
    contact: [['verify', 'missing']],
    draft: [['contact', 'allowed']],
    brief: [['draft', 'next']],
    approval: [
      ['brief', 'next'],
      ['draft', 'next'],
    ],
    inbox: [['approval', 'approved']],
    review_task: [['verify', 'complete']],
    internal_task: [
      ['contact', 'disabled'],
      ['overdue', 'yes'],
    ],
    skip: [['overdue', 'no']],
  }
  const found = (parents[kind] ?? []).find(([parent]) => g.nodes.some((n) => n.kind === parent))
  const parent = found ? g.nodes.find((n) => n.kind === found[0])?.id : id
  const port = found?.[1] ?? 'next'
  const target = g.edges.find((e) => e.source === parent && e.port === port)
  const edges = [...g.edges]
  if (parent && target && kind === 'brief') {
    edges[edges.indexOf(target)] = { ...target, target: kind }
    edges.push({ source: kind, target: target.target, port: 'next' })
  } else if (parent && !target) edges.push({ source: parent, target: kind, port })
  else if (kind !== 'schedule') return g
  return { nodes: [...g.nodes, node], edges }
}
export function remove(g: Graph, id: string) {
  const next = g.edges.find((e) => e.source === id)
  const edges = g.edges
    .filter((e) => e.source !== id && (e.target !== id || next))
    .map((e) => (e.target === id && next ? { ...e, target: next.target } : e))
  return { nodes: g.nodes.filter((n) => n.id !== id), edges }
}
