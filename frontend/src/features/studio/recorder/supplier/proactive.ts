import {preview} from '../../collaboration/commands'
import type {CursorCue} from '../../collaboration/Pointer'
import type {Edit} from '../../canvasEdits'
import type {Config,Link,NodeId} from '../../supplier/types'
import type {Translate} from './types'
import {flightMs,pressMs,type Gesture} from '../workspace/pointerMotion'

type Frame={
  cue:CursorCue
  icon?:'gmail'|'send'
  config:Config
  staging:{pending:NodeId[];unlinked?:Link}
  ms:number
  gesture:Gesture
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
  function push(cue:CursorCue,ms:number,gesture:Gesture,icon?:Frame['icon']){
    sequence.push({cue,config,staging:{pending,unlinked},ms,gesture,icon})
  }
  push({state:'thinking',target:'sheet',label:t('Đang xem bản nháp…','Checking the draft…')},750,'none')
  // Each edit here has a pickup and a drag cue. The two reserved slots let Pip
  // drop on the new node's exact position instead of on its current predecessor.
  edits.forEach(({op,target},i)=>{
    const pick=frames[i*2],drag=frames[i*2+1]
    // Grab on arrival, then show the result at the drop point before moving on.
    const pickup=flightMs+pressMs
    push(op==='connect'?{...pick,port:'source'}:pick,pickup,'grab')
    if(op==='connect'){
      push({...drag,port:'target'},flightMs,'drop')
      unlinked=undefined
    }else{
      if(op==='add_step'&&(target==='gmail'||target==='send')){
        push({...drag,target,from:undefined,to:undefined},flightMs,'drop',target)
        pending=pending.filter(id=>id!==target)
      }else{
        push(drag,flightMs,'drop')
        config={...config,[target==='sheet'?'reviewSheet':'reviewDraft']:true}
      }
    }
    const release=op==='connect'?{target:'send',port:'target' as const}:{target:op==='add_review'?'hitl-'+target:target,center:true}
    push({state:'point',...release,step:drag.step,label:labels[i]},(op==='connect'?2060:2000)-pickup-flightMs,'none')
  })
  return sequence
}
