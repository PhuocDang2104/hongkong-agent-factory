import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Background, Controls, Handle, MarkerType, Panel, Position, ReactFlow,
  type Edge, type Node, type NodeProps, type ReactFlowInstance,
} from '@xyflow/react'
import {
  Activity, ArrowRightLeft, Bell, Blocks, Bot, Building2, Check, CircleAlert, CircleCheck,
  Database, Download, Eye, FileSearch, FileText, GitCompare, Globe2, Inbox, Landmark,
  Layers, LockKeyhole, Mail, Merge, MessageSquare, Newspaper, PanelsTopLeft, Pencil,
  Rss, ScanText, Send, Sparkles, Workflow as WorkflowIcon, Table2, UserRound, X, type LucideIcon,
} from 'lucide-react'
import { type Job, type Workflow, useServer } from './enterprise'
import { Feedback, Summary } from './EnterpriseDetails'
import { Glyph } from './SkillShelf'
import { ConfigFields } from './EnterpriseSkills'
import { JobCard, StageActions } from './EnterpriseQuery'

type Coordinates = Record<string,{x:number; y:number}>

const identities:Record<string,[LucideIcon,number,string,string]> = {
  discover:[Rss,26,'Discover feeds','Approved sources'],
  fetch:[Globe2,201,'Fetch pages','Read articles'],
  extract:[FileSearch,261,'Extract text','Clean content'],
  compare:[GitCompare,28,'Compare','Find changes'],
  verify:[Bot,235,'Verification agent','Decision model'],
  update:[Database,217,'Update memory','Save revisions'],
  digest:[Newspaper,267,'Create digest','Verified stories'],
  'gmail.draft':[Mail,354,'Gmail draft','Email preview'],
  'telegram.draft':[Send,201,'Telegram draft','Message preview'],
  ariba:[FileText,216,'Contracts','Ariba records'],
  risk:[Landmark,31,'Risk review','Approval gates'],
  supplier:[Building2,166,'Supplier','Active status'],
  mail:[Inbox,263,'Contact history','Latest reply'],
  join:[Merge,172,'Merge','Match records'],
  reconcile:[Bot,235,'Status agent','Decision model'],
  board:[Table2,161,'Update board','Case status'],
  handoff:[ArrowRightLeft,256,'Handoff','Waiting cases'],
  receive:[Download,213,'Read handoff','Waiting cases'],
  eligibility:[Bot,235,'Reminder agent','Decision model'],
  nudge:[Bell,28,'Draft reminder','Internal email'],
  message:[MessageSquare,216,'Read invoice','Messages'],
  deduplicate:[FileSearch,163,'Check duplicate','Invoice ID'],
  'lookup.po':[Database,216,'Find order','PO number'],
  subtract:[GitCompare,263,'Calculate delta','Invoice and PO'],
  'ledger.row':[Bot,235,'Reconcile','Review differences'],
  ocr:[ScanText,216,'Read documents','Document AI · OCR'],
  check:[Bot,235,'Checklist agent','Decision model'],
  request:[MessageSquare,263,'Request details','Missing documents'],
  referral:[UserRound,206,'Refer to specialist','Complete file'],
  observed:[Eye,163,'Observations','Review only'],
  output:[PanelsTopLeft,216,'Results','Workflow output'],
}

type Card = Node<{
  skill:string; pinned:boolean; passed:boolean; preview:boolean; disabled:boolean
  modelSide?:Position; parent?:string; caption?:[string,string]
},'operation'>

function appearance(skill:string):[LucideIcon,number,string,string] {
  const key=skill.split('@')[0]
  if (key.endsWith('.digest') || key==='summarize') return identities.digest
  return identities[key] ?? [Blocks,216,key,'Skill']
}

