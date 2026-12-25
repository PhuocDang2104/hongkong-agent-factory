import { useLayoutEffect, useRef } from 'react'
import type { SourceProps } from './types'
import { Ariba } from './sourceAriba'
import { Risk } from './sourceRisk'
import { Suppliers } from './sourceSuppliers'
import { Teams } from './sourceTeams'
import './sources.css'

const apps = { teams: Teams, ariba: Ariba, risk: Risk, suppliers: Suppliers }

export function Sources(props: SourceProps) {
  const { app, detail, selected, watching } = props
  const App = apps[app]
  const container = useRef<HTMLDivElement>(null)
  const previous = useRef({app, detail:false, selected})
  useLayoutEffect(() => {
    const root = container.current
    const last = previous.current
    previous.current = {app, detail, selected}
    if (!root) return
    const pick = Array.from(root.querySelectorAll<HTMLElement>('[data-pick]'))
      .find(button => button.dataset.pick === selected)
    if (watching) {
      const target = detail ? root.querySelector('[data-fact]') : pick
      target?.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'})
    } else if (detail && (!last.detail || last.app !== app || last.selected !== selected)) {
      root.querySelector<HTMLElement>('[data-back]')?.focus()
    } else if (!detail && last.detail && last.app === app && !root.contains(document.activeElement)) {
      const target = pick ?? root.querySelector<HTMLInputElement>('.ss-search input')
      target?.focus()
    }
  }, [app, detail, selected, watching, props.rows])

  return <div ref={container} className="sst-source" data-source={app}
    onKeyDown={e => {
      if (detail && e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) {
        e.stopPropagation()
        props.back()
      }
    }}>
    <App key={app + '-' + watching} {...props}/>
  </div>
}
