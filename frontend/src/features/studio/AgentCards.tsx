import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  Activity, ArrowUpRight, ChevronRight, Database, Download, Ellipsis, Eye, FileText,
  Landmark, Layers, ListChecks, MessageSquare, Newspaper, NotebookText, Package,
  Play, Rss, ReceiptText, Table2, AudioLines, Workflow,
} from 'lucide-react'
import { clean } from './composer'
import { pickName } from './skillCatalog'
import { deskNumber } from './DeskPanel'
import { building, download, starter, titleOf, type Session } from './factory'
import { title as stepTitle } from './pipeline'
import { BrowserGraph } from './KnowledgeGraph'
import type { GraphPage } from './knowledgeMap'
import { defaultWorkflow, initialRecord, type RecordState } from './operations'
import type { Actions } from './Panels'

function identity(session: Session, record?: RecordState) {
  const action = record?.settings.action
  const spec = session.versions.at(-1)!.spec
  const skills = session.skills ?? []
  const text = clean([spec.title, ...skills.map(pickName), ...(record?.workflow?.nodes.map(n => n.data.skill) ?? [])].join(' '))
  if (action === 'radar' || action === 'digest')
    return { from: Rss, to: Newspaper, hue: 215, description: action === 'radar'
      ? 'Turns social posts and RSS feeds into a daily industry brief.'
      : 'Finds new headlines in the selected feeds and removes repeats.' }
  if (action === 'package')
    return { from: FileText, to: Package, hue: 194, description: 'Packages the latest version as an offline application.' }
  const fields = spec.fields.slice(0, 3).map(f => f.name).join(', ')
  const description = skills.length ? 'Processes records with ' + skills.slice(0, 3).map(pickName).join(', ') + '.'
    : 'Tracks ' + fields + '.'
  if (/\b(stt|tts|conversation|audio|voice|calls?|cuoc goi)\b/.test(text))
    return { from: AudioLines, to: NotebookText, hue: 264, description }
  if (/payment|bank|thanh toan|reconcil|ngan hang/.test(text))
    return { from: Landmark, to: ListChecks, hue: 34, description }
  if (/ocr|invoice|receipt|expense|chi phi|hoa don/.test(text))
    return { from: ReceiptText, to: Table2, hue: 168, description }
  if (action === 'summary')
    return { from: FileText, to: NotebookText, hue: 256, description: 'Groups source items by topic into a short summary.' }
  const hue = [196, 224, 158, 274, 345, 32][Array.from(spec.title).reduce((n, ch) => n + ch.charCodeAt(0), 0) % 6]
  return { from: Database, to: Table2, hue, description }
}

function elapsed(at: number, now: number) {
  const minutes = Math.floor((now - at) / 60000)
  if (minutes < 1) return 'Now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return Math.floor(minutes / 1440) + 'd ago'
}

function AgentCard({ session, now, actions, table }: { table?: boolean; session: Session; now: number; actions: Actions }) {
  const { work, ops, openDesk, canvas, show } = actions
  const [expanded, expand] = useState(false)
  const [failed, fail] = useState(false)
  const { id, versions } = session
  const rev = versions.at(-1)!
  const title = titleOf(session)
  const desk = ops.desks.find(d => d.id === id)
  const record = desk && (ops.records[id] ?? initialRecord(desk))
  const last = record?.history[0]
  const running = ops.working === id
  const pending = building(rev) && id !== starter.id
  const status = running ? 'Running' : !desk ? 'Paused' : pending ? 'Building' : rev.error || failed ? 'Review' : 'Ready'
  const { from: Input, to: Output, hue, description } = identity(session, record)
  const query = () => { work.pick(id); show('Query') }
  async function run() {
    const ok = await ops.run(id)
    fail(!ok)
    expand(true)
  }
  const style = { '--hue': hue } as CSSProperties
  const badge = <span className="agent-state" data-state={status}>{status}</span>
  const time = last ? <button className="agent-time" aria-label={'Last result for ' + title}
    title={new Date(last.at).toLocaleString() + ' · ' + last.summary}
    aria-expanded={expanded} onClick={() => expand(!expanded)}>{elapsed(last.at, now)}</button>
    : <span className="agent-time">{running ? 'Now' : 'Never run'}</span>
  const more = <details className="agent-more" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
  }} onKeyDown={e => {
    if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.open = false; e.currentTarget.querySelector('summary')?.focus() }
  }}>
    <summary aria-label={'More actions for ' + title}><Ellipsis /></summary>
    <div onClick={e => { e.currentTarget.closest('details')!.open = false }}>
      <button onClick={() => canvas(id)}><Workflow /> Open canvas</button>
      <button onClick={query}><MessageSquare /> Edit in Query</button>
      {desk && <button aria-label={'Inspect desk for ' + title} onClick={() => openDesk(id)}><Layers /> Inspect desk</button>}
      <button disabled={pending || !!rev.error} aria-label={'Download ' + title}
        onClick={() => download(rev.spec, id, versions.length)}><Download /> Download</button>
    </div>
  </details>
  const primary = !desk ? <button className="agent-cta" aria-label={'Restore desk for ' + title}
    onClick={() => work.restoreDesk(id)}><Layers /> Restore</button>
    : pending || running ? <button className="agent-cta" onClick={() => running ? openDesk(id) : query()}><Activity /> View</button>
    : rev.error || failed ? <button className="agent-cta" onClick={() => rev.error ? query() : openDesk(id)}><Eye /> Review</button>
    : <button className="agent-cta" disabled={!ops.ready || !!ops.working} onClick={run}><Play /> Run</button>
  const result = expanded && <div className="agent-result" aria-live="polite">
    <button onClick={() => expand(false)}>Close</button>
    {failed ? ops.problem || 'Check the desk settings and try again.' : last && <>
      <b>{last.summary}</b>
      {last.lines.slice(0, 3).map((line, i) => <p key={i}>{line}</p>)}
      <button onClick={() => openDesk(id)}>View history <ArrowUpRight /></button>
    </>}
  </div>

  if (table) return <>
    <tr className="agent-row" style={style}>
      <th scope="row">
        <button className="agent-name" onClick={() => canvas(id)} aria-label={'Open workflow for ' + title}>
          <span className="agent-port"><Input/></span>
          <span><strong>{title}</strong><small title={description}>{description}</small></span>
        </button>
      </th>
      <td>{desk ? 'Desk ' + deskNumber(desk.index) : 'Unassigned'}</td>
      <td>{badge}</td>
      <td>{time}</td>
      <td><div className="agent-row-actions">{more}{primary}</div></td>
    </tr>
    {result && <tr><td colSpan={5}>{result}</td></tr>}
  </>
  return (
    <article className="tool-card agent-card" style={style}>
      <button className="tool-info" onClick={() => canvas(id)} aria-label={'Open workflow for ' + title}>
        <span className="card-flow" aria-hidden="true">
          <span className="agent-port"><Input /></span>
          <span className="agent-link"><ChevronRight /></span>
          <span className="agent-bot" data-style={hue % 5}><i /><b /><i /></span>
          <span className="agent-link"><ChevronRight /></span>
          <span className="agent-port"><Output /></span>
        </span>
        <span className="agent-title">
          <strong>{title}</strong>{desk && <small>Desk {deskNumber(desk.index)}</small>}<ArrowUpRight />
        </span>
        <span className="agent-description" title={description}>{description}</span>
      </button>
      <div className="agent-controls">
        {badge}{time}
        <span className="flex" />
        {more}{primary}
      </div>
      {result}
    </article>
  )
}