function OperationCard({data,sourcePosition,targetPosition,isConnectable}:NodeProps<Card>) {
  const [Symbol,hue,title,subtitle] = appearance(data.skill)
  const [name,hint] = data.caption ?? [title,subtitle]
  if (data.parent) {
    const [model,version]=data.skill.split('@')
    return <div className="skill-block kind-model" title={data.skill}>
      <Handle type="target" position={targetPosition!} isConnectable={false}/>
      <Sparkles className="sv-node-symbol"/>
      <div className="skill-caption"><strong>{model.split('.').at(-1)}</strong><small>Rules · v{version}</small></div>
    </div>
  }
  const agent=Symbol===Bot
  return <div className={'skill-block sv-node'+(agent?' kind-analyze':'')} title={data.skill}
    style={{'--hue':hue} as CSSProperties}>
    {targetPosition && <Handle type="target" position={targetPosition} isConnectable={isConnectable}/>}
    {Symbol===ScanText?<span className="sv-node-symbol"><Glyph skill="ocr"/></span>:<Symbol className="sv-node-symbol"/>}
    <div className="skill-caption">
      <strong>{name}</strong>
      <small>{data.disabled?'Disabled':hint}</small>
    </div>
    <span className="sv-mark">
      {data.preview && <Pencil aria-label="Draft preview"/>}
      {data.passed && <CircleCheck aria-label="Sandbox passed" className="sv-tested"/>}
      {data.pinned && <LockKeyhole aria-label="Version pinned in SkillLock"/>}
    </span>
    {sourcePosition && <Handle type="source" position={sourcePosition} isConnectable={isConnectable}/>}
    {data.modelSide && <Handle className="sv-diamond" type="source" id="decision"
      position={data.modelSide} isConnectable={false}/>}
  </div>
}
const nodeTypes = {operation:OperationCard}
const desktopFit = {padding:{top:'11%',left:'8%',right:'8%',bottom:'18%'} as const,maxZoom:1.18}
const mobileFit = {padding:{top:'36px',left:'12px',right:'12px',bottom:'58px'} as const,maxZoom:1.1}
const {Top,Bottom,Left,Right}=Position

// Horizontal levels for fan-in / fan-out. Fold the long monitor chain at its comparison step.
// On phones route each template in a narrow grid, leaving space below every skill for its caption.
function placement(kind:Workflow['kind'],compact:boolean,i:number,index:number,size:number) {
  const offset=index-(size-1)/2
  const anchor=kind==='tracker'?2:1
  let x=i*(kind==='tracker'?154:184)+Math.min(2,Math.max(0,i-anchor+1))*52
  let y=offset*(kind==='tracker'?156:178)
  let target=Left,source=Right
  if (compact) {
    x=offset*128
    y=166*i
    target=Top
    source=Bottom
    if (kind==='documents' || kind==='nudger' || kind==='ledger') {
      y=156*Math.max(i-1,0)
      if (i===0) { x=-128; source=Right }
      if (i===1) { x=18; target=Left }
    } else if (kind==='tracker') {
      if (i===0) {
        x=(index%2?1:-1)*133
        y=Math.floor(index/2)*154
        source=index%2?Left:Right
      } else {
        x=i===1?0:i===2?-47:(i===4?100:-70)
        y=[0,28,311,462,462,614][i] ?? i*154
        if (i===1) target=Top
        if (i===3) source=Right
        if (i===4) target=Left
        if (i===5) x=100
      }
    } else {
      x=[-207,-69,69,207,10,-163,-163,0,163][i] ?? 0
      y=[0,0,0,0,184,184,445,445+offset*174,445][i] ?? i*164
      if (i!==4 && i!==6) target=i===5?Right:Left
      if (i!==3 && i!==5) source=i===4?Left:Right
    }
  } else if (kind==='web') {
    x=i<4?174*(i+1)+70:i===4?766:(8-i)*174
    y=i<4?0:246+offset*176
    target=i===4?Top:i<4?Left:Right
    source=i===3?Bottom:i<3?Right:Left
  }
  return {x,y,target,source}
}

