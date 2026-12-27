import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, Download, Eye, Hand, MonitorDown, Pause, Play, Puzzle, Square, Timer, Trash2 } from 'lucide-react'
import { product, symbol } from '../Brand'
import { signedIn } from '../DemoAccount'
import { LanguageProvider, LanguageSwitch, localizedPath, useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { ask, files, latest, outdated, type Report, type Status } from './bridge'
import { capital, place, step } from './labels'
import { onward, useSteps, type Installed } from './steps'
import { desktopChrome, finishWelcome } from './visit'
import './setup.css'

const address = 'chrome://extensions'
const params = new URLSearchParams(location.search)
const fromSettings = params.get('from') === 'settings'
const welcome = !fromSettings && params.get('welcome') === '1'
const windows = /Windows/.test(navigator.userAgent)
const mac = /Macintosh/.test(navigator.userAgent)
const command = `curl -fsSL ${location.origin}${files.mac} | zsh`

function useCopy() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2500)
    return () => window.clearTimeout(timer)
  }, [copied])
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false))
  return { copied, copy }
}
function CopyText({ text, onCopy }: { text: string; onCopy?: () => void }) {
  const { t } = useLanguage()
  const { copied, copy } = useCopy()
  return (
    <span className="copy-text">
      <code>{text}</code>
      <button type="button" onClick={() => { copy(text); onCopy?.() }}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? t('Đã copy', 'Copied') : 'Copy'}
      </button>
    </span>
  )
}

// A small picture of chrome://extensions with the two places to use.
function Drawing() {
  const { t } = useLanguage()
  return (
    <div className="drawing" aria-hidden="true">
      <div className="drawing-bar"><i /><span>{address}</span><b><Download /></b></div>
      <div className="drawing-mode">{t('Chế độ dành cho nhà phát triển', 'Developer mode')}<i /></div>
      <div className="drawing-drop">{t('Thả vào đây', 'Drop here')}</div>
      <div className="drawing-file">ATOMS-Mirror-Chrome.zip</div>
    </div>
  )
}

// What Mirror does, shown with one example before anything is installed.
function Intro({ begin }: { begin: () => void }) {
  const { language, t } = useLanguage()
  return (
    <section className="intro">
      <h1 tabIndex={-1}>{t('Bạn cứ làm như mọi ngày, ATOMS học theo', 'Work as usual and let ATOMS learn it')}</h1>
      <p className="setup-lead">{t('Mirror để ý những bước bạn lặp lại. Khi bạn bấm phân tích, Pip gợi ý việc nên giao cho agent và viết sẵn prompt.',
        'Mirror notices the steps you repeat. When you ask for an analysis, Pip suggests what to hand over and writes the prompt.')}</p>
      <ol className="story" aria-label={t('Ví dụ minh họa', 'Example')}>
        <li><h2>{t('Bạn làm', 'You work')}</h2>
          <div className="story-steps">
            <span>{t('Sao chép tin nhắn', 'Copy a message')}</span>
            <span>{t('Dán vào bảng tính', 'Paste it in a spreadsheet')}</span>
            <span>{t('Lưu lại', 'Save')}</span>
          </div></li>
        <li><h2>{t('Pip gợi ý', 'Pip suggests')}</h2>
          <div className="story-pip"><Pip motion="idle" /><p className="story-said">{t('Có phải cứ có tin nhắn mới là bạn lại chép sang bảng tính? Ca này đã 9 lượt rồi.',
            'Do new messages always mean copying them into a spreadsheet? That came up 9 times.')}</p></div></li>
        <li><h2>{t('Prompt có sẵn', 'The prompt is ready')}</h2>
          <div className="story-prompt">
            <b>{t('Tạo agent “Lập bảng từ tin nhắn”', 'Build “Messages to table”')}</b>
            <span>{t('Bước 1. Hiện ô để tôi dán tin nhắn', 'Step 1. Show a box where I paste messages')}</span>
            <span>{t('Bước 2. Tách thành từng dòng', 'Step 2. Split them into rows')}</span>
            <span>{t('Bước 3. Chờ tôi duyệt', 'Step 3. Wait for my approval')}</span>
          </div></li>
      </ol>
      <ul className="promises">
        <li><Timer aria-hidden />{t('Chỉ chạy trong ca bạn bật, tự dừng sau 1, 4 hoặc 8 giờ.', 'Runs only in a session you start and stops after 1, 4 or 8 hours.')}</li>
        <li><Eye aria-hidden />{t('Nhớ thao tác, link, tên file, sheet và cột, lưu trên máy bạn. Không ghi nội dung hay màn hình.', 'Keeps steps, links and names of files, sheets and columns on your computer. Never content or your screen.')}</li>
        <li><Hand aria-hidden />{t('Bạn duyệt prompt rồi agent mới được tạo.', 'An agent is built only after you approve the prompt.')}</li>
      </ul>
      <div className="setup-actions">
        <button type="button" className="setup-main" onClick={begin}>{t('Cài Mirror', 'Set up Mirror')}<ArrowRight aria-hidden /></button>
        <a href={localizedPath('/?view=mirror&sample=1', language)} onClick={finishWelcome}>{t('Xem thử với dữ liệu mẫu', 'Try it with sample data')}</a>
      </div>
    </section>
  )
}

