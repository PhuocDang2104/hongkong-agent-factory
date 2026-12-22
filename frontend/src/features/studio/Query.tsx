import { systemCopy } from './systemCopy'
import { sessionTitle, sessionRequest, sessionMessage } from './presets'
import { useEffect, useRef, useState } from 'react'
import {
  Download,
  Bot,
  FileCode2,
  ArrowUp,
  Check,
  ChevronRight,
  FileSliders,
  LayoutTemplate,
  Plus,
  Shapes,
  Trash2,
  X,
} from 'lucide-react'
import {
  colors,
  field,
  formulas,
  issue,
  layouts,
  starters,
  template,
  types,
  type Definition,
  type Field,
} from './composer'
import { download, starter } from './factory'
import { evaluate, radar } from './pipeline'
import { ChatLive, LiveButton } from './ChatLive'
import { SkillShelf, pickName } from './SkillShelf'
import { useLanguage } from './language'
import { VnptInput } from './VnptInput'
import { symbol } from './Brand'
import { SessionSelect } from './Workspace'
import type { Workshop } from './useWorkshop'
import { ChatReply, showTurn } from './ChatReply'

const optionsVi: Record<string, string> = {
  'Industry news digest': 'Bản tin ngành', 'Purchase requests': 'Yêu cầu mua sắm',
  'Inventory tracker': 'Theo dõi tồn kho', 'Expense tracker': 'Theo dõi chi phí',
  'Customer directory': 'Danh bạ khách hàng', 'Support desk': 'Hỗ trợ người dùng', 'Invoice register': 'Sổ hóa đơn',
  'Habit tracker': 'Theo dõi thói quen', 'Leave planner': 'Kế hoạch nghỉ phép', 'Time log': 'Nhật ký thời gian',
  'Task manager': 'Quản lý công việc', Table: 'Bảng dữ liệu', Board: 'Bảng trạng thái', Calculator: 'Máy tính',
  Sum: 'Tổng', Product: 'Tích', Difference: 'Hiệu', Average: 'Trung bình', Percentage: 'Tỷ lệ phần trăm',
  text: 'Văn bản', number: 'Số', date: 'Ngày', status: 'Trạng thái', email: 'Email', note: 'Ghi chú', priority: 'Ưu tiên',
  Blue: 'Xanh dương', Teal: 'Xanh ngọc', Green: 'Xanh lá', Orange: 'Cam', Purple: 'Tím', Red: 'Đỏ',
}
const optionLabel = (name: string, vi: boolean) => vi ? optionsVi[name] ?? name : name

