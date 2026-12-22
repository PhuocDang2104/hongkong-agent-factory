import { useLanguage } from './language'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDownLeft, ChevronDown, ArrowUpRight, Blocks, Bot, Box, FileText, Layers, Maximize, Minus, Monitor, Play, Plus, RefreshCw, Workflow, Wrench, X } from 'lucide-react'
import { captions, combine, dragTargets, layout, neighbors, shortLabel, type GraphNode, type GraphPage, type Point } from './knowledgeMap'
import { explain, request } from './enterprise'
import './knowledge.css'

const terms: Record<string,string> = {
  Skill: 'Kỹ năng', Tool: 'Công cụ', Release: 'Bản phát hành', Desk: 'Vị trí', Run: 'Lần chạy',
  Source: 'Nguồn', Step: 'Bước', Owner: 'Người phụ trách', Context: 'Ngữ cảnh',
  REQUIRES: 'cần', ASSIGNED_TO: 'gán cho', USES: 'sử dụng', FEEDS: 'chuyển dữ liệu đến',
}
const kindName = (name: string, vi: boolean) => vi ? terms[name] ?? name : name

const symbols = { Agent:Bot, Skill:Blocks, Tool:Wrench, Workflow, Release:Layers }
const kinds = [...Object.keys(symbols), 'Desk', 'Run', 'Source', 'TestCase', 'Capability', 'Schema', 'Case', 'Step', 'StepRun', 'Owner', 'Claim', 'Context']
const icons = {...symbols, Desk:Monitor, Run:Play, Source:FileText}
const icon = (kind:string) => icons[kind as keyof typeof icons] ?? Box

function version(n:GraphNode) {
  return n.version != null && n.version !== '' ? ' · v' + String(n.version).replace(/^v/, '') : ''
}
const initial = {x:0,y:0,zoom:1}
const clamp = (min:number, n:number, max:number)=>Math.min(max,Math.max(min,n))