// The finished steps stay visible above the one that needs attention.
function Progress({ now, skipped, again }: { now: number; skipped: boolean; again: () => void }) {
  const { t } = useLanguage()
  const names = [t('Tiện ích Chrome', 'Chrome extension'), t('Ứng dụng trên máy', 'Desktop apps'), t('Bật ca đầu tiên', 'First session')]
  return (
    <ol className="setup-progress" aria-label={t('Các bước cài', 'Setup steps')}>
      {names.map((name, i) => {
        const n = i + 1, passed = n < now, left = n === 2 && passed && skipped
        return <li key={name} data-state={n === now ? 'active' : left ? 'skipped' : passed ? 'done' : 'next'} aria-current={n === now ? 'step' : undefined}>
          <span aria-hidden="true">{passed && !left ? <Check /> : n}</span>{name}
          {passed && !left && <span className="sr">{t(' (đã xong)', ' (done)')}</span>}
          {left && <button type="button" onClick={again}>{t('Đã bỏ qua, cài lại', 'Skipped, add it')}</button>}
        </li>
      })}
    </ol>
  )
}

function Panel({ title, lead, back, children }: { title: string; lead: string; back: () => void; children: ReactNode }) {
  const { t } = useLanguage()
  return <section className="setup-step">
    <button type="button" className="setup-back" onClick={back}><ArrowLeft aria-hidden />{t('Quay lại bước trước', 'Previous step')}</button>
    <h1 tabIndex={-1}>{title}</h1><p className="setup-lead">{lead}</p>{children}</section>
}

function InstallExtension({ update }: { update?: boolean }) {
  const { t } = useLanguage()
  const { copy } = useCopy()
  const [downloaded, setDownloaded] = useState(false)
  return (
    <>
      <a className="setup-main" href={files.chrome} download onClick={() => { copy(address); setDownloaded(true) }}>
        <Download aria-hidden />{downloaded ? t('Tải lại', 'Download again') : update ? t('Tải bản mới', 'Download the update') : t('Tải tiện ích', 'Download the extension')}
      </a>
      <div className="setup-guide">
        <ol>
          <li>{t('Mở tab mới, dán địa chỉ này rồi nhấn Enter.', 'Open a new tab, paste this address and press Enter.')}
            <CopyText text={address} />
            {downloaded && <small>{t('Địa chỉ đã được copy khi bạn bấm tải.', 'It was copied when you clicked download.')}</small>}</li>
          {!update && <li>{t('Bật ', 'Turn on ')}<b>{t('Chế độ dành cho nhà phát triển', 'Developer mode')}</b>
            {t(' (Developer mode) ở góc trên bên phải và giữ nguyên.', ' in the top right corner and leave it on.')}</li>}
          <li>{t('Kéo file ZIP từ nút tải xuống của Chrome, thả vào giữa trang đó.',
            'Drag the ZIP from Chrome’s download button and drop it in the middle of that page.')}</li>
        </ol>
        <Drawing />
      </div>
      <details>
        <summary>{t('Không kéo thả được?', 'Can’t drag and drop?')}<ChevronDown aria-hidden /></summary>
        <p>{t('Giải nén file ZIP. Ở trang tiện ích, bấm ', 'Unzip the file. On the extensions page, click ')}
          <b>{t('Tải tiện ích đã giải nén', 'Load unpacked')}</b>
          {t(' (Load unpacked) rồi chọn thư mục vừa giải nén. Giữ lại thư mục đó, vì Chrome chạy tiện ích từ đó.',
            ' and choose the unzipped folder. Keep the folder, because Chrome runs the extension from it.')}</p>
      </details>
    </>
  )
}

