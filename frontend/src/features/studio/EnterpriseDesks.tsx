import { useRef, useState } from 'react'
import { ChatReply } from './ChatReply'
import { ArrowUpRight, Building2, CalendarClock, Check, ChevronDown, Clock, FileText, History, Pencil, Play, RefreshCw, Send, Unlink, X } from 'lucide-react'
import { useServer, type Desk, type Approval, type Run } from './enterprise'
import { Feedback, mask, Summary } from './EnterpriseDetails'

function Review({item}:{item:Approval}) {
  const {locked,mutate,data} = useServer()
  const receipt=data?.receipts?.find(r=>r.id===item.id)
  const [editing,toggle] = useState(false)
  const [body,write] = useState(item.body)
  async function decide(decision:string) {
    const response = await mutate<Approval>('/approvals/'+item.id+'/decisions',
      {decision,...(decision==='EDIT' && {body:mask(body.trim())})})
    if (response) toggle(false)
  }
  return <section className="sv-box sv-review" aria-label={'Review '+item.channel+' '+item.case_ref}>
    <div className="sv-row">
      <strong>{item.channel}</strong>
      <small>{item.case_ref} · {item.revision}</small>
      <span className="flex"/>
      <strong role="status">{item.status}</strong>
    </div>
    <p>To · {item.target}</p>
    <strong>{item.subject}</strong>
    {editing ? <textarea aria-label="Draft body" maxLength={2400} rows={5}
      value={body} onChange={e => write(e.target.value)}/> : <p className="sv-body">{item.body}</p>}
    {['PENDING','DEFERRED'].includes(item.status) && <div className="sv-row">
      {editing ? <>
        <button disabled={locked || !body.trim()} onClick={() => decide('EDIT')}><Check/> Save edits</button>
        <button disabled={locked} onClick={() => { toggle(false); write(item.body) }}>Cancel</button>
      </> : <>
        <button disabled={locked} onClick={() => toggle(true)}><Pencil/> Edit</button>
        <button disabled={locked || item.status==='DEFERRED'} onClick={() => decide('DEFER')}><Clock/> Defer</button>
        <button disabled={locked} onClick={() => decide('REJECT')}><X/> Skip</button>
        <button disabled={locked} className="primary" onClick={() => decide('APPROVE')}><Send/> Approve · Test channel</button>
      </>}
    </div>}
    {receipt && <p>Receipt · {receipt.mode} · {receipt.id} · {new Date(receipt.at).toLocaleString()}</p>}
    <details><summary>Action record</summary><Summary value={item}/></details>
  </section>
}

