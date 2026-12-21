import { useState } from 'react'
import { Background, Controls, MarkerType, Position, ReactFlow, type Node } from '@xyflow/react'
import { Activity, Blocks, Check, CircleAlert, X } from 'lucide-react'
import { type Job, type Workflow, useServer } from './enterprise'
import { Feedback, Summary } from './EnterpriseDetails'
import { ConfigFields } from './EnterpriseSkills'
import { JobCard, StageActions } from './EnterpriseQuery'

type Coordinates = Record<string,{x:number; y:number}>

// Place a workflow in dependency order without evaluating any decision or rule in the browser.
// Wrap long chains into a second row, and leave parallel branches side by side in each rank.
function arrange(flow:Workflow, selected:string, positions:Coordinates):Node[] {
  const layers:string[][] = []
  const todo = new Set(flow.nodes.map(n => n.id))
  while (todo.size) {
    let level = [...todo].filter(id => !flow.edges.some(e => e.target===id && todo.has(e.source)))
    if (!level.length) level = [...todo]
    layers.push(level)
    for (const id of level) todo.delete(id)
  }
  const width = Math.ceil(layers.length / (layers.length>4 ? 2 : 1))
  return flow.nodes.map(n => {
    const i = layers.findIndex(layer => layer.includes(n.id))
    const layer=layers[i]
    const second=i>=width
    const x=(second ? width*2-i-1 : i)*202
    const y=(second ? 280 : 0)+(layer.indexOf(n.id)-(layer.length-1)/2)*92
    return {
      id:n.id, position:positions[n.id] ?? {x,y},
      data:{label:<><b>{n.id}</b><small>{n.skill}</small></>},
      ariaLabel:'Step '+n.id, className:n.id===selected?'sv-step active':'sv-step',
      targetPosition:i===width?Position.Top:second?Position.Right:Position.Left,
      sourcePosition:i===width-1 && layers.length>width?Position.Bottom:second?Position.Left:Position.Right,
    }
  })
}

function Flow({job,base}:{job:Job; base:Workflow}) {
  const {locked,data,draft,edit,mutate,write} = useServer()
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
  const nodes = arrange(flow, step.id, positions)
  const edges = flow.edges.map((e,i) => ({
    ...e, id:String(i), type:'smoothstep', label:e.port==='next'?'':e.port,
    markerEnd:{type:MarkerType.ArrowClosed}, style:{stroke:'var(--primary)',strokeWidth:1.65},
  }))
  const diff = draft && {
    steps:flow.nodes.filter(n => JSON.stringify(n)!==JSON.stringify(base.nodes.find(b => b.id===n.id))),
    ...(JSON.stringify(flow.edges)!==JSON.stringify(base.edges) && {edges:flow.edges}),
  }
  return <>
    <div className="sv-flow" aria-label="Enterprise workflow">
      <ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{padding:.12}} minZoom={.25}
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
        <Blocks/>
        <select aria-label="Workflow step" value={step.id} onChange={e => pick(e.target.value)}>
          {flow.nodes.map(n => <option key={n.id} value={n.id}>{n.id} · {n.skill}</option>)}
        </select>
        <small>{skill?.mode} · {skill?.tool}</small>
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
