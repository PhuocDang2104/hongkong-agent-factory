import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronRight,
  Clock3,
  Download,
  Layers,
  MessageSquare,
  Play,
  Plus,
  Search,
  Settings2,
  X,
} from 'lucide-react'
import { baySize, slots } from '@/plugins/office3d/atomix/Bays'
import { building, download, starter } from './factory'
import { bankAction, bankActions, editions, reportFor, reports } from './bank'
import {
  actions,
  frequencies,
  initialRecord,
  sampleFeed,
  type Desk,
  type RecordState,
  type Settings,
} from './operations'
import type { Operations } from './useOperations'
import { Portrait } from './Portrait'

export function deskNumber(index: number) {
  return String(index + 1).padStart(2, '0')
}
const stamp = (at: number) =>
  new Date(at).toLocaleString('en-GB', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

function Face({ desk }: { desk: Desk }) {
  const slot = desk.index % baySize
  return <Portrait id={desk.id} robot={{ shirt: slots[slot].color, style: slot % 3 }} />
}

export function deskStatus(desk: Desk, record?: RecordState) {
  const latest = desk.session.versions.at(-1)
  if (desk.id !== starter.id && building(latest)) return 'Building'
  if (latest?.error) return desk.version ? 'Update failed' : 'Stopped'
  if (record?.due) return 'Scheduled'
  return record?.history.length ? 'Completed' : 'Ready'
}

type PanelProps = {
  ops: Operations
  workflow: (id: string) => void
  selected: string
  choose: (id: string) => void
  query: (id?: string) => void
  close: () => void
}

export function DeskPanel(props: PanelProps) {
  const { ops, selected, choose, close, query } = props
  const [filter, search] = useState('')
  const current = ops.desks.find((d) => d.id === selected)
  const visible = ops.desks.filter((d) =>
    (d.title + ' ' + deskNumber(d.index)).toLowerCase().includes(filter.trim().toLowerCase()),
  )
  return (
    <aside className="work-drawer desk-panel" aria-label="Agent library">
      <div className="desk-heading">
        {current ? (
          <button onClick={() => choose('')} aria-label="Back to desk directory">
            <ArrowLeft />
          </button>
        ) : (
          <Layers />
        )}
        <strong>{current ? 'Inspect desk ' + deskNumber(current.index) : 'Agents'}</strong>
        <span className="flex" />
        <button onClick={close} aria-label="Close panel">
          <X />
        </button>
      </div>
      {ops.problem && (
        <div className="desk-error" role="alert">
          {ops.problem}
          <button onClick={ops.dismiss} aria-label="Dismiss error">
            <X />
          </button>
        </div>
      )}
      {current ? (
        <Inspector key={current.id} {...props} desk={current} />
      ) : (
        <div className="desk-scroll">
          <label className="desk-search">
            <Search />
            <input
              type="search"
              placeholder="Find an agent"
              aria-label="Find a desk"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="desk-totals">
            <span>{ops.desks.length} assigned</span>
            <span>{ops.desks.filter((d) => ops.records[d.id]?.due).length} scheduled</span>
          </div>
          {visible.map((d) => {
            const record = ops.records[d.id] ?? initialRecord(d)
            return (
              <button className="desk-item" key={d.id} onClick={() => props.workflow('desk:' + d.id)}>
                <Face desk={d} />
                <span>
                  <small>
                    Desk {deskNumber(d.index)} · {deskStatus(d, record)}
                  </small>
                  <strong>{d.title}</strong>
                  <small>{actions[record.settings.action]}</small>
                </span>
                <ChevronRight />
              </button>
            )
          })}
          {!visible.length && <p>No matching desks.</p>}
          <button className="desk-primary" onClick={() => query()}>
            <Plus />
            Create in Query
          </button>
          <p>Create an agent in Query to assign it a desk.</p>
        </div>
      )}
    </aside>
  )
}

function Inspector({ desk, ops, choose, query, workflow }: PanelProps & { desk: Desk }) {
  const [tab, switchTab] = useState<'Overview' | 'Configure' | 'History'>('Overview')
  const record = ops.records[desk.id] ?? initialRecord(desk)
  const { settings, history, due } = record
  const rev = desk.session.versions[desk.version - 1]
  const latest = desk.session.versions.at(-1)!
  const target = ops.desks.find((d) => d.id === settings.next)
  const open = () => {
    if (!rev) return
    download(rev.spec, desk.id, desk.version)
  }
  return (
    <div className="desk-scroll">
      <div className="desk-profile">
        <Face desk={desk} />
        <div>
          <small>
            Agent · {deskStatus(desk, record)}
            {desk.version > 0 && ' · v' + desk.version}
          </small>
          <h2>{desk.title}</h2>
        </div>
      </div>
      {desk.version !== desk.session.versions.length && (
        <p role="status">
          {latest.error ||
            'Building v' + desk.session.versions.length + ' · ' + latest.checkpoints.length + '/10'}
          {rev && ' · Runs still use v' + desk.version}.
        </p>
      )}
      <button className="desk-link" onClick={() => workflow('desk:' + desk.id)}>
        <Layers />
        {record.workflow ? 'Edit active workflow' : 'Open workflow'}
        <ChevronRight />
      </button>
      <div className="desk-tabs">
        {(['Overview', 'Configure', 'History'] as const).map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => switchTab(name)}>
            {name}
          </button>
        ))}
      </div>
      {tab === 'Configure' ? (
        <Config desk={desk} ops={ops} record={record} done={() => switchTab('Overview')} />
      ) : tab === 'History' ? (
        <>
          <p>Last 15 runs · Local time</p>
          {!history.length && <p>No runs yet. Choose Run now in Overview to get started.</p>}
          {history.map((entry, i) => (
            <details key={entry.at + '-' + i} className="desk-receipt" open={i === 0}>
              <summary>
                {entry.trigger} · v{entry.version}
                <small>{stamp(entry.at)}</small>
              </summary>
              <Result ops={ops} record={record} index={i} choose={choose} desk={desk} />
            </details>
          ))}
        </>
      ) : (
        <>
          <div className="desk-summary">
            <h3>
              <Bot />
              {actions[settings.action]}
            </h3>
            <p>{rev?.request ?? latest.request}</p>
            {(settings.action === 'summary' || settings.action === 'digest') && (
              <small>Local sample · {settings.keywords || 'All topics'}</small>
            )}
            <div>
              <Clock3 />
              {due ? 'Next · ' + stamp(due) : 'Manual only'}
            </div>
            {due > 0 && <small>Keep this tab open. Missed runs resume once.</small>}
            {target && (
              <button className="desk-next" onClick={() => choose(target.id)}>
                <ArrowRight />
                Calls {target.title}
              </button>
            )}
          </div>
          <div className="desk-buttons">
            <button
              className="desk-primary"
              disabled={!ops.ready || !rev || !!ops.working}
              onClick={() => void ops.run(desk.id)}
            >
              <Play />
              {ops.working === desk.id ? 'Running…' : 'Run now'}
            </button>
            <button aria-label="Configure agent" onClick={() => switchTab('Configure')}>
              <Settings2 />
            </button>
          </div>
          {rev && (
            <a
              className="open-tool"
              target={desk.bank ? '_self' : '_blank'}
              rel="noopener noreferrer"
              href={'?tool=' + encodeURIComponent(desk.id) + '&version=' + desk.version}
            >
              <ArrowUpRight />
              Open tool · v{desk.version}
            </a>
          )}
          {history.length > 0 && (
            <section className="desk-receipt" aria-live="polite">
              <h3>
                <Check />
                Latest run
              </h3>
              <small>
                {history[0].trigger} · v{history[0].version} · {stamp(history[0].at)}
              </small>
              <Result ops={ops} record={record} index={0} choose={choose} desk={desk} />
            </section>
          )}
          <div className="desk-buttons">
            <button onClick={() => query(desk.id)}>
              <MessageSquare />
              Query
            </button>
            <button disabled={!rev} onClick={open}>
              <Download />
              Tool HTML
            </button>
          </div>
        </>
      )}
    </div>
  )
}

