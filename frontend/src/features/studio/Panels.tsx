import { stateLabel, workerRoles } from './factoryCopy'
import { sessionRequest, sessionTitle } from './presets'
import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  ChevronRight,
  Factory,
  Layers,
  LockKeyhole,
  FileInput,
  FileOutput,
  MessageSquare,
  PanelRightClose,
  Settings2,
  Shapes,
  Search,
  UsersRound,
  X,
} from 'lucide-react'
import {
  AgentLog,
  RoomIcon,
  RunSummary,
  SessionSelect,
  Status,
  TaskRow,
  Team,
} from './Workspace'
import { type Run, type Person } from './factory'
import { stamp } from './model'
import { Portrait } from './Portrait'
import { RunHistory } from './RunHistory'
import { Query } from './Query'
import { Pip } from './recorder/workspace/Pip'
import { enterpriseEnabled, paQueryEnabled } from './deployment'
import { KnowledgeGraph } from './KnowledgeGraph'
import type { AgentView } from './AgentViewPicker'
import { BankLibrary } from './BankLibrary'
import { ExecutionLibrary } from './assistant/ExecutionAgent'
import { useServer } from './enterprise'
import { EnterpriseQuery, EnterpriseActivity } from './EnterpriseQuery'
import { EnterpriseDesks } from './EnterpriseDesks'
import { Library, LocalAgentGraph } from './AgentCards'
import type { Operations } from './useOperations'
import { roles, assignment } from './pipeline'
import { useLanguage } from './language'
import { usePresence } from './factoryMotion'
import type { Workshop } from './useWorkshop'

export type Mode = 'Activity' | 'Agents' | 'Workers' | 'Query'
export type Actions = {
  queryVisit: number
  work: Workshop
  ops: Operations
  inspect: (id: string) => void
  show: (mode: Mode) => void
  canvas: (id: string, run?: boolean) => void
  locate: (id: string) => void
  openDesk: (id: string) => void
  workflow: (id: string) => void
}
export function Finder({
  work,
  inspect,
  show,
  canvas,
  filter,
  label,
  onFilter,
}: {
  work: Workshop
  ops: Operations
  inspect: Actions['inspect']
  show: Actions['show']
  canvas: Actions['canvas']
  label: string
  filter?: string
  onFilter: (query: string) => void
}) {
  const { vi, t } = useLanguage()
  const [q, type] = useState(''),
    [visible, open] = useState(false),
    [cursor, highlight] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLElement>(null)
  const showResults = usePresence(visible && filter === undefined, results)
  useEffect(() => {
    if (!showResults) {
      type('')
      highlight(0)
    }
  }, [showResults])
  const { run } = work
  const list = [
    ...work.sessions.map((s) => ({
      label: sessionTitle(s, vi),
      kind: 'Agent',
      go: () => canvas(s.id),
    })),
    ...run.stages.map((s) => ({ label: s.name, kind: t('Bộ phận', 'Department'), go: () => inspect(s.id) })),
    ...run.people.map((a) => ({
      label: a.name + ' · ' + a.role,
      kind: t('Nhân sự', 'Worker'),
      go: () => inspect(a.id),
    })),
    ...run.tasks.map((task) => ({ label: task.title, kind: t('Công việc', 'Task'), go: () => inspect(task.agent) })),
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
    input.current?.blur()
  }
  return (
    <div
      className={'finder' + (visible || showResults ? ' finding' : '')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <button
        className="search-trigger"
        aria-label={t('Mở tìm kiếm', 'Open search')}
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
          value={filter ?? q}
          aria-label={filter === undefined ? t('Tìm kiếm trong Factory', 'Search workspace') : label}
          placeholder={label}
          onFocus={() => open(true)}
          onChange={(e) => {
            if (filter !== undefined) return onFilter(e.target.value)
            type(e.target.value)
            highlight(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              if (filter !== undefined) onFilter('')
              return close()
            }
            if (filter !== undefined) return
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
          <button aria-label={t('Đóng tìm kiếm', 'Close search')} onClick={() => { if (filter !== undefined) onFilter(''); close() }}>
            <X />
          </button>
        )}
      </label>
      {showResults && filter === undefined && (
        <section ref={results}>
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
              {paQueryEnabled?t('Hỏi Pip về','Ask Pip about'):t('Hỏi Query về', 'Ask Query about')} “{q}” <ArrowRight />
            </button>
          )}
        </section>
      )}
    </div>
  )
}