function Diagram({page, selected, focus, choose}:{page:GraphPage; selected:string; focus:string; choose:(id:string)=>void}) {
  const { vi, t } = useLanguage()
  const [points, position] = useState<Map<string,Point>>(() => new Map())
  const [camera, pan] = useState(initial)
  const [size, measure] = useState({width:0,height:0})
  const [hover, highlight] = useState('')
  const region = useRef<SVGSVGElement>(null)
  const drag = useRef<{start:Point; camera:typeof initial; id:string; moved:boolean; map:Map<string,Point>} | undefined>(undefined)
  const fingers=useRef(new Map<number,Point>())
  const active = hover || selected
  const nearby = neighbors(page.edges, active)
  const screen = new Map<string,Point>()
  const radii = new Map<string,number>()
  const degree = new Map<string,number>()
  for (const e of page.edges) {
    degree.set(e.source,(degree.get(e.source)??0)+1)
    degree.set(e.target,(degree.get(e.target)??0)+1)
  }
  for (const n of page.nodes) {
    const p=points.get(n.id)
    if (!p) continue
    screen.set(n.id,{x:camera.x+p.x*camera.zoom,y:camera.y+p.y*camera.zoom})
    const base = n.kind==='Agent'?11:n.kind==='Release'?6.5:8
    radii.set(n.id,clamp(5, (base+2*Math.sqrt(degree.get(n.id)??0))*Math.pow(camera.zoom,.22),18)
      + (n.id===active?3:0))
  }
  const names=new Map<string,number>()
  page.nodes.forEach(n=>names.set(n.label,(names.get(n.label)??0)+1))
  const visible=page.nodes.map(n=>{
    if(names.get(n.label)===1) return {...n,nickname:undefined}
    const record=n.kind==='StepRun'||n.kind==='Run'
    return record ? {...n,nickname:n.label+' · '+n.id.split(':')[1]?.slice(0,5)} : n
  })
  const labels=captions(visible,screen,radii,active,nearby,size.width,size.height)
  function fit(map:Map<string,Point>, {width,height}=size) {
    if (!width || !map.size) return
    const x=[...map.values()].map(p=>p.x), y=[...map.values()].map(p=>p.y)
    const padding=width<550?88:184
    const zoom = clamp(.035,Math.min((width-padding)/(Math.max(...x)-Math.min(...x)||1),
      (height-120)/(Math.max(...y)-Math.min(...y)||1)),1.6)
    pan({zoom,x:-(Math.min(...x)+Math.max(...x))*zoom/2,y:-(Math.min(...y)+Math.max(...y))*zoom/2})
  }
  useEffect(()=>{
    const element=region.current
    if (!element) return
    const resize=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect
      measure({width,height})
    })
    resize.observe(element)
    return ()=>resize.disconnect()
  },[])
  useEffect(()=>{
    if (!size.width || !size.height) return
    const map=layout(page,new Map(),focus,size.width/size.height)
    position(map)
    fit(map)
    highlight('')
    drag.current=undefined
  },[size,page,focus])
  function zoomBy(factor:number, x=0, y=0) {
    pan(c=>{
      const zoom=clamp(.035,c.zoom*factor,5)
      return {zoom,x:x+(c.x-x)*zoom/c.zoom,y:y+(c.y-y)*zoom/c.zoom}
    })
  }
  function start(e:PointerEvent<SVGSVGElement>) {
    if (e.button) return
    const start={x:e.clientX,y:e.clientY}
    fingers.current.set(e.pointerId,start)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (fingers.current.size>1) { drag.current=undefined; return }
    const id=(e.target as Element).closest('[data-node]')?.getAttribute('data-node') ?? ''
    drag.current={start,camera,id,moved:false,map:points}
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    const previous=fingers.current.get(e.pointerId)
    if (!previous) return
    fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(fingers.current.size===2) {
      const other=Array.from(fingers.current.entries()).find(([id])=>id!==e.pointerId)![1]
      const factor=Math.hypot(other.x-e.clientX,other.y-e.clientY)/Math.max(1,Math.hypot(other.x-previous.x,other.y-previous.y))
      const r=e.currentTarget.getBoundingClientRect()
      zoomBy(factor,(other.x+e.clientX-r.width)/2-r.x,(other.y+e.clientY-r.height)/2-r.y)
      return
    }
    const d=drag.current
    if(!d) return
    const dx=e.clientX-d.start.x, dy=e.clientY-d.start.y
    if(!d.moved && Math.hypot(dx,dy)<4) return
    d.moved=true
    if(!d.id) pan({...d.camera,x:d.camera.x+dx,y:d.camera.y+dy})
    else {
      highlight(d.id)
      position(dragTargets(d.map,page.edges,d.id,dx/d.camera.zoom,dy/d.camera.zoom))
    }
  }
  function stop(e:PointerEvent<SVGSVGElement>) {
    fingers.current.delete(e.pointerId)
    const d=drag.current
    if(d && !d.moved && e.type==='pointerup') choose(d.id)
    drag.current=undefined
    highlight('')
  }
  const colors = [ 'Agent','Workflow','Skill','Tool','Release','Other' ]
  return <div className="kg-map">
    <svg className="kg-space" aria-label={t('Sơ đồ phụ thuộc', 'Dependency graph')} role="group"
      onPointerDown={start} onPointerMove={move} onPointerCancel={stop} onPointerUp={stop}
      onWheel={e => {
        const r=e.currentTarget.getBoundingClientRect()
        zoomBy(Math.exp(-clamp(-.24,e.deltaY*.002,.24)), e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
      }} ref={region}>
      <defs>
        {colors.map(k=><radialGradient id={'kg-aura-'+k} key={k} data-kind={k}>
          <stop offset="0" stopColor="var(--node)" stopOpacity=".68"/>
          <stop offset=".35" stopColor="var(--node)" stopOpacity=".31"/>
          <stop offset="1" stopColor="var(--node)" stopOpacity="0"/>
        </radialGradient>)}
        <radialGradient id="kg-polish" cx=".32" cy=".16" r=".86">
          <stop offset="0" stopColor="white" stopOpacity=".32"/>
          <stop offset=".55" stopColor="white" stopOpacity="0"/>
          <stop offset="1" stopColor="#101427" stopOpacity=".14"/>
        </radialGradient>
        <marker id="kg-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0L7 3.5L0 7Z" fill="var(--thread)"/>
        </marker>
      </defs>
      <g transform={'translate('+size.width/2+' '+size.height/2+')'}>
        <g aria-hidden="true" pointerEvents="none">
          {page.edges.map((edge,i)=>{
            const a=screen.get(edge.source), b=screen.get(edge.target)
            if (!a||!b) return null
            const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
            const start=radii.get(edge.source)!+2,end=radii.get(edge.target)!+3
            if (len<start+end) return null
            const near=edge.source===active||edge.target===active
            const label=edge.type.toLowerCase().replaceAll('_',' ')
            const show=near && len>start+end+label.length*7+18 && (nearby.size<9 || len>225)
              && ![...screen].some(([id,p])=>{
                if(id===edge.source||id===edge.target) return false
                const x=(a.x+b.x)/2, y=(a.y+b.y)/2, offset=labels.get(id)
                return Math.hypot(p.x-x,p.y-y)<48 || (offset && Math.hypot(p.x+offset.x-x,p.y+offset.y-y)<76)
              })
            return <g key={i} className={'kg-link'+(near?' direct':'')} opacity={near?1:active ? .24:1}>
              <line x1={a.x+dx*start/len} y1={a.y+dy*start/len} x2={b.x-dx*end/len} y2={b.y-dy*end/len}
                markerEnd={near||camera.zoom>1.2?'url(#kg-arrow)':undefined}/>
              {show && <text className="kg-verb" textAnchor="middle" dominantBaseline="central"
                transform={'translate('+(a.x+b.x)/2+' '+(a.y+b.y)/2+') rotate('+(Math.atan2(dy,dx)*180/Math.PI+(dx<0?180:0))+')'}>{label}</text>}
            </g>
          })}
        </g>
        {visible.map(node=>{
          const p=screen.get(node.id), Symbol=icon(node.kind)
          if(!p) return null
          const current=selected===node.id, highlighted=active===node.id
          const r=radii.get(node.id)!, caption=labels.get(node.id)
          const core=colors.includes(node.kind)?node.kind:'Other'
          const glyph=core!=='Release' && (r>=9.4||highlighted)
          return <g key={node.id} data-node={node.id} data-kind={node.kind} aria-pressed={current}
            tabIndex={0} role="button" aria-label={kindName(node.kind, vi)+' '+node.label+version(node)}
            opacity={!active||nearby.has(node.id)?1:.32}
            onPointerEnter={()=>{if(!drag.current) highlight(node.id)}} onPointerLeave={()=>{if(!drag.current) highlight('')}}
            onFocus={()=>highlight(node.id)} onBlur={()=>highlight('')}
            onKeyDown={e=>{
              if (e.key==='Enter'||e.key===' ') { e.preventDefault(); choose(node.id) }
              if (e.key==='Escape') choose('')
            }}
            transform={'translate('+p.x+' '+p.y+')'}>
            <title>{node.label+version(node)}</title>
            <circle r={Math.max(15,r+4)} fill="transparent"/>
            <circle className="kg-radiance" r={r*(highlighted?5:3.7)} fill={'url(#kg-aura-'+core+')'}/>
            {(current||highlighted) && <circle r={r+5} fill="none" stroke="var(--node)" strokeWidth="1.4"/>}
            <circle r={r} fill="var(--node)"/>
            <circle r={r} fill="url(#kg-polish)"/>
            {glyph && <Symbol x={-r*.59} y={-r*.59} color="var(--mark)" size={r*1.18} strokeWidth={2.2}/>}
            {caption && <text x={caption.x} y={caption.y} dominantBaseline="central" textAnchor="middle">{shortLabel(node)}</text>}
          </g>
        })}
      </g>
    </svg>
    <div className="kg-zoom">
      <button aria-label={t('Phóng to', 'Zoom in')} onClick={()=>zoomBy(1.3)}><Plus/></button>
      <button aria-label={t('Thu nhỏ', 'Zoom out')} onClick={()=>zoomBy(.77)}><Minus/></button>
      <button aria-label={t('Vừa khung sơ đồ', 'Fit graph')} onClick={()=>fit(points)}><Maximize/></button>
    </div>
  </div>
}