type ResultProps = Pick<PanelProps, 'ops' | 'choose'> & { desk: Desk; record: RecordState; index: number }
function Result({ ops, desk, record, index, choose }: ResultProps) {
  const item = record.history[index]
  const next = ops.desks.find((d) => d.id === item.next)
  return (
    <>
      <p>{actions[item.action]}</p>
      <strong>{item.summary}</strong>
      {item.lines.length > 0 && (
        <ul>
          {item.lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
      {item.action === 'package' && desk.session.versions[item.version - 1] && (
        <button
          className="desk-next"
          onClick={() => download(desk.session.versions[item.version - 1].spec, desk.id, item.version)}
        >
          <Download />
          Download v{item.version}
        </button>
      )}
      {next && (
        <button className="desk-next" onClick={() => choose(next.id)}>
          <ArrowRight />
          Sent to {next.title}
        </button>
      )}
    </>
  )
}

function Config({
  ops,
  desk,
  record,
  done,
}: {
  ops: Operations
  desk: Desk
  record: RecordState
  done: () => void
}) {
  const [edit] = useState(record.edit)
  const [draft, change] = useState(record.settings)
  const report = desk.bank && reportFor(desk.session.versions[0].request)
  const [saving, wait] = useState(false)
  const patch = (part: Partial<Settings>) => change((prev) => ({ ...prev, ...part }))
  return (
    <form
      className="desk-form"
      onSubmit={async (event) => {
        event.preventDefault()
        wait(true)
        const ok = await ops.save(desk.id, edit, draft)
        wait(false)
        if (ok) done()
      }}
    >
      <label>
        Operation
        <select
          value={draft.action}
          disabled={!!bankAction(desk.id)}
          onChange={(e) => patch({ action: e.target.value as Settings['action'] })}
        >
          {Object.entries(actions)
            .filter(([key]) => bankAction(desk.id) ? key === bankAction(desk.id) : !Object.hasOwn(bankActions, key))
            .filter(([key]) => (key === 'radar') === (desk.id === starter.id))
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </select>
      </label>
      {draft.action === 'sourcing' ? (
        <p>ACB · PostgreSQL · {desk.bank?.profile[0].asOf}<br/>MS-01 · NCC-02 · KS-03 · DC-04</p>
      ) : draft.action === 'radar' ? (
        <p>
          Edit sources and filters in the workflow. Choose Apply to desk to use your changes for manual and
          scheduled runs.
        </p>
      ) : draft.action === 'report' && report ? (
        <p>ACB · {reports[report].join(' · ')} · {desk.bank?.profile[0].asOf}</p>
      ) : draft.action === 'report' ? (
        <p>
          Count entries and total numeric fields in this browser. Use Open tool to add synthetic records.
          Downloaded copies have separate storage.
        </p>
      ) : draft.action === 'package' ? (
        <p>Build the latest successful version as standalone HTML. Download from the run history.</p>
      ) : (
        <>
          <label>
            {desk.bank && bankAction(desk.id) ? 'Feed override · RSS / Atom / HTML' : 'Sample input'}
            <textarea
              rows={6}
              required={!bankAction(desk.id)}
              maxLength={32000}
              value={draft.source}
              onChange={(e) => patch({ source: e.target.value })}
            />
          </label>
          {bankAction(desk.id) ? <p>
            Leave blank to fetch the <a target="_blank" rel="noreferrer"
              href={draft.action === 'signals' ? editions.signals : editions.banking}>
              {draft.action === 'signals' ? 'AI bulletin' : 'banking RSS feed'}
            </a> on each run · {desk.bank?.profile[0].asOf}. Use authorised exports only.
            {draft.action === 'signals' && ' JSON: [{"channel":"X","date":"2026-12-22","text":"LLM news","visibility":"public","authorized":true}]'}
          </p> : <><p>
            Paste synthetic RSS, Atom or one “Topic | Headline” per line. Up to 100 items. No live network
            access.
          </p>
          <button type="button" className="desk-next" onClick={() => patch({ source: sampleFeed })}>
            Restore sample headlines
          </button></>}
          <label>
            Keywords
            <input
              maxLength={160}
              value={draft.keywords}
              placeholder={bankAction(desk.id) ? 'LLM, RAG, SLA' : 'Robotics, energy'}
              onChange={(e) => patch({ keywords: e.target.value })}
            />
          </label>
          <p>
            Match any comma-separated keyword. Leave empty for all topics.
            {draft.action === 'digest' && ' Skip the last 300 matched headlines.'}
          </p>
        </>
      )}
      <label>
        Schedule
        <select
          aria-label="Schedule"
          value={draft.frequency}
          onChange={(e) => patch({ frequency: e.target.value as Settings['frequency'] })}
        >
          {Object.entries(frequencies).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {draft.frequency === 'daily' && (
        <label>
          Local time
          <input
            type="time"
            required
            value={draft.clock}
            onChange={(e) => patch({ clock: e.target.value })}
          />
        </label>
      )}
      <p>
        Keep this tab open for scheduled runs. If the browser sleeps or closes, one missed run resumes on
        return.
      </p>
      <label>
        Call after success
        <select value={draft.next} onChange={(e) => patch({ next: e.target.value })}>
          <option value="">End here</option>
          {ops.desks
            .filter((d) => d.id !== desk.id && d.version)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {deskNumber(d.index)} · {d.title}
              </option>
            ))}
        </select>
      </label>
      <p>
        The next desk receives these results as input. Reports, HTML builders and ACB desks use their own sources.
      </p>
      <button className="desk-primary" disabled={!ops.ready || !desk.version || saving}>
        <Check />
        Save configuration
      </button>
    </form>
  )
}
