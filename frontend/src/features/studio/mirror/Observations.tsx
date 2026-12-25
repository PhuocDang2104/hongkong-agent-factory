import { ChevronRight, MessageSquare, MonitorDown, Puzzle, Table2 } from 'lucide-react'
import { useLanguage } from '../language'
import type { Report, Status } from './bridge'
import { capital, field, placeName, step } from './labels'
import { sampleActivity } from './sampleActivity'

// Same illustration as the Factory agent library, here showing a message-to-table example.
export function ExampleFlow() {
  return <div className="card-flow" aria-hidden="true">
    <span className="agent-port"><MessageSquare /></span>
    <span className="agent-link"><ChevronRight /></span>
    <span className="agent-bot"><i /><b /><i /></span>
    <span className="agent-link"><ChevronRight /></span>
    <span className="agent-port"><Table2 /></span>
  </div>
}

function Bars({ values, minutes = false }: { values: Report['apps']; minutes?: boolean }) {
  const { vi, t } = useLanguage()
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1])
  const max = entries[0]?.[1] || 1
  return <ul className="mi-bars">
    {entries.map(([key, count]) => <li key={key}>
      <span>{placeName(key, vi)}</span>
      <span className="mi-track" aria-hidden><span style={{ width: (100 * count / max) + '%' }} /></span>
      <strong>{count.toLocaleString(vi ? 'vi-VN' : 'en')}{minutes && t(' phút', ' min')}</strong>
    </li>)}
  </ul>
}

export function Sources({ report, status }: { report: Report; status?: Status | null }) {
  const { vi, t } = useLanguage()
  const { sites, steps, tabs, errors, apps, recent } = report
  const total = Object.values(apps).reduce((n, minutes) => n + minutes, 0)
  const minutes = total.toLocaleString(vi ? 'vi-VN' : 'en', { maximumFractionDigits: 1 })
  return <div className="mi-sources">
    <section>
      <h3><Puzzle aria-hidden />{t('Tiện ích Chrome', 'Chrome extension')}</h3>
      <p>{steps} {t('thao tác', steps === 1 ? 'step' : 'steps')} · {tabs} {t('tab', tabs === 1 ? 'tab' : 'tabs')} · {errors} {t('lỗi', errors === 1 ? 'error' : 'errors')}</p>
      {steps > 0 ? <Bars values={sites} /> : <p>{t('Chưa có thao tác trên web.', 'No web activity yet.')}</p>}
      {!!recent?.length && <details>
        <summary>{t('Thao tác gần đây', 'Recent activity')} ({recent.length})</summary>
        <p>{t('Mới nhất ở trên. Chỉ hiện trên máy này.', 'Newest first. Only on this device.')}</p>
        <ol>{[...recent].reverse().map((item, i) => <li key={i}>{capital(step(item, vi))}</li>)}</ol>
      </details>}
    </section>
    <section>
      <h3><MonitorDown aria-hidden />{t('Module máy tính', 'Desktop module')}</h3>
      {Object.keys(apps).length ? <>
        <p>{t(minutes + ' phút theo dõi ứng dụng', minutes + ' min of app activity')}</p>
        <Bars values={apps} minutes />
      </> : <p>{status?.module === 'failed' ? t('Module chưa phản hồi. Kiểm tra lại phần cài đặt.', 'The module did not respond. Check setup.')
        : status?.module === 'missing' ? t('Chưa cài module. Bạn vẫn có thể phân tích thao tác trên web.', 'Module not installed. You can still analyze web activity.')
        : t('Ca này chưa có dữ liệu ứng dụng.', 'No desktop activity in this session yet.')}</p>}
    </section>
  </div>
}

export function Evidence({ report, sample }: { report: Report; sample: boolean }) {
  const { vi, t } = useLanguage()
  return <section className="mi-panel mi-evidence">
    <h3>{t('Chuỗi thao tác lặp', 'Repeated steps')}</h3>
    {report.patterns.length === 0 && <p>{t('Chưa thấy chuỗi thao tác nào lặp lại từ hai lần.', 'No sequence has repeated twice yet.')}</p>}
    {report.patterns.map(({ steps, count, cases, fields }, index) => {
      const ref = 'P' + (index + 1)
      const path = sample ? sampleActivity(ref, vi) : undefined
      return <div className="mi-trace" tabIndex={-1} id={'mi-' + ref} key={ref}>
        <span className="mi-id">{ref}</span>
        <div>
          <div className="mi-steps">{steps.map((code, i) => <span key={i}>
            {i > 0 && <ChevronRight aria-hidden />}{capital(step(code, vi))}
          </span>)}</div>
          {path && <small>{capital(path.from)} → {path.to}</small>}
          {path?.mapping ? <small>{path.mapping.join(' · ')}</small> :
            !!fields?.length && <small>{t('Loại ô', 'Fields')} · {fields.map(f => field(f, vi)).join(', ')}</small>}
          {cases > 0 && <small>{t(cases + ' hồ sơ có mã', cases + (cases === 1 ? ' identified case' : ' identified cases'))}</small>}
        </div>
        <strong>{count} {t('lần', 'times')}</strong>
      </div>
    })}
    {!!report.switches.length && <>
      <h3>{t('Chuyển qua lại', 'Switching between places')}</h3>
      {report.switches.map(({ between, count }, index) => {
        const ref = 'S' + (index + 1)
        const path = sample ? sampleActivity(ref, vi) : undefined
        return <div className="mi-trace" tabIndex={-1} id={'mi-' + ref} key={ref}>
          <span className="mi-id">{ref}</span>
          <span>{between.map(k => placeName(k, vi)).join(' ↔ ')}
            {path && <small>{capital(path.from)} ↔ {path.to}</small>}</span>
          <strong>{count} {t('lần', 'times')}</strong>
        </div>
      })}
      <p>{t('Số lần chuyển chỉ cho biết bạn đã đổi nơi làm việc. Mirror không biết bạn có chuyển dữ liệu hay không.',
        'These counts show switches only. Mirror cannot tell whether you transferred data.')}</p>
    </>}
  </section>
}
