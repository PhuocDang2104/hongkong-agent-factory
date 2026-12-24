import { useRef, useState } from 'react'
import { usePresence } from './factoryMotion'
import { ArrowUpRight, Bot, ChevronDown, FileCheck2, MessageSquareText, Shapes, X, Minus, Plus, Radio, Scan, Workflow } from 'lucide-react'
import { symbol } from './Brand'
import { SkillShelf, Glyph, glyphName, pickName } from './SkillShelf'
import { sessionTitle } from './presets'
import { useLanguage } from './language'
import type { Operations } from './useOperations'
import type { Workshop } from './useWorkshop'

type Selection = {
  work: Workshop
  ops: Operations
  choose: (scope: string) => void
}

export function WorkflowPicker({
  ops,
  choose,
  scope = '',
  heading,
}: Selection & { scope?: string; heading?: string }) {
  const { t } = useLanguage()
  const deskOptions = ops.desks.map((d) => (
      <option key={d.id} value={'desk:' + d.id}>
        {d.title}{ops.desks.some(other => other.id !== d.id && other.title === d.title) ? ' · ' + (d.index + 1) : ''}
      </option>
    ))
  const select = (
    <select aria-label={t('Workflow của agent', 'Agent workflow')} value={scope} onChange={(e) => choose(e.target.value)}>
      {!scope && <option hidden disabled value="">{t('Mở workflow', 'Open workflow')}</option>}
      <optgroup label={t('Agent', 'Agents')}>{deskOptions}</optgroup>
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
  queryOpen,
}: Selection & {
  activity: () => void
  query: () => void
  queryOpen: boolean
}) {
  const { vi, t } = useLanguage()
  const [scale, zoom] = useState(100)
  const { run } = work
  const [skills, browse] = useState(false)
  const popover = useRef<HTMLElement>(null)
  const showSkills = usePresence(skills, popover)
  const choices = run.session.skills ?? []
  const archived = !!run.revision && run.session.deskSince === undefined
  return (
    <section className="map" aria-label={t('Sơ đồ workflow của agent', 'Agent workflow canvas')}>
      <div className="map-bar">
        <span className="map-title">
          <Workflow />
          {t('Workflow của agent', 'Agent workflow')}
        </span>
        <WorkflowPicker work={work} ops={ops} choose={choose} />
        <span className="flex" />
        <div className="zoom-set">
          <button aria-label={t('Thu nhỏ Canvas', 'Zoom out canvas')} disabled={scale <= 60} onClick={() => zoom(scale - 10)}>
            <Minus />
          </button>
          <button aria-label={t('Đặt lại mức thu phóng', 'Reset canvas zoom')} onClick={() => zoom(100)}>
            {scale}%
          </button>
          <button aria-label={t('Phóng to Canvas', 'Zoom in canvas')} disabled={scale >= 160} onClick={() => zoom(scale + 10)}>
            <Plus />
          </button>
          <button aria-label={t('Xem toàn bộ Canvas', 'Fit canvas')} onClick={() => zoom(100)}>
            <Scan />
          </button>
        </div>
      </div>
      <div
        className="map-area"
        style={{ backgroundSize: (20 * scale) / 100 + 'px ' + (20 * scale) / 100 + 'px' }}
      >
        <div className="empty-tool" style={{ zoom: scale / 100 }}>
          <div className="workflow-preview" aria-hidden="true">
            <MessageSquareText /><img src={symbol} width="64" height="64" alt="" /><FileCheck2 />
          </div>
          <h2>{archived ? sessionTitle(run.session, vi) : t('Tạo agent', 'Build an agent')}</h2>
          <p>
            {archived
              ? t('Khôi phục agent để mở lại workflow.', 'Restore this agent to open its workflow.')
              : queryOpen
                ? t('Mô tả công việc hoặc chọn kỹ năng trong Query. Các bước của agent sẽ hiện ở đây.', 'Describe a task or pick skills in Query. Your workflow will appear here.')
                : t('Mô tả việc cần làm hoặc chọn kỹ năng cho agent.', 'Start with a goal or pick skills for your workflow.')}
          </p>
          {archived ? (
            <button className="primary" onClick={() => work.restoreDesk(run.session.id)}>
              {t('Khôi phục agent', 'Restore agent')}
            </button>
          ) : (
            <>
              {!queryOpen && <div className="skill-start">
                <button className="primary" onClick={query}>{t('Mở Query', 'Open Query')}</button>
                <button className="light-button" onClick={() => browse(true)}><Shapes />{t('Kỹ năng', 'Skills')}</button>
              </div>}
              <div className="skill-plan">
                {choices.map((choice, i) => (
                  <button key={i} title={t('Bỏ khỏi quy trình', 'Remove from build')} onClick={() => work.selectSkill(choice)}>
                    <Glyph skill={glyphName(choice)} />{pickName(choice, vi)}<X />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {showSkills && (
        <aside ref={popover} className="skill-popover" aria-label={t('Kỹ năng', 'Skills')}>
          <div><Shapes /> {t('Kỹ năng', 'Skills')} <span className="flex" />
            <button aria-label={t('Đóng danh sách kỹ năng', 'Close skills')} onClick={() => browse(false)}><X /></button>
          </div>
          <SkillShelf work={work} planning add={work.selectSkill} />
        </aside>
      )}
      <button className="map-foot" onClick={activity}>
        <Radio />
        <b>{run.revision ? run.done + '/10 ' + t('hoàn tất', 'done') : t('Hoạt động', 'Activity')}</b>
        <ArrowUpRight />
      </button>
    </section>
  )
}
