import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLanguage } from '../../language'
import { supportsDialogue } from './liveAudio'
import type { Capture } from './useCapture'
import { VoiceLink, type MicPhase, type VoiceError, type VoiceEvent } from './voiceLink'
import type { Workbook } from './workbook'

type Line={id:string;role:'user'|'assistant';text:string;cut?:boolean}
type Issue=VoiceError|'full'|'unclear'

export function sheetContext(book:Pick<Workbook,'program'|'action'|'guide'|'sheet'>){
  const {action,program,guide,sheet}=book
  const [left,,right]=action.args
  const operand=right?.trim()
  const valid=guide&&sheet.fields[left]==='number'&&/^[a-zA-Z_][a-zA-Z0-9_.]{0,63}$/.test(left)
    && (/^-?\d{1,16}(\.\d{1,8})?$/.test(operand)||
      (action.skill==='compute'&&/^\$[a-zA-Z_][a-zA-Z0-9_.]{0,63}$/.test(operand)&&sheet.fields[operand.slice(1)]==='number'))
  return JSON.stringify({table:program.source,steps:program.steps.map(s=>s.skill),
    question:valid?{skill:action.skill,left,right:operand}:null})
}

export function useDialogue(capture:Capture,book:Workbook,write:Dispatch<SetStateAction<string>>){
  const {language}=useLanguage()
  const [enabled,arm]=useState(false)
  const [phase,change]=useState<MicPhase>('off')
  const [model,name]=useState('')
  const [issue,warn]=useState<Issue>()
  const [lines,render]=useState<Line[]>([])
  const [choice,selected]=useState('')
  const active=useRef<VoiceLink|undefined>(undefined)
  const current=useRef(book)
  const history=useRef<Line[]>([])
  const revision=useRef(0)
  const question=capture.source==='sheet'?sheetContext(book):''
  const recording=capture.phase==='recording'
  const finishing=phase==='finishing'
  const connected=!!model&&!finishing&&phase!=='off'

  useLayoutEffect(()=>{current.current=book})
  useLayoutEffect(()=>{
    const link=active.current
    const seq=++revision.current
    if(!connected||!link||!question||!recording)return
    // Invalidate immediately on edit. Give the user time to finish typing a threshold.
    const timer=window.setTimeout(()=>link.context(seq,question),JSON.parse(question).question?720:0)
    return ()=>window.clearTimeout(timer)
  },[question,connected,recording])
  useEffect(()=>{selected('')},[book.program,book.action.skill,book.action.args[0],book.action.args[2]])

  function receive(event:VoiceEvent){
    switch(event.type){
      case 'state':change(event.phase);return
      case 'ready':name(event.model);return
      case 'closed':{
        active.current=undefined
        name('');change('off');arm(false)
        if(event.error)warn(event.error)
        else if(history.current.some(line=>line.role==='user'&&!line.text))warn('unclear')
        return
      }
      case 'choice':{
        const latest=current.current
        if(event.revision!==revision.current||!latest.guide||latest.busy)return
        const choices=latest.action.skill==='filter'?['>','>=','<','<=','=']:['-','+','*','/']
        if(!choices.includes(event.operator))return
        latest.change(1,event.operator)
        selected(event.operator)
        return
      }
      case 'audio':return
    }
    const previous=history.current
    const index=previous.findIndex(line=>line.id===event.id)
    const line:Line=index>=0?{...previous[index]}:{id:event.id,text:'',
      role:event.type==='speech'||event.type==='heard'?'user':'assistant'}
    if(event.type==='cut'){line.cut=true;line.text=''}
    if(event.type==='caption'&&!line.cut)line.text+=event.text
    if(event.type==='heard'){
      if(!event.text)warn('unclear')
      line.text=event.text
    }
    history.current=index===-1?[...previous,line]:previous.map((v,i)=>i===index?line:v)
    render(history.current)
  }

  // A single owner for the whole recording, including both the picker and the in-record toggle.
  useLayoutEffect(()=>{
    if(!recording||!enabled){
      active.current?.finish()
      if(capture.phase!=='choosing'&&capture.phase!=='idle')arm(false)
      return
    }
    if(active.current||finishing)return
    if(!supportsDialogue()){warn('unsupported');arm(false);return}
    warn(undefined)
    change('opening')
    const link=new VoiceLink(event=>{
      if(active.current===link)receive(event)
    })
    active.current=link
    void link.start(language,capture.source)
  },[enabled,capture.phase,capture.source,finishing])

  function clear(){
    const link=active.current
    active.current=undefined
    link?.close()
    history.current=[]
    arm(false);render([]);selected('');name('');warn(undefined);change('off')
  }
  useEffect(()=>{
    window.addEventListener('pagehide',clear)
    return ()=>{
      window.removeEventListener('pagehide',clear)
      const link=active.current
      active.current=undefined
      link?.close()
    }
  },[])

  // STT results can finish out of order. Copy only completed user turns in speech-start order.
  const copied=useRef(false)
  useLayoutEffect(()=>{
    if(capture.phase!=='ready'){copied.current=false;return}
    if(phase!=='off'||copied.current)return
    copied.current=true
    const words=history.current.filter(line=>line.role==='user'&&line.text).map(line=>line.text).join('\n')
    if(words){
      if(words.length>900)warn('full')
      write(value=>[value,words].filter(Boolean).join('\n').slice(0,900))
    }
  },[capture.phase,phase,write])
  return {phase,model,enabled,arm,issue,connected,lines,clear,finishing,
    choice:book.action.args[1]===choice?choice:'',available:supportsDialogue()}
}
export type Dialogue=ReturnType<typeof useDialogue>
