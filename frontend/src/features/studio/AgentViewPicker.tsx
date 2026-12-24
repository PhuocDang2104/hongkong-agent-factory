import { useEffect, useId, useRef, useState } from 'react'
import { Box, Check, ChevronDown, Layers, LayoutGrid, Network, Table2 } from 'lucide-react'
import { useLanguage } from './language'
import { usePresence } from './factoryMotion'

const views = { Canvas: LayoutGrid, Table: Table2, Graph: Network }
export type AgentView = keyof typeof views
const choices = Object.keys(views) as AgentView[]

export function AgentDimensions({three, change}: {three:boolean; change: (three:boolean) => void}) {
  const {t} = useLanguage()
  return <div className="switch-mode agent-dimensions" role="group" aria-label={t('Không gian agent','Agent display')}>
    <button aria-pressed={three} onClick={() => change(true)}><Box/>3D</button>
    <button aria-pressed={!three} onClick={() => change(false)}><Layers/>2D</button>
  </div>
}

export function AgentViewPicker({ view, change }: { view: AgentView; change: (value: AgentView) => void }) {
  const { t } = useLanguage()
  const labels = { Canvas: 'Canvas', Table: t('Bảng', 'Table'), Graph: t('Sơ đồ', 'Graph') }
  const Layout = views[view]
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const options = useRef<HTMLDivElement>(null)
  const showMenu = usePresence(open, options)
  const id = useId()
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
      title={t('Đổi cách hiển thị', 'Change layout') + ' · ' + labels[view]}
      aria-expanded={open} aria-haspopup="menu" aria-controls={open ? id : undefined}
      onClick={() => setOpen(!open)}>
      <Layout/><span>{labels[view]}</span><ChevronDown/>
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
