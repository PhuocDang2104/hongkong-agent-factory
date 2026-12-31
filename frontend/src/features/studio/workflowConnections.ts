import type { Edge, XYPosition } from '@xyflow/react'
import { block, isSource, wire, type Block, type Choice, type Graph } from './pipeline'
import { validRecipe } from './recipes'

// Earlier drafts placed a hidden approval on top of the next step, or past
// the final output. Recover only that legacy placement for display. Keep the
// saved graph (including pending review snapshots) and manual positions intact.
export function visibleWorkflow(graph: Graph) {
  const byId = new Map(graph.nodes.map(n => [n.id, n]))
  const edges = graph.edges.filter(e => e.source !== e.target && byId.has(e.source) && byId.has(e.target))
  const nodes = graph.nodes.slice()
  for (const [i, node] of nodes.entries()) {
    if (node.data.skill !== 'hitl') continue
    const final = node.id.startsWith('final-')
    const before = byId.get(edges.find(e => e.target === node.id)?.source ?? '')
    const after = byId.get(edges.find(e => e.source === node.id)?.target ?? '')
    const origin = final ? after : before
    const stored = graph.nodes[i]
    if (!origin || stored.position.y !== origin.position.y ||
      stored.position.x !== origin.position.x + (origin.data.skill === 'analyze' ? 260 : 195)) continue
    const busy = (x: number, y: number) => nodes.some(other => other !== node &&
      Math.abs(y-other.position.y) < 152 && x > other.position.x-155 &&
      x < other.position.x+(other.data.skill === 'analyze' ? 235 : 155))
    if (!final && !busy(node.position.x,node.position.y)) continue
    // On a compact row make room for a full tile. This avoids routing the
    // two sides of a hidden check through the previous and next captions.
    if (before && after && before.position.y===after.position.y && after.position.x>before.position.x &&
      before.data.skill!=='hitl' && after.data.skill!=='hitl') {
      const left=nodes.find(n=>n.id===before.id)!.position.x
      const right=nodes.find(n=>n.id===after.id)!.position.x
      const x=left+(before.data.skill==='analyze'?260:195)
      const shift=x+195-right
      if(shift>0) {
        for(const [j,other] of nodes.entries()) {
          if(other!==node && other.position.x>=right)
            nodes[j]={...other,position:{...other.position,x:other.position.x+shift}}
        }
        nodes[i]={...node,position:{x,y:node.position.y}}
        continue
      }
    }
    const x = before && after ? (before.position.x + after.position.x)/2 : origin.position.x-195
    let y = node.position.y
    while (busy(x,y)) y += 184
    nodes[i] = {...node,position:{x,y}}
  }
  // A later edit uses the recovered positions even if it disconnects or
  // moves the old neighbor. Just opening a project must not write a change.
  const draft = nodes.some((n,i)=>n!==graph.nodes[i]) ? {...graph,nodes} : graph
  return {nodes,edges,edgeCount:graph.edges.length,draft}
}

export type Diagram = ReturnType<typeof visibleWorkflow>
export type Port = { id: string; handle: 'in' | 'out' | 'model' }

// Portrait uses a different coordinate system only for display. Keep a single
// saved layout so changing screen size never writes a new version of the draft.
export const portraitSize = {width: 212, height: 68}
export const toPortrait = ({x,y}: XYPosition) => ({x:y * 1.5, y:x * .58})
export const fromPortrait = ({x,y}: XYPosition) => ({x:y / .58, y:x / 1.5})

export function hasInput({skill, text}: Block['data']) {
  return !isSource(skill) || (skill === 'stt' && text === '@recordings')
}

export function endPort(edge: Edge, nodes: Block[]): Port {
  const model = nodes.some(n => n.id === edge.source && n.data.skill === 'model')
  return { id: edge.target, handle: model ? 'model' : 'in' }
}

export function portPosition(node: Block, handle: Port['handle']) {
  const width = node.measured?.width ?? 82
  const height = node.measured?.height ?? 82
  if (node.sourcePosition === 'bottom') return {
    x: node.position.x + width / 2,
    y: node.position.y + (handle === 'out' ? height : 0),
  }
  const model = node.data.skill === 'model'
  return {
    x: node.position.x + (model || handle === 'model' ? width / 2 : handle === 'out' ? width : 0),
    y: node.position.y + (model ? 0 : handle === 'model' ? height : height / 2),
  }
}

