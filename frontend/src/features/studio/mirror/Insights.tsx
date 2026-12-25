import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, RefreshCw, Settings } from 'lucide-react'
import { localizedPath, useLanguage } from '../language'
import { account } from '../shared'
import { sampleReport, summary, type Analysis } from './analysis'
import { ask, latest, outdated, type Report, type Status } from './bridge'
import { Evidence, ExampleFlow, Sources } from './Observations'
import { Recommendations } from './Recommendations'
import './insights.css'

// The tab only reads. Starting, pausing and deleting remain explicit actions in setup.
function useSession(sample: boolean) {
  const [status, setStatus] = useState<Status | null>()
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    const turn = ++generation.current
    const next = await ask('report')
    if (turn === generation.current) setStatus(next)
  }, [])
  useEffect(() => {
    if (sample) { setStatus(undefined); return }
    const reload = () => { if (!document.hidden) void refresh() }
    reload()
    const interval = window.setInterval(reload, 15000)
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reload)
    return () => {
      generation.current++
      window.clearInterval(interval)
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [refresh, sample])
  return { status, refresh }
}

function Dashboard({ current, status, sample }: { current: Report; status?: Status | null; sample: boolean }) {
  const { language, t } = useLanguage()
  const [snapshot, setSnapshot] = useState<Report>()
  const [result, setResult] = useState<Analysis>()
  const [failed, fail] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  // A live session can reorder patterns while the model is answering. Pin the visible evidence
  // to the analyzed snapshot. A different session unmounts this component and its editable drafts.
  const report = snapshot ?? current
  const fresh = snapshot && (snapshot.steps !== current.steps || JSON.stringify(snapshot.apps) !== JSON.stringify(current.apps)
    || JSON.stringify(snapshot.switches) !== JSON.stringify(current.switches))
  const ready = !!(report.patterns.length || report.switches.length)
  const busy = !!snapshot && !result && !failed
  function reset() {
    pending.current?.abort()
    setSnapshot(undefined)
    setResult(undefined)
    fail(false)
  }
  async function analyze() {
    if (!account || busy || !ready) return
    reset()
    const task = pending.current = new AbortController()
    setSnapshot(report)
    try {
      const response = await account.mirror(summary(report, language), task.signal)
      if (!task.signal.aborted) setResult(response)
    } catch {
      if (!task.signal.aborted) fail(true)
    }
  }
  return <>
    {fresh && <div className="mi-update" role="status">
      {t('Ca có dữ liệu mới. Gợi ý vẫn dựa trên số liệu bên dưới.', 'New activity is available. Suggestions use the snapshot below.')}
      <button className="mi-button" onClick={reset}>{t('Xem dữ liệu mới', 'Show latest data')}</button>
    </div>}
    <div className="mi-dashboard">
      <div className="mi-observations">
        <Sources report={report} status={status} />
        <Evidence report={report} />
      </div>
      <Recommendations report={report} ready={ready} sample={sample} busy={busy} analysis={result} error={failed} analyze={analyze} />
    </div>
  </>
}

export default function Insights() {
  const { language, vi, t } = useLanguage()
  const [sample, setSample] = useState(() => new URLSearchParams(location.search).get('sample') === '1')
  const { status, refresh } = useSession(sample)
  const report = sample ? sampleReport : status?.report
  const state = status?.state
  const setup = localizedPath('/?view=mirror-setup', language)
  const loading = !sample && status === undefined
  const clock = (at: number) => new Date(at).toLocaleTimeString(vi ? 'vi-VN' : 'en', { hour: '2-digit', minute: '2-digit' })
  const stateName = state === 'running' ? t('Đang ghi', 'Recording') : state === 'paused' ? t('Đang tạm dừng', 'Paused')
    : t('Ca đã kết thúc', 'Session ended')
  function toggleSample() {
    const url = new URL(location.href)
    if (sample) url.searchParams.delete('sample')
    else url.searchParams.set('sample', '1')
    history.replaceState(history.state, '', url)
    setSample(!sample)
  }
  const example = <button className="mi-button" onClick={toggleSample}>
    {sample ? t('Về ca của tôi', 'Back to my session') : t('Xem dữ liệu mẫu', 'View sample data')}
  </button>
  return <section className="mirror-insights" aria-label="Mirror">
    <div className="mi-container">
      <div className="mi-top">
        <div className="mi-line">
          <h2>Mirror</h2>
          {sample ? <span className="mi-sample">{t('Dữ liệu mẫu', 'Sample data')}</span>
            : report && <span className="mi-state" data-state={state}>{stateName} · {clock(report.started)}{report.ended && ' – ' + clock(report.ended)}</span>}
        </div>
        {report && <div className="mi-line">
          {example}
          {!sample && <>
            <button className="mi-button" onClick={() => void refresh()}><RefreshCw aria-hidden />{t('Làm mới', 'Refresh')}</button>
            <a className="mi-button" href={setup}><Settings aria-hidden />{t('Quản lý ca', 'Manage session')}</a>
          </>}
        </div>}
      </div>
      {loading ? <p role="status">{t('Đang kiểm tra tiện ích Chrome…', 'Checking for the Chrome extension…')}</p>
        : report ? <>
          {!sample && status && outdated(status.version) && <a className="mi-update" href={setup}>
            {t('Cập nhật lên ' + latest + ' sau khi kết thúc ca để xem thao tác gần đây và loại ô.',
              'Update to ' + latest + ' after this session for recent activity and field types.')}<ArrowRight aria-hidden />
          </a>}
          <Dashboard key={language + (sample ? 'sample' : report.started)} current={report} status={sample ? null : status} sample={sample} />
        </> : <section className="mi-panel mi-empty">
          <ExampleFlow />
          <div>
            <h3>{t('Bạn thường làm đi làm lại việc gì?', 'What do you do on repeat?')}</h3>
            <p>{t('Ví dụ, bạn thường sao chép tin nhắn vào bảng tính. Mirror nhận ra chuỗi thao tác đó để AI gợi ý một agent lập bảng từ nội dung bạn chọn.',
              'If you often copy messages into a spreadsheet, Mirror can spot the pattern and AI can suggest an agent to turn messages you choose into a table.')}</p>
            <div className="mi-line">
              <a className="mi-button mi-primary" href={setup}>{status ? t('Mở trang bắt đầu ca', 'Set up a session') : t('Cài Mirror', 'Set up Mirror')}<ArrowRight aria-hidden /></a>
              {example}
            </div>
            <small>{t('Tiện ích Chrome chỉ ghi khi bạn đồng ý. Module máy tính là tùy chọn.',
              'The Chrome extension records only with your consent. The desktop module is optional.')}</small>
          </div>
        </section>}
    </div>
  </section>
}
