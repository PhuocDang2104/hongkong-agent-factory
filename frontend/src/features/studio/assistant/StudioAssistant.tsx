import type { MouseEvent } from 'react'
import { ArrowUpRight, MonitorUp, Play } from 'lucide-react'
import { workspace } from './agents'
import { useLanguage } from '../language'
import { SharedAssistant } from '../SharedAssistant'
import { Pip } from '../recorder/workspace/Pip'
import './assistant.css'

export function Welcome() {
  const { t } = useLanguage()
  return <div className="pa-greeting">
    <Pip motion="idle"/>
    <h1>{t('Hôm nay bạn muốn làm gì?', 'What would you like to do today?')}</h1>
  </div>
}

export function WatchDemo() {
  const { t, language } = useLanguage()
  const title = t('Xem demo', 'Watch demo')
  return <a className="pa-demo" href={workspace(language)} aria-label={title}>
    <i><Play fill="currentColor"/></i>
    <span><b>{title}</b><small>{t('Đối soát hóa đơn · khoảng 1 phút', 'Invoice reconciliation · about 1 min')}</small></span>
    <ArrowUpRight/>
  </a>
}

type Actions = { openRecorder: (tool?: 'proposal') => void }

function Shortcuts({ openRecorder }: Actions) {
  const { t, language } = useLanguage()
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    openRecorder()
  }
  return <div className="pa-shortcuts">
    <WatchDemo/>
    <a href={'/?view=recorder&lang=' + language} aria-label="Skill Recorder" onClick={follow}>
      <i><MonitorUp/></i>
      <span><b>Skill Recorder</b><small>{t('Dạy agent bằng thao tác mẫu', 'Teach an agent by example')}</small></span>
      <ArrowUpRight/>
    </a>
  </div>
}

export function StudioAssistant({ dark, ...actions }: Actions & { dark: boolean }) {
  const { t } = useLanguage()
  return <section className="pa-shell" data-tab="home" data-theme={dark ? 'dark' : 'light'}
    aria-label={t('Trợ lý', 'Assistant')}>
    <div className="pa-desk">
      <SharedAssistant view={{page:'assistant', section:t('Trang trợ lý', 'Assistant home')}}
        context={t('Trợ lý', 'Assistant')} adopt={() => actions.openRecorder('proposal')}
        hub={{greeting:<Welcome/>, shortcuts:<Shortcuts {...actions}/>, tools:null, recent:null}}/>
    </div>
  </section>
}
