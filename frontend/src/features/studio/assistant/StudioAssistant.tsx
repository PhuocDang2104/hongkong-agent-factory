import type { MouseEvent } from 'react'
import { ArrowUpRight, MessageCircle, MonitorUp } from 'lucide-react'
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

type Actions = { openQuery: () => void; openRecorder: (tool?: 'proposal') => void }

function Shortcuts({ openQuery, openRecorder }: Actions) {
  const { t, language } = useLanguage()
  function follow(event: MouseEvent<HTMLAnchorElement>, open: () => void) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    open()
  }
  return <div className="pa-shortcuts">
    <a href={'/?view=canvas&from=assistant&lang=' + language} aria-label={t('Mở Query', 'Open Query')}
      onClick={event => follow(event, openQuery)}>
      <i><MessageCircle/></i>
      <span><b>{t('Mở Query', 'Open Query')}</b><small>{t('Viết yêu cầu cho dự án mới', 'Start a blank project in Studio')}</small></span>
      <ArrowUpRight/>
    </a>
    <a href={'/?view=recorder&lang=' + language} aria-label="Skill Recorder"
      onClick={event => follow(event, openRecorder)}>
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