export function RunReport({run}:{run:Run}) {
  const {data} = useServer()
  const [selected,inspect] = useState<number>()
  const {rows=[],evidence=[],...rest} = run.result
  const record = selected!==undefined && rows[selected]
  const refs = record && Array.isArray(record.evidence_refs)?record.evidence_refs:[]
  const tickets=data?.approvals.filter(a=>a.run_id===run.id && a.status!=='REPLACED') ?? []
  const replaced=data?.approvals.filter(a=>a.run_id===run.id && a.status==='REPLACED') ?? []
  return <section className="sv-report" aria-label="Run result">
    <div className="sv-row">
      <strong>{run.status}</strong>
      <small>{run.mode} · {run.latency_ms} ms · {run.model_calls} model calls</small>
      <small>Run · {run.id}</small>
      <small>Release · {run.release_id}</small>
    </div>
    {run.next_run_id && <p>Handoff · {run.next_run_id}</p>}
    {run.parent_id && <p>From run · {run.parent_id}</p>}
    {rows.length>0 && <div className="sv-table">
      <table>
        <thead><tr><th>Record</th><th>Decision</th><th>Reason</th><th>Model</th><th>Owner</th></tr></thead>
        <tbody>
          {rows.map((row,i) => <tr key={i}>
            <td><button onClick={() => inspect(i)} aria-pressed={i===selected}>
              <FileText/>{String(row.case_ref || row.title || i+1)}
            </button></td>
            <td>{String(row.decision ?? '—')}</td>
            <td>{String(row.reason_code ?? '—')}</td>
            <td>{String(row.model_version ?? '—')}</td>
            <td>{String(row.owner_ref ?? '—')}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}
    {record && <div className="sv-box">
      <div className="sv-row">
        <strong>Decision &amp; sources</strong>
        <button aria-label="Close sources" onClick={() => inspect(undefined)}><X/></button>
      </div>
      <Summary value={record}/>
      {evidence.filter(item => refs.includes(item.id)).map((item,i) =>
        <details open key={i}><summary>{String(item.source)} · {String(item.record_key)}</summary><Summary value={item}/></details>
      )}
    </div>}
    <details><summary>All evidence · {evidence.length}</summary><Summary value={evidence}/></details>
    <details><summary>Execution trace &amp; outputs</summary><Summary value={rest}/></details>
    {tickets.length>0 && <>
      <h3>Review · Test channels only</h3>
      <p>Each approval applies to one draft. The server checks the recipient, access, source and revision before dispatch.</p>
      {tickets.map(item => <Review item={item} key={item.id}/>)}
      {replaced.length>0 && <details><summary>Previous revisions · {replaced.length}</summary><Summary value={replaced}/></details>}
    </>}
  </section>
}

function Settings({desk}:{desk:Desk}) {
  const {locked,mutate,data} = useServer()
  const [at,time] = useState(desk.schedule || (desk.kind==='web'?'07:30':'08:00'))
  const [zone,choose] = useState(desk.timezone ?? 'Asia/Ho_Chi_Minh')
  const [next,connect] = useState(desk.next_desk_id ?? '')
  function set(action:string, fields:Record<string,unknown>={}) {
    return mutate<Desk>('/desks/'+desk.id,{action,...fields})
  }
  return <details>
    <summary>Releases, schedule &amp; handoff</summary>
    <div className="sv-row">
      <label>Daily at<input type="time" value={at} onChange={e => time(e.target.value)}/></label>
      <label>Time zone<select value={zone} onChange={e => choose(e.target.value)}>
        <option>Asia/Ho_Chi_Minh</option><option>Asia/Singapore</option><option>UTC</option>
      </select></label>
      <button disabled={locked || !desk.active_release_id || !at}
        onClick={() => set('SCHEDULE',{schedule:at,timezone:zone})}><CalendarClock/> Save schedule</button>
      {desk.schedule && <button disabled={locked} onClick={() => set('SCHEDULE',{schedule:null})}>Stop schedule</button>}
    </div>
    {desk.kind==='tracker' && <div className="sv-row">
      <label>Waiting rows to
        <select value={next} onChange={e => connect(e.target.value)}>
          <option value="">No handoff</option>
          {data?.desks.filter(d => d.kind==='nudger' && d.active_release_id).map(d =>
            <option key={d.id} value={d.id}>{d.title} · {d.id.slice(-5)}</option>)}
        </select>
      </label>
      <button disabled={locked} onClick={() => set('HANDOFF',{next_desk_id:next || null})}>Save handoff</button>
    </div>}
    {desk.releases.map(r => <div className="sv-row" key={r.id}>
      <strong>v{r.version}</strong><code title={r.digest}>{r.digest?.slice(0,16)}</code>
      {desk.active_release_id===r.id
        ? <button disabled={locked} onClick={() => set('DETACH')}><Unlink/> Detach</button>
        : <button disabled={locked} onClick={() => set('ROLLBACK',{release_id:r.id})}><History/> Roll back</button>}
    </div>)}
  </details>
}

// Keep the key across a transport failure, so retrying cannot enqueue a second run.
function DeskCard({desk}:{desk:Desk}) {
  const {data,locked,mutate,review,reviewRun,open,reload} = useServer()
  const [scenario,pick] = useState('default')
  const [live, setLive] = useState(false)
  const pending = useRef<{scenario:string; live:boolean; key:string}|null>(null)
  const runs = data?.runs.filter(r => r.desk_id===desk.id) ?? []
  const job = data?.jobs.find(j => j.desk_id===desk.id)
  const current = runs.find(r => r.id===review) ?? runs[0]
  const active = desk.releases.find(r => r.id===desk.active_release_id)
  async function run() {
    if (!pending.current || pending.current.scenario!==scenario || pending.current.live!==live)
      pending.current = {scenario,live,key:crypto.randomUUID()}
    const result=await mutate<Run>('/runs',{desk_id:desk.id,scenario,live,idempotency_key:pending.current.key})
    if (result) {
      pending.current=null
      reviewRun(result.id)
    }
  }
  return <div className="sv-box">
    <div className="sv-row">
      <strong>{desk.title}</strong>
      <small>{active?'v'+active.version:'Detached'} {desk.schedule && '· '+desk.schedule}</small>
      <span className="flex"/>
      {job && <button onClick={() => open(job.id,true,false)}>Canvas <ArrowUpRight/></button>}
      {data?.gateway.mode==='LIVE' && !job?.offline && !job?.without_llm &&
        <label className="sv-check"><input type="checkbox" checked={live} disabled={locked}
          onChange={e=>setLive(e.target.checked)}/>Explain counts with Luna</label>}
      {desk.kind==='web' && <select aria-label="Test scenario" value={scenario} onChange={e => pick(e.target.value)}>
        <option value="default">Default</option>
        <option value="no_change">No change</option>
        <option value="b_offline">Feed B offline</option>
      </select>}
      <button className="primary" disabled={locked || !desk.active_release_id} onClick={run}><Play/> Run</button>
    </div>
    <Settings key={[desk.id,desk.schedule,desk.next_desk_id].join()} desk={desk}/>
    {current && <>
      <div className="sv-row">
        <select aria-label="Run history" value={current.id} onChange={e => reviewRun(e.target.value)}>
          {runs.map(r => <option key={r.id} value={r.id}>{r.status} · {r.id}</option>)}
        </select>
        <button disabled={locked} onClick={() => reload()}><RefreshCw/> Refresh</button>
      </div>
      {current.model && <ChatReply text={current.model.summary + ' · ' + current.model.model}/>}
      <RunReport run={current} key={current.id}/>
    </>}
  </div>
}
export function EnterpriseDesks({filter, inline = false}:{filter:string; inline?:boolean}) {
  const {data,job,open,review,locked,active,close} = useServer()
  const desks = data?.desks.filter(d => d.title.toLowerCase().includes(filter.trim().toLowerCase())) ?? []
  const [manual,expand] = useState<boolean>()
  const expanded = manual ?? (active && !!job)
  const [choice,select] = useState('')
  const current = desks.find(d => d.id===choice) ?? desks.find(d => d.id===job?.desk_id)
    ?? desks.find(d => d.id===data?.runs.find(r => r.id===review)?.desk_id) ?? desks[0]
  return <section className="sv sv-desks" aria-label="Enterprise desks">
    {!inline && <button className="sv-desk-toggle" aria-label="Enterprise desks" aria-expanded={expanded} onClick={() => expand(!expanded)}>
      <Building2/>
      <strong>Enterprise desks</strong>
      <small>{data ? desks.length : '…'}</small>
      <span className="flex"/>
      {expanded && 'Collapse'}
      <ChevronDown/>
    </button>}
    {(inline || expanded) && <>
      <div className="sv-row">
        {current && <select aria-label="Enterprise desk" value={current.id} onChange={e => select(e.target.value)}>
          {desks.map(d => <option key={d.id} value={d.id}>{d.title} · {d.id.slice(-5)}</option>)}
        </select>}
        <button disabled={locked} onClick={() => open()}>New enterprise query</button>
        {inline && <button aria-label="Close enterprise workspace" onClick={close}><X/></button>}
      </div>
      <Feedback/>
      {current && <DeskCard key={current.id} desk={current}/>}
    </>}
  </section>
}
