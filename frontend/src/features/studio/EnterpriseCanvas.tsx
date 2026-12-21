import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow,
  type Edge, type Node, type NodeProps, type ReactFlowInstance,
} from '@xyflow/react'
import {
  Activity, ArrowRightLeft, Bell, Blocks, Building2, CalendarClock, Check, CircleAlert, CircleCheck,
  ClipboardCheck, Database, Download, Eye, FileSearch, FileText, GitCompare, Globe2, Inbox, Landmark,
  Layers, ListChecks, LockKeyhole, Mail, Merge, MessageSquare, Newspaper, PanelsTopLeft, Pencil,
  Rss, ScanText, Send, ShieldCheck, Table2, UserRound, X, type LucideIcon,
} from 'lucide-react'
import { type Job, type Workflow, useServer } from './enterprise'
import { Feedback, Summary } from './EnterpriseDetails'
import { ConfigFields } from './EnterpriseSkills'
import { JobCard, StageActions } from './EnterpriseQuery'

type Coordinates = Record<string,{x:number; y:number}>

const identities:Record<string,[LucideIcon,number,string,string]> = {
  discover:[Rss,215,'Source','Discover feeds'],
  fetch:[Globe2,194,'Source','Fetch pages'],
  extract:[FileSearch,258,'Transform','Extract content'],
  compare:[GitCompare,31,'Decision','Compare revisions'],
  verify:[ShieldCheck,162,'Decision','Verify claims'],
  update:[Database,218,'Storage','Update knowledge'],
  digest:[Newspaper,265,'Compose','Create digest'],
  gmail:[Mail,355,'Draft','Gmail draft'],
  telegram:[Send,201,'Draft','Telegram draft'],
  ariba:[FileText,216,'Source','Read contracts'],
  risk:[Landmark,31,'Source','Read risk gates'],
  supplier:[Building2,166,'Source','Read supplier'],
  mail:[Inbox,263,'Source','Contact history'],
  join:[Merge,205,'Transform','Join records'],
  reconcile:[ListChecks,32,'Decision','Reconcile status'],
  board:[Table2,161,'Storage','Update board'],
  handoff:[ArrowRightLeft,256,'Handoff','Waiting cases'],
  receive:[Download,213,'Source','Receive handoff'],
  eligibility:[CalendarClock,29,'Decision','Check eligibility'],
  nudge:[Bell,266,'Draft','Draft reminder'],
  ocr:[ScanText,216,'Source','Read documents'],
  check:[ClipboardCheck,28,'Decision','Review checklist'],
  request:[MessageSquare,263,'Draft','Request details'],
  referral:[UserRound,206,'Draft','Refer to specialist'],
  observed:[Eye,155,'Review','Observations'],
  output:[PanelsTopLeft,166,'Output','View results'],
}
type Card = Node<{
  skill:string; rank:number; pinned:boolean; passed:boolean; preview:boolean; disabled:boolean
},'operation'>

function OperationCard({id,data,sourcePosition,targetPosition,isConnectable}:NodeProps<Card>) {
  const [Symbol,hue,category,name] = identities[id] ?? [Blocks,216,'Skill',id]
  return <div className="sv-node" style={{'--hue':hue} as CSSProperties}>
    {targetPosition && <Handle type="target" position={targetPosition} isConnectable={isConnectable}/>}
    <div className="sv-node-strip">
      <span className="sv-node-symbol"><Symbol/></span>
      <span>{category}</span>
      <small>{String(data.rank).padStart(2,'0')}</small>
    </div>
    <div className="sv-node-label">
      <strong>{name}</strong>
      <div>
        <code>{data.skill}</code>
        {data.disabled && <span>Off</span>}
        {data.preview && <Pencil aria-label="Draft preview"/>}
        {data.passed && <CircleCheck aria-label="Sandbox passed" className="sv-tested"/>}
        {data.pinned && <LockKeyhole aria-label="Version pinned in SkillLock"/>}
      </div>
    </div>
    {sourcePosition && <Handle type="source" position={sourcePosition} isConnectable={isConnectable}/>}
  </div>
}
const nodeTypes = {operation:OperationCard}
const fit = {padding:.13,maxZoom:1.18}

