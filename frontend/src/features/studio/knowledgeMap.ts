export type GraphNode = {
  id:string; label:string; nickname?:string; kind:string; version?:string|number; description?:string; revoked?:boolean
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

// Seed adjacent nodes in the same sector before relaxing the springs. Keep the
// same ordering across renders, so unrelated application events never reshuffle a map.
export function layout(page:GraphPage, prior:Map<string,Point> = new Map(), center?:string, aspect=1) {
  const graph = new Map(page.nodes.map(n=>[n.id,new Set<string>()]))
  for (const edge of page.edges) {
    graph.get(edge.source)?.add(edge.target)
    graph.get(edge.target)?.add(edge.source)
  }
  const points = new Map<string,Point>()
  const visit = (id:string, origin:Point, angle:number, span:number) => {
    if (points.has(id) || !graph.has(id)) return
    points.set(id, id===center ? {x:0,y:0} : {...(prior.get(id) ?? origin)})
    const children = Array.from(graph.get(id)!).filter(k=>!points.has(k))
    children.forEach((child,i) => {
      const a = angle + ((i+.5)/children.length-.5)*span
      visit(child, {x:origin.x+110*Math.cos(a),y:origin.y+110*Math.sin(a)}, a, Math.PI*1.32)
    })
  }
  const roots = Array.from(graph.keys()).sort((a,b)=>graph.get(b)!.size-graph.get(a)!.size)
  if (center) visit(center,{x:0,y:0},0,Math.PI*2)
  let groups=0
  for (const root of roots) {
    if (points.has(root)) continue
    const a=groups*2.399963, r=150*Math.sqrt(groups++)
    visit(root,{x:r*Math.cos(a),y:r*Math.sin(a)},a, Math.PI*2)
  }
  const nodes = [...points.values()], hub = center ? points.get(center) : null
  const wires = page.edges.map(e=>[points.get(e.source),points.get(e.target)])
  const stretch = Math.min(2.4,Math.max(.55,aspect))
  const steps = Math.max(4,Math.min(160,Math.floor(1800000 / (nodes.length**2 || 1))))
  for (let step=0;step<steps;step++) {
    const heat = 1-step/steps
    const force = (a:Point,b:Point,link:boolean) => {
      const dx=a.x-b.x||.01, dy=a.y-b.y||.01, dist=Math.hypot(dx,dy)
      const push = link ? (94-dist)*.115 : Math.max(6000/(dist*dist), (96-dist)*.28)
      const k=Math.max(-19,Math.min(19,push))*heat/dist
      if (a!==hub) { a.x+=dx*k; a.y+=dy*k }
      if (b!==hub) { b.x-=dx*k; b.y-=dy*k }
    }
    for (let i=0;i<nodes.length;i++) {
      const p=nodes[i]
      p.x*=1-.011*heat/stretch
      p.y*=1-.011*heat*stretch
      for (let j=0;j<i;j++) force(p,nodes[j],false)
    }
    for (const [a,b] of wires) if (a && b && a!==b) force(a,b,true)
  }
  const xs=nodes.map(n=>n.x), ys=nodes.map(n=>n.y)
  const ratio=(Math.max(...xs)-Math.min(...xs))/(Math.max(...ys)-Math.min(...ys)||1)
  const scale=Math.min(2.35,Math.max(.45,stretch/(ratio || 1)))
  for (const n of nodes) { n.x*=Math.max(1,scale); n.y/=Math.min(1,scale) }
  return points
}

export function dragTargets(points:Map<string,Point>, edges:Link[], id:string, dx:number, dy:number) {
  const near = neighbors(edges,id)
  const second = new Set<string>()
  for (const edge of edges) {
    if (near.has(edge.source)) second.add(edge.target)
    if (near.has(edge.target)) second.add(edge.source)
  }
  const next=new Map(points)
  for (const [key,p] of points) {
    const k=key===id?1:near.has(key) ? .32 : second.has(key) ? .09 : 0
    if(k) next.set(key,{x:p.x+k*dx,y:p.y+k*dy})
  }
  return next
}

export function shortLabel(node:GraphNode) {
  const title=(node.nickname ?? node.label).replace('Supplier Status Tracker','Supplier Tracker')
    .replace('Web Knowledge Monitor','Web Monitor').replace('Next-Step Nudger','Nudger')
  return title.length>24 ? title.slice(0,23)+'…' : title
}

// Labels are laid out in screen pixels independently from the viewport transform.
// Prefer a name below each dot, and suppress low priority labels at distant zooms.
export function captions(nodes:GraphNode[], screen:Map<string,Point>, radii:Map<string,number>,
                         focus:string, nearby:Set<string>, width:number, height:number) {
  const taken:{x:number;y:number;w:number;h:number}[]=[]
  const labels = new Map<string, Point>()
  const ranked = [...nodes].sort((a,b)=>score(b.id)-score(a.id))
  function score(id:string) {
    return (id===focus?200:nearby.has(id)?100:0)+(radii.get(id)??0)
  }
  screen.forEach((p,id)=>{
    const r=(radii.get(id)??8)+3
    taken.push({...p,w:r,h:r})
  })
  for(const node of ranked) {
    const p=screen.get(node.id)
    if(!p) continue
    const w=shortLabel(node).length*3.35+4, h=9, r=(radii.get(node.id)??8)+13
    const offsets=[[0,r],[0,-r],[w+r-6,0],[-w-r+6,0]]
    for(const [dx,dy] of offsets) {
      const x=p.x+dx, y=p.y+dy
      if (Math.abs(x)+w>=width/2 || Math.abs(y)+h>=height/2) continue
      if (taken.some(b=>Math.abs(b.x-x)<w+b.w && Math.abs(b.y-y)<h+b.h)) continue
      taken.push({x,y,w,h})
      labels.set(node.id,{x:dx,y:dy})
      break
    }
  }
  return labels
}

export function neighbors(edges:Link[], id:string) {
  const visible = new Set([id])
  for (const edge of edges) {
    if (edge.source === id) visible.add(edge.target)
    if (edge.target === id) visible.add(edge.source)
  }
  return visible
}
