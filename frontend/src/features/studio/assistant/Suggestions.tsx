import { useId, useState } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { suggestionMessage } from '../mirror/message'
import type { Suggestion } from '../mirror/analysis'
import type { Review } from '../mirror/useMirror'
import './suggestions.css'

export type SuggestionProps = { review?: Review; tasks: Suggestion[]; sample: boolean; example: boolean }
type Actions = { busy: boolean; automate: (prompt: string) => void }

function Message({ item, review, sample, example, busy, automate }: Actions & {
  item: Suggestion; review: Review; sample: boolean; example: boolean
}) {
  const { vi, t } = useLanguage()
  const { analysis, report } = review
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const [activity, offer] = suggestionMessage(item, report, vi, sample)
  return <article className="pa-incoming" aria-labelledby={id + '-title'}>
    <Pip motion="idle" />
    <div className="pa-bubble">
      <h2 id={id + '-title'}>{item.title}</h2>
      <p>{activity.split(/(\d+ (?:lần|times)|[\w-]+\.(?:xlsx|pdf))/g).map((part, i) =>
        i % 2 ? <strong key={i}>{part}</strong> : part)}</p>
      <p>{offer}</p>
      <div className="pa-suggestion-actions">
        <button className="pa-automate" disabled={busy} onClick={() => automate(item.prompt)}>
          {t('Tự động hóa việc này', 'Automate this task')}<ArrowRight aria-hidden />
        </button>
        <button className="pa-why" aria-expanded={expanded} aria-controls={id} onClick={() => {
          setExpanded(!expanded)
          if (!expanded) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' }))
        }}>
          {expanded ? t('Thu gọn', 'Show less') : example ? t('Xem ví dụ', 'Show example')
            : t('Vì sao có gợi ý này?', 'Why this suggestion?')}<ChevronDown aria-hidden />
        </button>
      </div>
      <div className="pa-evidence" id={id} hidden={!expanded}>
        <p>{item.reason}</p>
        <p>{item.human}</p>
        {!example && <small>{analysis.source === 'rules' ? t('Gợi ý theo quy tắc', 'Rule-based suggestions')
          : [t('AI phân tích', 'AI analysis'), analysis.model].filter(Boolean).join(' · ')}</small>}
      </div>
    </div>
  </article>
}

export function Suggestions({ review, tasks, sample, example, busy, automate }:
  SuggestionProps & Actions) {
  const { t } = useLanguage()
  const label = t('Gợi ý chủ động', 'Proactive Suggestions')
  return <section className="pa-suggestions" aria-label={label}>
    <div role="log" aria-label={t('Tin nhắn từ Pip', 'Messages from Pip')}>
      {review && tasks.map(item =>
        <Message key={item.evidence.join()} item={item} review={review} sample={sample} example={example}
          busy={busy} automate={automate} />)}
      {!tasks.length &&
        <p>{t('Mình chưa thấy việc nào có thể tự động hóa cho bạn.', 'I haven’t spotted a task I can automate for you yet.')}</p>}
    </div>
  </section>
}
