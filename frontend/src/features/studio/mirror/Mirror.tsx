import { useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  ArrowLeft,
  ArrowRight,
  FileUp,
  Check,
  FileSpreadsheet,
  ShieldCheck,
  Copy,
  TriangleAlert,
  Download,
  Layers3,
  LockKeyhole,
  RotateCcw,
  Play,
  CircleCheck,
  ChevronRight,
  Monitor,
} from 'lucide-react'
import { brief, cases, readDay, sampleDay, rows, maxSize, type Day } from './review'
import { initialLanguage } from '../language'
import { product, symbol } from '../Brand'
import { MirrorLive } from './MirrorLive'
import './mirror.css'

type Props = { onReview: (request: string, language: 'en' | 'vi') => Promise<void> }
const media = import.meta.env.VITE_MIRROR_MEDIA === '1'
export function Mirror({ onReview }: Props) {
  const [vi, language] = useState(() => initialLanguage() === 'vi')
  const l = (en: string, vn: string) => (vi ? vn : en)
  const [live, setLive] = useState(false)
  const [zaloMode] = useState(() => new URLSearchParams(location.search).get('source') === 'zalo')
  const [report, setReport] = useState<Day>()
  const [selected, select] = useState([true, true, true])
  const [choice, pick] = useState(0)
  const [agreed, confirm] = useState(false)
  const [waiting, wait] = useState(false)
  const [error, fail] = useState(false)
  const [transferError, transferFailed] = useState(false)
  const [busy, sending] = useState(false)
  const order = useRef(0)
  const file = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const lang = vi ? 'vi' : 'en'
  const day: Day = report ?? (zaloMode ? {
    sample: false, from: '–', to: '–', web: 0, mac: 0, errors: 0, gaps: 0, ideas: [],
    zalo: { copies: 0, rows: 0, matches: 0 },
  } : sampleDay(selected))
  const idea = day.ideas[choice]
  const title = idea && cases[idea.kind][vi ? 1 : 0]
  const goal = idea && cases[idea.kind][vi ? 3 : 2]
  const ok = !!idea && agreed && !busy && !waiting && !error
  useEffect(() => {
    document.title = 'Mirror | ' + product
    document.documentElement.lang = lang
    history.replaceState(null, '', '/?view=mirror&lang=' + lang + (zaloMode ? '&source=zalo' : ''))
  }, [vi, lang, zaloMode])
  function reset() {
    order.current++
    confirm(false)
    fail(false)
    wait(false)
    transferFailed(false)
    pick(0)
    select([true, true, true])
    setReport(undefined)
  }
  async function load(f: File) {
    reset()
    wait(true)
    const current = order.current
    try {
      if (f.size > maxSize) throw Error()
      const result = readDay(JSON.parse(await f.text()))
      if (order.current === current) setReport(result)
    } catch {
      if (order.current === current) fail(true)
    } finally {
      if (order.current === current) wait(false)
    }
  }
  async function deliver(download: boolean) {
    if (!ok) return
    const item = brief(day, idea, agreed)
    transferFailed(false)
    try {
      if (download) {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' }),
        )
        const a = document.createElement('a')
        a.href = url
        a.download = 'Mirror-Factory-' + item.template + '.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 3000)
      } else {
        sending(true)
        await onReview(item.request, lang)
      }
    } catch {
      transferFailed(true)
      sending(false)
    }
  }
  return (
    <>
    {live && <MirrorLive day={day} idea={idea} vi={vi} close={() => setLive(false)} />}
    <div className="mir">
      <header>
        <div className="mir-wrap mir-bar">
          <a className="mir-brand" href={'/?view=canvas&lang=' + lang} aria-label="Factory">
            <img className="atoms-mark" src={symbol} alt="" />
            {product}
          </a>
          <span className="mir-slash">/</span>
          <b>Mirror</b>
          <div className="mir-langs" role="group" aria-label={l('Language', 'Ngôn ngữ')}>
            {['EN', 'VI'].map((s, i) => (
              <button
                key={s}
                aria-pressed={vi === !!i}
                disabled={busy}
                onClick={() => {
                  language(!!i)
                  confirm(false)
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <a className="mir-back" href={'/?view=canvas&lang=' + lang}>
            <ArrowLeft />
            Factory
          </a>
        </div>
      </header>
      <main className="mir-wrap">
        <section className="mir-intro">
          <div>
            <div className="mir-kicker">
              <Layers3 />
              {l('Workflow discovery', 'Phân tích công việc')}
            </div>
            <h1>{l('Workday review', 'Tổng kết ca làm việc')}</h1>
            <p>
              {l(
                'Follow repeated steps across apps and decide what Factory should help with.',
                'Xem các bước lặp giữa ứng dụng và chọn việc cần Factory hỗ trợ.',
              )}
            </p>
          </div>
          <div className="mir-import">
            <button className="mir-talk" disabled={busy || waiting || error} aria-haspopup="dialog"
              onClick={() => { video.current?.pause(); setLive(true) }}>
              <AudioLines /> {l('Ask Mirror Live', 'Hỏi Mirror Live')}
            </button>
            <input
              ref={file}
              type="file"
              hidden
              accept="application/json,.json"
              aria-label="summary.json"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (f) void load(f)
              }}
            />
            <button className="mir-outline" disabled={busy || waiting} onClick={() => file.current?.click()}>
              <FileUp />
              {l('Open shift summary', 'Mở báo cáo ca')}
            </button>
            <a className="mir-setup-link" href={'/?view=mirror-setup&lang=' + lang}>
              <Download /> {l('Install Mirror', 'Cài Mirror')}
            </a>
            <small>
              <LockKeyhole />
              {l('Sample data only · Read in this tab', 'Chỉ dùng dữ liệu mẫu · Đọc trong tab này')}
            </small>
          </div>
        </section>
        {media && (
          <section className="mir-film">
            <video
              key={lang}
              ref={video}
              controls
              playsInline
              preload="metadata"
              aria-label={l('Workday demo', 'Video một ngày làm việc')}
              src={'/mirror/' + lang + '.mp4'}
            >
              <track
                kind="captions"
                src={'/mirror/' + lang + '.vtt'}
                srcLang={lang}
                label={l('English', 'Tiếng Việt')}
              />
            </video>
            <div>
              <div className="mir-overline">{l('Simulation', 'Mô phỏng')} &nbsp; / &nbsp; 01:02</div>
              <h2>{l('One invoice. Two apps.', 'Một hóa đơn. Hai ứng dụng.')}</h2>
              <p>
                {l(
                  'Lan copies an amount from Vela into Excel. After three saves, the fourth one fails. See what Mirror suggests.',
                  'Lan chép số tiền từ Vela sang Excel. Ba lần đầu lưu thành công, lần thứ tư báo lỗi. Mirror sẽ đề xuất gì?',
                )}
              </p>
              <nav aria-label={l('Chapters', 'Chương video')}>
                {[
                  [0, l('Watch', 'Xem từ đầu')],
                  [31.4, l('Error', 'Lượt lỗi')],
                  [43.12, l('Proposal', 'Đề xuất')],
                ].map(([s, label]) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      if (video.current) {
                        video.current.currentTime = Number(s)
                        void video.current.play().catch(() => {})
                      }
                    }}
                  >
                    <Play />
                    {label}
                  </button>
                ))}
              </nav>
            </div>
          </section>
        )}
        <div className="mir-row">
          <h2>{zaloMode && !report ? l('Open Mirror-summary.json', 'Mở Mirror-summary.json') : day.sample ? l('Sample shift', 'Ca minh họa') : l('Your shift', 'Ca đã chọn')}</h2>
          <span>
            {day.from} – {day.to}
          </span>
          {(report || !selected.every(Boolean) || error || waiting) && (
            <button className="mir-reset" onClick={reset} disabled={busy}>
              <RotateCcw />
              {zaloMode ? l('Clear report', 'Bỏ báo cáo') : l('Reset sample', 'Đặt lại mẫu')}
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mir-alert">
            {l(
              'Cannot open this report. Choose summary.json from a stopped shift, up to 128 KB.',
              'Không đọc được tệp. Hãy chọn summary.json của ca đã dừng, tối đa 128 KB.',
            )}
          </p>
        )}
        {waiting && <p role="status">{l('Checking report…', 'Đang kiểm tra…')}</p>}
        <div className="mir-grid">
          <section>
            <div className="mir-card">
              <div className="mir-stats">
                {(day.zalo ? [
                  [day.zalo.copies, l('Zalo copies', 'Sao chép ở Zalo')],
                  [day.zalo.rows, l('New Excel rows', 'Dòng Excel mới')],
                  [day.zalo.matches, l('Matched pairs', 'Lượt khớp')],
                  [day.errors, l('Unpaired actions', 'Thao tác lẻ')],
                ] : [
                  [day.web, l('Chrome events', 'Mốc Chrome')],
                  [day.mac, l('App changes', 'Thay đổi trên máy')],
                  [idea?.repeats ?? 0, l('Repeated runs', 'Lượt lặp')],
                  [day.errors, l('Error signals', 'Tín hiệu lỗi')],
                ]).map(([n, label]) => (
                  <div key={label}>
                    <b>{n}</b>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              {day.sample ? (
                <>
                  <div className="mir-note">
                    {l(
                      'Select the successful runs that belong to the same task.',
                      'Chọn các lượt lưu thành công thuộc cùng một công việc.',
                    )}
                  </div>
                  <div className="mir-route">
                    <Monitor /> Vela <ChevronRight />
                    <Copy />
                    {l('Copy', 'Sao chép')}
                    <ChevronRight />
                    <FileSpreadsheet />
                    Excel
                    <ChevronRight />
                    <Check />
                    {l('Save in Vela', 'Lưu ở Vela')}
                  </div>
                  <div className="mir-items">
                    {rows.map(([time, id, amount], j) => (
                      <label key={id} className={j === 3 ? 'mir-bad' : ''}>
                        <input
                          type="checkbox"
                          checked={!!selected[j]}
                          disabled={j === 3 || busy}
                          aria-label={id}
                          onChange={() => {
                            select(selected.map((s, i) => (j === i ? !s : s)))
                            confirm(false)
                            transferFailed(false)
                          }}
                        />
                        <time>{time}</time>
                        <b>{id}</b>
                        <span className="mir-money">{amount.toLocaleString(vi ? 'vi-VN' : 'en-US')} ₫</span>
                        {j === 3 ? (
                          <em>
                            <TriangleAlert />
                            {l('Save failed', 'Lỗi lưu')}
                          </em>
                        ) : (
                          <em>
                            <CircleCheck />
                            {l('Saved', 'Đã lưu')}
                          </em>
                        )}
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {day.zalo && <div className="mir-route">
                    <Copy /> Zalo <ChevronRight /><FileSpreadsheet /> Excel
                  </div>}
                  <div className="mir-note">{l('Suggested tasks', 'Công việc đề xuất')}</div>
                  {day.ideas.map((i, j) => (
                    <button
                      className="mir-task"
                      disabled={busy}
                      key={i.kind}
                      aria-pressed={choice === j}
                      onClick={() => {
                        pick(j)
                        confirm(false)
                        transferFailed(false)
                      }}
                    >
                      {cases[i.kind][vi ? 1 : 0]} <b>× {i.repeats}</b>
                    </button>
                  ))}
                  <p className="mir-note">
                    {day.zalo ? l('One copy followed by one new row within 45 seconds. Use a different empty cell each time.',
                      'Mỗi lượt gồm một lần sao chép rồi thêm một dòng trong 45 giây. Mỗi lần dùng một ô trống mới.') :
                    <>{l('Observation gaps of at least 30 minutes', 'Khoảng trống từ 30 phút')} · {day.gaps}</>}
                  </p>
                </>
              )}
              <p className="mir-fine">
                {day.zalo ? l('These counts cannot verify the pasted text. Review the rows in Excel.',
                  'Số lượt không xác nhận nội dung đã dán. Hãy đối chiếu các dòng trong Excel.') : l(
                  'Error signals are kept separate. Activity patterns alone cannot prove that the amounts match.',
                  'Tách riêng tín hiệu lỗi. Thao tác lặp chưa chứng minh số tiền hai bên khớp nhau.',
                )}
              </p>
            </div>
            <details>
              <summary>{l('What can Mirror see?', 'Mirror thấy được gì?')}</summary>
              <p>
                {l(
                  'Stop Mirror and open the JSON report. The Zalo module checks which app is active, clipboard change counts and a counter in its new Excel workbook. It does not read clipboard contents.',
                  'Dừng Mirror rồi mở báo cáo JSON. Module Zalo kiểm tra ứng dụng đang dùng, tín hiệu clipboard thay đổi và bộ đếm trong sổ Excel mẫu mới. Module không đọc nội dung clipboard.',
                )}
              </p>
              <p>
                {l(
                  'Only counts and supported templates are shown. No file is uploaded. The report is discarded when you leave.',
                  'Chỉ hiển thị số đếm và mẫu được hỗ trợ. Tệp không tải lên máy chủ. Báo cáo được bỏ khi rời trang.',
                )}
              </p>
            </details>
          </section>
          <section className="mir-card mir-brief">
            <div className="mir-kicker">
              <ShieldCheck />
              {l('Factory proposal', 'Đề xuất cho Factory')}
            </div>
            {idea ? (
              <>
                <h2>{title}</h2>
                <p>{goal}</p>
                <div className="mir-scope">
                  <div>
                    <Check />
                    {l('Create a draft for review', 'Lập bản nháp để duyệt')}
                  </div>
                  <div>
                    <Check />
                    {l('Human review of exceptions', 'Người dùng duyệt ngoại lệ')}
                  </div>
                  <div>
                    <LockKeyhole />
                    {l('No ledger access or payments', 'Không ghi sổ hay thanh toán')}
                  </div>
                </div>
                <label className="mir-agree">
                  <input
                    type="checkbox"
                    checked={agreed}
                    disabled={busy || waiting || error}
                    onChange={(e) => confirm(e.target.checked)}
                  />
                  {l('I approve this draft scope.', 'Tôi xác nhận phạm vi bản nháp.')}
                </label>
                <button className="mir-primary" disabled={!ok} onClick={() => void deliver(false)}>
                  {l('Open in Factory Query', 'Mở trong Factory Query')} <ArrowRight />
                </button>
                <button className="mir-download" disabled={!ok} onClick={() => void deliver(true)}>
                  <Download />
                  {l('Download design brief', 'Tải đề xuất thiết kế')}
                </button>
                <p className="mir-fine">
                  {l(
                    'Only the template opens in Query. Review it before sending. Share the brief with your team separately.',
                    'Chỉ đưa mẫu vào ô Query. Bạn xem lại trước khi gửi. Có thể tải đề xuất để tự chia sẻ với nhóm.',
                  )}
                </p>
                {transferError && (
                  <p role="alert">
                    {l('Unable to open the draft. Try again.', 'Không mở được bản nháp. Hãy thử lại.')}
                  </p>
                )}
              </>
            ) : (
              <>
                <h2>{l('More evidence needed', 'Cần thêm bằng chứng')}</h2>
                <p>
                  {l(
                    'At least two matching runs are needed for a supported proposal.',
                    'Cần ít nhất hai lượt cùng quy trình thuộc mẫu được hỗ trợ để đề xuất.',
                  )}
                </p>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
    </>
  )
}