function InstallDesktop({ status, started, begin, skip }: {
  status: Status; started: boolean; begin: () => void; skip: () => void
}) {
  const { t } = useLanguage()
  return (
    <>
      {mac && <ol>
        <li>{t('Copy lệnh này.', 'Copy this command.')}<CopyText text={command} onCopy={begin} /></li>
        <li>{t('Nhấn ', 'Press ')}<kbd>⌘</kbd> <kbd>Space</kbd>{t(', gõ ', ', type ')}<b>Terminal</b>
          {t(', nhấn Enter. Dán lệnh rồi nhấn Enter lần nữa.', ' and press Enter. Paste the command and press Enter again.')}</li>
      </ol>}
      {windows && <>
        <a className="setup-main" href={files.windows} download onClick={begin}><Download aria-hidden />{t('Tải module cho Windows', 'Download for Windows')}</a>
        <p>{t('Bản Windows đang thử nghiệm, chưa được chạy trên máy Windows thật. Bạn có thể bỏ qua, tiện ích Chrome vẫn dùng được.',
          'The Windows version is experimental and has not been run on a real Windows PC yet. You can skip it. The Chrome extension works without it.')}</p>
        <ol>
          <li>{t('Mở file vừa tải từ nút tải xuống của Chrome.', 'Open the file from Chrome’s download button.')}</li>
          <li>{t('File chưa có chữ ký số nên Windows có thể cảnh báo. Chọn ', 'The file is not signed yet, so Windows may warn you. Choose ')}
            <b>{t('Thông tin thêm', 'More info')}</b>{t(' rồi ', ' and then ')}<b>{t('Vẫn chạy', 'Run anyway')}</b>
            {t(' (More info, Run anyway).', '.')}</li>
        </ol>
      </>}
      {!mac && !windows && <p>{t('Module có bản cho Mac và Windows.', 'The module is available for Mac and Windows.')}</p>}
      <div className="setup-actions">
        <button type="button" onClick={skip}>{t('Bỏ qua bước này', 'Skip this step')}</button>
        {started && <span role="status" className="waiting">{status.module === 'failed'
          ? t('Module đã cài nhưng chưa trả lời. Hãy chạy lại bước trên.', 'The module is installed but did not answer. Run the step above again.')
          : t('Đang chờ module. Trang sẽ tự chuyển bước.', 'Waiting for the module. This page moves on by itself.')}</span>}
      </div>
      {(mac || windows) && <details>
        <summary>{t('Module này cài gì vào máy?', 'What does this install?')}<ChevronDown aria-hidden /></summary>
        <p>{t('Một thư mục “ATOMS Mirror” trong tài khoản của bạn và một dòng khai báo để Chrome tìm thấy. Không cần quyền quản trị, không tự chạy khi bật máy và không mở cổng mạng.',
          'One “ATOMS Mirror” folder in your account and one entry that lets Chrome find it. It needs no administrator rights, does not start with your computer and opens no network port.')}</p>
        <p>{t('Gỡ bằng ', 'Remove it with ')}{mac ? <code>{command} -s remove</code> : <code>ATOMS-Mirror-Windows.cmd remove</code>}</p>
      </details>}
    </>
  )
}

