import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Background, BaseEdge, getBezierPath, Handle, MarkerType, Position, ReactFlow,
  type Edge, type EdgeProps, type Node, type NodeProps, type ReactFlowInstance, type XYPosition,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Activity, ArrowUpRight, Check, CirclePlay, FileCheck2, LoaderCircle, MailOpen,
  Maximize, Minus, Plus, RotateCcw, Settings2, Table2, X,
} from 'lucide-react'
import { approvalType, SkillPicker } from './SkillPicker'
import { SymbolIcon } from './SymbolIcon'
import { useLanguage } from '../language'
import { supplierBlocks, supplierLayout, type Block } from './flow'
import type { Command, Config, NodeId, NodePositions, ReviewStep, Tracker } from './types'
import './SupplierCanvas.css'

type Props = {
  config: Config
  onConfig: (c: Config) => void
  skills:boolean
  closeSkills:()=>void
  onTask:()=>void
  positions: NodePositions
  onPositions: (p: NodePositions) => void
  state: Tracker
  busy: boolean
  reading: boolean
  onCommand: (c: Command) => void
  onSheet: () => void
  onGmail: () => void
  onActivity: () => void
  onSettings: () => void
  locked: boolean
}

type Tile = Node<{
  id: NodeId; block: Block; stacked: boolean; pill: boolean
  inputs: NodeId[]; output: boolean; done: boolean; current: boolean
  notice: string; order: number; pulse: boolean; open: () => void
  attach?:()=>void; choosing:boolean; attached:boolean
  gate?: {status:'locked'|'waiting'|'approved'|'declined'; label:string}
}, 'supplier'>

function SupplierTile({ data, dragging }: NodeProps<Tile>) {
  const { id, block, stacked, pill, inputs, output, current, done, notice } = data
  const accent = {
    ariba: '#0578ca', risk: '#8654e6', suppliers: '#009686', mail: '#2477e7',
    summary:'#0962df', extract: '#107cdf', join: '#01938c', filter: '#3260de', sheet: '#089a60',
    ready: '#cb7100', gmail: '#dd4735', approve: '#7351db', send: '#2854e9',
  }[id]
  return <div
    className={'supplier-tile' + (pill ? ' pill' : '') + (current ? ' current' : '') +
      (done ? ' done' : '') + (dragging ? ' dragging' : '') + (data.pulse ? ' pulse' : '')}
    data-node={id} data-target={!!data.attach && data.choosing} data-attached={data.attached}
    onDragOver={e=>{
      if(!data.attach||!e.dataTransfer.types.includes(approvalType))return
      e.preventDefault()
      e.dataTransfer.dropEffect='copy'
      e.currentTarget.classList.add('drop-hitl')
    }}
    onDragLeave={e=>{if(!(e.relatedTarget instanceof Element && e.currentTarget.contains(e.relatedTarget)))e.currentTarget.classList.remove('drop-hitl')}}
    onDrop={e=>{
      e.preventDefault()
      e.currentTarget.classList.remove('drop-hitl')
      if(e.dataTransfer.getData(approvalType)==='hitl')data.attach?.()
    }}
    style={{ '--tint': accent, '--lag': data.order * 125 + 'ms' } as CSSProperties}
    role="button" tabIndex={0}
    aria-label={[block.title, block.subtitle, notice,data.gate && 'HITL '+data.gate.label].filter(Boolean).join(' · ')}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        data.open()
      }
    }}
  >
    {inputs.map((source,i)=>{
      const offset = (i+1)*100/(inputs.length+1)+'%'
      return <Handle key={source} id={source} type="target" position={stacked ? Position.Top : Position.Left}
        style={stacked ? {left:offset} : {top:offset}}/>
    })}
    <span className="supplier-symbol">
      <SymbolIcon id={id}/>
      {block.skill && <img src="/vnpt-ai.svg#symbol" alt="VNPT AI" draggable={false}/>}
    </span>
    <span className="supplier-caption">
      <strong>{block.title}</strong>
      <small>{block.subtitle}</small>
    </span>
    {done && <span className="supplier-tick"><Check strokeWidth={3}/></span>}
    {data.gate && <span className="supplier-gate" data-state={data.gate.status}>
      <Plus/> HITL · {data.gate.label}
    </span>}
    {notice && <span className="supplier-notice"><SymbolIcon id={id}/>{notice}<ArrowUpRight/></span>}
    {output && <Handle type="source" position={stacked ? Position.Bottom : Position.Right}/>}
  </div>
}

