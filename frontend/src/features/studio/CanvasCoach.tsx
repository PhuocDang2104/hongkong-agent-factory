import { useEffect, useRef, useState } from 'react'
import { Undo2, X, Check, Lightbulb, LightbulbOff } from 'lucide-react'
import { equal, account } from './shared'
import type { Workshop } from './useWorkshop'
import type { Canvas } from './canvasEdits'
import { supplierId, type Tracker } from './supplier/types'
import { describeImpact } from './supplier/verifiedEdits'
import { useLanguage } from './language'
import { recommend, reviewable, reviewKey } from './proactive'
import { decide, observeIntent } from './intent'
import { projectAnswer } from './assistant/pipProject'
import { Pointer } from './collaboration/Pointer'
import { observedChange } from './collaboration/commands'
import { usePartner } from './collaboration/usePartner'
import { canvasOutline } from './agentGuide'
import './canvas-coach.css'

type Observation={id?:string;canvas?:Canvas;phase?:Tracker['phase'];ready?:boolean;revision?:number}
export function useCanvasCoach(work:Workshop,available:boolean){
  const {t,vi}=useLanguage()
  const {assistant,busy,run}=work
  const id=run.session.id
  const toggle=available&&id===supplierId&&!!account?.verifiedEdits
  const [enabled,setEnabled]=useState(()=>account?.trackerSuggestions!==false)
  const on=available&&(!toggle||enabled)
  const [view,set]=useState<Observation>({})
  const [ignored,ignore]=useState<Observation>()
  const [suggestion,suggest]=useState<ReturnType<typeof recommend>>()
  const {offer,undo,clearOffer}=assistant
  const revision=run.session.versions.at(-1)
  const intent=revision?.intent
  const previous=useRef<{scope:string;key:string;canvas:Canvas;submitted:boolean}|undefined>(undefined)
  const current=useRef(work)
  const getView=useRef(assistant.getView)
  const locked=!!view.phase&&['checkpoint','review','drafts'].includes(view.phase)
  const automatic=!offer&&on&&view.id===id&&view.ready&&equal(suggestion?.change.before,view.canvas)&&
    !equal(view,ignored)?suggestion:undefined
  const change=offer??automatic?.change
  const stale=!!change&&(!equal(change.before,view.canvas)||!!change.requirement&&!equal(change.priorIntent,intent)||
    !!change.verified&&change.verified.baseRevision!==view.revision)
  function dismiss(){ignore(view);suggest(undefined);clearOffer()}
  function settle(status:'dismissed'|'waived'){
    if(automatic&&view.canvas&&revision&&equal(view.canvas,assistant.readCanvas())){
      assistant.updateIntent(decide(observeIntent(revision,view.canvas),automatic.effect,status))
    }
    dismiss()
  }
  const partner=usePartner(work,on,stale||locked||change?.notice||automatic?.ask?undefined:change,dismiss)
  const {performing}=partner
  useEffect(()=>{
    current.current=work
    getView.current=assistant.getView
    if(!available||(!on&&!offer&&!undo))return
    const changed=()=>{
      const canvas=assistant.readCanvas()
      const agent=assistant.getView?.()
      const observing={id,canvas,revision:canvas?.config?account?.revision:undefined,
        phase:canvas?.config?account?.read<Tracker>('tracker')?.phase:undefined,
        ready:!assistant.reviewBlocked()&&(!account||account.status==='saved')&&
          !(agent&&'desk' in agent&&agent.record?.pendingReview)}
      set(prev=>equal(prev,observing)?prev:observing)
    }
    changed()
    const unsubscribe=account?.subscribe(changed)
    window.addEventListener('atoms:canvas-changed',changed)
    return ()=>{unsubscribe?.();window.removeEventListener('atoms:canvas-changed',changed)}
  },[on,assistant,offer,undo,available,id,work])

  const latest=run.version===run.session.versions.length
  const scope=JSON.stringify([id,run.version,vi,intent?.decisions])
  useEffect(()=>{
    suggest(undefined)
    const canvas=view.canvas
    if(!on||!latest||!revision||busy||performing||locked||offer||!canvas||view.id!==id||!view.ready||
      equal(view,ignored)||!equal(current.current.assistant.readCanvas(),canvas)||!reviewable(canvas,view.phase))return
    const key=reviewKey(canvas)
    const last=previous.current?.scope===scope?previous.current:undefined
    const before=last?.key!==key?last?.canvas:undefined
    const observed=observeIntent(revision,canvas,before)
    if(!run.demo&&!equal(observed,intent)&&(intent?.observed||observed.choices?.length)){
      current.current.assistant.updateIntent(observed)
      return
    }
    if(last?.key===key&&last.submitted)return
    // Preserve the opening state even when a quick edit cancels the first timer.
    if(!last)previous.current={scope,key,canvas,submitted:false}
    const store=account
    const controller=new AbortController()
    const timer=window.setTimeout(async()=>{
      const active=()=>!controller.signal.aborted&&store===account&&current.current.run.session.id===id&&
        equal(current.current.assistant.readCanvas(),canvas)
      if(!active())return
      previous.current={scope,key,canvas,submitted:true}
      try{
        const agent=getView.current?.()
        const outline=canvas.graph&&agent&&'desk' in agent?
          canvasOutline({...agent,graph:canvas.graph},id,vi,true):undefined
        if(canvas.graph&&!outline)return
        const event=before?observedChange(before,canvas)??'workflow_updated':'canvas_opened'
        const answer=await projectAnswer(current.current.run.session,id,event,vi?'vi':'en','suggest',
          outline,{focus:'',signal:controller.signal})
        if(active())suggest(recommend(canvas,vi,view.phase,answer,before,intent))
      }catch{ /* No model decision means no automatic suggestion. */ }
    },before?1100:500)
    return ()=>{controller.abort();window.clearTimeout(timer)}
  },[id,scope,latest,revision,run.demo,intent,view,vi,on,ignored,busy,offer,performing,locked])

  const undoable=available&&undo&&equal(view.canvas,undo.before)&&!locked&&
    (!undo.after.config||account?.canUndoTracker(undo.after.config))
  const toggleLabel=t('Gợi ý chủ động','Proactive suggestions')
  const controls=(toggle||undoable)&&<div className="coach-controls">
      {toggle&&<button type="button" aria-pressed={on} aria-label={toggleLabel}
        title={toggleLabel+' · '+(on?t('Bật','On'):t('Tắt','Off'))} disabled={busy||performing}
        onClick={()=>{
          if(account)account.trackerSuggestions=!on
          setEnabled(!on)
          suggest(undefined)
        }}>{on?<Lightbulb size={15}/>:<LightbulbOff size={15}/>}</button>}
      {undoable&&undo&&<button type="button" aria-label={t('Hoàn tác','Undo')} disabled={busy||performing}
        onClick={()=>assistant.undoEdit()} title={undo.text}>
        <Undo2 size={15}/><span className="undo-text">{t('Hoàn tác','Undo')}</span></button>}
    </div>
  const card=available&&change&&!busy&&!performing&&<section className="coach-card" aria-live="polite">
    <button type="button" className="coach-dismiss" aria-label={t('Bỏ qua','Dismiss')} onClick={()=>settle('dismissed')}><X size={15}/></button>
    <p>{locked?t('Hoàn tất lượt duyệt hiện tại trước.','Complete the current review first.'):stale?
      t('Bản nháp đã thay đổi. Hãy yêu cầu lại.','Draft changed. Ask again for a new proposal.'):
      change.notice?change.text:
      offer?.requirement?t('Chỉ cập nhật yêu cầu, giữ nguyên sơ đồ','Update the requirement only. The workflow stays unchanged.'):
      offer?t('Thay đổi đề xuất','Proposed draft changes'):suggestion?.reason}</p>
    {!locked&&!stale&&automatic?.ask&&<>
      <p>{t('Bạn đã bỏ bước này. Có muốn giữ thay đổi đó không?','This step was removed. Should it stay out of the workflow?')}</p>
      <p>{change.text}</p>
      <div>
        <button type="button" onClick={()=>settle('waived')}>{t('Giữ nguyên việc bỏ bước','Keep removed')}</button>
        <button type="button" onClick={()=>partner.apply(change)}>{t('Khôi phục','Restore')}</button>
      </div>
    </>}
    {change.prompt&&change.notice!=='verified'&&<small className="coach-request">{change.prompt}</small>}
    {!locked&&!stale&&!automatic?.ask&&!change.notice&&<>
      <div>
      <span>{change.text}</span>
      {!change.verified&&<button type="button" onClick={()=>partner.apply(change)}><Check size={14}/>
        {change.requirement?t('Lưu yêu cầu','Save requirement'):t('Áp dụng','Apply')}</button>}
      </div>
      {change.verified&&<p className="coach-impact">{describeImpact(change.verified.preview,vi)}</p>}
    </>}
    {change.notice==='verified'&&!locked&&!stale&&<div>
      <button type="button" onClick={()=>{dismiss();window.dispatchEvent(new Event('atoms:supplier-preview'))}}>
        {t('Chạy thử lại','Preview updated draft')}</button>
    </div>}
    {change.prompt&&change.notice!=='verified'&&<div className="coach-actions">
      {change.verified&&!locked&&!stale&&<button type="button" disabled={!view.ready} onClick={()=>partner.apply(change)}>
        <Check size={14}/>{t('Áp dụng','Apply')}</button>}
      <button type="button" className="coach-quiet" onClick={()=>{work.write(change.prompt!);dismiss()}}>
        {t('Sửa yêu cầu','Revise request')}</button>
      <button type="button" className="coach-quiet" onClick={dismiss}>{t('Hủy','Cancel')}</button>
    </div>}
  </section>
  const cursor=on&&<Pointer cue={partner.cue}/>
  return {...partner,on,controls,cursor,card}
}