function directory(actions: Actions, filter: string) {
  const entries = [
    ...actions.ops.desks.map(d => d.session),
    ...actions.work.sessions.filter(s => s.versions.length && s.deskSince === undefined),
  ]
  const query = clean(filter.trim())
  return { entries, visible: entries.filter(s => clean(titleOf(s)).includes(query)) }
}

export function LocalAgentGraph({ actions, filter }: { actions: Actions; filter: string }) {
  const { visible } = directory(actions, filter)
  const { desks, records } = actions.ops
  // Desk objects are recreated on each clock tick. Keep the diagram stable until its inputs change.
  const key = JSON.stringify(visible.map(s => {
    const desk = desks.find(d => d.id === s.id)
    return [s.id, titleOf(s), s.versions.length, desk?.index, desk?.version, records[s.id]?.edit]
  }))
  const page = useMemo(() => {
    const result: GraphPage = {nodes:[],edges:[],usage:[],impact:[],pending:0,more:false,source:'Browser',as_of:''}
    for (const session of visible) {
      const id = 'Agent:' + session.id
      result.nodes.push({ id, kind:'Agent', label:titleOf(session), version:session.versions.length })
      const desk = desks.find(d => d.id === session.id)
      if (!desk) continue
      const record = records[desk.id] ?? initialRecord(desk)
      const workflow = record.workflow ?? defaultWorkflow(desk, record)
      const deskId = 'Desk:' + desk.id
      result.nodes.push({ id:deskId, kind:'Desk', label:'Desk ' + deskNumber(desk.index) })
      result.edges.push({ source:id, target:deskId, type:'ASSIGNED_TO' })
      const stepId = (step:string) => 'Skill:' + session.id + ':' + step
      for (const node of workflow.nodes) {
        result.nodes.push({ id:stepId(node.id), kind:'Skill', label:stepTitle(node) })
        if (!workflow.edges.some(e => e.target === node.id)) {
          result.edges.push({source:id,target:stepId(node.id),type:'USES'})
        }
      }
      for (const e of workflow.edges) {
        result.edges.push({source:stepId(e.source),target:stepId(e.target),type:'FEEDS'})
      }
    }
    return result
  }, [key])
  return <BrowserGraph page={page}/>
}

export function Library({ filter = '', compact, table, ...actions }: Actions & { filter?: string; compact?: boolean; table?: boolean }) {
  const [now, update] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => update(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  const {entries, visible} = directory(actions, filter)
  const agents = visible.map(session =>
    <AgentCard key={session.id} session={session} now={now} actions={actions} table={table} />)
  if (table && visible.length) return <table className="agent-table" aria-label="Agents">
    <thead><tr>
      <th scope="col">Agent</th><th scope="col">Desk</th><th scope="col">Status</th>
      <th scope="col">Last run</th><th scope="col">Actions</th>
    </tr></thead>
    <tbody>{agents}</tbody>
  </table>
  return (
    <div className={'library' + (compact ? ' compact' : '')}>
      <div className="tool-grid">
        {agents}
        {!visible.length && <p className="muted">{entries.length ? 'No matching agents.' : 'Open Query to build your first agent.'}</p>}
      </div>
    </div>
  )
}
