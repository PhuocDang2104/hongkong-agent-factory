import { useState } from 'react'
import { ArrowRight, Check, CirclePlus, FlaskConical, PanelRight, Play, Send, ShieldCheck } from 'lucide-react'
import { useServer, type Fields, type Job, type Kind, type Workflow } from './enterprise'
import { Feedback, mask, Summary } from './EnterpriseDetails'
import { Portrait } from './Portrait'
import { ChatReply } from './ChatReply'
import { agentGuide, guideQuestion } from './agentGuide'

const examples:Record<Kind,[string,string]> = {
  web:['Web Knowledge Monitor','Mỗi sáng tìm tin mới về robot bệnh viện trên các trang tôi chọn. Cập nhật kho tri thức cá nhân và soạn bản tin để tôi gửi qua Gmail hoặc Telegram.'],
  tracker:['Supplier Status Tracker','Tôi phụ trách Procurement. Mỗi sáng tôi cần biết hợp đồng nào có thể trình ký, hồ sơ nào còn chờ, ai đang xử lý và căn cứ ở đâu. Tôi tự kiểm tra và duyệt từng email.'],
  nudger:['Next-Step Nudger','Nhận các dòng đang chờ từ Supplier Status Tracker. Chỉ nhắc sau 5 ngày làm việc và không nhắc lại trong 3 ngày làm việc. Soạn thư nội bộ để tôi duyệt.'],
  documents:['Document checklist','Đối chiếu hồ sơ mẫu theo danh mục. Soạn yêu cầu bổ sung nếu thiếu hoặc chuyển chuyên viên khi đủ thông tin.'],
  ledger:['Invoice reconciliation','Tạo agent đối soát hóa đơn từ tin nhắn. Tìm PO theo mã trong đơn mua, tính tiền hóa đơn trừ giá trị PO, ghi một dòng vào Sheets. Dừng nếu trùng hóa đơn hoặc thiếu PO. Đánh dấu kiểm tra khi chênh lệch khác 0.'],
}

function Learn() {
  const {data, input, write, locked, mutate, open} = useServer()
  const [kind, choose] = useState<Kind | ''>('')
  const [without, restrict] = useState(false)
  const [offline, isolate] = useState(false)
  const [live, optIn] = useState(false)
  const [answer, setAnswer] = useState<Fields>()
  const [observing, record] = useState(false)
  const [steps, describe] = useState('')
  const [scope, permit] = useState('Sample board')
  const gateway = data?.gateway
  const useModel = live && !without && !offline && gateway?.mode === 'LIVE'
  const masked = mask(input).trim()
  const notes = mask(steps).split('\n').filter(Boolean)
  const excessive = notes.length>29 || notes.some(line=>line.length>600)
  async function assist(action:string) {
    setAnswer(undefined)
    setAnswer(await mutate<Fields>('/assist',{action,query:masked,live:true}))
  }
  async function send() {
    if (guideQuestion(masked)) {
      setAnswer({summary:agentGuide(masked, undefined, false)})
      return
    }
    const proposal = await mutate('/proposals', {
      query:masked, ...(kind && {kind}), without_llm:without, live:useModel,
      offline, observations:steps.trim() ? [scope,...notes] : [],
      command:'CREATE_TOOL',
    })
    if (proposal) open(proposal.id)
  }
  return <>
    <h2>Learn</h2>
    <p>Describe a task or start from a sample. Use synthetic data only.</p>
    <div className="sv-samples">
      {Object.entries(examples).map(([id,[name,prompt]]) =>
        <button key={id} aria-pressed={kind===id} disabled={locked} onClick={() => { choose(id as Kind); write(prompt) }}>{name}</button>
      )}
    </div>
    <label>Enterprise query
      <textarea rows={5} maxLength={1600} placeholder="Describe your process in English or Vietnamese…"
        value={input} onChange={e => {write(e.target.value);choose('')}}/>
    </label>
    {masked !== input.trim() && <p>Masked locally · {masked}</p>}
    <div className="sv-box">
      <strong>Walkthrough · Optional</strong>
      <p>Record only the steps you type below. No screen or browser capture.</p>
      <div className="sv-row">
        <select aria-label="Observation scope" value={scope} disabled={observing || !!steps}
          onChange={e => permit(e.target.value)}>
          <option>Sample board</option><option>Sample inbox</option><option>Sample feed</option>
        </select>
        <button onClick={() => record(!observing)}>{observing?'Stop':'Start notes'}</button>
      </div>
      {(observing || steps) && <>
        <strong role="status">{observing?'Recording typed steps':'Paused'}</strong>
        <textarea rows={3} readOnly={!observing} value={steps} aria-label="Walkthrough steps" maxLength={900}
          placeholder="One step or exception per line" onChange={e => describe(e.target.value)}/>
        {excessive && <p role="alert">Enter up to 29 steps, each under 601 characters.</p>}
        <button onClick={() => {record(false);describe('')}}>Delete temporary notes</button>
      </>}
    </div>
    <label className="sv-check"><input type="checkbox" checked={without} onChange={e => { restrict(e.target.checked); optIn(false) }}/>
      Without an LLM
    </label>
    <label className="sv-check"><input type="checkbox" checked={offline} onChange={e => { isolate(e.target.checked); optIn(false) }}/>
      Offline processing only
    </label>
    {gateway?.mode === 'LIVE' ? <label className="sv-check">
      <input type="checkbox" disabled={without || offline} checked={live} onChange={e => optIn(e.target.checked)}/>
      Use Model API · LIVE · {gateway.model} for the sample objective, design, code advice and test review
    </label> : <p>Model API · {gateway?.mode ?? 'Checking…'}</p>}
    {useModel && <div className="sv-box">
      <strong>Sample assistant</strong>
      <p>Describe a sample task or enter a policy code such as MS-01. Only predefined topics and synthetic policies go to the configured AI provider.</p>
      <div className="sv-row">
        {Object.entries({personal_assistant:'Ask Kimi',document:'Read PDF · Qwen',graphrag:'GraphRAG · Kimi'}).map(([id,label]) =>
          <button key={id} disabled={locked || !masked || masked.length>1024} onClick={()=>assist(id)}>{label}</button>)}
      </div>
    </div>}
    {answer && <div role="status"><ChatReply text={String(answer.summary)}/>
      {useModel && <details><summary>Sources &amp; model usage</summary><Summary value={answer}/></details>}</div>}
    <button className="primary" disabled={locked || !masked || observing || excessive} onClick={send}>Send query <Send/></button>
  </>
}

