import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Blocks, Bot, Box, FileText, Layers, Maximize, Minus, Monitor, Network, Play, Plus, RefreshCw, Workflow, Wrench, X } from 'lucide-react'
import { combine, layout, neighbors, type GraphNode, type GraphPage, type Point } from './knowledgeMap'
import { explain, request } from './enterprise'
import { enterpriseEnabled } from './deployment'
import './knowledge.css'

const symbols = { Agent:Bot, Skill:Blocks, Tool:Wrench, Workflow }
const kinds = [...Object.keys(symbols), 'Release', 'Desk', 'Run', 'Source', 'TestCase', 'Capability', 'Schema']
const icons = {...symbols, Release:Layers, Desk:Monitor, Run:Play, Source:FileText}
const icon = (kind:string) => icons[kind as keyof typeof icons] ?? Box

export function GraphToggle({enabled, switchTo}:{enabled:boolean; switchTo:() => void}) {
  if (!enterpriseEnabled) return null
  return <button className="kg-toggle" aria-pressed={enabled} onClick={switchTo}><Network/>Graph</button>
}
function version(n:GraphNode) {
  return n.version != null && n.version !== '' ? ' · v' + String(n.version).replace(/^v/, '') : ''
}
const initial = {x:0,y:0,zoom:1}

function Diagram({page, selected, focus, choose}:{page:GraphPage; selected:string; focus:string; choose:(id:string)=>void}) {
  const [points, position] = useState<Map<string,Point>>(() => new Map())
  const [camera, pan] = useState(initial)
  const [hover, highlight] = useState('')
  const region = useRef<SVGSVGElement>(null)
  const drag = useRef<{start:Point; point:Point; id:string; moved:boolean}|undefined>(undefined)
  const nearby = neighbors(page.edges, hover || selected)

  function fit(map:Map<string,Point>) {
    const bounds = region.current?.getBoundingClientRect()
    if (!bounds || !map.size) return
    const x = [...map.values()].map(p => p.x)
    const y = [...map.values()].map(p => p.y)
    const zoom = Math.min(1.4, bounds.width/(Math.max(...x)-Math.min(...x)+154), bounds.height/(Math.max(...y)-Math.min(...y)+136))
    pan({ zoom, x:-(Math.min(...x)+Math.max(...x))*zoom/2, y:-(Math.min(...y)+Math.max(...y))*zoom/2 })
  }
  useEffect(() => {
    const bounds = region.current?.getBoundingClientRect()
    const map = layout(page, points, focus, bounds?.height ? bounds.width/bounds.height : 1)
    position(map)
    const resize = new ResizeObserver(() => fit(map))
    if (region.current) resize.observe(region.current)
    return () => resize.disconnect()
  }, [page, focus])

  function zoomBy(factor:number, x=0, y=0) {
    pan(c => {
      const zoom = Math.max(.1, Math.min(4, c.zoom*factor))
      return {zoom, x:x+(c.x-x)*zoom/c.zoom, y:y+(c.y-y)*zoom/c.zoom}
    })
  }
  function start(e:PointerEvent<SVGSVGElement>) {
    if (e.button || !e.isPrimary) return
    const id = (e.target as Element).closest('[data-node]')?.getAttribute('data-node') ?? ''
    const point = points.get(id) ?? camera
    drag.current = {start:{x:e.clientX, y:e.clientY}, point, id, moved:false}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || !e.isPrimary) return
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y
    if (!d.moved && Math.hypot(dx,dy)<4) return
    d.moved = true
    if (!d.id) pan({...camera, x:d.point.x+dx, y:d.point.y+dy})
    else position(new Map(points).set(d.id, {x:d.point.x+dx/camera.zoom, y:d.point.y+dy/camera.zoom}))
  }
  return <div className="kg-map">
    <svg className="kg-space" aria-label="Dependency graph" role="group"
      onPointerDown={start} onPointerMove={move} onPointerCancel={() => drag.current=undefined}
      onPointerUp={e => {
        if (!e.isPrimary) return
        if (drag.current && !drag.current.moved) choose(drag.current.id)
        drag.current = undefined
      }}
      onWheel={e => {
        const r = e.currentTarget.getBoundingClientRect()
        zoomBy(e.deltaY>0 ? .88 : 1.14, e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
      }} ref={region}>
      <defs>
        <marker id="kg-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0L8 4L0 8Z" fill="var(--sub)"/>
        </marker>
      </defs>
      <svg x="50%" y="50%" overflow="visible">
        <g transform={'translate('+camera.x+' '+camera.y+') scale('+camera.zoom+')'}>
          {page.edges.map((edge,i) => {
            const a=points.get(edge.source), b=points.get(edge.target)
            if (!a || !b) return null
            const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy)
            if (len<42) return null
            const near = [edge.source,edge.target].includes(hover || selected)
            return <line key={i} x1={a.x+dx*18/len} y1={a.y+dy*18/len} x2={b.x-dx*22/len} y2={b.y-dy*22/len}
              stroke={near ? 'var(--primary)' : 'var(--sub)'} strokeWidth={near?2.3:1.5} markerEnd="url(#kg-arrow)"
              opacity={near?1:(hover || selected) ? .26 : .54}>
              <title>{edge.type}</title>
            </line>
          })}
          {page.nodes.map(node => {
            const point=points.get(node.id), Symbol=icon(node.kind)
            if (!point) return null
            const current=selected===node.id
            return <g key={node.id} data-node={node.id} data-kind={node.kind} aria-pressed={current}
              tabIndex={0} role="button" aria-label={node.kind+' '+node.label+version(node)}
              opacity={!(hover || selected) || nearby.has(node.id) ? 1 : .48}
              onPointerEnter={() => highlight(node.id)} onPointerLeave={() => highlight('')}
              onFocus={() => highlight(node.id)} onBlur={() => highlight('')}
              onKeyDown={e => { if (e.key==='Enter'||e.key===' ') { e.preventDefault(); choose(node.id) } }}
              transform={'translate('+point.x+' '+point.y+')'}>
              <title>{node.label+version(node)}</title>
              <circle r="22" className="kg-halo"/>
              <circle r="17" fill="var(--node)" stroke="var(--surface)" strokeWidth="2"/>
              <Symbol x="-9" y="-9" color="white" size="18"/>
              <text y="34" textAnchor="middle">{node.label.length>17?node.label.slice(0,16)+'…':node.label}</text>
            </g>
          })}
        </g>
      </svg>
    </svg>
    <div className="kg-zoom">
      <button aria-label="Zoom in" onClick={() => zoomBy(1.3)}><Plus/></button>
      <button aria-label="Zoom out" onClick={() => zoomBy(.77)}><Minus/></button>
      <button aria-label="Fit graph" onClick={() => fit(points)}><Maximize/></button>
    </div>
  </div>
}

