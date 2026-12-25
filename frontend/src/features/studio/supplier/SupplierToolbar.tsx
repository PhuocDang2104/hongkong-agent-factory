import { ChevronLeft, Shapes, Sparkles } from 'lucide-react'
import { HistoryControls, type CanvasHistory } from '../CanvasActions'
import { useLanguage } from '../language'
import { paQueryEnabled } from '../deployment'
import { Pip } from '../recorder/workspace/Pip'
import type { WorkflowBack } from '../WorkflowLayout'

type Props = {
  back: WorkflowBack; history: CanvasHistory; skills: boolean; showSkills: (enabled:boolean)=>void
  hiddenPanel: boolean; openQuery: ()=>void; demo?: boolean
}
export function SupplierToolbar({back,history,skills,showSkills,hiddenPanel,openQuery,demo}:Props){
  const {t}=useLanguage()
  const pip=paQueryEnabled&&!demo
  return <header className="flow-bar">
      <button className="sd-back" onClick={back.go} aria-label={back.label} title={back.label}><ChevronLeft/></button>
      <strong>Supplier Status Tracker</strong>
      <HistoryControls {...history} />
      <button className="flow-action sd-add" onClick={()=>showSkills(!skills)} aria-expanded={skills}
        aria-label={t('Thêm kỹ năng','Add skill')}><Shapes/><span>{t('Thêm kỹ năng','Add skill')}</span></button>
      {!hiddenPanel && <button className="flow-chat-toggle" data-work={demo?'assistant':undefined} onClick={()=>{showSkills(false);openQuery()}}
        aria-label={pip?t('Chat với Pip','Chat with Pip'):t('Trợ lý workflow','Workflow Assistant')}>
        {pip?<Pip motion="idle"/>:<Sparkles/>}<span>{pip?'Pip':t('Trợ lý workflow','Workflow Assistant')}</span></button>}
    </header>
}
