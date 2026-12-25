import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Copy, Download, MonitorDown, Pause, Play, Puzzle, Square, Trash2 } from 'lucide-react'
import { prepareProject, projectUrl } from '../assistant/queryProject'
import { product, symbol } from '../Brand'
import { paQueryEnabled } from '../deployment'
import { signedIn } from '../DemoAccount'
import { LanguageProvider, LanguageSwitch, localizedPath, useLanguage } from '../language'
import { ask, files, latest, outdated, type Pattern, type Report, type Status } from './bridge'
import { brief, capital, place, step } from './labels'
import { desktopChrome, finishWelcome } from './visit'
import './setup.css'

const address = 'chrome://extensions'
const welcome = new URLSearchParams(location.search).get('welcome') === '1'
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

function Step({ n, title, note, done, active, children }: {
  n: number; title: string; note?: ReactNode; done: boolean; active: boolean; children: ReactNode
}) {
  const { t } = useLanguage()
  const id = useId()
  return (
    <section className="setup-step" data-state={active ? 'active' : done ? 'done' : 'next'} aria-labelledby={id}
      aria-current={active ? 'step' : undefined}>
      <span className="setup-mark" aria-hidden="true">{done ? <Check /> : n}</span>
      <div>
        <h2 id={id}>{title}{done && <span className="sr">{t(' (đã xong)', ' (done)')}</span>}</h2>
        {note && <div className="setup-note">{note}</div>}
        {active && children}
      </div>
    </section>
  )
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
      <p>{t('Tiện ích chỉ thấy các trang web. Module này cho Mirror biết bạn đang dùng Excel, Word, Zalo hay Teams trong bao lâu. Module chỉ chạy trong ca bạn bật.',
        'The extension only sees web pages. This module tells Mirror when you are using Excel, Word, Zalo or Teams, and for how long. It only runs during a session.')}</p>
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

function Start({ start, busy }: { start: (hours: number) => void; busy: boolean }) {
  const { t } = useLanguage()
  const [hours, setHours] = useState(8)
  return (
    <>
      <div className="setup-scope">
        <div>
          <h3>{t('Mirror ghi', 'Mirror records')}</h3>
          <ul>
            <li>{t('Loại thao tác như mở, tìm, copy, dán, lưu và thời điểm', 'The kind of step, such as open, search, copy, paste or save, and when')}</li>
            <li>{t('Loại trang và loại ô, ví dụ email, bảng tính, ô số tiền', 'The kind of page and field, such as email, spreadsheet or amount')}</li>
            <li>{t('Thời gian dùng từng ứng dụng, nếu bạn đã cài module', 'Time in each application, if you added the module')}</li>
          </ul>
        </div>
        <div>
          <h3>{t('Mirror không ghi', 'Mirror does not record')}</h3>
          <ul>
            <li>{t('Nội dung bạn gõ, copy hoặc đọc', 'What you type, copy or read')}</li>
            <li>{t('Ảnh màn hình, địa chỉ hay tiêu đề trang', 'Screenshots, page addresses or titles')}</li>
            <li>{t('Trang đăng nhập, thanh toán và cửa sổ ẩn danh', 'Sign-in pages, payment pages or incognito windows')}</li>
          </ul>
        </div>
      </div>
      <p>{t('Chrome lưu nhật ký trên máy và thay mã hồ sơ bằng bí danh riêng cho từng ca. Khi đang ghi, bạn có thể bấm nhãn Mirror trên trang để bỏ qua tab đó.',
        'Chrome keeps the log on this device and replaces case numbers with aliases for this session. Use the Mirror label on a page to skip that tab.')}</p>
      <p>{t('Chỉ khi bạn chọn phân tích bằng AI, ATOMS mới gửi bản tổng hợp gồm các mã phân loại và số liệu tới máy chủ và dịch vụ AI. Lịch sử thao tác gần đây và bí danh hồ sơ vẫn ở trên máy.',
        'Only when you request AI analysis does ATOMS send a summary of category codes and totals to its server and AI provider. Recent steps and case aliases stay on this device.')}</p>
      <fieldset className="setup-hours">
        <legend>{t('Tự dừng sau', 'Stop automatically after')}</legend>
        {[1, 4, 8].map(h => <label key={h}>
          <input type="radio" name="hours" checked={hours === h} onChange={() => setHours(h)} />
          <span>{h} {t('giờ', h === 1 ? 'hour' : 'hours')}</span>
        </label>)}
      </fieldset>
      <button type="button" className="setup-main" disabled={busy} onClick={() => start(hours)}>
        <Play aria-hidden />{t('Đồng ý và bắt đầu ghi', 'Agree and start recording')}
      </button>
    </>
  )
}

function Found({ pattern }: { pattern: Pattern }) {
  const { language, vi, t } = useLanguage()
  const [text, setText] = useState<string>()
  const [failed, setFailed] = useState(false)
  function open() {
    try { location.assign(projectUrl(language, prepareProject(text ?? '').id)) }
    catch { setFailed(true) }
  }
  return (
    <li>
      <div className="found-steps">{pattern.steps.map((s, i) => <span key={i}>{capital(step(s, vi))}</span>)}</div>
      <small>{t(`Lặp lại ${pattern.count} lần`, `Repeated ${pattern.count} times`)}
        {pattern.cases > 1 && t(`, trên ${pattern.cases} hồ sơ`, ` across ${pattern.cases} cases`)}</small>
      {paQueryEnabled && text === undefined &&
        <button type="button" onClick={() => setText(brief(pattern, vi))}>{t('Tạo agent từ việc này', 'Build an agent from this')}</button>}
      {text !== undefined && <div className="found-brief">
        <label>{t('Xem và sửa yêu cầu trước khi gửi sang Factory', 'Review the request before it goes to Factory')}
          <textarea value={text} maxLength={700} rows={4} onChange={e => { setText(e.target.value); setFailed(false) }} />
        </label>
        <small>{t('Người khác trong workspace dùng chung có thể xem yêu cầu bạn mở trong Factory. Chỉ dùng dữ liệu mẫu.',
          'Others in the shared workspace can see the request you open in Factory. Use sample data only.')}</small>
        <button type="button" className="setup-main" disabled={!text.trim()} onClick={open}>{t('Mở trong Factory', 'Open in Factory')}</button>
        {failed && <p role="alert">{t('Chưa chuyển được yêu cầu. Hãy thử lại.', 'Could not pass the request on. Try again.')}</p>}
      </div>}
    </li>
  )
}

// Work done only in Excel or Zalo has app times but no steps on the web.
const used = (report: Report) => Object.values(report.apps).some(minutes => minutes > 0)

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
      <a className="setup-main" href={localizedPath('/?view=mirror', language)}>
        {t('Xem dữ liệu và gợi ý trong Mirror', 'View activity and suggestions in Mirror')}
      </a>
      {report.patterns.length
        ? <ul>{report.patterns.map(p => <Found key={p.steps.join()} pattern={p} />)}</ul>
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
      <h1>{state === 'running' ? t('Mirror đang ghi', 'Mirror is recording')
        : state === 'paused' ? t('Mirror đang tạm dừng', 'Mirror is paused') : t('Ca đã kết thúc', 'Session ended')}</h1>
      <p role="status">{t(`${steps} thao tác`, `${steps} steps`)}
        {status.last && t(`, gần nhất lúc ${clock(status.last)}`, `, latest at ${clock(status.last)}`)}
        {state === 'running' && t(`. Tự dừng lúc ${clock(status.until)}.`, `. Stops at ${clock(status.until)}.`)}
        {state === 'stopped' && why && '. ' + why}</p>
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
      {status.report && (steps > 0 || used(status.report)) && <Results report={status.report} live={state !== 'stopped'} />}
    </section>
  )
}