function Details({node, choose}:{node:GraphNode; choose:(id:string)=>void}) {
  const [local, show] = useState<GraphPage>()
  const [error, fail] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    request<GraphPage>('/graph?depth=1&focus='+encodeURIComponent(node.id), {signal:controller.signal})
      .then(show).catch(e => {if (!controller.signal.aborted) fail(explain(e))})
    return () => controller.abort()
  }, [node.id])
  const Symbol = icon(node.kind)
  const list = (title:string, nodes:GraphNode[]) => <div>
    <h3>{title} · {nodes.length}</h3>
    {nodes.length === 0 && <p>None in scope</p>}
    {nodes.map(n => <button key={n.id} onClick={() => choose(n.id)}>{n.label}{version(n)} <ArrowUpRight/></button>)}
  </div>
  return <section className="kg-detail" aria-label="Node details">
    <div className="kg-label" data-kind={node.kind}><Symbol/> {node.kind}{version(node)}
      <button aria-label="Close node details" onClick={() => choose('')}><X/></button>
    </div>
    <h2>{node.label}</h2>
    {node.revoked && <strong>Revoked</strong>}
    <p>{node.description}</p>
    <code>{node.id}</code>
    {error && <p role="alert">{error}</p>}
    {local && <>
      <div>
        <h3>Dependencies</h3>
        {local.edges.filter(e=>e.source===node.id||e.target===node.id).map((e,i) => {
          const from = e.source===node.id
          const next = from ? e.target : e.source
          return <button key={i} onClick={() => choose(next)}>
            {from?<ArrowUpRight aria-label="Outgoing"/>:<ArrowDownRight aria-label="Incoming"/>}
            <span><small>{from?'Out':'In'} · {e.type}</small>
              {local.nodes.find(n=>n.id===next)?.label ?? next}
            </span>
          </button>
        })}
      </div>
      {list('Used by', local.usage)}
      {list('Revocation impact', local.impact)}
    </>}
  </section>
}