// Keep chains in dependency order and the incoming and outgoing ports facing one another.
// A fan-in across the first row leaves room for a vertical join below the source cards.
function arrange(flow:Workflow, selected:string, positions:Coordinates, locks:Set<string>,
  passed:boolean, preview:boolean, compact:boolean):Card[] {
  const layers:string[][] = []
  const todo = new Set(flow.nodes.map(n => n.id))
  while (todo.size) {
    let level = [...todo].filter(id => !flow.edges.some(e => e.target===id && todo.has(e.source)))
    if (!level.length) level = [...todo]
    layers.push(level)
    for (const id of level) todo.delete(id)
  }
  const col = compact ? 158 : 298
  const row = compact ? 98 : 150
  const turn = compact ? 22 : 36
  const width = layers.length<=4 ? layers.length : 3
  const fanIn = layers[0].length>=3 && layers.length===6 && layers.slice(1).every(l=>l.length===1)
  const centers:number[] = []
  let top=0
  for (let start=0; start<layers.length; start+=width) {
    const height=Math.max(...layers.slice(start,start+width).map(l=>l.length))*row
    centers.push(top+height/2)
    top+=height+turn
  }
  return flow.nodes.map((n,rank) => {
    const i = layers.findIndex(layer => layer.includes(n.id))
    const layer=layers[i]
    const offset=layer.indexOf(n.id)
    const line = Math.floor(i/width)
    const backwards = line%2===1
    let x=(backwards?width-1-i%width:i%width)*col
    let y=centers[line]+(offset-(layer.length-1)/2)*row
    let target=i%width===0?Position.Top:backwards?Position.Right:Position.Left
    let source=(i+1)%width===0?Position.Bottom:backwards?Position.Left:Position.Right
    if (compact && layers.length<=4) {
      x=(offset-(layer.length-1)/2)*(col-12)
      y=i*(row+turn)
      target=Position.Top
      source=Position.Bottom
    } else if (fanIn) {
      x=(i===0?offset:[0,1.5,2.5,2.5,1.5,.5][i])*col
      y=(i===0?0:i<=2?1:2)*(row+turn+14)
      source=i===0 || i===2?Position.Bottom:i===1?Position.Right:Position.Left
      target=i===2?Position.Left:i<=3?Position.Top:Position.Right
    }
    return {
      id:n.id, type:'operation', position:positions[n.id] ?? {x,y},
      data:{skill:n.skill,rank:rank+1,pinned:locks.has(n.skill),passed,preview,disabled:n.config.enabled===false},
      ariaLabel:'Step '+n.id, className:n.id===selected?'sv-step active':'sv-step',
      targetPosition:['discover','ariba','risk','supplier','mail','receive','ocr'].includes(n.id)?undefined:target,
      sourcePosition:n.id==='output'?undefined:source,
    }
  })
}

