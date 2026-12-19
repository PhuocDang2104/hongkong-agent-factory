import { useState } from 'react'
import { ArrowUpRight, Bot, ChevronDown, Shapes, X, Minus, Plus, Radio, Scan, Workflow } from 'lucide-react'
import { SkillShelf, Glyph, glyphName, pickName } from './SkillShelf'
import { titleOf } from './factory'
import type { Operations } from './useOperations'
import type { Workshop } from './useWorkshop'

type Selection = {
  work: Workshop
  ops: Operations
  choose: (scope: string) => void
}

export function WorkflowPicker({
  work,
  ops,
  choose,
  scope = '',
  heading,
}: Selection & { scope?: string; heading?: string }) {
  const deskOptions = ops.desks.map((d) => (
      <option key={d.id} value={'desk:' + d.id}>
        {d.title} · Desk {String(d.index + 1).padStart(2, '0')}
      </option>
    ))
  const select = (
    <select aria-label="Agent or worker" value={scope} onChange={(e) => choose(e.target.value)}>
      {!scope && <option hidden disabled value="">Open workflow</option>}
      <optgroup label="Agents">{deskOptions}</optgroup>
      <optgroup label="Workers">
        {work.run.people.map((a) => (
          <option key={a.id} value={'worker:' + a.id}>
            {a.name} · {a.role}
          </option>
        ))}
      </optgroup>
    </select>
  )
  return heading ? (
    <label className="flow-title">
      <strong title={heading}>{heading}</strong>
      <ChevronDown />
      {select}
    </label>
  ) : (
    <div className="session-select">
      <label>
        <Bot />
        {select}
        <ChevronDown />
      </label>
    </div>
  )
}

export function CanvasStart({
  work,
  ops,
  choose,
  activity,
  query,
}: Selection & {
  activity: () => void
  query: () => void
}) {
  const [scale, zoom] = useState(100)
  const { run } = work
  const [skills, browse] = useState(false)
  const choices = run.session.skills ?? []
  const archived = !!run.revision && run.session.deskSince === undefined
  return (
    <section className="map" aria-label="Agent workflow canvas">
      <div className="map-bar">
        <span className="map-title">
          <Workflow />
          Agent workflow
        </span>
        <WorkflowPicker work={work} ops={ops} choose={choose} />
        <span className="flex" />
        <div className="zoom-set">
          <button aria-label="Zoom out canvas" disabled={scale <= 60} onClick={() => zoom(scale - 10)}>
            <Minus />
          </button>
          <button aria-label="Reset canvas zoom" onClick={() => zoom(100)}>
            {scale}%
          </button>
          <button aria-label="Zoom in canvas" disabled={scale >= 160} onClick={() => zoom(scale + 10)}>
            <Plus />
          </button>
          <button aria-label="Fit canvas" onClick={() => zoom(100)}>
            <Scan />
          </button>
        </div>
      </div>
      <div
        className="map-area"
        style={{ backgroundSize: (15 * scale) / 100 + 'px ' + (15 * scale) / 100 + 'px' }}
      >
        <div className="empty-tool" style={{ zoom: scale / 100 }}>
          <Bot />
          <h2>{archived ? titleOf(run.session) : 'Build an agent'}</h2>
          <p>
            {archived
              ? 'Restore this desk to open its workflow.'
              : 'Start with a goal or pick skills for your workflow.'}
          </p>
          {archived ? (
            <button className="primary" onClick={() => work.restoreDesk(run.session.id)}>
              Restore desk
            </button>
          ) : (
            <>
              <div className="skill-start">
                <button className="primary" onClick={query}>Open Query</button>
                <button className="light-button" onClick={() => browse(true)}><Shapes />Skills</button>
              </div>
              <div className="skill-plan">
                {choices.map((choice, i) => (
                  <button key={i} title="Remove from build" onClick={() => work.selectSkill(choice)}>
                    <Glyph skill={glyphName(choice)} />{pickName(choice)}<X />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {skills && (
        <aside className="skill-popover" aria-label="Skills">
          <div><Shapes /> Skills <span className="flex" />
            <button aria-label="Close skills" onClick={() => browse(false)}><X /></button>
          </div>
          <SkillShelf work={work} planning add={work.selectSkill} />
        </aside>
      )}
      <button className="map-foot" onClick={activity}>
        <Radio />
        <b>{run.done}/10 done</b>
        <ArrowUpRight />
      </button>
    </section>
  )
}