const nodeTypes = { supplier: SupplierTile }
// Keep the arrow on a solid path. Only the overlay moves, so the head stays
// the same size and direction during playback and while dragging.
function SupplierEdge(props: EdgeProps) {
  const [path] = getBezierPath(props)
  return <>
    <BaseEdge path={path} markerEnd={props.markerEnd} style={props.style}/>
    <path className="supplier-signal" d={path} style={{animationDelay:props.style?.animationDelay}}/>
  </>
}
const edgeTypes = { supplier: SupplierEdge }
type Board = ReactFlowInstance<Tile, Edge>
function frame(nodes: Tile[], width: number, height: number, stacked: boolean) {
  const left = Math.min(...nodes.map(n => n.position.x)) - (stacked ? 34 : 54)
  const right = Math.max(...nodes.map(n => n.position.x + (n.width || 0))) + (stacked ? 34 : 54)
  const top = Math.min(...nodes.map(n => n.position.y)) - 14
  const bottom = Math.max(...nodes.map(n => n.position.y + (n.height || 0))) + (stacked ? 14 : 68)
  const zoom = Math.max(0.15, Math.min(1.24, width / (right - left), height / (bottom - top)))
  return { x: (width - (right + left) * zoom) / 2, y: (height - (bottom + top) * zoom) / 2, zoom }
}

