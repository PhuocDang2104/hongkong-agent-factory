export type GraphNode = {
  id:string; label:string; kind:string; version?:string|number; description?:string; revoked?:boolean
}
export type Link = {source:string; target:string; type:string}
export type GraphPage = {
  nodes:GraphNode[]; edges:Link[]; more:boolean; source:string; as_of:string; pending:number
  usage:GraphNode[]; impact:GraphNode[]
}
export type Point = {x:number; y:number}

function unique<T>(items:T[], key:(item:T) => string) {
  return Array.from(new Map(items.map(item => [key(item), item])).values())
}
export function combine(old:GraphPage | undefined, page:GraphPage) {
  if (!old) return page
  return {
    ...page,
    nodes:unique(old.nodes.concat(page.nodes), n => n.id),
    edges:unique(old.edges.concat(page.edges), e => JSON.stringify([e.source, e.type, e.target])),
  }
}

// A bounded force simulation for a single visible region. Reuse existing coordinates on pagination.
// No random seeds or animation loop. Pan, zoom and individual drags never restart the simulation.
export function layout(page:GraphPage, prior:Map<string, Point> = new Map(), center?:string, aspect=1) {
  const points = new Map(page.nodes.map(({id}, i) => {
    const angle = i * 2.399963
    const radius = 61 * Math.sqrt(i + 1)
    const p = prior.get(id)
    return [id, id === center ? {x:0, y:0} : p ? {...p} : {x:radius*Math.cos(angle), y:radius*Math.sin(angle)}]
  }))
  const hub = center ? points.get(center) : undefined
  const nodes = Array.from(points.values())
  const edges = page.edges.map(e => [points.get(e.source), points.get(e.target)])
  const steps = Math.max(12, Math.min(110, Math.floor(600000 / (nodes.length ** 2 || 1))))
  for (let step=0; step<steps; step++) {
    const heat = 1 - step / steps
    function move(a:Point, b:Point, strength:number) {
      const dx = a.x - b.x || .01
      const dy = a.y - b.y || .01
      const distance = Math.hypot(dx, dy)
      const force = strength
        ? (144 - distance) * strength
        : Math.max((110 - distance) * .22, 6200 / (distance * distance))
      const scale = Math.max(-18, Math.min(18, force)) * heat / distance
      if (a !== hub) { a.x += dx * scale; a.y += dy * scale }
      if (b !== hub) { b.x -= dx * scale; b.y -= dy * scale }
    }
    nodes.forEach((p,i) => {
      p.x *= 1 - .012 * heat
      p.y *= 1 - .012 * heat
      for (let j=0; j<i; j++) move(p, nodes[j], 0)
    })
    for (const [a,b] of edges) if (a && b && a !== b) move(a,b,.085)
  }
  // Circular force fields waste the sides of a landscape viewport. Adapt the horizontal
  // spacing, then resolve collisions with the label as well as the glyph.
  const stretch = Math.min(1.9, Math.max(.8, aspect))
  for (const p of nodes) p.x *= stretch
  for (let pass=0; pass<Math.min(16, steps); pass++) {
    nodes.forEach((a,i) => {
      for (let j=0; j<i; j++) {
        const b=nodes[j]
        const dx=a.x-b.x, dy=a.y-b.y
        const x=137-Math.abs(dx), y=71-Math.abs(dy)
        if (x<=0 || y<=0) continue
        const axis = x<y*stretch?'x':'y'
        const shift = axis==='x' ? Math.sign(dx || 1)*x : Math.sign(dy || 1)*y
        if (a!==hub) a[axis] += shift*(b===hub?1:.5)
        if (b!==hub) b[axis] -= shift*(a===hub?1:.5)
      }
    })
  }
  return points
}

export function neighbors(edges:Link[], id:string) {
  const visible = new Set([id])
  for (const edge of edges) {
    if (edge.source === id) visible.add(edge.target)
    if (edge.target === id) visible.add(edge.source)
  }
  return visible
}
