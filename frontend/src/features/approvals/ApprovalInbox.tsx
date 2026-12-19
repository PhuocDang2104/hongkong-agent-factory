import type { Case } from '@/shared/api/client'
import { useText, useLabel } from '@/shared/i18n'
import { ChevronRight, Clock3 } from 'lucide-react'
export function ApprovalInbox({ rows, open }: { rows: Case[]; open: (c: Case) => void }) {
  const t = useText(),
    label = useLabel()
  return (
    <div className="pad scroll">
      <h2>{t('Review queue', '覆核佇列')}</h2>
      {!rows.length && <p>{t('No drafts to review', '沒有待覆核草稿')}</p>}
      {rows.map((c) => (
        <button className="queue" key={c.case_ref} onClick={() => open(c)}>
          <Clock3 />
          <b>{c.alias}</b>
          <code>{c.case_ref}</code>
          <small>{label(c.state)}</small>
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}