function Start({ hours, setHours, start, busy }: { hours: number; setHours: (hours: number) => void; start: () => void; busy: boolean }) {
  const { t } = useLanguage()
  return (
    <>
      <div className="setup-scope">
        <div>
          <h3>{t('Mirror ghi', 'Mirror records')}</h3>
          <ul>
            <li>{t('Loại thao tác như mở, tìm, copy, dán, lưu và thời điểm', 'The kind of step, such as open, search, copy, paste or save, and when')}</li>
            <li>{t('Loại trang và loại ô, ví dụ email, bảng tính, ô số tiền', 'The kind of page and field, such as email, spreadsheet or amount')}</li>
            <li>{t('Link trang, tên file, tên sheet, tên cột và ô bạn dùng', 'Page links and the names of files, sheets, columns and fields you use')}</li>
            <li>{t('Thời gian dùng từng ứng dụng, nếu bạn đã cài module', 'Time in each application, if you added the module')}</li>
          </ul>
        </div>
        <div>
          <h3>{t('Mirror không ghi', 'Mirror does not record')}</h3>
          <ul>
            <li>{t('Nội dung bạn gõ, copy hoặc đọc', 'What you type, copy or read')}</li>
            <li>{t('Ảnh màn hình, tiêu đề email hay tên cuộc trò chuyện', 'Screenshots, email subjects or chat names')}</li>
            <li>{t('Trang đăng nhập, thanh toán và cửa sổ ẩn danh', 'Sign-in pages, payment pages or incognito windows')}</li>
          </ul>
        </div>
      </div>
      <p>{t('Chrome lưu nhật ký trên máy và thay mã hồ sơ bằng bí danh riêng cho từng ca. Khi đang ghi, bạn có thể bấm nhãn Mirror trên trang để bỏ qua tab đó.',
        'Chrome keeps the log on this device and replaces case numbers with aliases for this session. Use the Mirror label on a page to skip that tab.')}</p>
      <p>{t('Chỉ khi bạn chọn phân tích bằng AI, ATOMS mới gửi bản tổng hợp gồm các mã phân loại và số liệu tới máy chủ và dịch vụ AI. Link, tên file, sheet, cột, thao tác gần đây và bí danh hồ sơ vẫn ở trên máy.',
        'Only when you request AI analysis does ATOMS send a summary of category codes and totals to its server and AI provider. Links, names of files, sheets and columns, recent steps and case aliases stay on this device.')}</p>
      <p>{t('Khi bạn bấm Tự động hóa việc này, link, tên file, sheet, cột và thứ tự từng bước của đúng việc đó được điền vào prompt để bạn xem lại. Chúng chỉ rời máy khi bạn bấm gửi.',
        'When you press Automate this task, the links, files, sheets, columns and order of steps of that task go into the prompt for you to review. They leave this device only when you press Send.')}</p>
      <fieldset className="setup-hours">
        <legend>{t('Tự dừng sau', 'Stop automatically after')}</legend>
        {[1, 4, 8].map(h => <label key={h}>
          <input type="radio" name="hours" checked={hours === h} onChange={() => setHours(h)} />
          <span>{h} {t('giờ', h === 1 ? 'hour' : 'hours')}</span>
        </label>)}
      </fieldset>
      <button type="button" className="setup-main" disabled={busy} onClick={start}>
        <Play aria-hidden />{t('Đồng ý và bắt đầu ghi', 'Agree and start recording')}
      </button>
    </>
  )
}

// Work done only in Excel or Zalo has app times but no steps on the web.
const used = (report: Report) => Object.values(report.apps).some(minutes => minutes > 0)
const repeated = (report: Report) => report.patterns.length > 0 || report.switches.length > 0