function Details({node, choose, browser}:{node:GraphNode; choose:(id:string)=>void; browser?:GraphPage}) {
  const { vi, t } = useLanguage()
  const [remote, show] = useState<GraphPage>()
  const local = browser ?? remote
  const [error, fail] = useState('')
  useEffect(() => {
    if (browser) return
    const controller = new AbortController()
    request<GraphPage>('/graph?depth=1&focus='+encodeURIComponent(node.id), {signal:controller.signal})
      .then(show).catch(e => {if (!controller.signal.aborted) fail(explain(e))})
    return () => controller.abort()
  }, [node.id, browser])
  const Symbol = icon(node.kind)
  function related(n:GraphNode) {
    const Glyph=icon(n.kind)
    const record=['StepRun','Run','Claim'].includes(n.kind)
    const name=record?n.label+' · '+n.id.split(':')[1]?.slice(0,6):n.nickname??n.label
    return <span className="kg-related" data-kind={n.kind} title={n.id}><Glyph/>{name}</span>
  }
  const list = (title:string,nodes:GraphNode[]) => <details className="kg-relation">
    <summary>{title} · {nodes.length}<ChevronDown/></summary>
    {nodes.length === 0 && <p>{t('Không có kết quả trong phạm vi này', 'None in scope')}</p>}
    {nodes.map(n=><button key={n.id} onClick={()=>choose(n.id)}>{related(n)}<ArrowUpRight/></button>)}
  </details>
  const links=local?.edges.filter(e=>e.source===node.id||e.target===node.id) ?? []
  return <section className="kg-detail" aria-label={t('Chi tiết nút', 'Node details')}>
    <div className="kg-label" data-kind={node.kind}><Symbol/> {kindName(node.kind, vi)}{version(node)}
      <button aria-label={t('Đóng chi tiết nút', 'Close node details')} onClick={() => choose('')}><X/></button>
    </div>
    <h2>{node.label}</h2>
    {node.revoked && <strong>{t('Đã thu hồi', 'Revoked')}</strong>}
    <p>{node.description}</p>
    <code>{node.id}</code>
    {error && <p role="alert">{error}</p>}
    {local && <>
      {!browser && list(t('Ảnh hưởng khi thu hồi', 'Revocation impact'), local.impact)}
      {!browser && list(t('Được dùng bởi', 'Used by'), local.usage)}
      <details className="kg-relation" open>
        <summary>{t('Quan hệ ·', 'Relationships ·')} {links.length}{local.more?'+':''}<ChevronDown/></summary>
        {links.length===0 && <p>{t('Chưa có kết nối', 'No visible connections')}</p>}
        {links.map((e,i)=>{
          const from=e.source===node.id
          const next=from?e.target:e.source
          const target=local.nodes.find(n=>n.id===next)
          return <button key={i} onClick={()=>choose(next)}>
            <span>{target?related(target):next}
              <small>{from?<ArrowUpRight aria-label={t('Chiều đi', 'Outgoing')}/>:<ArrowDownLeft aria-label={t('Chiều đến', 'Incoming')}/>}
                {from?t('Đi', 'Out'):t('Đến', 'In')} · {vi && terms[e.type] || e.type.toLowerCase().replaceAll('_',' ')}</small>
            </span>
          </button>
        })}
      </details>
    </>}
  </section>
}