export type ArchiveView = 'Factory' | 'Workers' | 'Activity'

export function ArchiveTabs({index, change}: {index:ArchiveView; change:(view:ArchiveView)=>void}) {
  const {t} = useLanguage()
  return <div role="group" className="switch-mode archive-views" aria-label={t('Chế độ xem kho lưu trữ', 'Archive views')}>
    <button aria-pressed={index === 'Factory'} onClick={() => change('Factory')}>
      <Factory /> Agentic Factory
    </button>
    <button aria-pressed={index === 'Workers'} onClick={() => change('Workers')}>
      <UsersRound /> {t('Nhân sự', 'Workers')}
    </button>
    <button aria-pressed={index === 'Activity'} onClick={() => change('Activity')}>
      <Activity /> {t('Hoạt động', 'Activity')}
    </button>
  </div>
}

export function DirectoryPage({ page, filter, view, index, tour, ...actions }: Actions & {
  page:'Agents'|'Archive'; filter:string; view:AgentView; index:ArchiveView; tour?:boolean
}) {
  const { vi, t } = useLanguage()
  const server = useServer()
  const { work, inspect } = actions
  const { run } = work
  return (
    <section className={'workspace page-' + page.toLowerCase()} aria-label={t(page === 'Agents' ? 'Agent' : 'Kho lưu trữ', page + ' workspace')}>
      <div className="work-tools">
        <h2>{page === 'Agents' ? t('Agent của tôi', 'My agents') : t('Kho lưu trữ', 'Archive')}</h2>
        <span className="flex" />
        {page === 'Archive' && !server.active && <SessionSelect work={work} />}
        {page === 'Agents' && work.bank && <BankLibrary bank={work.bank} />}
      </div>
      {page === 'Agents' && view === 'Graph' ? (
        enterpriseEnabled ? <KnowledgeGraph filter={filter}/> : <LocalAgentGraph actions={actions} filter={filter}/>
      ) : <div className="work-scroll">
        {page === 'Agents' ? (
          <>
            {!server.active&&<ExecutionLibrary filter={filter}/>}
            {server.active && <EnterpriseDesks filter={filter} inline/>}
            <Library {...actions} filter={filter} tour={tour} table={view === 'Table'} />
          </>
        ) : index === 'Activity' ? (
          <RunHistory {...actions} />
        ) : (
          <>
            <div className="work-intro">
              <div>
                <h2>{sessionTitle(run.session, vi, run.revision)}</h2>
                <p>{run.revision ? sessionRequest(run.session, vi, run.revision) : t('Mở trò chuyện để bắt đầu.', 'Open chat to start a build.')}</p>
              </div>
              <RunSummary run={run} />
            </div>
            <Team key={run.session.id} run={run} onAgent={inspect} />
          </>
        )}
      </div>}
    </section>
  )
}

const duties: Record<string, string> = {
  iris: 'Turns the brief into a list of fields and actions so the team knows what the application must support.',
  ava: 'Checks the proposed scope against the request and specifies how to verify each requested feature.',
  owen: 'Maps the requested information to named fields and determines which values need dates, numbers or text.',
  atlas: 'Chooses the modules for the build and defines how the form, local storage and export work together.',
  mia: 'Organizes the form fields into a layout and applies the selected theme to the record editor.',
  kai: 'Builds the editor from the field schema with controls to create, update and remove records.',
  nova: 'Configures search and calculates totals for numeric fields when the brief calls for them.',
  theo: 'Derives test cases for the form and checks that the requested actions are covered.',
  zara: 'Reviews local storage, network access and data export settings to flag risks before release.',
  jude: 'Checks the state of the build and identifies the version and package ready for handoff.',
}

