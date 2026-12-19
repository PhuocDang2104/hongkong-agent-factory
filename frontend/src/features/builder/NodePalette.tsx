import { useState } from 'react'
import { Box, Search } from 'lucide-react'
import { useLabel, useText } from '@/shared/i18n'
export const blocks = [
  'schedule',
  'source',
  'verify',
  'contact',
  'draft',
  'brief',
  'approval',
  'review_task',
  'internal_task',
  'overdue',
  'skip',
  'inbox',
]
export function NodePalette({ add }: { add: (kind: string) => void }) {
  const t = useText(),
    label = useLabel(),
    [q, search] = useState('')
  return (
    <div className="pad scroll">
      <h3>{t('Blocks', '區塊')}</h3>
      <label className="search">
        <Search />
        <input
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder={t('Find blocks', '搜尋區塊')}
        />
      </label>
      {blocks
        .filter((k) => label(k).toLowerCase().includes(q.toLowerCase()))
        .map((k) => (
          <button
            key={k}
            className="block"
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/office', k)}
            onClick={() => add(k)}
          >
            <Box />
            {k === 'brief' ? t('Case brief', '個案摘要') : label(k)}
          </button>
        ))}
    </div>
  )
}