export function StageActions({job, showAgents}:{job:Job; showAgents:()=>void}) {
  const {locked, mutate, draft} = useServer()
  const {id, phase, version} = job
  function decide(decision:string) {
    return mutate('/jobs/'+id+'/decisions', {decision, version})
  }
  return <div className="sv-row sv-stage">
    {phase==='CONFIRM' && <button disabled={locked} className="primary" onClick={() => decide('CONFIRM')}>Confirm persona <Check/></button>}
    {phase==='PROPOSE' && <button disabled={locked} className="primary" onClick={() => decide('PROPOSE')}>Build workflow <ArrowRight/></button>}
    {phase==='BUILD' && <button disabled={locked || !!draft} className="primary"
      onClick={() => mutate('/workflows/'+id+'/tests',{version})}><FlaskConical/> Test sandbox</button>}
    {phase==='TESTED' && <button disabled={locked || !!draft} className="primary" onClick={() => decide('APPROVE')}><ShieldCheck/> Approve release</button>}
    {phase==='APPROVED' && <button disabled={locked || !!draft} className="primary"
      onClick={() => mutate('/workflows/'+id+'/deploy',{version})}>Apply to desk <ArrowRight/></button>}
    {phase==='APPLIED' && <button className="primary" onClick={showAgents}><Play/> Open Agents</button>}
    {['CONFIRM','PROPOSE','TESTED'].includes(phase) &&
      <button disabled={locked || !!draft} onClick={() => decide('REJECT')}>Reject</button>}
  </div>
}

