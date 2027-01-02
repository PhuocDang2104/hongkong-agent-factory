import { useRef, useState } from 'react'
import { ArrowRight, LockKeyhole, Sparkles } from 'lucide-react'
import { briefLimit, stageStarter } from '../assistant/queryProject'
import { paQueryEnabled } from '../deployment'
import { useLanguage } from '../language'
import { account } from '../shared'
import { canAutomate, scopeNote, type Analysis, type Suggestion } from './analysis'
import type { Report } from './bridge'
import { withContext } from './prompt'

function Proposal({ item, report, inline, sample }: { item: Suggestion; report: Report; inline: boolean; sample: boolean }) {
  const { t, vi } = useLanguage()
  const [draft, setDraft] = useState<string>()
  const [failed, setFailed] = useState(false)
  const start = useRef<HTMLButtonElement>(null)
  function open() {
    try {
      const starter = stageStarter(draft ?? '')
      location.assign('/?view=pa&new=1&starter=' + starter)
    }
    catch { setFailed(true) }
  }
  function cancel() {
    setDraft(undefined)
    setFailed(false)
    requestAnimationFrame(() => start.current?.focus())
  }
  const create = canAutomate(item)
  const conditional = item.evidence.every(ref => ref.startsWith('S'))
  function evidence(ref: string) {
    const n = Number(ref.slice(1)) - 1
    const signal = ref.startsWith('P') ? report.patterns[n] : report.switches[n]
    if (!signal) return null
    const description = 'between' in signal ? t('lần chuyển', 'switches') : t('lần lặp', 'repeats')
    return <button key={ref} className="mi-id" title={t('Xem bằng chứng ', 'View evidence ') + ref}
      onClick={() => document.getElementById('mi-' + ref)?.focus()}>
      {ref} · {signal.count} {description}
    </button>
  }
  return <article className="mi-proposal">
    <div className="mi-line">
      <strong className={create && !conditional && !item.ask ? 'mi-positive' : ''}>
        {!create ? t('Chưa nên tạo', 'Wait for more evidence')
          : item.ask ? t('Cần trao đổi', 'Needs review')
          : conditional ? t('Thử nếu phù hợp', 'Worth testing') : t('Nên tạo agent', 'Recommended')}
      </strong>
      {item.evidence.map(evidence)}
    </div>
    <h4>{sample && t('Ví dụ — ', 'Example — ')}{item.title}</h4>
    <p>{item.reason}</p>
    <p><b>{t('Phần bạn làm', 'Your part')}</b> · {item.human}</p>
    {item.ask && <p>{scopeNote(item, t)}</p>}
    {create && inline && paQueryEnabled && <>
      <button ref={start} className="mi-button mi-primary" hidden={draft !== undefined}
        onClick={() => sample ? setDraft(item.prompt) : void withContext(item, report, vi).then(setDraft)}>{item.continuous ? t('Xem yêu cầu', 'Review prompt') : t('Tạo agent', 'Create agent')}<ArrowRight aria-hidden /></button>
      {draft !== undefined && <div className="mi-edit" onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); cancel() }
      }}>
        <label>{t('Xem và sửa yêu cầu', 'Review your request')}
          <textarea autoFocus rows={16} maxLength={briefLimit} value={draft}
            onChange={e => { setDraft(e.target.value); setFailed(false) }} />
        </label>
        <p>{t('Chỉ dùng dữ liệu mẫu. Xem lại yêu cầu trong Pip trước khi gửi để Factory kiểm tra.',
          'Use sample data only. Review the request in Pip before sending it to Factory for verification.')}</p>
        <div className="mi-line">
          <button className="mi-button mi-primary" disabled={!draft.trim()} onClick={open}>{t('Mở trong Pip', 'Open in Pip')}<ArrowRight aria-hidden /></button>
          <button className="mi-button" onClick={cancel}>{t('Hủy', 'Cancel')}</button>
        </div>
        {failed && <p role="alert">{t('Không thể mở bản nháp. Kiểm tra quyền lưu trữ của trình duyệt.', 'Could not open this draft. Check browser storage permissions.')}</p>}
      </div>}
    </>}
  </article>
}

