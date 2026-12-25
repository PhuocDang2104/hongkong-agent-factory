import {preview} from '../../collaboration/commands'
import type {CursorCue} from '../../collaboration/Pointer'
import type {Edit} from '../../canvasEdits'
import type {Config,Link,NodeId} from '../../supplier/types'
import type {Translate} from './types'

type Frame={
  cue:CursorCue
  icon?:'gmail'|'send'
  config:Config
  staging:{pending:NodeId[];unlinked?:Link}
  ms:number
}

// Use the same edit preview as Studio. A recorded workflow has no mail branch.
// Only the visual projection changes between drops. The server receives one edit.
export function mailFrames(before:Config,days:number,vi:boolean):Frame[]{
  const t:Translate=(v,e)=>vi?v:e
  const edits:Edit[]=[
    {op:'add_step',target:'gmail',after:'sheet'},
    {op:'add_review',target:'sheet'},
    {op:'add_review',target:'gmail'},
    {op:'add_step',target:'send',after:'gmail'},
    {op:'connect',target:'gmail',after:'send'},
  ]
  const labels=[
    t('Soạn nháp sau khi duyệt bảng','Draft after sheet review'),
    t('Chờ duyệt bảng','Review the sheet'),
    t('Duyệt từng thư nháp','Review each draft'),
    t('Thêm bước gửi nội bộ','Add internal delivery'),
    t('Chỉ gửi thư đã duyệt','Only send approved drafts'),
  ]
  const after={...before,gmail:true,reminderDays:days,reviewSheet:true,reviewDraft:true}
  const {frames}=preview({before:{config:before},after:{config:after},edits,text:labels.join(' · ')},vi)
  const sequence:Frame[]=[]
  let config={...after,reviewSheet:false,reviewDraft:false}
  let pending:NodeId[]=['gmail','send']
  let unlinked:Link|undefined=['gmail','send']
  function push(cue:CursorCue,ms:number,icon?:Frame['icon']){
    sequence.push({cue,config,staging:{pending,unlinked},ms,icon})
  }
  push({state:'thinking',target:'sheet',label:t('Đang xem bản nháp…','Checking the draft…')},750)
  // Each edit here has a pickup and a drag cue. The two reserved slots let Pip
  // drop on the new node's exact position instead of on its current predecessor.
  edits.forEach(({op,target},i)=>{
    const pick=frames[i*2],drag=frames[i*2+1]
    if(op==='connect'){
      push({...pick,port:'source'},650)
      push({...drag,port:'target'},820)
      unlinked=undefined
    }else{
      push(pick,560)
      if(op==='add_step'&&(target==='gmail'||target==='send')){
        push({...drag,target,from:undefined,to:undefined},850,target)
        pending=pending.filter(id=>id!==target)
      }else{
        push(drag,850)
        config={...config,[target==='sheet'?'reviewSheet':'reviewDraft']:true}
      }
    }
    push({state:'point',target:op==='connect'?'send':target,step:drag.step,label:labels[i]},590)
  })
  return sequence
}