function Page() {
  const { language, t } = useLanguage()
  const supported = desktopChrome()
  const [status, setStatus] = useState<Status | null>()
  const [desktop, setDesktop] = useState<'ask' | 'waiting' | 'skipped'>('ask')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const misses = useRef(0)
  const accept = useCallback((next: Status | null) => {
    // A single unanswered message is not a removed extension.
    if (!next && ++misses.current < 3) return setStatus(old => old ?? null)
    if (next) misses.current = 0
    setStatus(next)
  }, [])
  const state = status?.state
  const live = state === 'running' || state === 'paused'
  const waiting = desktop === 'waiting' && status?.module !== 'ready'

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

  const inFactory = welcome || signedIn()
  const factory = localizedPath(inFactory ? '/?view=agents&intro=1' : '/', language)
  const ready = status?.module === 'ready'
  const now = !status ? 1 : !ready && desktop !== 'skipped' ? 2 : 3
  return (
    <div className="mirror-setup">
      <header>
        <a href={localizedPath('/', language)} aria-label={product}><img src={symbol} alt="" width="30" height="30" />{product}</a>
        <LanguageSwitch compact />
        <a className="setup-leave" href={factory} onClick={finishWelcome}>
          {live ? t('Vào Factory', 'Go to Factory') : inFactory ? t('Để sau, vào Factory', 'Later, go to Factory') : t('Về trang chủ', 'Back to home')}</a>
      </header>
      <main>
        {status && status.state !== 'idle'
          ? <Session status={status} busy={busy} act={op => void act(op)} />
          : <>
            <h1>{welcome ? t('Để ATOMS học cách bạn làm việc', 'Let ATOMS learn how you work') : t('Cài Mirror', 'Set up Mirror')}</h1>
            <p className="setup-lead">{t('Mirror nhận ra những việc bạn lặp lại hằng ngày để gợi ý agent làm thay. Cài khoảng một phút, và bạn có thể làm sau.',
              'Mirror spots the work you repeat every day and suggests an agent for it. Setup takes about a minute, and you can do it later.')}</p>
            {supported ? <div className="setup-steps">
              <Step n={1} title={t('Cài tiện ích Chrome', 'Install the Chrome extension')} done={!!status} active={now === 1}>
                <InstallExtension />
                <p role="status" className="waiting">{status === undefined ? t('Đang kiểm tra tiện ích.', 'Checking for the extension.')
                  : t('Đang chờ tiện ích. Trang sẽ tự chuyển bước.', 'Waiting for the extension. This page moves on by itself.')}</p>
              </Step>
              <Step n={2} title={t('Thêm module cho máy tính', 'Add the desktop module')} done={ready} active={now === 2}
                note={now === 3 && !ready ? <>{t('Đã bỏ qua. ', 'Skipped. ')}<button type="button" onClick={() => setDesktop('ask')}>{t('Cài module', 'Add it')}</button></>
                  : t('Không bắt buộc', 'Optional')}>
                {status && <InstallDesktop status={status} started={desktop === 'waiting'}
                  begin={() => setDesktop('waiting')} skip={() => setDesktop('skipped')} />}
              </Step>
              <Step n={3} title={t('Đồng ý và bắt đầu', 'Agree and start')} done={false} active={now === 3}>
                <Start start={hours => void act('start', hours)} busy={busy} />
              </Step>
            </div> : <div className="setup-other">
              <MonitorDown aria-hidden />
              <p>{t('Mirror cần Google Chrome trên máy tính. Hãy mở trang này bằng Chrome trên Mac hoặc Windows.',
                'Mirror needs Google Chrome on a computer. Open this page in Chrome on a Mac or Windows PC.')}</p>
              <CopyText text={location.origin + '/?view=mirror-setup'} />
            </div>}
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