type Props = {
  report: Report; ready: boolean; sample: boolean; busy: boolean; analysis?: Analysis; error: boolean; analyze: () => void
  openMessages?: () => void
}

export function Recommendations({ report, ready, sample, busy, analysis, error, analyze, openMessages }: Props) {
  const { t } = useLanguage()
  const href = '/login?next=' + (sample ? 'mirror-sample' : 'mirror')
  const rules = analysis?.source === 'rules'
  return <section className="mi-panel mi-advice" aria-labelledby="mi-suggest">
    <h3 id="mi-suggest"><Sparkles aria-hidden />{t('Gợi ý tạo agent', 'Agent suggestions')}</h3>
    <div role="status">
      {busy && <p>{t('AI đang đối chiếu các bước lặp với khả năng của Factory…', 'AI is matching repeated steps with what Factory can do…')}</p>}
      {analysis && <p className="mi-source">{rules ? t('Gợi ý theo quy tắc · AI chưa trả về kết quả phù hợp', 'Rule-based suggestions · No usable AI response')
        : t('AI phân tích', 'AI analysis') + (analysis.model ? ' · ' + analysis.model : '')}</p>}
    </div>
    {!analysis && !busy && <p className="mi-pitch">{ready ? t('Việc nào có thể giao cho agent?', 'Which tasks could an agent help with?')
      : t('Cần thêm thao tác lặp', 'More repeated activity needed')}</p>}
    {!ready ? <p>{t('Hãy thử cùng một quy trình trên hai hồ sơ mẫu, hoặc chuyển qua lại giữa hai ứng dụng ít nhất ba lần.',
      'Try the same steps on two sample records or switch between two apps at least three times.')}</p>
      : <>
        {!analysis && !busy && <p>{t('AI sẽ giải thích vì sao một việc đáng tự động hóa và bước nào bạn vẫn cần kiểm tra.',
          'AI will explain which steps are worth automating and where your review is needed.')}</p>}
        {openMessages && analysis?.suggestions.some(canAutomate) &&
          <button className="mi-button mi-primary" onClick={openMessages}>
            {t('Xem gợi ý trong Trợ lý', 'View suggestions in Assistant')}<ArrowRight aria-hidden />
          </button>}
        {analysis?.suggestions.map(item => <Proposal key={item.evidence.join()} item={item} report={report} inline={!openMessages} sample={sample} />)}
        {analysis && !analysis.suggestions.length && <p>{t('Chưa đủ dữ liệu để đề xuất agent.', 'Not enough evidence to suggest an agent yet.')}</p>}
        {error && <p role="alert">{t('Chưa thể phân tích. Kiểm tra kết nối hoặc làm mới dữ liệu rồi thử lại.',
          'Could not analyze this session. Check your connection or refresh the data and retry.')}</p>}
        {account ? <div className="mi-consent">
          <div><LockKeyhole aria-hidden /><p>{sample ? t('Chỉ gửi bản tổng hợp mẫu đến ATOMS và AI. Dữ liệu ca của bạn vẫn ở trên máy.',
            'Only the sample summary goes to ATOMS and AI. Your session stays on this device.')
            : t('Khi bấm phân tích, bạn gửi mã thao tác, loại ô, số đếm và thời lượng ứng dụng đến ATOMS và AI. Link, tên file, sheet, cột và nhật ký gần đây ở lại trên máy.',
              'Analysis sends step codes, field types, counts and app durations to ATOMS and AI. Links, names of files, sheets and columns, and recent activity stay on this device.')}</p></div>
          <button className={'mi-button' + (analysis ? '' : ' mi-primary')} onClick={analyze} disabled={busy}>
            <Sparkles aria-hidden />{analysis ? t('Phân tích lại', 'Analyze again') : t('Phân tích bằng AI', 'Analyze with AI')}
          </button>
        </div> : <a className="mi-button mi-primary" href={href}>{t('Đăng nhập để phân tích', 'Sign in to analyze')}<ArrowRight aria-hidden /></a>}
      </>}
  </section>
}
