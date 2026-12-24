import { useEffect, useRef, useState } from 'react'
import { Sparkles, Undo2, X, Check } from 'lucide-react'
import { equal, account } from './shared'
import { scoped } from './employee'
import type { Workshop } from './useWorkshop'
import { compileEdits, type Canvas } from './canvasEdits'
import type { Tracker } from './supplier/types'
import { useLanguage } from './language'
import { recommend } from './proactive'
import { Pointer } from './collaboration/Pointer'
import { observedChange } from './collaboration/commands'
import { usePartner } from './collaboration/usePartner'
import { canvasOutline } from './agentGuide'
import './canvas-coach.css'

type Observation={canvas?:Canvas;phase?:Tracker['phase']}
export function useCanvasCoach(work:Workshop,available:boolean){
  const {t,vi}=useLanguage()
  const {assistant,busy,run}=work
  const id=run.session.id
  const key=scoped('atoms.proactive.'+id)
  const [enabled,toggle]=useState(()=>{
    try { return localStorage.getItem(key)==='1' } catch { return false }
  })
  const on=available&&enabled
  const [view,set]=useState<Observation>({})
  const [ignored,ignore]=useState<Observation>()
  const [suggestion,suggest]=useState<ReturnType<typeof recommend>>()
  const {offer,undo,clearOffer}=assistant
  const previous=useRef<Canvas|undefined>(undefined)
  const getView=useRef(assistant.getView)
  const locked=!!view.phase&&['checkpoint','review','drafts'].includes(view.phase)
  const change=offer??(on&&equal(suggestion?.change.before,view.canvas)&&!equal(view,ignored)?suggestion?.change:undefined)
  const stale=!!change&&!equal(change.before,view.canvas)
  function dismiss(){ignore(view);suggest(undefined);clearOffer()}
  const partner=usePartner(work,on,stale||locked?undefined:change,dismiss)
  const {performing,interrupt}=partner
  useEffect(()=>{
    getView.current=assistant.getView
    if(!available||(!on&&!offer&&!undo))return
    const changed=()=>{
      const canvas=assistant.readCanvas()
      const current={canvas,phase:canvas?.config?account?.read<Tracker>('tracker')?.phase:undefined}
      set(prev=>equal(prev,current)?prev:current)
    }
    changed()
    return account?.subscribe(changed)
  },[on,assistant,offer,undo,available])

  useEffect(()=>{
    suggest(undefined)
    const last=previous.current
    previous.current=on?view.canvas:undefined
    const canvas=view.canvas
    if(!on||busy||performing||locked||offer||!canvas||equal(view,ignored)||(last&&equal(undo?.before,canvas)))return
    const controller=new AbortController()
    const timer=window.setTimeout(async()=>{
      const event=last&&observedChange(last,canvas)
      if(event&&account&&account.status==='saved'){
        try{
          const outline=canvas.graph?canvasOutline(getView.current?.(),id,vi,true):undefined
          const answer=await account.assist(id,event,vi?'vi':'en','suggest',outline,{focus:'',signal:controller.signal})
          if(controller.signal.aborted||!answer.edits?.length)return
          suggest({change:compileEdits(canvas,answer.edits,vi),reason:vi?'Gợi ý từ thay đổi vừa rồi':'Based on your last edit'})
          return
        }catch{ /* Local rules also work while disconnected. */ }
      }
      if(!controller.signal.aborted){
        try{suggest(recommend(canvas,vi,view.phase))}catch{ /* Draft may be incomplete. */ }
      }
    },last?1100:500)
    return ()=>{controller.abort();window.clearTimeout(timer)}
  },[id,view,vi,on,ignored,busy,offer,performing,locked,undo])

  const controls=available&&<div className="coach-controls">
    <button type="button" role="switch" aria-checked={on} disabled={busy}
      title={t('Cùng chỉnh Canvas bằng tin nhắn hoặc giọng nói. Esc để dừng.','Edit together by text or voice. Press Esc to stop.')}
      onClick={()=>{
        if(performing)interrupt()
        if(on)dismiss()
        try { localStorage.setItem(key,on?'0':'1') } catch { /* Only this tab. */ }
        toggle(!on)
        ignore(undefined)
      }}>
      <Sparkles size={14}/> {t('Chủ động','Proactive')}<i/>
    </button>
    {undo&&equal(view.canvas,undo.before)&&(!undo.after.config||account?.canUndoTracker(undo.after.config))&&!locked&&
      <button type="button" aria-label={t('Hoàn tác','Undo')} disabled={busy||performing}
        onClick={()=>assistant.undoEdit()} title={undo.text}>
        <Undo2 size={15}/><span className="undo-text">{t('Hoàn tác','Undo')}</span></button>}
  </div>
  const card=available&&change&&!busy&&!performing&&<section className="coach-card" aria-live="polite">
    <button type="button" className="coach-dismiss" aria-label={t('Bỏ qua','Dismiss')} onClick={dismiss}><X size={15}/></button>
    <p>{locked?t('Hoàn tất lượt duyệt hiện tại trước.','Complete the current review first.'):stale?
      t('Bản nháp đã thay đổi. Hãy yêu cầu lại.','Draft changed. Ask again for a new proposal.'):
      offer?t('Thay đổi đề xuất','Proposed draft changes'):suggestion?.reason}</p>
    {!locked&&!stale&&<div>
      <span>{change.text}</span>
      <button type="button" onClick={()=>partner.apply(change)}><Check size={14}/>{t('Áp dụng','Apply')}</button>
    </div>}
  </section>
  const cursor=on&&<Pointer cue={partner.cue}/>
  return {...partner,on,controls,cursor,card}
}