// When a direct link would pass behind a tile in the same row, take it
// around the row so each branch still has its own selectable line.
export function bypass(nodes: Block[], source: string, target: string) {
  const a = nodes.find(n => n.id === source)
  const b = nodes.find(n => n.id === target)
  if (!a || !b || a.data.skill === 'model') return
  const vertical = a.sourcePosition === 'bottom'
  const along = vertical ? 'y' : 'x'
  const across = vertical ? 'x' : 'y'
  const from = portPosition(a,'out'), to = portPosition(b,'in')
  const start = from[along] + 5, end = to[along] - 5
  const u = from[across], v = to[across]
  if (Math.abs(u - v) > 190) return
  const obstacles = nodes.filter(node => {
    if (node === a || node === b) return false
    const center = node.position[along] + (vertical ? portraitSize.height : node.measured?.width ?? 82) / 2
    const offset = portPosition(node,'in')[across]
    return center > Math.min(start,end) && center < Math.max(start,end)
      && Math.abs(offset - (u + (v-u)*(center-start)/(end-start))) < (vertical ? 118 : 68)
  })
  if (!obstacles.length && start <= end) return
  const distance = vertical ? 136 : 91
  const lane = Math.min(Math.min(u,v) - (start > end ? distance : 22),
    ...obstacles.map(n => portPosition(n,'in')[across] - distance))
  const bend = Math.min(vertical ? 22 : 38, Math.abs(end-start)/5)
  const pair = (x:number,y:number) => vertical ? y+','+x : x+','+y
  const path = 'M'+pair(start,u)+' C'+pair(start+bend,u)+' '+pair(start+bend,lane)+' '+pair(start+2*bend,lane)
    +' L'+pair(end-2*bend,lane)+' C'+pair(end-bend,lane)+' '+pair(end-bend,v)+' '+pair(end,v)
  const middle = (start+end)/2
  return {path, x:vertical ? lane : middle, y:vertical ? middle : lane}
}

// All endpoints, including approval steps, use the same ids as the saved graph.
// An unfinished draft may contain loose ends, but never create a cycle.
export function planConnection(diagram: Diagram, fixed: Port, other: string, replaceId?: string) {
  const { nodes, edges } = diagram
  const from = fixed.handle === 'out' ? fixed.id : other
  const to = fixed.handle === 'out' ? other : fixed.id
  const a = nodes.find(n => n.id === from)
  const b = nodes.find(n => n.id === to)
  if (from === to || !a || !b || a.data.skill === 'output' || !hasInput(b.data)) return
  const model = a.data.skill === 'model'
  if (fixed.handle !== 'out' && (fixed.handle === 'model') !== model) return
  const rest = edges.filter(e => e.id !== replaceId)
  if (diagram.edgeCount >= 64 && !replaceId) return
  if (model && (b.data.skill !== 'analyze' || rest.some(e =>
    e.target === to && endPort(e, nodes).handle === 'model'))) return
  if (rest.some(e => e.source === from && e.target === to)) return
  const seen = new Set<string>()
  function reachesSource(id: string): boolean {
    if (seen.has(id)) return false
    seen.add(id)
    return id === from || rest.some(e => e.source === id && reachesSource(e.target))
  }
  if (reachesSource(to)) return
  const connection = wire(from, to)
  const handle: Port['handle'] = fixed.handle !== 'out' ? 'out' : model ? 'model' : 'in'
  return { connection, handle }
}

export function connectDraft(graph: Graph, connection: Edge, replaceId?: string): Graph {
  if (connection.id === replaceId) return graph
  return { ...graph, edges: replaceId
    ? graph.edges.map(edge => edge.id === replaceId ? connection : edge)
    : [...graph.edges, connection] }
}

