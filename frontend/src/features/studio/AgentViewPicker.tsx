import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, LayoutGrid, Network, Table2 } from 'lucide-react'
import { useLanguage } from './language'
import { usePresence } from './factoryMotion'

const views = { Cards: LayoutGrid, Table: Table2, Graph: Network }
export type AgentView = keyof typeof views
const choices = Object.keys(views) as AgentView[]

export function AgentViewPicker({ view, change }: { view: AgentView; change: (value: AgentView) => void }) {
  const { t } = useLanguage()
  const labels = { Cards: t('Thẻ', 'Cards'), Table: t('Bảng', 'Table'), Graph: t('Sơ đồ', 'Graph') }
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const options = useRef<HTMLDivElement>(null)
  const showMenu = usePresence(open, options)
  const id = useId()
  const Icon = views[view]
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    options.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return <div className="agent-views" ref={root}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => {
      if (e.key === 'Escape' && open) { e.stopPropagation(); close(); return }
      if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
      e.preventDefault()
      if (!open) { setOpen(true); return }
      const items = Array.from(options.current!.querySelectorAll('button'))
      const index = items.indexOf(document.activeElement as HTMLButtonElement)
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
        : (index + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
      items[next].focus()
    }}>
    <button className="agent-view-trigger" ref={trigger} aria-label={t('Chế độ xem agent', 'Agent view') + ' · ' + labels[view]}
      aria-expanded={open} aria-haspopup="menu" aria-controls={open ? id : undefined}
      onClick={() => setOpen(!open)}>
      <Icon/>{labels[view]}<ChevronDown/>
    </button>
    {showMenu && <div id={id} ref={options} role="menu" aria-label={t('Chế độ xem agent', 'Agent views')}>
      {choices.map(name => {
        const Symbol = views[name]
        return <button key={name} role="menuitemradio" aria-checked={view === name} tabIndex={-1}
          onClick={() => { change(name); close() }}>
          <Symbol/>{labels[name]}{view === name && <Check/>}
        </button>
      })}
    </div>}
  </div>
}
