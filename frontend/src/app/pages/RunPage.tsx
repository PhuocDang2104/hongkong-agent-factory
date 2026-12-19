import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, FileText, MessageSquareText, UserRound, PanelRightOpen } from 'lucide-react'
import { api, type Snapshot, type Case } from '@/shared/api/client'
import { watch } from '@/shared/events/runStream'
import { Icon } from '@/shared/ui'
import { useKeyboard } from '@/shared/accessibility/focus'
import { useLabel, useText, time } from '@/shared/i18n'
import { useApp } from '../providers'
import { Roster, AgentProfile, NewAgent } from '@/features/agents'
import { OfficePanel, projectRun } from '@/features/office'
import { ChatWindow } from '@/features/chat'
import { ApprovalDrawer, ApprovalInbox } from '@/features/approvals'
import { Timeline } from '@/features/activity'
type Panel = 'chat' | 'review' | 'profile' | 'new'
export function RunPage({
  run,
  page,
  connected,
  connect,
}: {
  run: string
  page: string
  connected: boolean
  connect: (v: boolean) => void
}) {
  const { agents, go, save, prefs } = useApp(),
    t = useText(),
    label = useLabel()
  const [snapshot, accept] = useState<Snapshot>(),
    [updated, stamp] = useState(''),
    [attempt, retry] = useState(0)
  const [panel, pane] = useState<Panel>('chat'),
    [scope, change] = useState('team'),
    [selected, pick] = useState('com'),
    [ref, setRef] = useState('')
  const [width, resize] = useState(352),
    [drawer, setDrawer] = useState(''),
    [hidden, hide] = useState(false)
  const side = useRef<HTMLElement>(null),
    previous = useRef<HTMLElement | null>(null)
  useEffect(
    () =>
      watch(
        run,
        (s) => {
          accept(s)
          stamp(time())
        },
        connect,
      ),
    [run, attempt],
  )
  function openPanel(type: Panel) {
    previous.current = document.activeElement as HTMLElement
    hide(false)
    pane(type)
    setDrawer('right')
    requestAnimationFrame(() => side.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus())
  }
  function back() {
    pane('chat')
    setDrawer('')
    previous.current?.focus()
  }
  useKeyboard(() => {
    if (panel !== 'chat' || drawer) back()
    else if (hidden) hide(false)
    else setRef('')
  })
  if (!snapshot)
    return (
      <div className="empty">
        {t('Loading cases…', '載入個案…')}
        <button onClick={() => retry(attempt + 1)}>{t('Retry', '重試')}</button>
      </div>
    )
  const data = projectRun(snapshot, agents)
  const chosen = agents.find((a) => a.id === selected),
    desk = chosen?.desk_id ?? ''
  const rows = data.queues[desk] ?? data.rows
  const current = data.rows.find((c) => c.case_ref === ref)
  const last = [...data.events].reverse().find((e) => !current || e.data.case_ref === ref)
  const refresh = () =>
    api<Snapshot>('/runs/' + run)
      .then(accept)
      .catch(() => retry(attempt + 1))
  function select(id: string) {
    pick(id)
    setRef('')
    setDrawer('')
    if (panel === 'profile') pane('chat')
  }
  function setCase(c: Case) {
    setRef(c.case_ref)
    change(c.case_ref)
  }
  function open(c: Case) {
    setRef(c.case_ref)
    openPanel('review')
  }
  function ask(id: string) {
    change(id)
    if (data.rows.some((c) => c.case_ref === id)) setRef(id)
    openPanel('chat')
  }
  function list() {
    save({ view: 'list' })
    go('/runs/' + run)
    setDrawer('')
  }
  function fit(n: number) {
    resize(Math.min(Math.max(n, 320), 432, Math.max(320, innerWidth - 912)))
  }
  const queue = () => {
    back()
    go('/review/' + run)
  }
  const roster = (
    <Roster
      projection={data}
      selected={selected}
      choose={select}
      create={() => openPanel('new')}
      list={list}
      run={run}
      started={snapshot.created_at}
    />
  )
  const review = page === 'review',
    activity = page === 'activity'
  return (
    <div
      inert={page === 'settings'}
      className={'layout ' + (hidden ? 'collapsed' : '')}
      style={{ '--drawer-size': width + 'px' } as React.CSSProperties}
    >
      <a className="skip" href="#main" onClick={list}>
        {t('Skip to list', '跳至清單')}
      </a>
      <aside className={'left ' + (drawer === 'left' ? 'reveal' : '')}>{roster}</aside>
      <main
        id="main"
        className={
          'center ' + (activity || review ? 'alternate' : '') + (prefs.view === 'list' ? ' list-mode' : '')
        }
      >
        {!connected && (
          <button role="alert" className="toast" onClick={() => retry(attempt + 1)}>
            {t('Stale data · Last update ', '資料過期 · 上次更新 ')}
            {updated} · {t('Retry', '重試')}
          </button>
        )}
        {hidden && (
          <div className="restore">
            <Icon label={t('Open assistant', '開啟助理')} onClick={() => openPanel('chat')}>
              <PanelRightOpen />
            </Icon>
          </div>
        )}
        {review ? (
          <ApprovalInbox rows={data.rows.filter((c) => c.approval_id)} open={open} />
        ) : activity ? (
          <Timeline
            back={() => {
              back()
              connect(false)
              retry(attempt + 1)
              go('/runs/' + run)
            }}
            events={data.events}
            choose={(id) => {
              const c = data.rows.find((x) => x.case_ref === id)
              if (c) open(c)
            }}
          />
        ) : (
          <OfficePanel
            data={data}
            run={run}
            desk={desk}
            select={(id) => select(id.replace('desk.', ''))}
            current={current}
            open={open}
            showRoster={() => setDrawer(drawer === 'left' ? '' : 'left')}
            chat={() => openPanel('chat')}
          />
        )}
        {!activity && !review && prefs.view !== 'list' && <div className="mobile-roster">{roster}</div>}
        <div className="strip">
          <div className="row">
            <span className="eyebrow">
              {current ? t('Selected case', '所選個案') : (chosen?.name ?? t('Cases', '個案'))}
            </span>
            {current ? (
              <button className="link" onClick={() => open(current)}>
                {ref}
              </button>
            ) : (
              rows.map((c) => (
                <button className="link" key={c.case_ref} onClick={() => setCase(c)}>
                  {c.case_ref}
                </button>
              ))
            )}
            <span className="spacer" />
            {chosen && (
              <button className="small" onClick={() => openPanel('profile')}>
                <UserRound />
                {t('View profile', '查看檔案')}
              </button>
            )}
            <button className="small" onClick={() => go('/activity/' + run)}>
              {t('View activity', '活動記錄')}
              <ArrowUpRight />
            </button>
          </div>
          <div className="row latest" aria-live="polite" aria-atomic="true">
            {last && (
              <>
                <code>{time(last.created_at)}</code>
                <FileText />
                <b>{label(last.kind)}</b>
                <small>{last.data.case_ref}</small>
              </>
            )}
            <span className="spacer" />
            {current && (
              <button className="small amber" onClick={() => open(current)}>
                {label(current.state)}
                <ArrowUpRight />
              </button>
            )}
          </div>
        </div>
        <div className="mobile-actions">
          <button className="outline" onClick={queue}>
            {t('Review', '覆核')} ({data.waiting.length})
          </button>
          {chosen && (
            <Icon label={t('View profile', '查看檔案')} onClick={() => openPanel('profile')}>
              <UserRound />
            </Icon>
          )}
          <button className="primary" onClick={() => ask(current?.case_ref || selected || 'team')}>
            <MessageSquareText />
            {t('Ask assistant', '詢問助理')}
          </button>
        </div>
      </main>
      <aside ref={side} className={'right ' + (drawer === 'right' ? 'reveal' : '')}>
        <div
          className="splitter"
          role="separator"
          aria-orientation="vertical"
          tabIndex={0}
          aria-valuemin={320}
          aria-valuemax={432}
          aria-valuenow={width}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) fit(innerWidth - e.clientX)
          }}
          onDoubleClick={() => fit(352)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') fit(width + (e.key === 'ArrowLeft' ? 8 : -8))
          }}
        />
        <div className="panel" hidden={panel !== 'chat'}>
          <ChatWindow
            key={scope}
            scope={scope}
            run={run}
            change={ask}
            cases={data.rows}
            queue={queue}
            open={open}
            close={() => {
              setDrawer('')
              hide(true)
            }}
            live={connected && !activity}
          />
        </div>
        {panel === 'profile' && chosen && (
          <div className="panel">
            <AgentProfile
              key={chosen.id}
              id={chosen.id}
              close={back}
              ask={() => ask(selected)}
              events={data.events}
            />
          </div>
        )}
        {panel === 'new' && (
          <div className="panel">
            <NewAgent
              close={back}
              created={(id) => {
                pick(id)
                pane('profile')
              }}
            />
          </div>
        )}
        {panel === 'review' && current && (
          <div className="panel">
            <ApprovalDrawer
              key={current.approval_id || ref}
              item={current}
              close={back}
              live={connected && !activity}
              update={refresh}
              seq={snapshot.last_seq}
            />
          </div>
        )}
      </aside>
    </div>
  )
}
