import { Download } from 'lucide-react'
import { useText, useLabel, time } from '@/shared/i18n'
import type { Case } from '@/shared/api/client'
export function ListOffice({ rows, run, open, search, set }: {
  rows: Case[]
  run: string
  open: (c: Case) => void
  search: string
  set: (value: string) => void
}) {
  const t = useText(),
    label = useLabel()
  const items = rows.filter((c) =>
    [c.case_ref, c.alias, c.state, c.reason, c.desk_id, label(c.state), 'Trade Ops', time(c.updated_at),
      c.deadline && time(c.deadline), c.state === 'review_task' && t('Specialist review', '專員覆核'),
      c.state === 'internal_task' && t('Manual follow-up', '人工跟進'), c.receipt_id && t('Test inbox', '測試收件匣')]
      .filter(Boolean).join(' ')
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  return (
    <div className="list scroll">
      <div className="row wrap">
        <input
          type="search"
          value={search}
          placeholder={t('Filter case, team, desk, reason or status', '搜尋個案、團隊、工作台、原因或狀態')}
          onChange={(e) => set(e.target.value)}
        />
        <a className="outline" href={'/api/v1/runs/' + run + '/report'}>
          <Download />
          {t('Export CSV', '匯出 CSV')}
        </a>
      </div>
      <div className="list-row eyebrow">
        <span>{t('Case', '個案')}</span>
        <span>{t('Alias', '別名')}</span>
        <span>{t('Owner', '負責人')}</span>
        <span>{t('Latest result', '最新結果')}</span>
        <span>HKT</span>
      </div>
      {items.map((c) => (
        <button className="list-row" key={c.case_ref} onClick={() => open(c)}>
          <code>{c.case_ref}</code>
          <b>{c.alias}</b>
          <span>
            {c.state === 'review_task'
              ? t('Specialist review', '專員覆核')
              : c.receipt_id
                ? t('Test inbox', '測試收件匣')
                : c.state === 'internal_task'
                  ? t('Manual follow-up', '人工跟進')
                  : c.desk_id}
          </span>
          <span>
            {c.reason === 'STALE_CASE'
              ? t('Reminder stopped', '已停止提示')
              : c.receipt_id
                ? t('Receipt', '收據') + ' · ' + c.receipt_id.slice(0, 7)
                : c.reason === 'CONTACT_DISABLED'
                  ? t('Contact disabled', '已停用聯絡')
                  : c.state === 'review_task'
                    ? t('Documents complete', '文件齊備')
                    : label(c.state)}
          </span>
          <small>{c.deadline && c.state === 'WAITING_APPROVAL' ? t('Due ', '到期 ') + time(c.deadline).slice(0, 5) : time(c.updated_at)}</small>
        </button>
      ))}
      {!items.length && <p>{t('No matching cases', '沒有符合的個案')}</p>}
      <p className="muted">
        {items.length} {t('cases', '個案')} ·{' '}
        {['review_task', 'internal_task', 'RECEIPT']
          .map((k) => items.filter((c) => c.state === k).length + ' ' + label(k))
          .join(' · ')}
      </p>
    </div>
  )
}
