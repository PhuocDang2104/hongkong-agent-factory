import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { type Edge, type ReactFlowInstance, type XYPosition } from '@xyflow/react'
import { connectDraft, endPort, hasInput, planConnection, portPosition, type Diagram, type Port } from './workflowConnections'
import type { Block, Graph } from './pipeline'

export type CanvasTool = 'select' | 'hand' | 'connect'
type Link = { fixed: Port; replaceId?: string }
type Drag = { pointer: number; origin: XYPosition; moved: boolean }
type Tip = { point: XYPosition; target?: Port; detach?: boolean; invalid?: boolean }
type Options = {
  graph: Graph
  diagram: Diagram
  api?: ReactFlowInstance<Block, Edge>
  blocked: boolean
  clearNode: () => void
  edit: (next: Graph) => void
}

export function useWiring({graph, diagram, api, blocked, clearNode, edit}: Options) {
  const [tool, setTool] = useState<CanvasTool>('select')
  const [chosen, choose] = useState('')
  const [link, start] = useState<Link>()
  const [tip, point] = useState<Tip>()
  const [detached, setDetached] = useState<Graph>()
  const drag = useRef<Drag | undefined>(undefined)
  const claimed = useRef(false)
  const selected = diagram.edges.find(e => e.id === chosen)
  const hand = tool === 'hand'

  function clear() {
    drag.current = undefined
    choose('')
    start(undefined)
    point(undefined)
    setTool('select')
  }
  useEffect(() => {
    if (blocked) clear()
  }, [blocked])
  useEffect(() => {
    if (!detached) return
    const timer = setTimeout(() => setDetached(undefined), 4200)
    return () => clearTimeout(timer)
  }, [detached])
  function switchTool(mode: CanvasTool) {
    clear()
    clearNode()
    setTool(mode)
  }
  function pick(edge: Edge) {
    if (blocked || hand) return
    switchTool('select')
    choose(edge.id)
  }
  function disconnect(id: string) {
    if (blocked || !diagram.edges.some(e => e.id === id)) return
    const next = {...graph, edges: graph.edges.filter(e => e.id !== id)}
    clear()
    edit(next)
    setDetached(next)
  }
  function begin(port: Port) {
    if (blocked) return
    let fixed = port
    let replaceId: string | undefined
    if (selected) {
      const end = endPort(selected, diagram.nodes)
      if (port.id === selected.source && port.handle === 'out') {
        fixed = end
        replaceId = selected.id
      } else if (port.id === end.id && port.handle === end.handle) {
        fixed = { id: selected.source, handle: 'out' }
        replaceId = selected.id
      }
    }
    clearNode()
    if (!replaceId) choose('')
    start({ fixed, replaceId })
    point(undefined)
  }
  function finish(id: string) {
    if (!link || blocked) return
    const plan = planConnection(diagram, link.fixed, id, link.replaceId)
    if (!plan) return
    const next = connectDraft(graph, plan.connection, link.replaceId)
    clear()
    if (graph !== next) edit(next)
    choose(plan.connection.id)
  }
  function tapNode(id: string) {
    if (link) return finish(id)
    const node = diagram.nodes.find(n => n.id === id)
    if (node) begin({ id, handle: node.data.skill === 'output' ? 'in' : 'out' })
  }

  // Capture on the canvas, not on a moving handle. This works for a finger,
  // pen or mouse, and lets a whole tile serve as the drop target.
  function down(event: PointerEvent<HTMLDivElement>) {
    claimed.current = false
    if (!api || blocked || hand || !event.isPrimary || event.button !== 0) return
    const target = event.target as Element
    if (target.closest('button')) return
    const nodeId = target.closest<HTMLElement>('.react-flow__node')?.dataset.id
    const port = target.closest<HTMLElement>('.react-flow__handle')?.dataset.handleid
    if (!nodeId || (!port && !link && tool !== 'connect')) return
    claimed.current = true
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    if (link) {
      if (nodeId === link.fixed.id) clear()
      else finish(nodeId)
      return
    }
    drag.current = {pointer: event.pointerId, origin: {x:event.clientX, y:event.clientY}, moved:false}
    if (port === 'in' || port === 'out' || port === 'model') begin({ id: nodeId, handle: port })
    else tapNode(nodeId)
  }
  const candidates = useMemo(() => {
    const options = new Map<string, Port>()
    if (link) for (const node of diagram.nodes) {
      const plan = planConnection(diagram, link.fixed, node.id, link.replaceId)
      if (plan) options.set(node.id, {id:node.id, handle:plan.handle})
    }
    return options
  }, [link, diagram])
  function hit(event: PointerEvent<HTMLDivElement>): Tip {
    const cursor = { x:event.clientX, y:event.clientY }
    const position = api!.screenToFlowPosition(cursor)
    const el = document.elementFromPoint(cursor.x, cursor.y)
    const inside = el && event.currentTarget.contains(el)
    const id = inside && el.closest<HTMLElement>('.react-flow__node')?.dataset.id
    if (id) {
      const target = candidates.get(id)
      return {point:position, target, invalid:!target && id !== link?.fixed.id}
    }
    // Snap just outside a compatible port, including when zoomed far out.
    let nearest = 24
    let snap: Port | undefined
    if (inside) for (const candidate of candidates.values()) {
      const node = api!.getNode(candidate.id)
      if (!node) continue
      const p = api!.flowToScreenPosition(portPosition(node, candidate.handle))
      const distance = Math.hypot(p.x-cursor.x, p.y-cursor.y)
      if (distance < nearest) {
        nearest = distance
        snap = candidate
      }
    }
    const origin = drag.current?.origin
    const detach = !!(link?.replaceId && origin && !snap && inside && el.closest('.react-flow__pane')
      && Math.hypot(cursor.x-origin.x, cursor.y-origin.y) > 42)
    return {point:position, target:snap, detach}
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!link || !api || blocked || !event.isPrimary) return
    const active = drag.current
    if (active) {
      if (active.pointer !== event.pointerId) return
      if (Math.hypot(event.clientX-active.origin.x, event.clientY-active.origin.y) < 5 && !active.moved) return
      active.moved = true
    }
    point(hit(event))
  }
  function up(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    const drop = link && api && active.moved ? hit(event) : undefined
    drag.current = undefined
    if (!drop) return // A tap starts click-to-connect.
    if (drop.target) finish(drop.target.id)
    else if (drop.detach && link?.replaceId) disconnect(link.replaceId)
    else clear()
  }
  function ports(node: Block) {
    const handles: Port['handle'][] = []
    if (hasInput(node.data)) handles.push('in')
    if (node.data.skill === 'analyze') handles.push('model')
    if (node.data.skill !== 'output') handles.push('out')
    return handles.map(handle => {
      const active = link ? (link.fixed.id === node.id && link.fixed.handle === handle)
        : selected && (handle === 'out' ? node.id === selected.source
          : node.id === selected.target && handle === endPort(selected, diagram.nodes).handle)
      const candidate = candidates.get(node.id)?.handle === handle
      const occupied = diagram.edges.some(e => handle === 'out' ? e.source === node.id
        : e.target === node.id && endPort(e, diagram.nodes).handle === handle)
      return {handle, state: active ? 'active' : candidate ? 'available' : occupied ? 'wired' : 'empty'}
    })
  }
  return {
    selected, tool, hand, link, tip, candidates, ports, clear, switchTool, pick, tapNode, disconnect,
    justDetached: detached === graph,
    reconnect: () => {
      if (!selected) return
      const source = {id:selected.source, handle:'out'} as const
      const canRetarget = diagram.nodes.some(n => n.id !== selected.target &&
        planConnection(diagram, source, n.id, selected.id))
      begin(canRetarget ? endPort(selected, diagram.nodes) : source)
    },
    handlers: { onPointerDownCapture: down, onPointerMove: move, onPointerUp: up,
      // A touch tap can deliver a synthetic click to the original tile even
      // after pointer capture. Do not turn a completed link into a node click.
      onClickCapture: (event: MouseEvent) => {
        if (claimed.current && event.detail) event.stopPropagation()
        claimed.current = false
      },
      onPointerCancel: () => { if (drag.current) clear() } },
  }
}

export type Wiring = ReturnType<typeof useWiring>
