import { useState } from 'react'
import { Activity, ArrowLeft, CalendarClock, Database, Layers, Move, Server, X } from 'lucide-react'
import { baySize, racks, type RackId } from '@/plugins/office3d/atomix/Bays'
import type { Operations } from './useOperations'
import { deskNumber, deskStatus } from './DeskPanel'
import type { Studio } from './model'

type Props = {
  ops: Operations
  data: Studio
  connected: boolean
  sample: boolean
  open: (id: RackId) => void
}
export type Utility = RackId | 'arrange'

export function RackMarkers({ data, ops, sample, connected, open }: Props) {
  return racks.map(({ id, title }) => (
    <button key={id} className="tag rack-tag" data-anchor={id} onClick={() => open(id)}
      aria-label={'Inspect ' + title} aria-describedby={id + '-preview'}>
      {id === 'database' ? <Database /> : <Server />}
      <strong>{title}</strong>
      <span className="rack-tip" id={id + '-preview'} role="tooltip">
        {id === 'database'
          ? <>{sample ? 'Sample office' : connected ? 'PostgreSQL · Read only' : 'Last snapshot · Offline'}
            <small>{data.rooms.length} departments · {data.agents.length} workers</small></>
          : <>Browser runtime<small>{ops.desks.length} agents · {ops.desks.filter(d => ops.records[d.id]?.due).length} scheduled</small></>}
      </span>
    </button>
  ))
}

export function Infrastructure({ data, connected, sample, ops, active, open, back, close, move }: Props & {
  active: Utility
  back: () => void
  close: () => void
  move: (id: string, index: number) => void
}) {
  const [agent, selectAgent] = useState(ops.desks[0]?.id)
  const [target, choose] = useState('')
  const [table, selectTable] = useState(0)
  const source = ops.desks.find(d => d.id === agent)
  const swap = target && ops.desks.find(d => d.index === Number(target))
  const tables = [
    { label: 'Departments', rows: data.rooms.map(r => [r.name, r.responsibility]) },
    { label: 'Workers', rows: data.agents.map(a => [a.name, a.role]) },
    { label: 'Tasks', rows: data.tasks.map(t => [t.title, t.detail]) },
    ...(data.bank ? [
      { label: 'ACB · Policies', rows: data.bank.policies.map(p => [p.code + ' · ' + p.title, p.rule]) },
      { label: 'VNPT Cloud', rows: data.bank.services.map(s => [s.title, s.owner + ' · Tier ' + s.tier]) },
      { label: 'Procurement', rows: data.bank.requests.map(r => [r.code + ' · ' + r.title, r.costCentre + ' · ' + r.vendor]) },
    ] : []),
  ]
  const assigned = ops.desks.filter(d => !!ops.records[d.id]?.due)
  const entries = ops.desks.reduce((sum, d) => sum + (ops.records[d.id]?.history.length ?? 0), 0)
  return (
    <aside className="work-drawer desk-panel" aria-label="Floor controls">
      <div className="desk-heading">
        <button onClick={back} aria-label="Back to desk directory"><ArrowLeft /></button>
        <strong>{active === 'arrange' ? 'Arrange desks' : 'Infrastructure'}</strong>
        <span className="flex" />
        <button onClick={close} aria-label="Close panel"><X /></button>
      </div>
      <div className="desk-scroll service-details">
        {active === 'arrange' ? (
          <>
            <h2><Move /> Move an agent</h2>
            <p>Drag an agent or its name to any desk. Drop it on another agent to swap places, or choose a desk below.</p>
            <label>Agent
              <select value={agent} onChange={e => { selectAgent(e.target.value); choose('') }}>
                {ops.desks.map(d => <option key={d.id} value={d.id}>{deskNumber(d.index)} · {d.title}</option>)}
              </select>
            </label>
            <label>Destination
              <select value={target} onChange={e => choose(e.target.value)}>
                <option value="">Choose a desk</option>
                {Array.from({ length: Math.ceil(ops.desks.length / baySize) }, (_, i) =>
                  <optgroup key={i} label={'Bay ' + (i + 1)}>
                    {Array.from({ length: baySize }, (_, j) => {
                      const index = i * baySize + j
                      const other = ops.desks.find(d => d.index === index)
                      return <option key={index} value={index} disabled={index === source?.index}>
                        {deskNumber(index)} · {other?.title ?? 'Available'}
                      </option>
                    })}
                  </optgroup>)}
              </select>
            </label>
            <button className="desk-primary" disabled={!source || !target || source.index === Number(target)}
              onClick={() => { move(agent, Number(target)); choose('') }}>
              <Move /> {swap ? 'Swap desks' : 'Move to desk'}
            </button>
            <p>Schedules, history and workflows stay with each agent.</p>
          </>
        ) : (
          <>
            <div className="desk-tabs">
              {racks.map(r => <button key={r.id} aria-pressed={r.id === active} onClick={() => open(r.id)}>
                {r.id === 'database' ? <Database /> : <Server />}{r.title}
              </button>)}
            </div>
            {active === 'database' ? (
              <>
                <h2><Database /> Company database</h2>
                <p>{sample ? 'Sample workspace · Offline data' : 'PostgreSQL · Read-only office data'}</p>
                <div className="service-stats">
                  <strong><Activity /> {sample ? 'Bundled sample' : connected ? 'Office API connected' : 'Offline · Last snapshot'}</strong>
                  {!sample && <small>Last sync · {new Date(data.now * 1000).toLocaleTimeString('en-GB')}</small>}
                  <small>{data.bank ? 'ACB · ' + data.bank.profile[0].asOf : 'Simulation data only'}</small>
                </div>
                <h3>Explore records</h3>
                <div className="service-tables">
                  {tables.map(({ label, rows }, i) => <button key={label} aria-pressed={table === i} onClick={() => selectTable(i)}>
                    <b>{rows.length}</b>{label}
                  </button>)}
                </div>
                {tables[table].rows.map(([name, description]) => (
                  <div className="service-row" key={name}><strong>{name}</strong><small>{description}</small></div>
                ))}
              </>
            ) : (
              <>
                <h2><Server /> Agent runtime</h2>
                <p>Agents run in this browser. Closing all tabs pauses schedules until you return.</p>
                <div className="service-stats">
                  <strong><CalendarClock /> {assigned.length} scheduled · {entries} recent runs</strong>
                  <small>IndexedDB · {ops.ready ? 'Available' : 'Unavailable'}</small>
                </div>
                <h3><Layers /> Assigned agents</h3>
                {ops.desks.map(d => {
                  const rec = ops.records[d.id]
                  return <div className="service-row" key={d.id}>
                    <strong>{deskNumber(d.index)} · {d.title}</strong>
                    <small>{deskStatus(d, rec)} · {rec?.due ? 'Next run ' + new Date(rec.due).toLocaleString('en-GB') : 'Manual'}</small>
                  </div>
                })}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