// The standalone browser build has no permission to query the enterprise graph.
export function BrowserGraph({page}:{page:GraphPage}) {
  const { t } = useLanguage()
  const [selected, select] = useState('')
  const current = page.nodes.find(n => n.id === selected)
  return <div className="kg-view">
    <div className="kg-content">
      {page.nodes.length > 0
        ? <Diagram page={page} selected={current?.id ?? ''} focus="" choose={select}/>
        : <div className="kg-empty" role="status">{t('Không tìm thấy agent phù hợp.', 'No matching agents.')}</div>}
      {current && <Details key={current.id} node={current} choose={select} browser={page}/>}
    </div>
  </div>
}

export function KnowledgeGraph({filter}:{filter:string}) {
  const { vi, t } = useLanguage()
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
      <div className="switch-mode" role="group" aria-label={t('Phạm vi sơ đồ', 'Graph scope')}>
        <button aria-pressed={!scope} onClick={() => focus('')}>{t('Toàn bộ sơ đồ', 'Global Graph')}</button>
        <button aria-pressed={!!scope} disabled={!current} title={t('Chọn một nút trước', 'Select a node first')} onClick={() => focus(current?.id ?? '')}>{t('Sơ đồ liên quan', 'Local Graph')}</button>
      </div>
      <span className="flex"/>
      <select aria-label={t('Loại nút', 'Node type')} value={kind} onChange={e => {select(undefined); setKind(e.target.value)}}>
        <option value="">{t('Tất cả các loại', 'All types')}</option>
        {kinds.map(k => <option key={k} value={k}>{kindName(k, vi)}</option>)}
      </select>
      <label>{t('Độ sâu', 'Depth')} <input type="range" aria-label={t('Độ sâu', 'Depth')} min="1" max="4" value={depth} onChange={e => setDepth(+e.target.value)}/> {depth}</label>
    </div>
    <div className="kg-content">
      {page && page.nodes.length > 0 && <Diagram page={page} selected={current?.id ?? ''} focus={scope} choose={choose}/>}
      {current && <Details key={current.id} node={current} choose={id => { if (!id) focus(''); choose(id) }}/>}
      {!page?.nodes.length && <div className="kg-empty" role="status">{loading ? t('Đang tải sơ đồ…', 'Loading graph…') : error || t('Không có nút phù hợp trong không gian làm việc.', 'No matching nodes in your workspace.')}</div>}
    </div>
    <div className="kg-bottom">
      {Object.entries(symbols).map(([k,Symbol]) => <button data-kind={k} aria-pressed={k===kind} key={k} onClick={() => {select(undefined);setKind(k===kind?'':k)}}><Symbol/>{kindName(k, vi)}</button>)}
      <span className="flex"/>
      {page && <span title={page.as_of}>{page.source} · {page.nodes.length} {t('nút', 'nodes')}{page.pending?' · '+page.pending+t(' đang chờ', ' pending'):''}</span>}
      {page && !error && <button aria-label={t('Làm mới sơ đồ', 'Refresh graph')} disabled={loading} onClick={() => {
        select(undefined)
        advance(0)
        refresh(retry+1)
      }}><RefreshCw/></button>}
      {error ? <button onClick={() => refresh(retry+1)}>{t('Thử lại', 'Retry')}</button> : page?.more &&
        <button disabled={loading} onClick={() => advance(offset+pageSize)}>{loading?t('Đang tải…', 'Loading…'):t('Tải thêm', 'Load more')}</button>}
    </div>
  </div>
}
