import { Check, MousePointer2, Plus, UserRoundCheck, X } from 'lucide-react'
import { useLanguage } from '../language'
import type { Config, NodeId } from './types'
import { SymbolIcon } from './SymbolIcon'

export const approvalType='application/x-atoms-approval'
export function SkillPicker({config,close,save,select,blocked}:{
  config:Config;close:()=>void;save:(cfg:Config)=>void;select:()=>void;blocked:boolean
}){
  const {t}=useLanguage()
  const choices:[NodeId, 'mail'|'mailSummary'|'extract'|'gmail', string][]=[
    ['mail','mail',t('Hộp thư','Mail inbox')],
    ['summary','mailSummary','VNPT Summary'],
    ['extract','extract','VNPT Extract'],
    ['gmail','gmail',t('Nháp Gmail','Gmail drafts')],
  ]
  return <aside className="tracker-skills" aria-label={t('Kỹ năng cho Tracker','Tracker skills')}>
    <div><strong>{t('Thêm kỹ năng','Add skill')}</strong><button onClick={close} aria-label={t('Đóng','Close')}><X/></button></div>
    <button className="drag-check" draggable={!blocked} disabled={blocked} onClick={select}
      onDragStart={e=>{
        e.dataTransfer.setData(approvalType,'hitl')
        e.dataTransfer.effectAllowed='copy'
      }}>
      <UserRoundCheck/> Human-in-the-loop <Plus/>
    </button>
    <small><MousePointer2/>{blocked?t('Hoàn tất lượt duyệt trước khi sửa.', 'Finish the current review before editing.'):
      t('Kéo vào một bước hoặc bấm rồi chọn bước.', 'Drag onto a task, or click and choose one.')}</small>
    {choices.map(([id,key,label])=>{
      const active=key==='mailSummary'?config.mail && config.mailSummary!==false:config[key]
      return <button key={key} disabled={active||blocked} onClick={()=>{
        save({...config,[key]:true,...(key==='mailSummary'?{mail:true}:{})}); close()
      }}>
        <SymbolIcon id={id}/>{label}{active?<Check/>:<Plus/>}
      </button>
    })}
  </aside>
}