function arrange(flow:Workflow, selected:string, positions:Coordinates, locks:Set<string>,
  passed:boolean, preview:boolean, compact:boolean, model?:string):Card[] {
  const layers:string[][] = []
  const todo = new Set(flow.nodes.map(n => n.id))
  while (todo.size) {
    let level = [...todo].filter(id => !flow.edges.some(e => e.target===id && todo.has(e.source)))
    if (!level.length) level = [...todo]
    layers.push(level)
    for (const id of level) todo.delete(id)
  }
  const cards:Card[]=[]
  for (const n of flow.nodes) {
    const i=layers.findIndex(layer=>layer.includes(n.id))
    const layer=layers[i]
    const {x,y,target,source}=placement(flow.kind,compact,i,layer.indexOf(n.id),layer.length)
    const agent=appearance(n.skill)[0]===Bot
    const width=agent?(compact?146:185):(compact?100:82)
    const position=positions[n.id] ?? {x:x-width/2,y}
    const modelSide=compact?Right:Bottom
    cards.push({
      id:n.id,type:'operation',position,
      measured:{width,height:compact?86:82},
      data:{skill:n.skill,pinned:locks.has(n.skill),passed,preview,disabled:n.config.enabled===false,
        modelSide:agent && model?modelSide:undefined},
      ariaLabel:'Step '+n.id,className:n.id===selected?'sv-step active':'sv-step',
      targetPosition:i>0?target:undefined,sourcePosition:n.id==='output'?undefined:source,
    })
    // Kai metadata is a view-only dependency. It never enters Workflow, saved edits or runtime ports.
    if (agent && model) {
      const id='model:'+n.id
      cards.push({
        id,type:'operation',className:'sv-model',ariaLabel:'Decision model '+model,connectable:false,
        measured:{width:compact?64:74,height:compact?64:74},
        data:{skill:model,parent:n.id,pinned:false,passed:false,preview:false,disabled:false},
        position:positions[id] ?? (compact?{x:position.x+width+29,y:position.y+10}
          :{x:position.x+width/2-37,y:position.y+176}),
        targetPosition:compact?Left:Top,
      })
    }
  }
  return cards
}

type GraphProps = {
  flow: Workflow
  selected: string
  pick: (id:string)=>void
  locks: Set<string>
  passed: boolean
  preview?: boolean
  model?: string
  change?: (value:Workflow)=>void
  labels?: Record<string,[string,string]>
  label?: string
  count?: string
}