// Manual placement is separate from the compiler's insertion commands. Even
// a model or review skill starts as a single, unconnected, editable tile.
export function addLooseSkill(graph: Graph, choice: Choice, drop?: XYPosition, vertical = false): Graph {
  if (graph.nodes.length >= 32) throw Error('This canvas supports 32 skills.')
  if (typeof choice !== 'string' && !validRecipe(choice)) throw Error('Invalid factory skill.')
  const skill = typeof choice === 'string' ? choice : choice.base ?? 'recipe'
  const {nodes} = visibleWorkflow(graph)
  const xs = nodes.map(n => n.position.x)
  const ys = nodes.map(n => n.position.y)
  const x = drop?.x ?? (!nodes.length ? 0 : vertical ? Math.max(...xs)+232 : (Math.min(...xs)+Math.max(...xs))/2)
  let y = drop?.y ?? (!nodes.length ? 0 : vertical ? Math.min(...ys) : Math.min(...ys)+184)
  // Leave enough room for the label if the requested location is occupied.
  while (nodes.some(n => Math.abs(y-n.position.y) < 154 &&
    x < n.position.x + (n.data.skill === 'analyze' ? 225 : 162) &&
    n.position.x < x + (skill === 'analyze' ? 225 : 162))) y += 184
  const tile = block(skill, x, y)
  tile.id = skill + '-' + crypto.randomUUID()
  if (typeof choice !== 'string') {
    const first = choice.steps[0]
    if ((skill === 'filter' && first?.op === 'keep') || (skill === 'limit' && first?.op === 'limit'))
      tile.data.text = first.value
    tile.data = {...tile.data, label:choice.name, recipe:choice}
  }
  return {nodes:[...graph.nodes,tile], edges:graph.edges}
}

function centerOffset({data, sourcePosition}: Block) {
  if (sourcePosition === 'bottom') return {x:portraitSize.width/2, y:portraitSize.height/2}
  return { x: data.skill === 'analyze' ? 92.5 : data.skill === 'model' ? 37 : 41,
    y: data.skill === 'model' ? 37 : 41 }
}

export function alignNode(nodes: Block[], id: string, position: XYPosition, zoom: number) {
  const node = nodes.find(n => n.id === id)
  const guides: Partial<XYPosition> = {}
  const aligned = { ...position }
  if (node) {
    const offset = centerOffset(node)
    for (const key of ['x', 'y'] as const) {
      let nearest = 6 / zoom
      for (const other of nodes) {
        if (other === node) continue
        const center = other.position[key] + centerOffset(other)[key]
        const gap = Math.abs(position[key] + offset[key] - center)
        if (gap < nearest) {
          nearest = gap
          guides[key] = center
          aligned[key] = center - offset[key]
        }
      }
    }
  }
  return { position: aligned, guides }
}

// Lay out visible dependency levels. A model belongs below its agent, not
// with the workflow's source documents.
export function tidyWorkflow(graph: Graph, diagram: Diagram): Graph {
  const positions = new Map<string, XYPosition>()
  const pending = new Set(diagram.nodes.filter(n => n.data.skill !== 'model').map(n => n.id))
  let x = 0
  while (pending.size) {
    const column = diagram.nodes.filter(n => pending.has(n.id) &&
      !diagram.edges.some(e => e.target === n.id && pending.has(e.source)))
    if (!column.length) return graph
    const gap = 200
    const rows: Block[] = []
    for (const node of column.sort((a,b) => a.position.y - b.position.y)) {
      pending.delete(node.id)
      rows.push(node)
      for (const model of diagram.nodes.filter(m => m.data.skill === 'model' && !positions.has(m.id)
        && diagram.edges.some(e => e.source === m.id && e.target === node.id))) {
        if (!rows.includes(model)) rows.push(model)
      }
    }
    rows.forEach((node, index) => {
      const offset = centerOffset(node)
      positions.set(node.id, { x: x - offset.x, y: (index - (rows.length - 1) / 2) * gap - offset.y })
    })
    x += column.some(n => n.data.skill === 'analyze') ? 310 : 254
  }
  let loose = 0
  for (const node of diagram.nodes) {
    if (!positions.has(node.id)) positions.set(node.id, { x, y: loose++ * 200 })
  }
  return { ...graph, nodes: graph.nodes.map(n => {
    const position = positions.get(n.id)
    return position ? { ...n, position } : n
  }) }
}
