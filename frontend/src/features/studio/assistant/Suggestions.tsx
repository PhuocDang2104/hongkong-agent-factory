import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { sampleMessage } from '../mirror/message'
import { capital, field, placeName, step } from '../mirror/labels'
import { scopeNote, type Suggestion } from '../mirror/analysis'
import type { Report } from '../mirror/bridge'
import { withContext } from '../mirror/prompt'
import type { Review } from '../mirror/useMirror'
import './suggestions.css'

export type SuggestionProps = { review?: Review; tasks: Suggestion[]; sample: boolean; example: boolean; illustrative?: boolean; checking?: boolean; retry?: () => void }
type Actions = { busy: boolean; automate: (prompt: string) => void }

// What was counted, in the order it happened. The message above already says why it matters.
function Observed({ item, report }: { item: Suggestion; report: Report }) {
  const { vi, t } = useLanguage()
  return item.evidence.map(ref => {
    const n = Number(ref.slice(1)) - 1
    const swap = ref.startsWith('S') ? report.switches[n] : undefined
    if (swap) return <p key={ref}>{t(`Chuyển qua lại giữa ${swap.between.map(k => placeName(k, vi)).join(' và ')} ${swap.count} lần.`,
      `Switched between ${swap.between.map(k => placeName(k, vi)).join(' and ')} ${swap.count} times.`)}</p>
    const pattern = ref.startsWith('P') && report.patterns[n]
    if (!pattern) return null
    return <div key={ref}>
      <p>{t(`Các bước lặp lại ${pattern.count} lần:`, `Steps repeated ${pattern.count} times:`)}</p>
      <ol>{pattern.steps.map((code, i) => <li key={i}>{capital(step(code, vi))}</li>)}</ol>
      {pattern.cases > 0 && <p>{t(`Số hồ sơ phân biệt được: ${pattern.cases}`, `Distinct records identified: ${pattern.cases}`)}</p>}
      {!!pattern.fields?.length && <p>{t('Loại ô: ', 'Fields: ')}{pattern.fields.map(f => field(f, vi)).join(', ')}</p>}
    </div>
  })
}

function Message({ item, review, sample, example, illustrative, busy, automate }: Actions & {
  item: Suggestion; review: Review; sample: boolean; example: boolean; illustrative?: boolean
}) {
  const { vi, t } = useLanguage()
  const { analysis, report } = review
  const tourExample=illustrative && sample && example
  const [expanded, setExpanded] = useState(false)
  const [filling, setFilling] = useState(false)
  const shown = useRef(false)
  useEffect(() => { shown.current = true; return () => { shown.current = false } }, [])
  async function start() {
    setFilling(true)
    const prompt = sample ? item.prompt : await withContext(item, report, vi)
    // The person may have left for another page while the extension was answering.
    if (!shown.current) return
    setFilling(false)
    automate(prompt)
  }
  const id = useId()
  const [activity, offer] = tourExample ? [item.reason,item.human]
    : (sample && sampleMessage(item, report, vi)) || [example ? item.offer ?? item.reason : item.reason, item.human]
  return <article className="pa-incoming" aria-labelledby={id + '-title'}>
    <Pip motion="idle" />
    <div className="pa-bubble">
      <h2 id={id + '-title'}>{sample && t('Ví dụ — ', 'Example — ')}{item.title}</h2>
      <p>{activity.split(/(\d+ (?:lần|lượt|times|switches|occasions)|[\w-]+\.(?:xlsx|pdf))/g).map((part, i) =>
        i % 2 ? <strong key={i}>{part}</strong> : part)}</p>
      <p>{offer}</p>
      {item.ask && <p className="pa-ask">{scopeNote(item, t)}</p>}
      <div className="pa-suggestion-actions">
        <button className="pa-automate" disabled={busy || filling} onClick={() => void start()}>
          {sample || item.continuous ? t('Xem yêu cầu', 'Review prompt') : t('Tự động hóa việc này', 'Automate this task')}<ArrowRight aria-hidden />
        </button>
        <button className="pa-why" aria-expanded={expanded} aria-controls={id} onClick={() => {
          setExpanded(!expanded)
          if (!expanded) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'nearest' }))
        }}>
          {expanded ? t('Thu gọn', 'Show less') : sample ? t('Xem ví dụ', 'Show example')
            : t('Vì sao có gợi ý này?', 'Why this suggestion?')}<ChevronDown aria-hidden />
        </button>
      </div>
      {!sample && item.open && <small>{t('Bản nháp sẽ dùng các bước, tên tệp, trang tính và cột mà Mirror ghi nhận được. Bạn có thể sửa trước khi gửi.',
        'Review the recorded steps and any available files, sheets and columns before sending the draft.')}</small>}
      <div className="pa-evidence" id={id} hidden={!expanded}>
        {tourExample ? <p>{item.offer}</p> : sample && example && item.exampleRow ? <>
          <p>{t('Tin nhắn mẫu để bạn dán vào Studio', 'Example message to paste into Studio')}</p>
          <p>“{item.reason}”</p>
          <table aria-label={t('Kết quả mẫu', 'Example result')}>
            <thead><tr>{item.exampleRow.columns.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody><tr>{item.exampleRow.values.map((cell,i)=><td key={i}>{cell}</td>)}</tr></tbody>
          </table>
        </> : sample ? <><p>{item.reason}</p><p>{item.human}</p></> : <Observed item={item} report={report} />}
        {!sample && <small>{analysis.source === 'rules' ? t('Gợi ý theo quy tắc', 'Rule-based suggestions')
          : [t('AI phân tích', 'AI analysis'), analysis.model].filter(Boolean).join(' · ')}</small>}
      </div>
    </div>
  </article>
}

export function Suggestions({ review, tasks, sample, example, illustrative, busy, automate, checking, retry }:
  SuggestionProps & Actions) {
  const { t } = useLanguage()
  const label = t('Gợi ý chủ động', 'Proactive Suggestions')
  return <section className="pa-suggestions" aria-label={label}>
    <div role="log" aria-label={t('Tin nhắn từ Pip', 'Messages from Pip')}>
      {review && tasks.map((item, index) =>
        <Fragment key={item.evidence.join()}>
          {example && item.continuous && !tasks[index - 1]?.continuous &&
            <p className="pa-advanced">{t('Nâng cao · Theo dõi nền', 'Advanced · Background monitoring')}</p>}
          <Message item={item} review={review} sample={sample} example={example} illustrative={illustrative}
            busy={busy} automate={automate} />
        </Fragment>)}
      {checking && <p>{t('Đang kiểm tra các cách thực hiện…', 'Checking available workflows…')}</p>}
      {retry && <button onClick={retry}>{t('Chưa kiểm tra được gợi ý. Thử lại', 'Couldn’t check suggestions. Retry')}</button>}
      {!checking && !retry && !tasks.length &&
        <p>{t('Mình chưa thấy việc nào có thể tự động hóa cho bạn.', 'I haven’t spotted a task I can automate for you yet.')}</p>}
    </div>
  </section>
}