function Flow({job,base}:{job:Job; base:Workflow}) {
  const {locked,data,draft,edit,mutate,write} = useServer()
  const region=useRef<HTMLDivElement>(null)
  const [api,ready]=useState<ReactFlowInstance<Card,Edge>>()
  const [compact,adapt]=useState(() => innerWidth<650)
  useEffect(() => {
    if (!api || !region.current) return
    let frame=0
    const resize=new ResizeObserver(([entry]) => {
      adapt(entry.contentRect.width<650)
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(() => { void api.fitView(fit) })
    })
    resize.observe(region.current)
    return () => { cancelAnimationFrame(frame); resize.disconnect() }
  },[api,compact])
  const flow = draft?.workflow ?? base
  const [selected,pick] = useState(() => base.nodes.find(n => Object.keys(n.config).length)?.id ?? base.nodes[0].id)
  const [positions,move] = useState<Coordinates>({})
  const step = flow.nodes.find(n => n.id===selected) ?? flow.nodes[0]
  const skill = data?.catalog.find(s => s.skill===step.skill)
  const variants = data?.skills.filter(s => s.skill===step.skill) ?? []
  const stale = draft && draft.version !== job.version
  const frozen = locked || !!stale || !!draft?.query || !['BUILD','TESTED','APPLIED','APPROVED','BLOCKED'].includes(job.phase)

  function change(workflow:Workflow) {
    if (!frozen) edit({job:job.id, version:job.version, workflow})
  }
  function patch(config:typeof step.config) {
    change({...flow,nodes:flow.nodes.map(n => n.id===step.id?{...n,config}:n)})
  }
  function retarget(i:number,field:'target'|'port',value:string) {
    change({...flow,edges:flow.edges.map((e,index) => index===i?{...e,[field]:value}:e)})
  }
  async function save() {
    if (!draft) return
    const result = await mutate('/workflows/'+job.id+'/draft',
      draft.query?{query:draft.query}:{workflow:draft.workflow}, draft.version)
    if (result) { edit(undefined);write('') }
  }
  const artifact=job.artifacts?.Kai as {value?:{locks?:{skill:string}[]}}|undefined
  const locks=new Set(artifact?.value?.locks?.map(lock=>lock.skill))
  const passed=!draft && (job.reports?.Theo as {passed?:boolean}|undefined)?.passed===true
  const nodes = arrange(flow, step.id, positions,locks,passed,!!draft,compact)
  const edges:Edge[] = flow.edges.map((e,i) => {
    const active=e.source===step.id || e.target===step.id
    const color=active?'#1682df':'#7a98b8'
    return {
      ...e, id:String(i), type:'default', label:e.port==='next'?'':e.port,
      labelBgStyle:{fill:'var(--surface)'}, labelStyle:{fill:'var(--ink)',fontSize:11},
      markerEnd:{type:MarkerType.ArrowClosed,color,width:15,height:15},
      style:{stroke:color,strokeWidth:active?2.3:1.7},
    }
  })
  const diff = draft && {
    steps:flow.nodes.filter(n => JSON.stringify(n)!==JSON.stringify(base.nodes.find(b => b.id===n.id))),
    ...(JSON.stringify(flow.edges)!==JSON.stringify(base.edges) && {edges:flow.edges}),
  }
  return <>
    <div className={'sv-flow'+(compact?' sv-compact':'')} aria-label="Enterprise workflow" ref={region}>
      <ReactFlow<Card,Edge> key={compact?'portrait':'wide'} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={ready}
        fitView fitViewOptions={fit} minZoom={.2} maxZoom={2}
        deleteKeyCode={null} onNodeClick={(_event,n) => pick(n.id)} nodesConnectable={!frozen}
        onNodesChange={changes => {
          const moved:Coordinates = {}
          for (const c of changes) if (c.type==='position' && c.position) moved[c.id]=c.position
          if (Object.keys(moved).length) move(old => ({...old,...moved}))
        }}
        onConnect={e => change({...flow,edges:[...flow.edges,{source:e.source,target:e.target,port:'next'}]})}>
        <Background color="var(--grip)" gap={17}/>
        <Controls showInteractive={false}/>
      </ReactFlow>
    </div>
    <div className="sv sv-config">
      {draft && <div className="sv-box">
        <div className="sv-row">
          <strong>Preview · v{draft.version}</strong>
          {stale && <span role="alert"><CircleAlert/> Version changed. Discard and reapply edits.</span>}
          <button className="primary" disabled={locked || !!stale} onClick={save}><Check/> Save draft</button>
          <button disabled={locked} onClick={() => edit(undefined)}><X/> Discard</button>
        </div>
        {draft.query && <p>{draft.query}</p>}
        <details open={!!draft.query}><summary>Proposed changes</summary><Summary value={diff}/></details>
      </div>}
      <div className="sv-row">
        <Layers/>
        <select aria-label="Workflow step" value={step.id} onChange={e => pick(e.target.value)}>
          {flow.nodes.map(n => <option key={n.id} value={n.id}>{n.id} · {n.skill}</option>)}
        </select>
        <small>{skill?.mode} · {skill?.tool}</small>
        {locks.has(step.skill) && <small className="sv-pin"><LockKeyhole/> SkillLock</small>}
        {passed && <small className="sv-pin sv-tested"><CircleCheck/> Tested</small>}
        <ConfigFields config={step.config} save={patch} disabled={frozen}/>
      </div>
      {variants.length>0 && <div className="sv-row">Load copy
        {variants.map(v => <button key={v.id} onClick={() => patch(v.config)} disabled={frozen}>{v.title}</button>)}
      </div>}
      <details><summary>Ports &amp; connections</summary>
        <p>{skill?.inputs?.join(', ')} → {skill?.output}</p>
        {flow.edges.map((edge,i) => edge.source===step.id && <div key={i} className="sv-row">
          <input aria-label={'Output port '+i} value={edge.port} disabled={frozen} onChange={e => retarget(i,'port',e.target.value)}/>
          <select aria-label={'Target step '+i} disabled={frozen} value={edge.target} onChange={e => retarget(i,'target',e.target.value)}>
            {flow.nodes.map(n => <option key={n.id}>{n.id}</option>)}
          </select>
          <button aria-label={'Remove connection '+i} disabled={frozen}
            onClick={() => change({...flow,edges:flow.edges.filter((_,j) => i!==j)})}><X/></button>
        </div>)}
      </details>
    </div>
  </>
}

export function EnterpriseCanvas({query,activity,panel}:{query:()=>void;activity:()=>void;panel:boolean}) {
  const {job,data,open,showAgents} = useServer()
  return <section className="workspace sv-canvas" aria-label="Enterprise canvas">
    <div className="work-tools">
      <h2>{job?.title ?? 'Enterprise'}</h2>
      {job && <small>{job.phase} · v{job.version}</small>}
      <span className="flex"/>
      {job && <button onClick={activity}><Activity/> Activity</button>}
    </div>
    <div className="sv sv-toolbar">
      <Feedback/>
      {!panel && job && <StageActions job={job} showAgents={showAgents}/>}
    </div>
    {job?.workflow?.nodes?.length && !['CONFIRM','PROPOSE'].includes(job.phase) ? <Flow job={job} base={job.workflow}/> :
      <div className="sv work-scroll sv-intro">
        {job ? <JobCard job={job}/> : <>
          <h2>Factory sessions</h2>
          <p>Learn → Confirm → Propose → Build → Approve &amp; run</p>
          <button className="primary" onClick={query}>Start in Query</button>
          {data?.jobs.map(j => <button key={j.id} onClick={() => open(j.id)}>{j.title} · {j.phase} · v{j.version}</button>)}
        </>}
      </div>}
  </section>
}