export function SupplierCanvas({
  config, onConfig, state, busy, reading, locked, onCommand, onSheet, onGmail,
  onActivity, onSettings, positions, onPositions, skills,closeSkills,onTask,
}: Props) {
  const { t } = useLanguage()
  const board = useRef<HTMLDivElement>(null)
  const [api, setApi] = useState<Board>()
  const [size, resize] = useState({ width: 0, height: 0 })
  const [inspect, select] = useState<NodeId>()
  const [drag, move] = useState<{ id: NodeId; position: XYPosition }>()
  const [pulse, flash] = useState(false)
  const phase = locked ? state.phase : 'idle'
  const [choosing,choose]=useState(false)
  const checking=phase==='checkpoint'
  const stopped=phase==='stopped'
  const checks=config.checks??[]
  const blockedEdit=busy||['checkpoint','review','drafts'].includes(state.phase)
  const editable=(key:NodeId):key is ReviewStep=>!['ready','sheet','approve','gmail','send'].includes(key)
  const attach=(step:ReviewStep,remove=false)=>{
    if(blockedEdit)return
    const next=checks.filter(k=>k!==step)
    onConfig({...config,checks:remove?next:[...next,step]})
    choose(false);closeSkills();select(undefined)
  }
  const preview = phase === 'preview'
  const review = phase === 'review'
  const drafting = phase === 'drafts'
  const complete = phase === 'complete'
  const hasSheet = preview||review||drafting||complete
  const hasEmail = (drafting || complete) && state.drafts.length > 0
  const approved = state.drafts.filter(d => d.status === 'approved').length
  const pending = state.drafts.filter(d => d.status === 'pending').length
  const accepted = state.drafts.filter(d=>d.status==='approved'||d.status==='sent').length
  const approvedGate = {status:'approved',label:t('Đã duyệt','Approved')} as const
  const lockedGate = {status:'locked',label:t('Đang khóa','Locked')} as const
  const waitingGate = {status:'waiting',label:t('Chờ duyệt','Review')} as const
  const gates:Partial<Record<NodeId,Tile['data']['gate']>> = {
    ready: drafting || complete ? approvedGate : review ? waitingGate : lockedGate,
    approve: !hasEmail ? lockedGate : pending ? {...waitingGate,label:pending+' '+t('chờ','pending')}
      : accepted ? approvedGate : {status:'declined',label:t('Từ chối','Declined')},
  }
  const sent = state.drafts.some(d => d.status === 'sent')
  for(const step of checks)gates[step]=locked&&state.accepted?.includes(step)?approvedGate:
    locked&&state.holding===step?stopped?{status:'declined',label:t('Đã dừng','Declined')}:waitingGate:lockedGate
  const stacked = size.width < 720 && size.height > size.width * 0.88
  const { spots, links } = supplierLayout(config, stacked)
  const labels = supplierBlocks(config, t)
  const reached = (id: NodeId) => {
    if(checking||stopped){
      const order=spots.findIndex(s=>s.id===state.holding)
      return spots.findIndex(s=>s.id===id)<=order
    }
    if (id === 'send') return hasEmail && (approved > 0 || sent)
    if (id === 'approve' || id === 'gmail') return hasEmail
    if (id === 'ready') return hasSheet && !preview
    return hasSheet
  }
  const completed = (id: NodeId) => {
    if (id === 'send') return complete && sent
    if (id === 'approve') return hasEmail && !pending && accepted>0
    if (id === 'ready') return drafting || complete
    return reached(id)
  }
  const last = useRef({ phase, runId: state.runId })
  const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !board.current?.closest('.still')

  useLayoutEffect(() => {
    const el = board.current!
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) resize({ width, height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const changed = phase !== last.current.phase || last.current.runId !== state.runId
    last.current = { phase, runId: state.runId }
    if (!changed) return
    select(undefined)
    flash(phase !== 'idle' && motion())
    const timer = window.setTimeout(() => flash(false), 1600)
    return () => window.clearTimeout(timer)
  }, [phase, state.runId])

  const open = (id: NodeId) => {
    if (busy) return
    if(choosing && editable(id))return attach(id)
    if(checking&&state.holding===id)return onTask()
    select(undefined)
    if (hasSheet && (id === 'sheet' || id === 'ready')) onSheet()
    else if (hasEmail && (id === 'gmail' || id === 'approve' || id === 'send')) onGmail()
    else select(inspect === id ? undefined : id)
  }

  const nodes: Tile[] = spots.map(({ id, order, position, output, pill }) => {
    const current = (id === 'sheet' && (preview || review)) || (drafting && (
      (id === 'gmail' && pending > 0) || (id === 'send' && approved > 0)
    ))
    const notice = !current ? '' : id === 'sheet' ? t('Mở bảng', 'Open sheet')
      : id === 'send' ? t('Đã duyệt', 'Approved') + ' · ' + approved
      : t('Nháp', 'Drafts') + ' · ' + pending
    // These tiles have fixed dimensions. Preserve React Flow's measured handle
    // bounds when run status changes without a resize or all edges disappear.
    const small=id==='ready'||id==='approve'
    const measured = small ? {width:pill?166:50,height:pill?38:50} :
      {width:pill?212:stacked?54:78,height:stacked?54:78}
    const home=small?{x:position.x+(pill?23:14),y:position.y+(pill?8:14)}:position
    return {
      id, type: 'supplier', position: drag?.id === id ? drag.position : (!stacked && positions[id]) || home,
      ...measured, measured,
      zIndex: current ? 3 : 1,
      data: {
        id, block: labels[id], stacked, pill, inputs:links.filter(link=>link[1]===id).map(link=>link[0]),
        output, current, done: !current && completed(id), notice, order,
        attach:editable(id)&&!blockedEdit ? ()=>attach(id) : undefined, choosing, attached:editable(id)&&checks.includes(id),
        gate:gates[id],pulse: pulse && reached(id), open: () => open(id),
      },
    }
  })
  const edges: Edge[] = links.map(([source, target]) => {
    const order = spots.find(spot => spot.id === target)!.order
    const lit = reached(target)
    const blocked = gates[source]?.status==='waiting' && source!=='approve' || (source==='ready' ? !drafting && !complete : source==='approve' && (!hasEmail || !accepted))
    const stroke = blocked && gates[source]?.status==='waiting' ? '#cb8518' : lit ? '#537cfa' : '#97aac5'
    return {
      id: source + '-' + target, source, target, targetHandle:source, type: 'supplier', selectable: false,
      className: reading && order<=4 ? 'supplier-working' : lit && pulse ? 'supplier-trail' : '',
      style: { stroke, strokeWidth: 1.9, strokeDasharray:blocked?'5 5':undefined, animationDelay: (order - 1) * 125 + 'ms' },
      markerEnd: { type: MarkerType.ArrowClosed, markerUnits:'userSpaceOnUse', width: 21, height: 21, color: stroke },
    }
  })
  const viewport = frame(nodes, size.width, size.height, stacked)
  const fit = () => { void api?.setViewport(viewport, { duration: motion() ? 280 : 0 }) }
  // Changing views or opening the assistant changes the space available to the graph.
  // Preserve the user's pan and zoom while dragging or reviewing individual drafts.
  const structure = spots.map(s => s.id).join(',')
  const moved = Object.keys(positions).length > 0
  useLayoutEffect(() => {
    if (api && size.width && size.height) void api.setViewport(viewport)
  }, [api, size, structure, phase, state.runId, moved])

  const action = checking ? {
    label:t('Duyệt tác vụ','Review task'),icon:FileCheck2,run:onTask,
  } : phase === 'idle'||stopped ? {
    label: t('Chạy thử', 'Preview'), icon: CirclePlay, run: () => onCommand({ action: 'preview', config }),
  } : preview ? {
    label: t('Duyệt và chạy', 'Approve & run'), icon: FileCheck2, run: () => onCommand({ action: 'run', config }),
  } : review ? {
    label: t('Kiểm tra bảng', 'Review sheet'), icon: Table2, run: onSheet,
  } : drafting ? {
    label: t('Kiểm tra thư', 'Review drafts'), icon: MailOpen, run: onGmail,
  } : {
    label: t('Hoạt động', 'Activity'), icon: Activity, run: onActivity,
  }
  const status = stopped ? t('Đã từ chối','Declined') : checking ? t('Chờ bạn duyệt','Awaiting approval') : busy ? t('Đang xử lý', 'Working') : complete ? t('Hoàn tất', 'Complete')
    : drafting ? t('Chờ xử lý thư', 'Drafts ready') : review ? t('Chờ kiểm tra', 'Review required')
    : preview ? t('Đã chạy thử', 'Preview ready') : t('Bản nháp', 'Draft')
  const info = inspect && spots.some(s => s.id === inspect) ? labels[inspect] : undefined
  const optional = inspect === 'summary'?'mailSummary':inspect === 'mail' || inspect === 'extract' || inspect === 'gmail' ? inspect : undefined
  const reset = t('Đặt lại bố cục', 'Reset layout')
  const fitLabel = t('Vừa màn hình', 'Fit workflow')

  return <div className="supplier-canvas" data-phase={phase} data-stacked={stacked}
    onKeyDown={e => { if (e.key === 'Escape') {select(undefined);choose(false);closeSkills()} }}>
    <div className="supplier-board" ref={board}>
      <ReactFlow<Tile, Edge>
        key={(stacked ? 'vertical' : 'horizontal')+structure}
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={setApi}
        minZoom={0.15} maxZoom={2.5} defaultViewport={viewport}
        nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
        nodesDraggable={!busy && !stacked} elementsSelectable={false}
        onNodeClick={(_, node) => node.data.open()}
        deleteKeyCode={null} zoomOnDoubleClick={false}
        onPaneClick={() => select(undefined)}
        onNodeDragStart={() => select(undefined)}
        onNodeDrag={(_, node) => move({ id: node.data.id, position: node.position })}
        onNodeDragStop={(_, node) => {
          move(undefined)
          onPositions({ ...positions, [node.data.id]: node.position })
        }}
      >
        <Background color="var(--flow-dot)" gap={22} size={1}/>
      </ReactFlow>
    </div>
    <div className="supplier-stage-info" role="status">
      <span/>{status}<small>·</small>{spots.length} {t('bước', 'nodes')}
    </div>
    {skills && <SkillPicker config={config} close={closeSkills} blocked={blockedEdit} save={onConfig}
      select={()=>{closeSkills();choose(true);select(undefined)}}/>}
    {choosing && !skills && <button className="pick-target" onClick={()=>choose(false)}>
      {t('Chọn bước cần duyệt', 'Select a task for approval')} <X/></button>}
    {!skills && info && inspect && <aside className="supplier-inspector" aria-label={info.title}>
      <div className="supplier-inspector-title">
        <SymbolIcon id={inspect}/><strong>{info.title}</strong>
        <button aria-label={t('Đóng', 'Close')} onClick={() => select(undefined)}><X/></button>
      </div>
      <p>{info.detail}</p>
      {info.skill && <div className="supplier-inspector-skill">
        <img src="/vnpt-ai.svg#symbol" alt="VNPT AI"/>
        <span>VNPT {info.skill}{hasSheet && state.provider && <small>{state.provider}</small>}</span>
      </div>}
      <div className="supplier-inspector-actions">
        <button onClick={() => { select(undefined); onSettings() }}><Settings2/>{t('Cài đặt', 'Settings')}</button>
        {editable(inspect) && <button disabled={blockedEdit} onClick={()=>attach(inspect,checks.includes(inspect))}>
          {checks.includes(inspect)?t('Bỏ HITL','Remove HITL'):'+ HITL'}</button>}
        {optional && <button disabled={blockedEdit} onClick={() => {
          onConfig({ ...config, [optional]: false })
          select(undefined)
        }}>{t('Tắt bước', 'Disable step')}</button>}
      </div>
    </aside>}
    <div className="supplier-zoom" role="group" aria-label={t('Điều khiển sơ đồ', 'Workflow controls')}>
      <button aria-label={t('Thu nhỏ', 'Zoom out')} onClick={() => void api?.zoomOut()}><Minus/></button>
      <button aria-label={t('Phóng to', 'Zoom in')} onClick={() => void api?.zoomIn()}><Plus/></button>
      <button aria-label={fitLabel} title={fitLabel} onClick={fit}><Maximize/></button>
      {moved && !stacked && <button aria-label={reset} title={reset} onClick={() => onPositions({})}><RotateCcw/></button>}
    </div>
    <div className="supplier-actions">
      {complete && <button className="supplier-replay" disabled={busy}
        onClick={() => onCommand({ action: 'preview', config })}>
        <RotateCcw/>{t('Chạy thử lại', 'Preview again')}
      </button>}
      <button className="supplier-primary" disabled={busy} onClick={action.run}>
        {busy ? <LoaderCircle className="supplier-spinner"/> : <action.icon/>}{action.label}
      </button>
    </div>
  </div>
}