export function KnowledgeGraph({filter}:{filter:string}) {
  const [pageSize, resize] = useState(() => innerWidth<640 ? 12 : 36)
  useEffect(() => {
    const mobile = matchMedia('(max-width:639px)')
    const resized = () => resize(mobile.matches?12:36)
    mobile.addEventListener('change',resized)
    return () => mobile.removeEventListener('change',resized)
  }, [])
  const [page, update] = useState<GraphPage>()
  const [selected, select] = useState<GraphNode>()
  const [scope, focus] = useState('')
  const [depth, setDepth] = useState(2)
  const [kind, setKind] = useState('')
  const [offset, advance] = useState(0)
  const [loading, wait] = useState(true)
  const [error, fail] = useState('')
  const [retry, refresh] = useState(0)
  useEffect(() => { select(undefined) }, [filter])
  const params = new URLSearchParams({limit:String(pageSize), depth:String(depth)})
  if (scope) params.set('focus', scope)
  if (kind) params.set('kind', kind)
  if (filter.trim()) params.set('q', filter.trim())
  const path = '/graph?' + params
  useEffect(() => {
    advance(0)
    update(undefined)
  }, [path])
  useEffect(() => {
    const controller = new AbortController()
    wait(true)
    fail('')
    const timer = setTimeout(() => {
      request<GraphPage>(path+'&offset='+offset, {signal:controller.signal}).then(result => {
        if (!controller.signal.aborted) update(prev => combine(offset ? prev : undefined,result))
      }).catch(e => {
        if (!controller.signal.aborted) fail(explain(e))
      }).finally(() => { if (!controller.signal.aborted) wait(false) })
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [path, offset, retry])
  function choose(id:string) {
    if (!id) focus('')
    const node = page?.nodes.find(n => n.id===id)
    select(node)
    if (id && (scope || !node)) {
      focus(id)
      setKind('')
    }
  }
  const current = selected ?? page?.nodes.find(n => n.id===scope)
  return <div className="kg-view">
    <div className="kg-controls">
      <div className="switch-mode" role="group" aria-label="Graph scope">
        <button aria-pressed={!scope} onClick={() => focus('')}>Global Graph</button>
        <button aria-pressed={!!scope} disabled={!current} title="Select a node first" onClick={() => focus(current?.id ?? '')}>Local Graph</button>
      </div>
      <span className="flex"/>
      <select aria-label="Node type" value={kind} onChange={e => {select(undefined); setKind(e.target.value)}}>
        <option value="">All types</option>
        {kinds.map(k => <option key={k}>{k}</option>)}
      </select>
      <label>Depth <input type="range" aria-label="Depth" min="1" max="4" value={depth} onChange={e => setDepth(+e.target.value)}/> {depth}</label>
    </div>
    <div className="kg-content">
      {page && page.nodes.length > 0 && <Diagram page={page} selected={current?.id ?? ''} focus={scope} choose={choose}/>}
      {current && <Details key={current.id} node={current} choose={id => { if (!id) focus(''); choose(id) }}/>}
      {!page?.nodes.length && <div className="kg-empty" role="status">{loading ? 'Loading graph…' : error || 'No matching nodes in your workspace.'}</div>}
    </div>
    <div className="kg-bottom">
      {Object.entries(symbols).map(([k,Symbol]) => <button data-kind={k} aria-pressed={k===kind} key={k} onClick={() => {select(undefined);setKind(k===kind?'':k)}}><Symbol/>{k}</button>)}
      <span className="flex"/>
      {page && <span title={page.as_of}>{page.source} · {page.nodes.length} nodes{page.pending?' · '+page.pending+' pending':''}</span>}
      {page && !error && <button aria-label="Refresh graph" disabled={loading} onClick={() => {
        select(undefined)
        advance(0)
        refresh(retry+1)
      }}><RefreshCw/></button>}
      {error ? <button onClick={() => refresh(retry+1)}>Retry</button> : page?.more &&
        <button disabled={loading} onClick={() => advance(offset+pageSize)}>{loading?'Loading…':'Load more'}</button>}
    </div>
  </div>
}