// From the first step to the first suggestion. Every tick comes from the session itself.
function Coach({ status }: { status: Status }) {
  const { language, t } = useLanguage()
  const { report } = status
  const seen = status.steps > 0 || (!!report && used(report))
  const found = !!report && repeated(report)
  const rows: [boolean, string, ReactNode][] = [
    [seen, t('Mở trang bạn hay làm việc', 'Open a page you work in'),
      t('Góc dưới bên phải trang sẽ có nhãn Mirror. Bấm vào nhãn nếu muốn bỏ qua tab đó.',
        'A Mirror label appears in the bottom right corner. Click it to skip that tab.')],
    [found, t('Làm một việc quen tay, ít nhất hai lần', 'Do a familiar task at least twice'),
      t('Ví dụ chép một tin nhắn mẫu vào bảng tính rồi lưu, sau đó làm lại với tin khác.',
        'For example, copy a sample message into a spreadsheet and save, then repeat with another one.')],
    [false, t('Xem gợi ý của Pip', 'See what Pip suggests'),
      found ? <a className="setup-main" href={localizedPath('/?view=mirror', language)}>{t('Xem gợi ý', 'See suggestions')}<ArrowRight aria-hidden /></a>
        : t('Nút sẽ hiện ở đây khi Mirror thấy việc lặp lại.', 'A button appears here once Mirror sees repeated work.')],
  ]
  const now = rows.findIndex(([done]) => !done)
  return <ol className="coach">{rows.map(([done, title, note], i) =>
    <li key={title} data-state={done ? 'done' : i === now ? 'active' : 'next'}>
      <span aria-hidden="true">{done ? <Check /> : i + 1}</span>
      <div><h2>{title}{done && <span className="sr">{t(' (đã xong)', ' (done)')}</span>}</h2>{!done && <div>{note}</div>}</div>
    </li>)}</ol>
}

