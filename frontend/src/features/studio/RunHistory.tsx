import { TraceLink } from './TraceLink'
import { ChevronDown, CircleCheck, CircleAlert, History } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Actions } from './Panels'
import { useLanguage } from './language'
import { useServer } from './enterprise'
import { RunReport } from './EnterpriseDesks'
import { Result } from './DeskPanel'
import { receiptSummary, sessionTitle } from './presets'
import { stateLabel } from './factoryCopy'
import './run-history.css'
import { supplierId } from './supplier/types'

type RunCardProps = {
  at: number
  label: string
  trigger: string
  version?: number
  status?: string
  children: ReactNode
}

function RunCard({ at, label, trigger, version, status, children }: RunCardProps) {
  const { vi, t } = useLanguage()
  const date = new Date(at)
  const ok = !status || ['OK', 'COMPLETED'].includes(status)
  const Icon = ok ? CircleCheck : CircleAlert
  return (
    <details className="run-card" data-review={!ok} data-failed={status === 'FAILED'}>
      <summary>
        <Icon />
        <span>
          <b>{ok ? t('Hoàn thành', 'Completed') : status === 'REVIEW' ? t('Cần kiểm tra', 'Review') : status === 'REJECTED' ? t('Đã từ chối','Declined') : status === 'FAILED' ? t('Thất bại', 'Failed') : status}</b>
          <small>{stateLabel(trigger, vi)}{version ? ' · v' + version : ''}</small>
          <time dateTime={date.toISOString()}>{date.toLocaleString(vi ? 'vi-VN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' })}</time>
          <span>{label}</span>
        </span>
        <ChevronDown />
      </summary>
      <div className="run-detail">{children}</div>
    </details>
  )
}

export function RunHistory({work, ops, openDesk}: Pick<Actions,'work'|'ops'|'openDesk'>) {
  const {vi,t} = useLanguage()
  const { active, job, data } = useServer()
  const {session, revision} = work.run
  const desk = ops.desks.find(d => d.id === session.id)
  const record = ops.records[session.id]
  const agent = active ? data?.desks.find(d => d.id === job?.desk_id) : undefined
  const title = active ? job?.title : sessionTitle(session,vi,revision)
  const entries = active
    ? data?.runs.filter(run => run.desk_id === agent?.id).map(run => (
      <RunCard key={run.id} at={Date.parse(run.at)} status={run.status}
        trigger={run.parent_id ? t('Chuyển tiếp','Handoff') : run.trigger === 'manual' ? 'Manual' : 'Scheduled'}
        version={agent?.releases.find(r => r.id === run.release_id)?.version}
        label={(run.result.rows?.length ?? 0) + t(' bản ghi', ' records') + ' · ' + run.latency_ms + ' ms'}>
        <div className="sv"><RunReport run={run} /></div>
      </RunCard>
    ))
    : desk && record?.history.map((entry,index) => (
      <RunCard key={entry.at + ':' + entry.version + ':' + index} at={entry.at} status={entry.status} trigger={entry.trigger}
        version={entry.version} label={receiptSummary(entry.summary,vi)}>
        <TraceLink run={entry.traceRun}/>
        {desk.id === supplierId
          ? <p>{entry.lines.join(' · ') || t('Mở các bước trên Canvas để xem chi tiết.', 'Open the nodes on the canvas to inspect the current run.')}</p>
          : <Result ops={ops} desk={desk} record={record} index={index} choose={openDesk} />}
      </RunCard>
    ))
  return (
    <section className="run-history" aria-label={t('Lịch sử chạy','Run history')}>
      <h2><History /> {t('Lịch sử chạy','Run history')} <small>{entries?.length ?? 0}</small></h2>
      {title && <p>{title}</p>}
      {entries?.length ? entries : (
        <div className="run-empty">
          <History />
          <strong>{t('Chưa có lần chạy nào','No runs yet')}</strong>
          <p>{t('Kết quả sẽ xuất hiện ở đây sau khi agent chạy.', 'Results will appear here after the agent runs.')}</p>
        </div>
      )}
    </section>
  )
}