// Both views render the same release. Without a change handler only layout and selection can change.
export function WorkflowGraph({flow,selected,pick,locks,passed,preview=false,model,change,labels,label,count}:GraphProps){
  const region=useRef<HTMLDivElement>(null)
  const [api,ready]=useState<ReactFlowInstance<Card,Edge>>()
  const [compact,adapt]=useState(() => innerWidth<650)
  const fit=compact?mobileFit:desktopFit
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
  },[api,fit])
  const [layouts,move] = useState<Record<string,Coordinates>>({})
  const layout=compact?'portrait':'wide'
  const positions=layouts[layout] ?? {}
  const nodes = arrange(flow, selected, positions,locks,passed,preview,compact,model)
  const edges:Edge[] = flow.edges.map((e,i) => {
    const active=e.source===selected || e.target===selected
    const color=active?'#688ec4':'#91a5be'
    return {
      ...e, id:String(i), type:'default', label:e.port==='next' || compact?'':e.port,
      labelBgStyle:{fill:'var(--page)'}, labelStyle:{fill:'var(--sub)',fontSize:11},
      markerEnd:{type:MarkerType.ArrowClosed,color,width:9,height:9},
      style:{stroke:color,strokeWidth:active?1.9:1.6},
    }
  })
  for (const card of nodes) {
    if (labels?.[card.data.skill]) {
      card.data.caption=labels[card.data.skill]
      card.ariaLabel=card.data.caption[0]
    }
    if (card.data.parent) edges.push({
      id:card.id,source:card.data.parent,target:card.id,sourceHandle:'decision',
      className:'sv-binding',selectable:false,style:{stroke:'#91a5be',strokeWidth:1.7,strokeDasharray:'5 5'},
    })
  }
  return (
    <div className={'sv-flow'+(compact?' sv-compact':'')} aria-label={label??"Enterprise workflow"} ref={region}>
      <ReactFlow<Card,Edge> key={layout} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={ready}
        fitView fitViewOptions={fit} minZoom={.2} maxZoom={2}
        deleteKeyCode={null} onNodeClick={(_event,n) => pick(n.data.parent ?? n.id)}
        nodesConnectable={!!change}
        onNodesChange={changes => {
          const moved:Coordinates = {}
          for (const c of changes) {
            if (c.type==='position' && c.position) moved[c.id]=c.position
            if (c.type==='select' && c.selected) pick(nodes.find(n=>n.id===c.id)?.data.parent ?? c.id)
          }
          if (Object.keys(moved).length) move(old => ({...old,[layout]:{...old[layout],...moved}}))
        }}
        onConnect={e => {
          if (change && !e.sourceHandle && !e.target.startsWith('model:')) {
            change({...flow,edges:[...flow.edges,{source:e.source,target:e.target,port:'next'}]})
          }
        }}>
        <Background color="var(--grip)" gap={22} size={1}/>
        <Panel position="top-left" className="sv-count">{count??(flow.nodes.length+' nodes · '+flow.edges.length+' connections')}</Panel>
        <Controls showInteractive={false}/>
      </ReactFlow>
    </div>
  )
}

function Flow({job,base}:{job:Job; base:Workflow}) {
  const {locked,data,draft,edit,mutate,write} = useServer()
  const flow = draft?.workflow ?? base
  const [selected,pick] = useState(() => base.nodes.find(n => Object.keys(n.config).length)?.id ?? base.nodes[0].id)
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
  const artifact=job.artifacts?.Kai as {value?:{locks?:{skill:string}[];model?:string}}|undefined
  const locks=new Set(artifact?.value?.locks?.map(lock=>lock.skill))
  const passed=!draft && (job.reports?.Theo as {passed?:boolean}|undefined)?.passed===true
  const diff = draft && {
    steps:flow.nodes.filter(n => JSON.stringify(n)!==JSON.stringify(base.nodes.find(b => b.id===n.id))),
    ...(JSON.stringify(flow.edges)!==JSON.stringify(base.edges) && {edges:flow.edges}),
  }
  return <>
    <WorkflowGraph flow={flow} selected={step.id} pick={pick} locks={locks} passed={passed} preview={!!draft}
      model={artifact?.value?.model} change={frozen?undefined:change}/>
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
        {variants.length>0 && <select aria-label="Load copy" disabled={frozen} value=""
          onChange={e=>{
            const preset=variants.find(v=>v.id===e.target.value)
            if (preset) patch(preset.config)
          }}>
          <option value="" disabled>Load copy · {variants.length}</option>
          {variants.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}
        </select>}
      </div>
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
      <WorkflowIcon className="sv-workflow-icon"/>
      <h2>{job?.title ?? 'Enterprise'}</h2>
      {job && <small>{job.phase} · v{job.version}</small>}
      <span className="flex"/>
      {job && <button onClick={activity} aria-label="Activity" title="Activity">
        <Activity/><span>Activity</span>
      </button>}
      {!panel && job && <button onClick={query} className="primary" aria-label="Workflow Assistant" title="Workflow Assistant">
        <Sparkles/><span>Workflow Assistant</span>
      </button>}
    </div>
    <div className="sv sv-toolbar">
      <Feedback/>
      {!panel && job && <StageActions job={job} showAgents={showAgents}/>}
    </div>
    {job?.workflow?.nodes?.length && !['CONFIRM','PROPOSE'].includes(job.phase) ? <Flow key={job.id} job={job} base={job.workflow}/> :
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
