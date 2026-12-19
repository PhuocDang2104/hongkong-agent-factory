import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  FileOutput,
  Radio,
  Database,
  FileText,
  Check,
  ChevronRight,
  CirclePlus,
  Download,
  Layers,
  MessageSquare,
  PanelRightClose,
  Search,
  UsersRound,
  Workflow,
  X,
} from 'lucide-react'
import {
  AgentLog,
  DownloadTool,
  RoomIcon,
  RunSummary,
  SessionSelect,
  Status,
  Stream,
  TaskRow,
  Team,
} from './Workspace'
import { building, download, starter, titleOf, type Session } from './factory'
import { stamp } from './model'
import { Portrait } from './Portrait'
import { Query } from './Query'
import { defaultWorkflow, initialRecord } from './operations'
import type { Operations } from './useOperations'
import { isSource, title } from './pipeline'
import { deskNumber } from './DeskPanel'
import type { Workshop } from './useWorkshop'

export type Mode = 'Activity' | 'Agents' | 'Workers' | 'Query'
type Actions = {
  work: Workshop
  ops: Operations
  inspect: (id: string) => void
  show: (mode: Mode) => void
  canvas: (id: string) => void
  inCanvas: boolean
  locate: (id: string) => void
  openDesk: (id: string) => void
  workflow: (id: string) => void
}
export function Finder({
  work,
  inspect,
  show,
  canvas,
  workflow,
}: {
  work: Workshop
  ops: Operations
  inspect: Actions['inspect']
  show: Actions['show']
  canvas: Actions['canvas']
  workflow: Actions['workflow']
}) {
  const [q, type] = useState(''),
    [visible, open] = useState(false),
    [cursor, highlight] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const { run } = work
  const list = [
    ...work.sessions.map((s) => ({
      label: titleOf(s),
      kind: 'Agent',
      go: () => canvas(s.id),
    })),
    ...run.stages.map((s) => ({ label: s.name, kind: 'Department', go: () => inspect(s.id) })),
    ...run.people.map((a) => ({
      label: a.name + ' · ' + a.role,
      kind: 'Worker',
      go: () => workflow('worker:' + a.id),
    })),
    ...run.tasks.map((t) => ({ label: t.title, kind: 'Task', go: () => inspect(t.agent) })),
  ]
    .filter((r) => r.label.toLowerCase().includes(q.toLowerCase().trim()))
    .slice(0, 8)
  useEffect(() => {
    const search = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open(true)
        requestAnimationFrame(() => input.current?.focus())
      }
    }
    document.addEventListener('keydown', search)
    return () => document.removeEventListener('keydown', search)
  }, [])
  const close = () => {
    open(false)
    type('')
    highlight(0)
    input.current?.blur()
  }
  return (
    <div
      className={'finder' + (visible ? ' finding' : '')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <button
        className="search-trigger"
        aria-label="Open search"
        onClick={() => {
          open(true)
          requestAnimationFrame(() => input.current?.focus())
        }}
      >
        <Search />
      </button>
      <label>
        <Search />
        <input
          ref={input}
          type="search"
          value={q}
          aria-label="Search workspace"
          placeholder="Search agents, workers and tasks"
          onFocus={() => open(true)}
          onChange={(e) => {
            type(e.target.value)
            highlight(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              close()
            }
            if (e.key === 'Enter' && list[cursor]) {
              list[cursor].go()
              close()
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              highlight((i) => Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1))))
            }
          }}
        />
        <kbd>Ctrl K</kbd>
        {visible && (
          <button aria-label="Close search" onClick={close}>
            <X />
          </button>
        )}
      </label>
      {visible && (
        <section>
          {list.map((r, i) => (
            <button
              key={i}
              className={i === cursor ? 'match' : ''}
              onMouseEnter={() => highlight(i)}
              onClick={() => {
                r.go()
                close()
              }}
            >
              <small>{r.kind}</small>
              <span>{r.label}</span>
              <ArrowUpRight />
            </button>
          ))}
          {!list.length && (
            <button
              onClick={() => {
                work.write(q)
                show('Query')
                close()
              }}
            >
              Ask Query about “{q}” <ArrowRight />
            </button>
          )}
        </section>
      )}
    </div>
  )
}

function CardFlow({ session, ops }: { session: Session; ops: Operations }) {
  const desk = ops.desks.find((d) => d.id === session.id)
  if (!desk) return <p>Restore this desk to view its workflow.</p>
  const record = ops.records[desk.id] ?? initialRecord(desk)
  const graph = record.workflow ?? defaultWorkflow(desk, record)
  const inputs = graph.nodes.filter((n) => isSource(n.data.skill) && n.data.skill !== 'model')
  const output = graph.nodes.find((n) => n.data.skill === 'output')
  const Input = record.settings.action === 'report' ? Database : record.settings.action === 'package' ? FileText : Radio
  const names = inputs.map((node) => {
    if (node.data.skill !== 'operation') return title(node)
    if (record.settings.action === 'report') {
      return session.versions.at(-1)!.spec.fields.slice(0, 3).map((field) => field.name).join(', ')
    }
    return record.settings.action === 'package' ? 'Form definition' : 'RSS, Atom, text'
  }).join(' · ')
  return (
    <div className="card-flow">
      <div>
        <Input />
        <span><small>Input</small><strong title={names}>{names}</strong></span>
      </div>
      <ArrowRight />
      <div>
        <FileOutput />
        <span><small>Output</small><strong>{output ? title(output) : 'Result'}</strong></span>
      </div>
    </div>
  )
}