export function JobSelector() {
  const {data,job,open,locked} = useServer()
  return <div className="sv-row">
    <select aria-label="Enterprise session" value={job?.id ?? ''} disabled={locked}
      onChange={e => open(e.target.value || undefined,false)}>
      <option value="">New enterprise query</option>
      {data?.jobs.map(j => <option key={j.id} value={j.id}>{j.title} · v{j.version} · {j.id.slice(-5)}</option>)}
    </select>
    <button aria-label="New enterprise query" disabled={locked} onClick={() => open(undefined,false)}><CirclePlus/></button>
  </div>
}
export function JobCard({job}:{job:Job}) {
  const {phase} = job
  return <div className="sv-box">
    <small>{phase} · v{job.version} {job.without_llm && '· Without an LLM'} {job.offline && '· Offline only'}</small>
    <h2>{job.title}</h2>
    <p>{job.query}</p>
    <details open={phase==='CONFIRM'}><summary>Persona</summary>
      <Summary value={job.persona}/>
      <p>Confirmation does not grant access to data.</p>
    </details>
    {phase!=='CONFIRM' && <details open={phase==='PROPOSE'}><summary>Proposal</summary><Summary value={job.plan}/></details>}
    <details><summary>Model &amp; usage</summary><Summary value={job.model}/></details>
    {job.reports && Object.keys(job.reports).length>0 &&
      <details open={phase==='TESTED'}><summary>Sandbox report</summary><Summary value={job.reports}/></details>}
    {job.artifacts && <details><summary>Build artifacts</summary><Summary value={job.artifacts}/></details>}
  </div>
}

function Revise({job}:{job:Job}) {
  const {input, write, mutate, locked, draft, edit, showCanvas} = useServer()
  const [answer, setAnswer] = useState<string>()
  async function preview() {
    const query = mask(input.trim())
    const response = agentGuide(query,{job},false)
    setAnswer(response)
    if (response) return
    const updated = await mutate<{workflow:Workflow}>('/workflows/'+job.id+'/draft',{query,preview:true}, job.version)
    if (updated) {
      edit({job:job.id, version:job.version, workflow:updated.workflow, query})
      showCanvas()
    }
  }
  return <div>
    <label>Revise with Query
      <textarea rows={3} placeholder="Describe a change to this draft…" value={input}
        onChange={e => write(e.target.value)} maxLength={900} disabled={!!draft}/>
    </label>
    <button disabled={!!draft || !input.trim() || locked} onClick={preview}>
      {guideQuestion(input) ? 'Explain agent' : 'Preview changes'}
    </button>
    {answer && <ChatReply text={answer}/>}
  </div>
}

function ResolveIntent({job}:{job:Job}) {
  const {open,mutate,locked}=useServer()
  async function select(kind:string) {
    const {query,observations,without_llm,offline}=job
    const created=await mutate('/proposals',{query,observations,kind,without_llm,offline,live:false})
    if (created) open(created.id)
  }
  return <>
    <p>Choose a capability for a new draft with the same request and processing limits.</p>
    <div className="sv-samples">
      {Object.entries(examples).map(([kind,[name]]) =>
        <button key={kind} disabled={locked} onClick={() => select(kind)}>{name}</button>
      )}
    </div>
  </>
}

export function EnterpriseQuery({showAgents}:{showAgents:()=>void}) {
  const {job, showCanvas} = useServer()
  return <div className="sv sv-query">
    <JobSelector/>
    <Feedback/>
    {!job ? <Learn/> : <>
      <StageActions job={job} showAgents={showAgents}/>
      <JobCard job={job}/>
      {job.phase==='REVIEW' && <ResolveIntent job={job}/>}
      {job.workflow && ['BUILD','TESTED','APPLIED','APPROVED','BLOCKED'].includes(job.phase) && <Revise key={job.id} job={job}/>}
      <button onClick={showCanvas}><PanelRight/> View enterprise canvas</button>
    </>}
  </div>
}

export function EnterpriseActivity({agent}:{agent?:string}) {
  const {job, events,stream,data} = useServer()
  const completed = new Map<string, number>()
  for (const event of events) {
    if (event.status==='DONE' && !completed.has(event.role)) completed.set(event.role,event.id)
  }
  return <div className="sv sv-activity">
    <JobSelector/>
    <Feedback/>
    {job && <small>{stream?'Connected':'Snapshot'} · {job.phase} · v{job.version}</small>}
    {events.filter(e => !agent || e.role.toLowerCase()===agent).map(e =>
      <details key={e.id}>
        <summary><Portrait id={e.role.toLowerCase()}/>
          {e.department && data?.departments?.[e.department]?.name} · {e.role} · {e.status}
          <small>{new Date(e.at).toLocaleTimeString()}</small>
        </summary>
        <Summary value={e.artifact}/>
        {completed.get(e.role)===e.id && job?.artifacts[e.role]!=null &&
          <Summary value={job.artifacts[e.role]}/>}
      </details>)}
  </div>
}
