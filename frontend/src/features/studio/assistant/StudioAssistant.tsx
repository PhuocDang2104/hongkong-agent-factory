import { useRef, type MouseEvent } from 'react'
import { ArrowRight, MonitorUp, Play } from 'lucide-react'
import { workspace } from './agents'
import { openDemoTab, plainClick } from './demoTab'
import { useLanguage } from '../language'
import { SharedAssistant } from '../SharedAssistant'
import { Pip } from '../recorder/workspace/Pip'
import invoice from './invoice-demo.svg'
import recorder from './skill-recorder.svg'
import './assistant.css'

export function Welcome() {
  const { t } = useLanguage()
  return <div className="pa-greeting">
    <Pip motion="idle"/>
    <h1>{t('Hôm nay bạn muốn làm gì?', 'What would you like to do today?')}</h1>
  </div>
}

type Actions = { openRecorder: (tool?: 'proposal') => void }

function Shortcuts({ openRecorder }: Actions) {
  const { t, language } = useLanguage()
  const blocked = useRef<HTMLDialogElement>(null)
  const title = t('Xem demo', 'Watch demo')
  const newTab = t('Mở trong tab mới', 'Opens in a new tab')
  const href = workspace(language)
  function watch(event: MouseEvent<HTMLAnchorElement>) {
    if (!plainClick(event)) return
    if (openDemoTab(event.currentTarget.href)) {
      event.preventDefault()
      blocked.current?.close()
    } else if (blocked.current?.open) {
      // On retry, the browser can still follow the native target="_blank" link.
      blocked.current.close()
    } else {
      event.preventDefault()
      blocked.current?.showModal()
    }
  }
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (!plainClick(event)) return
    event.preventDefault()
    openRecorder()
  }
  return <>
    <div className="pa-shortcuts pa-demo-first">
      <a className="pa-demo" href={href} target="_blank" rel="noopener noreferrer" onClick={watch}
        aria-label={title} aria-describedby="pa-demo-info" title={newTab}>
        <img src={invoice} alt="" width="156" height="108"/>
        <span className="pa-action-copy" id="pa-demo-info">
          <strong>{t('Pip học từ bạn', 'See how Pip learns a skill')}</strong>
          <span>{t('Bạn làm mẫu một lần. Pip tự đối soát hóa đơn tiếp theo.', 'You check one invoice. Pip checks the next.')}</span>
          <span className="pa-action-meta">{t('1 phút', '1 min')} · {newTab}</span>
        </span>
        <b><Play fill="currentColor"/>{title}</b>
      </a>
      <a className="pa-record" href={'/?view=recorder&lang=' + language} onClick={follow}
        aria-label="Skill Recorder" aria-describedby="pa-recorder-info">
        <img src={recorder} alt="" width="156" height="108"/>
        <span className="pa-action-copy">
          <strong>Skill Recorder</strong>
          <span id="pa-recorder-info">{t('Dạy Pip quy trình bạn thường làm.', 'Turn your steps into a reusable workflow.')}</span>
          <span className="pa-action-meta">{t('Ghi màn hình hoặc tải video lên', 'Record your screen or upload a video')}</span>
        </span>
        <b className="pa-open">{t('Mở công cụ', 'Open recorder')}<ArrowRight/></b>
        <b className="pa-compact"><MonitorUp/>Skill Recorder</b>
      </a>
    </div>
    <dialog className="pa-tab-prompt" ref={blocked} aria-labelledby="pa-tab-title" aria-describedby="pa-tab-help">
      <h2 id="pa-tab-title">{t('Trình duyệt đã chặn tab mới', 'Your browser blocked the demo')}</h2>
      <p id="pa-tab-help">{t('Cho phép trang này mở cửa sổ bật lên, rồi thử lại để xem demo trong tab mới.',
        'Allow pop-ups for this site, then try again to watch the demo in a new tab.')}</p>
      <div>
        <button type="button" onClick={() => blocked.current?.close()}>{t('Hủy', 'Cancel')}</button>
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={watch}>{t('Thử lại', 'Try again')}</a>
      </div>
    </dialog>
  </>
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