export function Library({
  work,
  ops,
  show,
  canvas,
  openDesk,
  workflow,
  compact = false,
}: Actions & { compact?: boolean }) {
  const [filter, search] = useState('')
  const entries = [
    ...ops.desks.map((desk) => desk.session),
    ...work.sessions.filter((s) => s.versions.length && s.deskSince === undefined),
  ]
  const visible = entries.filter(s => titleOf(s).toLowerCase().includes(filter.trim().toLowerCase()))
  return (
    <div className={'library' + (compact ? ' compact' : '')}>
      <div className="library-bar">
        <label>
          <Search />
          <input
            aria-label="Find a workflow"
            placeholder="Search by name"
            type="search"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          className="primary"
          onClick={() => work.create()}
        >
          <CirclePlus />
          New agent
        </button>
      </div>
      <div className="tool-grid">
        {visible.map((s) => {
          const version = s.versions.length,
            rev = s.versions[version - 1],
            pending = building(rev) && s.id !== starter.id
          const current = work.run.session.id === s.id
          const choose = () => canvas(s.id)
          const desk = ops.desks.find((d) => d.id === s.id)
          return (
            <article className={'tool-card' + (current ? ' current' : '')} key={s.id}>
              <button className="tool-info" onClick={choose}>
                <span className="box-icon">
                  <Bot />
                </span>
                <span>
                  <strong>{titleOf(s)}</strong>
                  <small>
                    Agent
                    {desk && ' · Desk ' + deskNumber(desk.index)}
                  </small>
                </span>
                {current ? <Check /> : <ChevronRight />}
              </button>
              {!compact && <CardFlow session={s} ops={ops} />}
              <div className="tool-actions">
                <span>
                  {s.id === starter.id ? 'Sample' : rev.error ? 'Stopped' : pending ? 'Building' : 'Ready'}
                </span>
                {s.deskSince === undefined ? (
                  <button
                    title="Restore desk"
                    aria-label={'Restore desk for ' + titleOf(s)}
                    onClick={() => work.restoreDesk(s.id)}
                  >
                    <Layers />
                    Restore desk
                  </button>
                ) : (
                  <>
                    <button
                      aria-label={'Open workflow for ' + titleOf(s)}
                      title="Open workflow"
                      onClick={() => workflow('desk:' + s.id)}
                    >
                      <Workflow />
                      {!compact && 'Canvas'}
                    </button>
                    <button
                      aria-label={'Inspect desk for ' + titleOf(s)}
                      title="Inspect desk in 3D"
                      onClick={() => openDesk(s.id)}
                    >
                      <Layers />
                    </button>
                  </>
                )}
                <button
                  title="Edit in Query"
                  onClick={() => {
                    work.pick(s.id)
                    show('Query')
                  }}
                >
                  <MessageSquare />
                  {!compact && 'Query'}
                </button>

                <button
                  disabled={pending || !!rev.error}
                  aria-label={'Download ' + titleOf(s)}
                  title="Download tool"
                  onClick={() => download(rev.spec, s.id, version)}
                >
                  <Download />
                </button>
              </div>
            </article>
          )
        })}
        {!visible.length && <p className="muted">{entries.length ? 'No matching desks.' : 'Open Query to build your first agent.'}</p>}
      </div>
    </div>
  )
}
export function DirectoryPage({ page, ...actions }: Actions & { page: 'Agents' | 'Archive' }) {
  const [index, setIndex] = useState<'Workers' | 'Activity'>('Workers')
  const { work, inspect } = actions
  const { run } = work
  return (
    <section className={'workspace page-' + page.toLowerCase()} aria-label={page + ' workspace'}>
      <div className="work-tools">
        <h2>{page}</h2>
        {page === 'Agents' ? <small>{actions.ops.desks.length} assigned</small> : (
          <>
            <div role="group" className="switch-mode archive-views" aria-label="Archive views">
              <button aria-pressed={index === 'Workers'} onClick={() => setIndex('Workers')}>
                <UsersRound /> Workers
              </button>
              <button aria-pressed={index === 'Activity'} onClick={() => setIndex('Activity')}>
                <Activity /> Activity
              </button>
            </div>
            <SessionSelect work={work} />
          </>
        )}
        <span className="flex" />
        {page === 'Archive' && index === 'Activity' && run.ready && <DownloadTool run={run} />}
      </div>
      <div className="work-scroll">
        {page === 'Agents' ? (
          <Library {...actions} />
        ) : (
          <>
            <div className="work-intro">
              <div>
                <h2>{run.revision?.spec.title ?? titleOf(run.session)}</h2>
                <p>{run.revision?.request ?? 'Open Query to start a build.'}</p>
              </div>
              <RunSummary run={run} />
            </div>
            {index === 'Workers' ? (
              <Team workflow={actions.workflow} key={run.session.id} run={run} onAgent={inspect} />
            ) : (
              <Stream key={run.session.id + run.version} run={run} full onAgent={inspect} />
            )}
          </>
        )}
      </div>
    </section>
  )
}

