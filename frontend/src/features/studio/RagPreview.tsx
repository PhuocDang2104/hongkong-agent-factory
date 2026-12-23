import { useState } from 'react'
import { Search } from 'lucide-react'
import type { Bank } from './bank'
import { useLanguage } from './language'
import { previewVnpt } from './vnptSkills'

export function RagPreview({ policies }: { policies?: Bank['policies'] }) {
  const { t } = useLanguage()
  const [question, edit] = useState(t('Hồ sơ TF-1041 còn thiếu gì?', 'What is missing from case TF-1041?'))
  const [submitted, submit] = useState('')
  return <form className="rag-preview" onSubmit={e => { e.preventDefault(); submit(question.trim()) }}>
    <label>
      {t('Thử câu hỏi', 'Try a question')}
      <input value={question} required maxLength={420} onChange={e => { edit(e.target.value); submit('') }} />
    </label>
    <button type="submit" disabled={!question.trim()}><Search />{t('Tra cứu', 'Preview')}</button>
    {submitted && <output>{previewVnpt('smartbotRag', [submitted], '', undefined, policies)[0]}</output>}
  </form>
}