function Results({ report, live }: { report: Report; live: boolean }) {
  const { language, vi, t } = useLanguage()
  const top = (values: Record<string, number>, unit: string) => Object.entries(values).filter(([, v]) => v > 0).slice(0, 5)
    .map(([k, v]) => `${capital(place(k, vi))} ${v.toLocaleString(vi ? 'vi-VN' : 'en')}${unit}`).join(' · ')
  function save() {
    const link = document.createElement('a')
    const summary = { ...report }
    delete summary.recent
    link.href = URL.createObjectURL(new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' }))
    link.download = 'ATOMS-Mirror.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <div className="results">
      <h2>{live ? t('Việc lặp lại đến lúc này', 'Repeated work so far') : t('Việc bạn lặp lại', 'Work you repeated')}</h2>
      {!live && repeated(report) && <a className="setup-main" href={localizedPath('/?view=mirror', language)}>
        {t('Xem gợi ý của Pip', 'See what Pip suggests')}<ArrowRight aria-hidden /></a>}
      {report.patterns.length
        ? <ul>{report.patterns.map(p => <li key={p.steps.join()}>
          <div className="found-steps">{p.steps.map((code, i) => <span key={i}>{capital(step(code, vi))}</span>)}</div>
          <small>{t(`Lặp lại ${p.count} lần`, `Repeated ${p.count} times`)}
            {p.cases > 1 && t(`, trên ${p.cases} hồ sơ`, ` across ${p.cases} cases`)}</small>
        </li>)}</ul>
        : <p>{t('Chưa thấy chuỗi thao tác nào lặp lại từ hai lần.', 'No sequence has repeated twice yet.')}</p>}
      <dl>
        {!!Object.keys(report.sites).length && <><dt>{t('Thao tác trên web', 'Steps on the web')}</dt><dd>{top(report.sites, '')}</dd></>}
        {used(report) && <><dt>{t('Thời gian theo ứng dụng', 'Time by application')}</dt><dd>{top(report.apps, t(' phút', ' min'))}</dd></>}
        {!!report.switches.length && <><dt>{t('Chuyển qua lại', 'Switching')}</dt>
          <dd>{report.switches.map(s => `${s.between.map(p => capital(place(p, vi))).join(' ↔ ')} ${s.count} ${t('lần', 'times')}`).join(' · ')}</dd></>}
      </dl>
      <button type="button" onClick={save}><Download aria-hidden />{t('Tải bản tổng hợp (JSON)', 'Download the summary (JSON)')}</button>
    </div>
  )
}

function Session({ status, act, busy }: {
  status: Status; act: (op: 'pause' | 'resume' | 'stop' | 'clear') => void; busy: boolean
}) {
  const { vi, t } = useLanguage()
  const [erase, setErase] = useState(false)
  const clock = (at?: number | null) => at ? new Date(at).toLocaleTimeString(vi ? 'vi-VN' : 'en', { hour: '2-digit', minute: '2-digit' }) : ''
  const { state, steps } = status
  const quiet = state === 'running' && Date.now() - (status.last ?? status.started ?? 0) > 180000
  const why = {
    person: '', time: t('Ca dừng đúng giờ đã chọn.', 'The session ended at the time you chose.'),
    full: t('Ca dừng vì đã đủ 20.000 thao tác.', 'The session ended after 20,000 steps.'),
    restart: t('Ca dừng khi Chrome khởi động lại.', 'The session ended when Chrome restarted.'),
    update: t('Ca dừng khi tiện ích được cập nhật.', 'The session ended when the extension was updated.'),
  }[status.reason ?? 'person']
  return (
    <section className="session" data-state={state}>
      <h1 tabIndex={-1}>{state === 'running' ? t('Mirror đang học', 'Mirror is learning')
        : state === 'paused' ? t('Mirror đang tạm dừng', 'Mirror is paused') : t('Ca đã kết thúc', 'Session ended')}</h1>
      <p role="status">{t(`${steps} thao tác`, `${steps} steps`)}
        {status.last && t(`, gần nhất lúc ${clock(status.last)}`, `, latest at ${clock(status.last)}`)}
        {state === 'running' && t(`. Tự dừng lúc ${clock(status.until)}.`, `. Stops at ${clock(status.until)}.`)}
        {state === 'stopped' && why && '. ' + why}</p>
      {state === 'running' && <p className="setup-lead">{t('Bạn cứ quay lại làm việc. Trang này không cần mở.', 'Go back to work. This page does not need to stay open.')}</p>}
      {quiet && <p className="hint">{t('Mirror chưa thấy thao tác nào trong ba phút qua. Tab mở sẵn bắt đầu được ghi khi bạn chuyển sang tab đó.',
        'No steps in the last three minutes. A tab that was already open is recorded once you switch to it.')}</p>}
      <div className="setup-actions">
        {(state === 'running' || state === 'paused') && <>
          <button type="button" disabled={busy} onClick={() => act(state === 'paused' ? 'resume' : 'pause')}>
            {state === 'paused' ? <Play aria-hidden /> : <Pause aria-hidden />}{state === 'paused' ? t('Tiếp tục', 'Resume') : t('Tạm dừng', 'Pause')}</button>
          <button type="button" disabled={busy} onClick={() => act('stop')}><Square aria-hidden />{t('Kết thúc ca', 'End session')}</button>
        </>}
        {state === 'stopped' && (erase
          ? <><button type="button" className="danger" disabled={busy} onClick={() => act('clear')}><Trash2 aria-hidden />{t('Xóa hẳn dữ liệu ca này', 'Permanently delete this session')}</button>
            <button type="button" onClick={() => setErase(false)}>{t('Giữ lại', 'Keep it')}</button></>
          : <button type="button" onClick={() => setErase(true)}><Trash2 aria-hidden />{t('Xóa để ghi ca mới', 'Delete and record a new session')}</button>)}
      </div>
      {(state === 'running' || state === 'paused') && <Coach status={status} />}
      {status.report && (steps > 0 || used(status.report)) && <Results report={status.report} live={state !== 'stopped'} />}
    </section>
  )
}

function Page() {
  const { language, t } = useLanguage()
  const supported = desktopChrome()
  const [status, setStatus] = useState<Status | null>()
  const { at, go, back, here } = useSteps(welcome || fromSettings ? 'intro' : 'extension')
  // Kept here so that going back and forth does not lose them.
  const [installing, setInstalling] = useState(false)
  const [ready, setReady] = useState(false)
  const [hours, setHours] = useState(8)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const misses = useRef(0)
  const had = useRef<Installed>({ extension: false, module: false })
  const accept = useCallback((next: Status | null) => {
    // A single unanswered message is not a removed extension.
    if (!next && ++misses.current < 3) return setStatus(old => old ?? null)
    const waited = misses.current > 0, was = had.current
    if (next) misses.current = 0
    // The extension forgets the module while it sleeps. That is not a removed module.
    const has = { extension: !!next, module: next?.module === 'ready' || (next?.module === 'unknown' && was.module) }
    had.current = has
    setReady(has.module)
    const to = onward(here(), was, has)
    // What was already installed when the page opened is not a step the person took.
    if (to) go(to, !waited)
    setStatus(next)
  }, [here, go])
  const state = status?.state
  const live = state === 'running' || state === 'paused'
  // Without the extension there is nothing to choose after the first step.
  const stop = !status && at !== 'intro' ? 'extension' : at
  const waiting = installing && stop === 'install' && !ready

  useEffect(() => {
    if (!supported) return
    let timer = 0, turn = 0, first = true
    async function look() {
      const mine = ++turn
      window.clearTimeout(timer)
      if (!document.hidden) {
        const next = await ask(live || state === 'stopped' ? 'report' : waiting || (first && state === 'idle') ? 'module' : 'status')
        if (mine !== turn) return
        first = false
        accept(next)
      }
      timer = window.setTimeout(look, live ? 10000 : waiting ? 3000 : state === 'stopped' ? 30000 : 1500)
    }
    void look()
    // Someone coming back from Terminal or an installer may have added the module without using our button.
    const back = () => { if (!document.hidden) { first = true; void look() } }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      turn = -1
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [supported, live, state, waiting, accept])

  async function act(op: 'start' | 'pause' | 'resume' | 'stop' | 'clear', hours?: number) {
    setBusy(true)
    const next = await ask(op, { hours, language })
    setBusy(false)
    setFailed(!next)
    if (!next) return
    if (op === 'start') finishWelcome()
    accept(next)
  }

  const backToSettings = fromSettings || welcome || live || signedIn()
  const leave = localizedPath(backToSettings ? '/?view=settings' : '/', language)
  const now = stop === 'start' ? 3 : stop === 'extension' ? 1 : 2
  const screen = !supported ? 'other' : status && status.state !== 'idle' ? 'session' : stop
  // The first sign-in opens this page by itself, so leaving must be as easy as installing.
  const skippable = welcome && screen !== 'other' && screen !== 'session'
  const main = useRef<HTMLElement>(null), shown = useRef(screen)
  // The page often moves on by itself. Bring keyboard and screen-reader users to the new heading.
  useEffect(() => {
    if (shown.current === screen) return
    shown.current = screen
    main.current?.querySelector('h1')?.focus()
  }, [screen])
  return (
    <div className="mirror-setup">
      <header>
        <a href={localizedPath('/', language)} aria-label={product}><img src={symbol} alt="" width="30" height="30" />{product}</a>
        <LanguageSwitch compact />
        {!skippable && <a className="setup-leave" href={leave} onClick={finishWelcome}>
          {backToSettings ? t('Quay lại Cài đặt', 'Back to Settings') : t('Về trang chủ', 'Back to home')}</a>}
      </header>
      <main ref={main} data-screen={screen}>
        {skippable && <aside className="setup-skip" aria-label={t('Bỏ qua bước cài', 'Skip the setup')}>
          <p><b>{t('Muốn vào demo nhanh?', 'Here for a quick demo?')}</b>{' '}
            {t('Bạn cứ bỏ qua. ATOMS dùng được mà không cần Mirror, và bạn có thể cài sau trong Cài đặt.',
              'Skip this. ATOMS works without Mirror, and you can add it later in Settings.')}</p>
          <a href={localizedPath('/?view=agents&intro=1', language)} onClick={finishWelcome}>{t('Bỏ qua, vào demo', 'Skip to the demo')}<ArrowRight aria-hidden /></a>
        </aside>}
        {status && status.state !== 'idle'
          ? <Session status={status} busy={busy} act={op => void act(op)} />
          : !supported ? <div className="setup-other">
            <MonitorDown aria-hidden />
            <h1>{t('Mirror chạy trên máy tính', 'Mirror runs on a computer')}</h1>
            <p>{t('Mirror cần Google Chrome trên máy tính. Hãy mở trang này bằng Chrome trên Mac hoặc Windows.',
              'Mirror needs Google Chrome on a computer. Open this page in Chrome on a Mac or Windows PC.')}</p>
            <CopyText text={location.origin + '/?view=mirror-setup'} />
          </div>
          : stop === 'intro' ? <Intro begin={() => go(status ? 'module' : 'extension')} />
          : <>
            <Progress now={now} skipped={!ready} again={() => back(stop)} />
            {stop === 'extension' && !status && <Panel back={() => back(stop)} title={t('Cài tiện ích Chrome', 'Install the Chrome extension')}
              lead={t('Khoảng một phút, ba thao tác. Cài xong trang tự sang bước sau.', 'About a minute, three actions. This page moves on when it is installed.')}>
              <InstallExtension />
              <p role="status" className="waiting">{status === undefined ? t('Đang kiểm tra tiện ích.', 'Checking for the extension.')
                : t('Đang chờ tiện ích.', 'Waiting for the extension.')}</p>
            </Panel>}
            {stop === 'extension' && status && <Panel back={() => back(stop)} title={t('Đã cài tiện ích Chrome', 'The Chrome extension is installed')}
              lead={t('Bạn không cần làm gì thêm ở bước này.', 'Nothing more to do in this step.')}>
              <button type="button" className="setup-main" onClick={() => go('module')}>{t('Tiếp tục', 'Continue')}<ArrowRight aria-hidden /></button>
            </Panel>}
            {now === 2 && ready && <Panel back={() => back(stop)} title={t('Đã cài module máy tính', 'The desktop module is installed')}
              lead={t('Mirror sẽ biết bạn dùng ứng dụng nào và trong bao lâu, chỉ trong ca bạn bật.', 'Mirror will know which apps you use and for how long, only during a session.')}>
              <button type="button" className="setup-main" onClick={() => go('start')}>{t('Tiếp tục', 'Continue')}<ArrowRight aria-hidden /></button>
            </Panel>}
            {stop === 'module' && !ready && <Panel back={() => back(stop)} title={t('Bạn có dùng Excel, Word hay Zalo trên máy không?', 'Do you use Excel, Word or Zalo on this computer?')}
              lead={t('Tiện ích chỉ thấy trang web. Module này cho Mirror biết bạn dùng ứng dụng nào và trong bao lâu, chỉ trong ca bạn bật.',
                'The extension only sees web pages. This module tells Mirror which apps you use and for how long, only during a session.')}>
              <div className="setup-actions">
                <button type="button" className="setup-main" onClick={() => go('install')}>{t('Có, thêm module', 'Yes, add the module')}</button>
                <button type="button" onClick={() => go('start')}>{t('Không, bỏ qua', 'No, skip this')}</button>
              </div>
            </Panel>}
            {stop === 'install' && status && !ready && <Panel back={() => back(stop)} title={t('Thêm module cho máy tính', 'Add the desktop module')}
              lead={t('Cài xong trang tự sang bước sau.', 'This page moves on when it is installed.')}>
              <InstallDesktop status={status} started={installing} begin={() => setInstalling(true)} skip={() => go('start')} />
            </Panel>}
            {stop === 'start' && <Panel back={() => back(stop)} title={t('Bật ca đầu tiên', 'Start your first session')}
              lead={t('Chọn thời gian rồi làm việc như thường. Bạn dừng lúc nào cũng được.', 'Choose how long, then work as usual. You can stop at any time.')}>
              <Start hours={hours} setHours={setHours} start={() => void act('start', hours)} busy={busy} />
            </Panel>}
          </>}
        {failed && <p role="alert" className="hint">{t('Tiện ích chưa trả lời. Hãy thử lại.', 'The extension did not answer. Try again.')}</p>}
        {status && outdated(status.version) && <section className="setup-update">
          <Puzzle aria-hidden />
          <div><h2>{t(`Có bản tiện ích ${latest}`, `Extension ${latest} is available`)}</h2>
            <p>{t(`Bạn đang dùng ${status.version}. Cập nhật sẽ kết thúc ca đang ghi.`, `You have ${status.version}. Updating ends the current session.`)}</p>
            <InstallExtension update /></div>
        </section>}
      </main>
    </div>
  )
}

export function Setup() {
  return <LanguageProvider><Page /></LanguageProvider>
}