const modes = [
  ['Activity', Activity],
  ['Agents', Bot],
  ['Workers', UsersRound],
  ['Query', MessageSquare],
] as const
export function Sidebar({
  mode,
  selected,
  close,
  ...actions
}: Actions & { mode: Mode; selected: string; close: () => void }) {
  const { work, inspect, show, locate } = actions
  const { run } = work
  const selectWorker = (id: string) => (actions.inCanvas ? actions.workflow('worker:' + id) : inspect(id))
  const person = run.people.find((p) => p.id === selected)
  const department = run.stages.find((s) => s.id === (person?.room ?? selected))
  return (
    <aside className="work-drawer" aria-label="Workspace panel">
      <div className="side-tabs">
        {modes.map(([name, Symbol]) => (
          <button
            key={name}
            title={name}
            aria-label={name + ' panel'}
            aria-pressed={mode === name}
            onClick={() => show(name)}
          >
            <Symbol />
            {mode === name && name}
          </button>
        ))}
        <span className="flex" />
        {mode === 'Query' && !run.demo && run.revision && <DownloadTool run={run} />}
        <button title="Close panel" aria-label="Close panel" onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      {mode === 'Query' ? (
        <Query work={work} openDesk={actions.openDesk} />
      ) : (
        <>
          {mode !== 'Agents' && (
            <div className="side-session">
              <small>Build session</small>
              <SessionSelect work={work} />
            </div>
          )}
          <div className="side-scroll" key={mode + selected + run.session.id + run.version}>
            {mode === 'Agents' ? (
              <Library {...actions} compact />
            ) : mode === 'Activity' ? (
              <>
                <RunSummary run={run} />
                <div className="mini-jobs">
                  {run.active.map((p) => (
                    <button key={p.id} onClick={() => inspect(p.id)}>
                      <Portrait id={p.id} />
                      <span>
                        <b>{p.name}</b> · Working<small>{p.task?.title}</small>
                      </span>
                      <ArrowUpRight />
                    </button>
                  ))}
                </div>
                <Stream run={run} onAgent={inspect} />
              </>
            ) : department ? (
              <>
                <button
                  className="back-list"
                  onClick={() => (person ? inspect(department.id) : show('Workers'))}
                >
                  <ArrowLeft />
                  {person ? department.name : 'All workers'}
                </button>
                {person ? (
                  <>
                    <div className="bio">
                      <Portrait id={person.id} />
                      <span>
                        <strong>{person.name}</strong>
                        <small>{person.role}</small>
                      </span>
                      <Status state={person.state} />
                    </div>
                    <button className="desk-link" onClick={() => actions.workflow('worker:' + person.id)}>
                      <Workflow />
                      Open workflow
                    </button>
                    <AgentLog run={run} person={person} />
                  </>
                ) : (
                  <>
                    <h2>
                      <RoomIcon id={department.id} />
                      {department.name}
                    </h2>
                    <p className="muted">{department.responsibility}</p>
                    {department.team.map((p) => (
                      <TaskRow run={run} key={p.id} person={p} onAgent={inspect} />
                    ))}
                    <h3 className="log-caption">Recent activity</h3>
                    {run.events
                      .filter((event) => department.team.some((a) => a.id === event.task.agent))
                      .slice(0, 4)
                      .map((event) => (
                        <div className="event-note" key={event.verb + event.task.id}>
                          <code>
                            {run.demo
                              ? stamp(event.time)
                              : new Date(event.time * 1000).toLocaleTimeString('en-GB')}
                          </code>
                          {department.team.find((a) => a.id === event.task.agent)?.name} {event.verb} ·{' '}
                          {event.task.title}
                        </div>
                      ))}
                    {!department.team.some((a) => a.state === 'Working' || a.state === 'Done') && (
                      <p className="event-note">No activity yet.</p>
                    )}
                    <div className="mini-jobs">
                      {department.team.map((p) => (
                        <button key={p.id} onClick={() => selectWorker(p.id)}>
                          <Portrait id={p.id} />
                          <span>
                            {p.name}
                            <small>{p.role}</small>
                          </span>
                          <Status state={p.state} />
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <button className="light-button" onClick={() => locate(selected)}>
                  <Layers />
                  Locate in 3D
                </button>
              </>
            ) : (
              run.stages.map((s) => (
                <div key={s.id} className="roster">
                  <button className="roster-head" onClick={() => inspect(s.id)}>
                    <RoomIcon id={s.id} />
                    {s.name}
                    <ChevronRight />
                  </button>
                  {s.team.map((p) => (
                    <button className="mini-person" key={p.id} onClick={() => selectWorker(p.id)}>
                      <Portrait id={p.id} />
                      <span>
                        <b>{p.name}</b> · {p.role}
                        <small>{p.task?.title ?? 'No assignment'}</small>
                      </span>
                      <Status state={p.state} />
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </aside>
  )
}
