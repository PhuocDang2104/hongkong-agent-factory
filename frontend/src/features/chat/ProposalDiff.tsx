import type { Proposal } from '@/shared/api/client'
import { useText, useLabel } from '@/shared/i18n'
export function ProposalDiff({
  value,
  apply,
  discard,
}: {
  value: Proposal
  apply: () => void
  discard: () => void
}) {
  const t = useText(),
    label = useLabel()
  return (
    <section className="pad scroll">
      <h2>{t('Proposed change', '建議更改')}</h2>
      <div className="evidence">
        {value.diff?.map((k) => (
          <div key={k}>+ {label(k)}</div>
        ))}
      </div>
      <p>{value.agents?.join(' → ')}</p>
      <small>
        {value.permissions?.join(' · ')}
        <br />
        {value.cost}
      </small>
      <p>
        {t(
          'Saving this change requires a new test. The active version stays live.',
          '儲存變更後需要重新測試。現行版本繼續運作。',
        )}
      </p>
      <div className="row">
        <button className="primary" onClick={apply}>
          {t('Apply to draft', '套用至草稿')}
        </button>
        <button onClick={discard}>{t('Discard', '捨棄')}</button>
      </div>
    </section>
  )
}
