import { createPortal } from 'react-dom'
import { ArrowRight, Bot, Ellipsis, Play } from 'lucide-react'
import { useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { ExcelMark, TeamsMark } from './RequestApps'
import { chatPrompt } from './requests'
import { useDemoClock } from './useDemoClock'
import { DemoControl } from './DemoControl'
import { tasks } from './exampleAgent'

// A sibling of the textarea, never a value or an input event on the real form.
export function PromptDemo({form}:{form:HTMLElement|null}) {
  const {t} = useLanguage()
  const prompt = t('Tạo một agent ghi mặt hàng và số lượng từ mỗi yêu cầu Teams vào Excel.',chatPrompt)
  const clock = useDemoClock(6500,true)
  const count = Math.max(0,Math.floor((clock.time-240)/45))
  const text = prompt.slice(0,count)
  const sample = <div className="sg-typing" aria-hidden>
    <span>{text}</span><i/>{prompt.slice(count)}
  </div>
  return <>
    {form ? createPortal(sample,form) : sample}
    <span className="cp-sr">{prompt}</span>
    <div className="sg-apps">
      <span><TeamsMark/>Teams</span><ArrowRight/><Pip motion="idle"/><ArrowRight/><span><ExcelMark/>Excel</span>
      {!clock.still && <DemoControl {...clock}/>}
    </div>
  </>
}

export function AgentDemo() {
  const {t} = useLanguage()
  return <div className="sg-agent" aria-hidden>
    <i><Bot/></i>
    <div><b>{tasks.contracts.name}</b><small>{t('Sẵn sàng','Ready')}</small></div>
    <Ellipsis/><span><Play/>{t('Chạy','Run')}</span>
  </div>
}
