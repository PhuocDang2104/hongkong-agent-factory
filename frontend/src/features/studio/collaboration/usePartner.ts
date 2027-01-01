import { useEffect, useRef, useState } from 'react'
import { account, equal } from '../shared'
import { projectAnswer } from '../assistant/pipProject'
import { canvasOutline } from '../agentGuide'
import { clean } from '../composer'
import { compileEdits, type ChangeSet } from '../canvasEdits'
import { configureReport, reportRules } from '../inputReport'
import type { Workshop } from '../useWorkshop'
import { maskLocal } from '../supplier/privacy'
import { useLanguage } from '../language'
import type { CursorCue } from './Pointer'
import { identify, needsConfirmation, preview, quickPlan, refersHere, structure, verbalConfirmation } from './commands'

const idle:CursorCue={state:'idle',label:''}
const pause=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms))
const stopped=(vi:boolean)=>vi?'Đã dừng thao tác.':'Canvas action stopped.'

export function usePartner(work:Workshop,on:boolean,proposal:ChangeSet|undefined,dismiss:()=>void){
  const {vi,t}=useLanguage()
  const {run,assistant}=work
  const id=run.session.id
  const [cue,show]=useState(idle)
  const [performing,setBusy]=useState(false)
  const flight=useRef<AbortController|undefined>(undefined)
  const saving=useRef<AbortController|undefined>(undefined)
  const focus=useRef('')
  const dismissAt=useRef(0)

  function finish(message?:string,target?:string,success=false){
    saving.current?.abort()
    saving.current=undefined
    flight.current?.abort()
    flight.current=undefined
    setBusy(false)
    window.clearTimeout(dismissAt.current)
    show(message?{state:success?'done':'point',label:message,target}:idle)
    if(message)dismissAt.current=window.setTimeout(()=>show(idle),3400)
  }
  const interrupt=()=>finish(stopped(vi))
  useEffect(()=>{
    if(!on)return
    setBusy(false)
    show(idle)
    function point(event:Event){
      const node=event.target instanceof Element&&event.target.closest<HTMLElement>('.workflow-editor .react-flow__node[data-id]')
      if(node&&node.dataset.id)focus.current=node.dataset.id
    }
    function override(event:Event){
      if(event instanceof KeyboardEvent&&!(event.key==='Escape'||((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z')))return
      if(event.type==='pointerdown'){
        const el=event.target
        if(!(el instanceof Element)||!el.closest('.workflow-editor')||el.closest('.canvas-pointer'))return
        if(el.closest('.react-flow__pane'))focus.current=''
      }
      if(flight.current){
        if(event instanceof KeyboardEvent&&event.key==='Escape'){event.preventDefault();event.stopPropagation()}
        finish(stopped(vi))
      }
    }
    document.addEventListener('pointerover',point)
    document.addEventListener('focusin',point)
    document.addEventListener('pointerdown',override,true)
    document.addEventListener('keydown',override,true)
    document.addEventListener('visibilitychange',override)
    return ()=>{
      document.removeEventListener('pointerover',point)
      document.removeEventListener('focusin',point)
      document.removeEventListener('pointerdown',override,true)
      document.removeEventListener('keydown',override,true)
      document.removeEventListener('visibilitychange',override)
      flight.current?.abort()
      flight.current=undefined
      saving.current?.abort()
      saving.current=undefined
      window.clearTimeout(dismissAt.current)
      focus.current=''
    }
  },[on,id,vi])

  async function perform(value:string,approved?:ChangeSet){
    const prompt=maskLocal(value.trim())
    const before=assistant.readCanvas()
    if(!prompt||work.busy)return
    if(!before)return approved?false:work.send(value)
    // Guest graph drafts have no account capability flag. Only the legacy
    // Tracker accepts spoken consent in place of an Apply action.
    const explicitApply=!!before.graph||!!account?.verifiedEdits
    const consent=!approved&&proposal&&verbalConfirmation(prompt)
    if(explicitApply&&consent){
      work.write('')
      return finish(t('Bấm Áp dụng để xác nhận.','Select Apply to confirm.'))
    }
    if(!on)return approved?assistant.applyDraft(approved,prompt):work.send(value)
    const q=clean(prompt).replace(/[.!]+$/,'')
    const ok=approved??(consent?proposal:undefined)
    work.write('')
    finish()
    dismiss()
    if(/^(stop|cancel|stop editing|dung|dung lai|huy|bo qua|no|no thanks|khong)$/.test(q))return interrupt()
    if(/^(undo|redo|hoan tac|lam lai)$/.test(q)){
      const changed=assistant.travel(q==='redo'||q==='lam lai')
      const reply=changed?t('Đã cập nhật bản nháp.','Draft updated.'):t('Không có thay đổi khả dụng.','No available change.')
      void assistant.recordTurn(prompt,reply)
      return finish(reply,undefined,!!changed)
    }
    const target=identify(before,focus.current)
    if(explicitApply&&before.config){
      if(approved?.verified)return assistant.applyDraft(approved,prompt)
      // Only navigation can skip the confirmation step. Keep server-bound offers
      // out of recordTurn, which would otherwise invalidate their base revision.
      if(!approved&&!quickPlan(before,prompt,target??'')?.every(edit=>edit.op==='focus_step'))
        return assistant.askTracker(prompt,before,target)
    }
    if(!ok&&refersHere(prompt)&&!target){
      const message=t('Trỏ vào một bước hoặc nói tên bước đó.','Point to a step or say its name.')
      void assistant.recordTurn(prompt,message)
      return finish(message)
    }

    const active=new AbortController()
    flight.current=active
    setBusy(true)
    const store=account
    const history=store?.read<{messages:unknown}>('session:'+id)?.messages
    const stale=t('Bản nháp hoặc hội thoại đã thay đổi. Hãy thử lại.','The draft or conversation changed. Try again.')
    function current(){
      if(active.signal.aborted)return false
      if(store!==account||!equal(before,assistant.readCanvas())||
         !equal(history,store?.read<{messages:unknown}>('session:'+id)?.messages)){
        finish(stale)
        return false
      }
      return true
    }
    show({state:'thinking',target,label:t('Đang xem bản nháp…','Checking the draft…')})
    try{
      let plan=ok
      let answer:string|undefined
      if(!plan){
        let edits=quickPlan(before,prompt,target??'')
        if(!edits){
          const outline=before.graph?canvasOutline(assistant.getView?.(),id,vi,true):undefined
          const response=await projectAnswer(work.run.session,id,prompt,vi?'vi':'en','ask',outline,{signal:active.signal,focus:target??''})
          if(!current())return
          if(response?.reportRules && before.graph){
            const rules=response.reportRules
            if(equal(reportRules(before.graph),rules)){
              void assistant.recordTurn(prompt,t('Bảng đã dùng các quy tắc này.','These table rules are already active.'))
              return finish()
            }
            const update=configureReport(before.graph,rules,vi)
            assistant.propose({...update,prompt})
            void assistant.recordTurn(prompt,t('Áp dụng để dùng quy tắc này sau khi trích xuất và trước khi duyệt.','Apply to update how the extracted rows are processed before review.')+'\n\n'+update.text)
            return finish()
          }
          if(response?.requirement){
            const requirement=response.requirement
            if(!prompt.includes(requirement.detail))return finish(stale)
            const priorIntent=run.session.versions.at(-1)?.intent
            const text=requirement.detail
            assistant.propose({before,after:before,requirement,priorIntent,text,prompt})
            void assistant.recordTurn(prompt,t('Chỉ cập nhật yêu cầu sau khi bạn xác nhận.','Confirm to update the requirement only.'))
            return finish()
          }
          edits=response?.edits
          answer=response?.reply??undefined
        }
        if(!edits?.length){
          const message=answer??t('Bạn muốn chỉnh bước nào trên Canvas?','Which step would you like to change on this canvas?')
          const node=structure(before,vi).nodes.find(n=>clean(message).includes(clean(n.name)))
          void assistant.recordTurn(prompt,message)
          return finish(node?.name??t('Xem câu trả lời trong khung chat.','See my answer in chat.'),node?.id??target)
        }
        plan=compileEdits(before,edits,vi)
        // The offline v1 composer demonstrates local skill insertion. Factory
        // projects, report rules and approval edits always use the review card.
        const demoInsert=import.meta.env.MODE==='standalone'&&!store&&!run.revision?.factory&&
          before.graph&&!before.graph.nodes.some(n=>n.data.skill==='tableReport')&&edits.every(e=>e.op==='add_step')
        if(!edits.every(e=>e.op==='focus_step')&&needsConfirmation(edits,prompt,explicitApply&&!demoInsert)){
          assistant.propose(explicitApply?{...plan,prompt}:plan)
          void assistant.recordTurn(prompt,t('Đề xuất','Proposed change')+' · **'+plan.text+'**. '+t('Bấm Áp dụng để xác nhận.','Select Apply to confirm.'))
          return finish()
        }
      }
      if(!equal(before,plan.before))return finish(stale)
      if(plan.requirement){
        const saved=await assistant.applyDraft(plan,prompt)
        if(active.signal.aborted)return
        return finish(saved?t('Đã cập nhật yêu cầu.','Requirement updated.'):stale,undefined,!!saved)
      }
      const {frames,last}=preview(plan,vi)
      for(const frame of frames){
        show(frame)
        await pause(frame.state==='drag'?780:520)
        if(!current())return
      }
      if(!current())return
      if(plan.edits?.every(e=>e.op==='focus_step')){
        focus.current=last??''
        void assistant.recordTurn(prompt,answer??plan.text)
        return finish(plan.text,last)
      }
      // A committed transaction can only be undone, never cancelled mid-write.
      flight.current=undefined
      saving.current=active
      setBusy(false)
      show({state:'thinking',target:last,label:t('Đang lưu…','Saving…')})
      const saved=await assistant.applyDraft(plan,prompt)
      // Guest writes resolve before React publishes the new graph. Verify the
      // rendered draft on the editor notification, with a bound if it closes.
      if(saved&&!store&&!active.signal.aborted&&!equal(plan.after,assistant.readCanvas())){
        await new Promise<void>(resolve=>{
          const finishWait=()=>{
            window.clearTimeout(timer)
            window.removeEventListener('atoms:canvas-changed',finishWait)
            active.signal.removeEventListener('abort',finishWait)
            resolve()
          }
          const timer=window.setTimeout(finishWait,650)
          window.addEventListener('atoms:canvas-changed',finishWait)
          active.signal.addEventListener('abort',finishWait)
        })
      }
      if(active.signal.aborted||flight.current)return
      const matches=saved&&equal(plan.after,assistant.readCanvas())
      finish(matches?t('Đã sửa bản nháp.','Draft updated.'):t('Kiểm tra trạng thái lưu.','Check the save status.'),last,matches)
    }catch(error){
      if(!current())return
      const message=error instanceof Error&&!(error instanceof TypeError||error instanceof DOMException)&&error.message!=='sync'?
        error.message:t('Chưa thể xử lý yêu cầu. Hãy thử lại.','I couldn’t process the request. Try again.')
      void assistant.recordTurn(prompt,message)
      finish(message,target)
    }
  }

  const waiting=proposal?preview(proposal,vi).frames.at(-1):undefined
  const visible:CursorCue=cue.state==='idle'&&waiting?
    {...waiting,state:'waiting',ghost:undefined,label:waiting.label+'?'}:cue
  return {send:(value:string)=>void perform(value),
    apply:(plan:ChangeSet)=>void perform(t('Áp dụng','Apply')+' · '+plan.text,plan),
    performing,interrupt,cue:{...visible,onStop:performing?interrupt:undefined}}
}