function Designer({ work, close }: { work: Workshop; close: () => void }) {
  const { vi, t } = useLanguage()
  const [spec, update] = useState<Definition>(() => work.run.revision?.spec ?? template('Task manager'))
  const patch = (d: Partial<Definition>) => update((old) => ({ ...old, ...d }))
  const change = (i: number, value: Partial<Field>) =>
    patch({ fields: spec.fields.map((f, k) => (i === k ? { ...f, ...value } : f)) })
  const problem = issue(spec)
  return (
    <form
      className="designer"
      onSubmit={(e) => {
        e.preventDefault()
        if (!problem && !work.busy) {
          work.compose(spec)
          close()
        }
      }}
    >
      <div className="row">
        <h3>{t('Tùy chỉnh công cụ', 'Build settings')}</h3>
        <button className="icon" aria-label={t('Hủy chỉnh sửa', 'Cancel editing')} type="button" onClick={close}>
          <X />
        </button>
      </div>
      {!work.run.revision && (
        <label>
          {t('Bắt đầu từ', 'Start with')}
          <select
            aria-label={t('Mẫu workflow', 'Workflow template')}
            defaultValue="Task manager"
            onChange={(e) => update(template(e.target.value))}
          >
            {starters.map((title) => (
              <option key={title} value={title}>{optionLabel(title, vi)}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {t('Tên', 'Name')}
        <input
          required
          maxLength={64}
          value={work.run.revision && spec.title === work.run.revision.spec.title
            ? sessionTitle(work.run.session, vi, work.run.revision) : spec.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <div className="row">
        <label>
          {t('Bố cục', 'Layout')}
          <select
            value={spec.layout}
            onChange={(e) => {
              const layout = e.target.value as Definition['layout']
              const fields = [...spec.fields]
              if (layout === 'Board' && !fields.some((f) => f.type === 'status'))
                fields.push(field('Status', 'status'))
              if (layout === 'Calculator')
                while (fields.filter((f) => f.type === 'number').length < 2)
                  fields.push(field('Value ' + (fields.length + 1), 'number'))
              patch({ layout, fields })
            }}
          >
            {layouts.map((t) => (
              <option key={t} value={t}>{optionLabel(t, vi)}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Giao diện', 'Theme')}
          <select
            value={spec.accent}
            onChange={(e) => patch({ accent: e.target.value as Definition['accent'] })}
          >
            {Object.keys(colors).map((t) => (
              <option key={t} value={t}>
                {optionLabel(t.charAt(0).toUpperCase() + t.slice(1), vi)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {spec.layout === 'Calculator' && (
        <label>
          {t('Phép tính', 'Calculation')}
          <select
            value={spec.formula}
            onChange={(e) => patch({ formula: e.target.value as Definition['formula'] })}
          >
            {formulas.map((f) => (
              <option key={f} value={f}>{optionLabel(f, vi)}</option>
            ))}
          </select>
          <small>
            {spec.formula === 'Percentage'
              ? t('Chia số thứ nhất cho số thứ hai và hiển thị dưới dạng phần trăm.', 'First number divided by the second, as a percentage.')
              : t('Tính theo thứ tự các trường số.', 'Uses numeric fields in order.')}
          </small>
        </label>
      )}
      <div className="row">
        <b>{t('Trường dữ liệu', 'Fields')}</b>
        <small>{t('Trường đầu tiên là bắt buộc', 'First field required')}</small>
      </div>
      {spec.fields.map((f, i) => (
        <div key={i} className="field-line">
          <input
            aria-label={t('Trường ', 'Field ') + (i + 1)}
            maxLength={38}
            required
            value={f.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          <select
            aria-label={t('Kiểu ', 'Type ') + (i + 1)}
            value={f.type}
            onChange={(e) => change(i, { type: e.target.value as Field['type'] })}
          >
            {types.map((t) => (
              <option key={t} value={t}>{optionLabel(t, vi)}</option>
            ))}
          </select>
          <button
            type="button"
            className="icon"
            aria-label={t('Xóa trường ', 'Remove field ') + (i + 1)}
            onClick={() => patch({ fields: spec.fields.filter((_, j) => i !== j) })}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="light-button"
        disabled={spec.fields.length >= 14}
        onClick={() => patch({ fields: [...spec.fields, field('')] })}
      >
        <Plus />
        {t('Thêm trường', 'Add field')}
      </button>
      <div className="modules">
        {(['search', 'csv', 'summary'] as const).map((key, i) => (
          <label key={key}>
            <input type="checkbox" checked={spec[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
            {[t('Tìm kiếm và bộ lọc', 'Search & filters'), t('Xuất CSV', 'CSV export'), t('Tổng hợp', 'Summary')][i]}
          </label>
        ))}
      </div>
      {problem && <small role="alert">{systemCopy(problem, vi)}</small>}
      <button className="primary" type="submit" disabled={!!problem || work.busy}>
        <Check />
        {t('Tạo phiên bản', 'Build version')}
      </button>
    </form>
  )
}
// The sample belongs to the built-in session. Edits create a separate personal tool.
function SampleThread() {
  const { t, vi } = useLanguage()
  const { spec } = starter.versions[0]
  const [storyCount] = useState(() => evaluate(radar()).lines.length)
  return (
    <div className="sample-thread">
      <div className="sample-question">
        <small>{t('Bạn', 'You')}</small>
        <p>{sessionRequest(starter, vi, starter.versions[0])}</p>
      </div>
      <div className="sample-answer">
        <div className="answer-by">
          <img className="atoms-mark" src={symbol} width={22} height={22} alt="" />
          VNPT <span>{t('Ví dụ', 'Example')}</span>
        </div>
        <h2>Industry Radar</h2>
        <ul>
          <li>
            <strong>{t('Thu thập', 'Collect')}</strong> {t('tám tin mẫu từ X, Facebook và RSS.', 'eight sample items from X, Facebook and RSS.')}
          </li>
          <li>
            <strong>{t('Đối chiếu', 'Compare')}</strong> {t('tiêu đề và nhãn ảnh với các tin đã có.', 'headlines and image labels against known stories.')}
          </li>
          <li>
            <strong>{t('Xem lại', 'Review')}</strong> {t('bản tin trong mục Agent. Công cụ ngoại tuyến sẽ lưu ghi chú của bạn.', 'the brief in Agents. The offline tracker stores your notes.')}
          </li>
        </ul>
        <p className="sample-summary">
          {t(
            `Bản tin hôm nay có ${storyCount} tin mới.`,
            `Today’s brief includes ${storyCount} new ${storyCount === 1 ? 'story' : 'stories'}.`,
          )}
        </p>
        <button className="sample-download" onClick={() => download(spec, starter.id, 1)}>
          <FileCode2 />
          <span>
            <b>{t('Tải công cụ mẫu', 'Download example tool')}</b>
            <small>{t('industry-radar-v1.html · Ngoại tuyến', 'industry-radar-v1.html · Offline')}</small>
          </span>
          <Download />
        </button>
      </div>
    </div>
  )
}

export function Query({ work, openDesk }: { work: Workshop; openDesk: (id: string) => void }) {
  const { vi, t } = useLanguage()
  const { run, busy, draft, send, write } = work
  const [edit, design] = useState(false)
  const [live, voice] = useState(false)
  const [skills, browse] = useState(false)
  const [vnpt, openVnpt] = useState<string>()
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const active = run.active[0]
  const blank = !run.revision
  const planned = run.session.skills ?? []
  const messages = run.session.messages
  const suggestions = [t('Workflow này làm gì?', 'What does this workflow do?'), t('Thêm trường ưu tiên', 'Add a priority field'), t('Chuyển sang bảng trạng thái', 'Switch to a board'), t('Gợi ý cách cải thiện workflow?', 'How can I upgrade it?')]
  useEffect(() => {
    showTurn(feed.current, '.bubble')
  }, [messages.length, edit, live, skills])
  useEffect(() => {
    if (!edit && window.matchMedia('(min-width: 800px)').matches) input.current?.focus()
  }, [run.session.id, edit, live, skills])
  useEffect(() => { browse(false) }, [run.session.id, blank])
  useEffect(() => { openVnpt(undefined) }, [run.session.id, busy])
  return (
    <div className="query-body">
      <div className="row query-select">
        <SessionSelect work={{ ...work, pick: (id, version) => {
          voice(false)
          design(false)
          work.pick(id, version)
        } }} compact />
        <button
          className="light-button"
          title={t('Tạo agent', 'New agent')}
          aria-label={t('Tạo agent', 'New agent')}
          onClick={() => {
            design(false)
            voice(false)
            browse(false)
            work.create()
          }}
        >
          <Plus />
          {t('Tạo agent', 'New agent')}
        </button>
      </div>
      {blank && !live && !edit && (
        <div className="query-modes" role="group" aria-label={t('Công cụ Query', 'Query tools')}>
          <button aria-pressed={!skills} onClick={() => browse(false)}>{t('Tin nhắn', 'Message')}</button>
          <button aria-label={t('Kỹ năng trong Query', 'Query skills')} aria-pressed={skills} onClick={() => browse(true)}>
            <Shapes />{t('Kỹ năng', 'Skills')}{planned.length ? ' · ' + planned.length : ''}
          </button>
        </div>
      )}
      {blank && skills ? (
        <SkillShelf work={work} planning add={work.selectSkill} />
      ) : live ? (
        <ChatLive name={sessionTitle(run.session, vi, run.revision)} limit={700}
          receipt={messages.at(-1)} reply={messages.length ? sessionMessage(run.session, messages.at(-1)!, vi) : undefined} busy={busy}
          progress={active?.task?.title} send={send} close={() => voice(false)} />
      ) : edit ? (
        <Designer work={work} close={() => design(false)} />
      ) : (
        <>
          <div className="conversation" ref={feed} role="log" aria-label={t('Cuộc trò chuyện trong Query', 'Query conversation')}>
            {run.demo ? (
              <SampleThread />
            ) : (
              <div className="query-intro">
                {!blank && <img alt="" className="atoms-mark" src={symbol} width="32" height="32" />}
                <h2>{blank ? t('Bạn muốn tự động hóa việc gì?', 'What would you like to automate?') : sessionTitle(run.session, vi, run.revision)}</h2>
                {blank && planned.length > 0 && (
                  <div className="query-plan" aria-label={t('Kỹ năng đã chọn', 'Planned skills')}>
                    {planned.map((choice, i) => (
                      <button key={i} aria-label={t('Bỏ ' + pickName(choice, true) + ' khỏi quy trình', 'Remove ' + pickName(choice) + ' from build')}
                        onClick={() => work.selectSkill(choice)}>{pickName(choice, vi)} <X /></button>
                    ))}
                  </div>
                )}
                {!blank && <p>{t('Đặt câu hỏi hoặc mô tả thay đổi bạn muốn.', 'Ask about this workflow or request changes to build a new version.')}</p>}
              </div>
            )}
            {messages.map((m, i) => (
              <div className={'bubble ' + m.role.toLowerCase()} key={i}>
                <small>
                  {m.role === 'You' ? t('Bạn', 'You') : m.role}
                  {m.version > 0 ? ' · v' + m.version : ''}
                </small>
                {m.role === 'You' ? <p>{sessionMessage(run.session,m,vi)}</p>
                  : <ChatReply text={sessionMessage(run.session,m,vi)}/>}
                {m.version > 0 && m.role === 'Query' && m.version !== run.version && (
                  <button onClick={() => work.pick(run.session.id, m.version)}>
                    {t('Mở v', 'Open v')}{m.version}
                    <ChevronRight />
                  </button>
                )}
              </div>
            ))}
            {!blank && !busy && !run.demo && (
              <div className="suggestions">
                {suggestions.slice(0, messages.length ? 2 : 4).map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            )}
          </div>
          {!blank &&
            !busy &&
            (run.session.deskSince === undefined ? (
              <button className="desk-link" onClick={() => work.restoreDesk(run.session.id)}>
                <Bot />
                {t('Khôi phục agent', 'Restore agent')}
                <ChevronRight />
              </button>
            ) : (
              <button className="desk-link" onClick={() => openDesk(run.session.id)}>
                <Bot />
                {t('Quản lý agent', 'Manage agent')}
                <ChevronRight />
              </button>
            ))}
          {run.revision?.error && <small role="alert">{systemCopy(run.revision.error, vi)}</small>}
          {busy && (
            <div className="run-link" role="status">
              <span>
                {active?.name ?? t('Tạo phiên bản', 'Build')} · {active?.task?.title ?? t('Đang chuẩn bị phiên bản mới nhất', 'Preparing the latest version')}
              </span>
            </div>
          )}
          <div className="compose-area">
            <form
              className="compose"
              onSubmit={(e) => {
                e.preventDefault()
                send(draft)
              }}
            >
              <textarea
                ref={input}
                aria-label={t('Nhắn cho Query', 'Message Query')}
                rows={3}
                maxLength={700}
                value={draft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    send(draft)
                  }
                }}
                onChange={(e) => write(e.target.value)}
                placeholder={
                  blank ? t('Mô tả việc bạn muốn tự động hóa…', 'Describe your automation…')
                    : t('Bạn muốn hỏi hay thay đổi điều gì?', 'Ask about this workflow or request a change…')
                }
              />
              <div className="row query-inputs">
                <button
                  type="button"
                  className="link-button"
                  title={blank ? t('Dùng mẫu', 'Use a template') : t('Tùy chỉnh công cụ', 'Edit settings')}
                  disabled={busy}
                  onClick={() => design(true)}
                >
                  {blank ? <LayoutTemplate /> : <FileSliders />}
                  {blank ? t('Dùng mẫu', 'Use a template') : t('Tùy chỉnh công cụ', 'Edit settings')}
                </button>
                <button type="button" className="vnpt-entry" aria-haspopup="dialog" disabled={busy} title="VNPT AI"
                  onClick={() => openVnpt(run.session.id)}>
                  <img src="/vnpt-ai.svg#letters" width="54" height="12" alt="VNPT AI" />
                </button>
                <LiveButton start={() => voice(true)} disabled={busy} />
                <button className="send" aria-label={t('Gửi tin nhắn', 'Send message')} disabled={!draft.trim() || busy}>
                  <ArrowUp />
                </button>
              </div>
            </form>
            {vnpt === run.session.id && !busy && (
              <VnptInput draft={draft} close={(value) => {
                openVnpt(undefined)
                if (value !== undefined) {
                  write(value)
                  input.current?.focus()
                }
              }} />
            )}
            <small role="status">
              {work.saved
                ? t('Bản demo · Đã lưu trong trình duyệt', 'Local simulation · Saved in this browser')
                : t('Không thể lưu. Dữ liệu chỉ có trong tab này.', 'Storage unavailable · This tab only')}
              <br />
              {t('Chỉ dùng dữ liệu mẫu.', 'Use sample data only.')}
            </small>
          </div>
        </>
      )}
    </div>
  )
}