const workerDuties: Record<string, string> = {
  iris: 'Làm rõ nhu cầu và chuyển yêu cầu thành đặc tả cho nhóm.',
  ava: 'Xác định phạm vi và cách nghiệm thu từng tính năng.',
  owen: 'Xác định tên và kiểu dữ liệu cho từng trường.',
  atlas: 'Chọn module và thiết kế cách biểu mẫu, bộ nhớ trên máy và chức năng xuất dữ liệu phối hợp.',
  mia: 'Sắp xếp các trường và áp dụng giao diện đã chọn.',
  kai: 'Tạo giao diện thêm, sửa và xóa bản ghi.',
  nova: 'Thiết lập tìm kiếm và tính tổng cho các trường số theo yêu cầu.',
  theo: 'Thiết kế các tình huống kiểm thử cho biểu mẫu và thao tác được yêu cầu.',
  zara: 'Kiểm tra quyền truy cập mạng, cách lưu và xuất dữ liệu trước khi phát hành.',
  jude: 'Kiểm tra trạng thái bản dựng, xác định phiên bản và gói sẵn sàng bàn giao.',
}

function FactoryProfile({ run, person }: { run: Run; person: Person }) {
  const { vi, t } = useLanguage()
  const [input, step, output] = (vi ? workerRoles : roles)[person.id] ?? ['Brief', person.role, 'Handoff']
  const details = vi && run.revision
    ? [sessionTitle(run.session, vi, run.revision) + ' · v' + run.version, sessionRequest(run.session, vi, run.revision)]
    : assignment(run, person).slice(3, 5)
  return (
    <section className="factory-profile" aria-label={t('Thông tin agent', 'Factory agent profile')}>
      <div className="bio">
        <Portrait id={person.id} />
        <span><strong>{person.name}</strong><small>{person.role}</small></span>
        <Status state={person.state} />
      </div>
      <div className="profile-lock"><LockKeyhole /> {run.stages.find(s=>s.id===person.room)?.name}
        {t(' · Đầu việc chỉ đọc', ' · Read-only task')}</div>
      <p>{vi ? workerDuties[person.id] : duties[person.id] ?? person.task?.detail}</p>
      <div className="profile-flow" role="group" aria-label={t('Đầu vào và đầu ra', 'Input and output')}>
        <div><FileInput /><small>{t('Đầu vào', 'Input')}</small><b>{input}</b></div>
        <ArrowRight />
        <div><Bot /><small>{t('Vai trò', 'Role')}</small><b>{step}</b></div>
        <ArrowRight />
        <div><FileOutput /><small>{t('Đầu ra', 'Output')}</small><b>{output}</b></div>
      </div>
      <h3 className="log-caption">{t('Công việc hiện tại', 'Current assignment')}</h3>
      {details.map((row, i) => <p className="profile-detail" key={i}>{row}</p>)}
      <AgentLog run={run} person={person} />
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
  schedule,
  planning,
  openSkills,
  ...actions
}: Actions & {
  mode: Mode
  selected: string
  close: () => void
  schedule?: () => void
  planning: boolean
  openSkills: () => void
}) {
  const { vi, t } = useLanguage()
  const settingsLabel = schedule ? t('Lịch chạy', 'Run schedule') : t('Cài đặt agent', 'Agent settings')
  const labels = { Agents: 'Agent', Workers: 'Nhân sự', Activity: 'Hoạt động', Query: 'Query' }
  const { work, inspect, show, locate } = actions
  const server = useServer()
  const { run } = work
  const pip=paQueryEnabled && !work.recording && !server.active
  const person = run.people.find((p) => p.id === selected)
  const department = run.stages.find((s) => s.id === (person?.room ?? selected))
  return (
    <aside className="work-drawer" data-pip={pip && mode==='Query' || undefined} aria-label={t('Bảng làm việc', 'Workspace panel')}>
      <div className="side-tabs">
        {modes.filter(([name]) => (mode !== 'Query' && mode !== 'Activity') || name === 'Activity' || name === 'Query').map(([name, Symbol]) => (
          <button
            key={name}
            title={pip&&name==='Query'?'Pip':t(labels[name], name)}
            aria-label={pip&&name==='Query'?'Pip':t('Bảng ' + labels[name], name + ' panel')}
            aria-pressed={mode === name}
            onClick={() => show(name)}
          >
            {pip&&name==='Query'?<Pip motion={work.busy?'thinking':'idle'}/>:<Symbol />}
            {mode === name && (pip&&name==='Query'?'Pip':t(labels[name], name))}
          </button>
        ))}
        <span className="flex" />
        {mode === 'Query' && enterpriseEnabled &&
          <button className="sv-toggle" aria-pressed={server.active} disabled={server.busy}
            onClick={() => server.active ? server.close() : server.open(server.job?.id)}>
            {server.active?'Studio':'Enterprise'}
          </button>}
        {mode === 'Query' && !server.active && !run.revision && !work.pipBuild && (
          planning ? (
            <button onClick={() => show('Query')}>
              <ArrowLeft />{t('Tin nhắn', 'Message')}
            </button>
          ) : (
            <button title={t('Chọn kỹ năng', 'Choose skills')} aria-label={t('Chọn kỹ năng', 'Choose skills')}
              onClick={openSkills}><Shapes /></button>
          )
        )}
        {(mode === 'Query' || mode === 'Activity') && !server.active && (schedule || (run.revision && run.session.deskSince !== undefined)) &&
          <button className="agent-settings" title={settingsLabel}
            aria-label={settingsLabel} disabled={!run.ready} aria-haspopup={schedule ? 'dialog' : undefined}
            onClick={schedule ?? (() => actions.openDesk(run.session.id))}>
            <Settings2 />
          </button>}
        <button title={t('Đóng bảng', 'Close panel')} aria-label={t('Đóng bảng', 'Close panel')} onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      {mode === 'Query' && server.active ? (
        <EnterpriseQuery showAgents={server.showAgents}/>
      ) : mode === 'Activity' ? (
        <>
          {!server.active && <div className="row query-select"><SessionSelect work={work} compact /></div>}
          <div className="side-scroll"><RunHistory {...actions} /></div>
        </>
      ) : server.active && mode==='Workers' ? (
        <div className="sv sv-workers">
          {selected && <button onClick={() => show('Workers')}><ArrowLeft/> {t('Tất cả nhân sự', 'All workers')}</button>}
          {run.people.filter(p => !selected || selected===p.id || selected===p.room).map(p =>
            <button key={p.id} onClick={() => inspect(p.id)}>
              <Portrait id={p.id}/> {p.name} · {p.role}
              <small>{server.activity(p.id)}</small>
            </button>
          )}
          {person && <EnterpriseActivity agent={person.id}/>}
        </div>
      ) : mode === 'Query' ? (
        <Query key={run.session.id + ':' + actions.queryVisit} work={work} skills={planning} returnToChat={() => show('Query')} />
      ) : (
        <>
          {mode !== 'Agents' && (
            <div className="side-session">
              <small>{t('Phiên làm việc', 'Build session')}</small>
              <SessionSelect work={work} />
            </div>
          )}
          <div className="side-scroll" key={mode + selected + run.session.id + run.version}>
            {mode === 'Agents' ? (
              <>
                {enterpriseEnabled && <EnterpriseDesks filter=""/>}
                <Library {...actions} compact />
              </>
            ) : department ? (
              <>
                <button
                  className="back-list"
                  onClick={() => (person ? inspect(department.id) : show('Workers'))}
                >
                  <ArrowLeft />
                  {person ? department.name : t('Tất cả nhân sự', 'All workers')}
                </button>
                {person ? (
                  <FactoryProfile run={run} person={person} />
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
                    <h3 className="log-caption">{t('Hoạt động gần đây', 'Recent activity')}</h3>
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
                          {department.team.find((a) => a.id === event.task.agent)?.name} {stateLabel(event.verb, vi)} ·{' '}
                          {event.task.title}
                        </div>
                      ))}
                    {!department.team.some((a) => a.state === 'Working' || a.state === 'Done') && (
                      <p className="event-note">{t('Chưa có hoạt động.', 'No activity yet.')}</p>
                    )}
                    <div className="mini-jobs">
                      {department.team.map((p) => (
                        <button key={p.id} onClick={() => inspect(p.id)}>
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
                <button className="light-button locate-worker" onClick={() => locate(selected)}>
                  <Layers />
                  {t('Xem trong 3D', 'Locate in 3D')}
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
                    <button className="mini-person" key={p.id} onClick={() => inspect(p.id)}>
                      <Portrait id={p.id} />
                      <span>
                        <b>{p.name}</b> · {p.role}
                        <small>{p.task?.title ?? t('Chưa được giao việc', 'No assignment')}</small>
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
