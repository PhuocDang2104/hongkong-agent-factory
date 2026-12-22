import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  CodeXml,
  Compass,
  Download,
  LoaderCircle,
  MessageSquare,
  MonitorCog,
  Radio,
  ShieldCheck,
} from 'lucide-react'
import { mascots } from '@/plugins/office3d/atomix/Mascots'
import { Portrait } from './Portrait'
import { download, starter, titleOf, type Run, type Person } from './factory'
import type { Workshop } from './useWorkshop'
import { useLanguage } from './language'
import { stamp } from './model'

const departments = {
  product: [ClipboardList, '#b55b06', 'Product', 'Scope'],
  architecture: [Compass, '#2458db', 'Architecture', 'Design'],
  engineering: [CodeXml, '#7746c3', 'Engineering', 'Build'],
  quality: [ShieldCheck, '#00826f', 'Risk', 'Validate'],
  operations: [MonitorCog, '#ac456c', 'Operations', 'Release'],
} as const
export function info(id: string) {
  return departments[id as keyof typeof departments]
}
export function RoomIcon({ id }: { id: string }) {
  const [Symbol, color] = info(id)
  return (
    <span className="room-icon" style={{ color, background: color + '12' }}>
      <Symbol />
    </span>
  )
}
export type Page = 'Office' | 'Agents' | 'Skills/Tools' | 'Archive' | 'Settings'
export function Status({ state }: { state: string }) {
  const Symbol = state === 'Done' ? BadgeCheck : state === 'Working' ? LoaderCircle : CircleDashed
  return (
    <span className={'phase ' + state.toLowerCase()}>
      <Symbol />
      {state}
    </span>
  )
}
export function SessionSelect({ work, compact = false }: { work: Workshop; compact?: boolean }) {
  const { t } = useLanguage()
  const { sessions, run, pick } = work
  return (
    <div className="session-select">
      <label>
        <Bot />
        <select aria-label={t('Phiên làm việc', 'Build session')} value={run.session.id} onChange={(e) => pick(e.target.value)}>
          <option disabled value="">
            {t('Chọn phiên làm việc', 'Choose a session')}
          </option>
          {sessions.map((s, i) => (
            <option key={s.id} value={s.id}>
              {s.versions.length ? titleOf(s) : t('Agent mới', 'New agent')}
              {s.id === starter.id
                ? ' · Demo'
                : sessions.some((other, j) => j !== i && titleOf(other) === titleOf(s))
                  ? ' · ' + (i + 1)
                  : ''}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
      {!compact && !!run.version && (
        <label className="version">
          <select
            aria-label={t('Phiên bản', 'Version')}
            value={run.version}
            onChange={(e) => pick(run.session.id, Number(e.target.value))}
          >
            {run.session.versions.map((_, i) => (
              <option value={i + 1} key={i}>
                v{i + 1}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
      )}
    </div>
  )
}
export function DownloadTool({ run }: { run: Run }) {
  const { t } = useLanguage()
  const label = t('Tải công cụ', 'Download tool')
  return (
    <button
      className="light-button download"
      title={label}
      aria-label={label}
      disabled={!run.ready}
      onClick={() => run.revision && download(run.revision.spec, run.session.id, run.version)}
    >
      <Download />
      <span>{label}</span>
    </button>
  )
}
function timeFor(run: Run, t: number) {
  return run.demo ? stamp(t) : new Date(t * 1000).toLocaleTimeString('en-GB', { hour12: false })
}
export function RunSummary({ run }: { run: Run }) {
  return (
    <div className="run-summary">
      <div className="row">
        <b>{titleOf(run.session)}</b>
        <span>{run.done * 10}%</span>
      </div>
      <div
        className="segments"
        role="progressbar"
        aria-label="Task completion"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={run.done}
      >
        {run.people.map((a) => (
          <i key={a.id} className={a.state.toLowerCase()} />
        ))}
      </div>
      <small>
        {run.done} of 10 complete · {run.active.length} working{run.demo ? ' · Demo' : ''}
      </small>
    </div>
  )
}
type Focus = (id: string) => void
export function TaskRow({ person, onAgent, run }: { person: Person; onAgent: Focus; run: Run }) {
  const t = person.task
  return (
    <details className="work-row">
      <summary>
        <ChevronRight className="caret" />
        <span className="task-number">{t?.id.toUpperCase()}</span>
        <strong>{t?.title ?? 'No assignment'}</strong>
        <span className="assignment">
          <Portrait id={person.id} />
          {person.name}
        </span>
        <Status state={person.state} />
      </summary>
      <div className="row-detail">
        <p>{t?.detail ?? 'Start a session to assign this worker.'}</p>
        <small>
          {person.role} · {run.revision?.spec.title} · v{run.version}
        </small>
        <button onClick={() => onAgent(person.id)}>
          Locate {person.name}
          <ArrowUpRight />
        </button>
      </div>
    </details>
  )
}
export function Stream({ run, full = false, onAgent }: { run: Run; full?: boolean; onAgent: Focus }) {
  const [filter, change] = useState('All')
  const events = run.events.filter(
    (e) => filter === 'All' || (filter === 'Completed' ? e.verb === 'completed' : e.verb === 'started'),
  )
  return (
    <div className={'stream' + (full ? ' history' : '')}>
      <div className="stream-bar">
        <strong>
          <Radio /> {full ? 'Activity' : 'Build log'}
        </strong>
        <span className="log-count">{events.length}</span>
        <div className="filters">
          {['All', 'Started', 'Completed'].map((item) => (
            <button aria-pressed={filter === item} key={item} onClick={() => change(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="stream-body">
        {run.revision?.error && <p role="alert">{run.revision.error}</p>}
        {full &&
          run.session.messages
            .filter(
              (m) =>
                m.version === run.version &&
                m.time >= (run.events[0]?.time ?? 0) &&
                m.text !== run.revision?.request,
            )
            .slice()
            .reverse()
            .map((m, i) => (
              <div key={i} className="entry chat-line">
                <code>{timeFor(run, m.time)}</code>
                <MessageSquare />
                <span>
                  <b>{m.role}</b> {m.text}
                </span>
              </div>
            ))}
        {events.map(({ task, time, verb }) => {
          const person = run.people.find((a) => a.id === task.agent)!
          const Symbol = verb === 'completed' ? Check : ArrowRight
          return (
            <button className={'entry ' + verb} key={task.id + verb} onClick={() => onAgent(person.id)}>
              <code>{timeFor(run, time)}</code>
              <span className="event-dot">
                <Symbol />
              </span>
              <span>
                <b>{person.name}</b> {verb} <strong>{task.title}</strong>
                {full && (
                  <small>
                    {info(person.room)[2]} · {person.role} · {task.id.toUpperCase()}
                  </small>
                )}
              </span>
              <ArrowUpRight className="out" />
            </button>
          )
        })}
        {!events.length && <p className="muted">No matching steps yet.</p>}
        {full &&
          run.session.messages
            .filter(
              (m) =>
                m.version === run.version &&
                m.time < (run.events[0]?.time ?? 0) &&
                m.text !== run.revision?.request,
            )
            .slice()
            .reverse()
            .map((m, i) => (
              <div key={i} className="entry chat-line">
                <code>{timeFor(run, m.time)}</code>
                <MessageSquare />
                <span>
                  <b>{m.role}</b> {m.text}
                </span>
              </div>
            ))}
        {full && run.revision && (
          <div className="entry chat-line">
            <code>{timeFor(run, run.revision.started)}</code>
            <MessageSquare />
            <span>
              <b>Request</b> {run.revision.request}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
export function Team({ run, onAgent }: { run: Run; onAgent: Focus }) {
  const [find, search] = useState('')
  const [stage, filter] = useState('')
  const agents = run.people.filter(
    (a) =>
      (!stage || stage === a.room) &&
      [a.name, a.role, a.task?.title, mascots[a.id]?.animal].join(' ').toLowerCase().includes(find.toLowerCase()),
  )
  return (
    <div className="team-page">
      <div className="team-controls">
        <input
          type="search"
          placeholder="Search workers"
          aria-label="Search workers or tasks"
          value={find}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Department" value={stage} onChange={(e) => filter(e.target.value)}>
          <option value="">All departments</option>
          {run.stages.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      {run.stages.map((room) => {
        const members = agents.filter((person) => person.room === room.id)
        if (!members.length) return null
        return (
          <section className="team-list" key={room.id} aria-label={room.name}>
            <h3 className="team-department">
              <RoomIcon id={room.id} />
              {room.name}
              <small>{info(room.id)[3]}</small>
            </h3>
            {members.map((a) => (
              <details className="agent-record" key={a.id}>
                <summary className="team-member">
                  <span className="assignment">
                    <Portrait id={a.id} />
                    <span>
                      <b>{a.name}</b>
                      <small>{mascots[a.id]?.animal}<span className="compact-role"> · {a.role}</span></small>
                    </span>
                  </span>
                  <span className="department">{a.role}</span>
                  <span className="task-label">{a.task?.title ?? 'No task assigned'}</span>
                  <Status state={a.state} />
                  <ChevronDown className="out" />
                </summary>
                <div className="agent-history">
                  <AgentLog person={a} run={run} />
                  <button className="light-button" onClick={() => onAgent(a.id)}>
                    View profile <ArrowUpRight />
                  </button>
                </div>
              </details>
            ))}
          </section>
        )
      })}
      {!agents.length && <p className="muted">No matching workers.</p>}
    </div>
  )
}

export function AgentLog({ person, run }: { person: Person; run: Run }) {
  const events = run.events.filter((item) => item.task.agent === person.id)
  return (
    <div className="agent-log">
      <strong>{person.task?.title ?? 'No assigned task'}</strong>
      <p>{person.task?.detail ?? 'Choose a session to see this worker’s tasks.'}</p>
      {events.map((item) => (
        <div key={item.verb}>
          <code>{timeFor(run, item.time)}</code>
          {item.verb === 'completed' ? <Check /> : <Radio />}
          {item.verb === 'completed' ? 'Task completed' : 'Task started'} · {item.task.id.toUpperCase()}
        </div>
      ))}
      {!events.length && (
        <small>
          {person.state === 'Queued' ? 'Waiting for the previous step.' : 'No events for this session.'}
        </small>
      )}
    </div>
  )
}
