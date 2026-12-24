import { useEffect, useState } from 'react'
import { Sparkles, Undo2, X, Check } from 'lucide-react'
import { equal, account } from './shared'
import { scoped } from './employee'
import type { Workshop } from './useWorkshop'
import type { Canvas } from './canvasEdits'
import type { Tracker } from './supplier/types'
import { useLanguage } from './language'
import { recommend } from './proactive'
import './canvas-coach.css'

type Observation={canvas?:Canvas;phase?:Tracker['phase']}
export function CanvasCoach({work}:{work:Workshop}){
  const {t,vi}=useLanguage()
  const {assistant,busy,run}=work
  const key=scoped('atoms.proactive.'+run.session.id)
  const [on,toggle]=useState(()=>{
    try { return localStorage.getItem(key)==='1' } catch { return false }
  })
  const [view,set]=useState<Observation>({})
  const [ignored,ignore]=useState<Observation>()
  const [suggestion,suggest]=useState<ReturnType<typeof recommend>>()
  const {offer,undo,clearOffer,applyDraft}=assistant
  // Check again after the editor has mounted and on committed or staged edits.
  // Never watch the rest of the page, and stop when this Query panel unmounts.
  useEffect(()=>{
    if(!on&&!offer&&!undo)return
    const changed=()=>{
      const canvas=assistant.readCanvas()
      const current={canvas,phase:canvas?.config?account?.read<Tracker>('tracker')?.phase:undefined}
      set(prev=>equal(prev,current)?prev:current)
    }
    changed()
    return account?.subscribe(changed)
  },[on,assistant,offer,undo])
  useEffect(()=>{
    suggest(undefined)
    if(!on||busy||offer||!view.canvas||equal(view,ignored))return
    const timer=window.setTimeout(()=>{
      try{suggest(recommend(view.canvas!,vi,view.phase))}catch{ /* Incomplete drafts may not accept a suggestion. */ }
    },550)
    return ()=>window.clearTimeout(timer)
  },[view,vi,on,ignored,busy,offer])
  const locked=!!view.phase&&['checkpoint','review','drafts'].includes(view.phase)
  const change=offer??(on?suggestion?.change:undefined)
  const stale=!!change&&!equal(change.before,view.canvas)
  const active=on||!!offer
  return <div className="canvas-coach">
    <div className="coach-controls">
      <button type="button" role="switch" aria-checked={on} disabled={busy}
        title={t('Chỉ gợi ý trên bản nháp đang mở. Bạn chọn thay đổi cần áp dụng.','Suggestions for this draft only. You choose what to apply.')}
        onClick={()=>{
          try { localStorage.setItem(key,on?'0':'1') } catch { /* Use this tab only. */ }
          toggle(!on)
          ignore(undefined)
        }}>
        <Sparkles size={14}/> {t('Chủ động','Proactive')}<i/>
      </button>
      {undo&&equal(view.canvas,undo.before)&&(!undo.after.config||account?.canUndoTracker(undo.after.config))&&!locked&&
        <button type="button" disabled={busy} onClick={()=>assistant.undoEdit()} title={undo.text}>
          <Undo2 size={15}/>{t('Hoàn tác','Undo')}</button>}
    </div>
    {active&&change&&!busy&&<section className="coach-card" aria-live="polite">
      <button type="button" className="coach-dismiss" aria-label={t('Bỏ qua','Dismiss')}
        onClick={()=>{ignore(view);clearOffer()}}><X size={15}/></button>
      <p>{locked?t('Hoàn tất lượt duyệt hiện tại trước.','Complete the current review first.'):stale?
        t('Bản nháp đã thay đổi. Hãy yêu cầu lại.','Draft changed. Ask again for a new proposal.'):
        offer?t('Thay đổi đề xuất','Proposed draft changes'):suggestion?.reason}</p>
      {!locked&&!stale&&<div>
        <span>{change.text}</span>
        <button type="button" onClick={()=>{ignore(view);applyDraft(change,t('Áp dụng','Apply')+' · '+change.text)}}>
          <Check size={14}/>{t('Áp dụng','Apply')}</button>
      </div>}
    </section>}
  </div>
}
