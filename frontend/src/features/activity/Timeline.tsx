import { FileText, ArrowRight } from 'lucide-react'
import { useLabel, time, useText } from '@/shared/i18n'
import type { Log } from '@/shared/api/client'
export function Timeline({ events, choose, back }: { events: Log[]; choose: (s: string) => void; back: () => void }) {
  const label = useLabel(),
    t = useText()
  return (
    <div className="scroll pad">
      <div className="row wrap">
        <h2>{t('Activity', '活動記錄')}</h2>
        <small>{t('Read only', '唯讀')}</small>
        <span className="spacer" />
        <button className="outline" onClick={back}>{t('Back to live', '返回即時畫面')}</button>
      </div>
      {[...events].reverse().map((e) => (
        <button key={e.seq} className="queue" onClick={() => choose(e.data.case_ref)}>
          <code>{time(e.created_at)}</code>
          <FileText />
          <strong>{e.data.case_ref}</strong> {label(e.kind)} {e.data.reason && label(e.data.reason)}
          {e.data.from_desk && (
            <small>
              {e.data.from_desk} → {e.data.to_desk}
            </small>
          )}
          <span className="spacer" />
          <ArrowRight />
        </button>
      ))}
    </div>
  )
}
