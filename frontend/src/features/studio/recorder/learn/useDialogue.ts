import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLanguage } from '../../language'
import {maskLocal} from '../../supplier/privacy'
import { useVoiceRoute } from '../../voiceRoute'
import { supportsDialogue } from './liveAudio'
import type { Capture } from './useCapture'
import { VoiceLink, type MicPhase, type VoiceError, type VoiceEvent, type Observation } from './voiceLink'
import { shareable, sampleScreen } from './screenSampler'
import type { Workbook } from './workbook'

type Line={id:string;role:'user'|'assistant';text:string;cut?:boolean;question?:string}
type Issue=VoiceError|'full'|'unclear'|'screen'|'blocked'

export function captionText(text:string){
  return text.trim().replace(/\s+([,.?!])/g,'$1').replace(/,(?=\p{L})/gu,', ')
}

export function sheetContext(book:Pick<Workbook,'program'|'action'|'guide'|'sheet'>){
  const {action,program,guide,sheet}=book
  const [left,,right]=action.args
  const operand=right?.trim()
  const valid=guide&&sheet.fields[left]==='number'&&/^[a-zA-Z_][a-zA-Z0-9_.]{0,63}$/.test(left)
    && maskLocal(left+': '+operand)===left+': '+operand
    && (/^-?\d{1,16}(\.\d{1,8})?$/.test(operand)||
      (action.skill==='compute'&&/^\$[a-zA-Z_][a-zA-Z0-9_.]{0,63}$/.test(operand)&&sheet.fields[operand.slice(1)]==='number'))
  return JSON.stringify({table:program.source,steps:program.steps.map(s=>s.skill),
    question:valid?{skill:action.skill,left,right:operand}:null})
}

export function useDialogue(capture:Capture,book:Workbook,write:Dispatch<SetStateAction<string>>){
  const {language}=useLanguage()
  const [mode,setMode]=useState<'off'|'voice'|'screen'|'direct'|'hybrid'>('off')
  const route=useVoiceRoute()
  const enabled=mode!=='off'
  const hybrid=mode==='hybrid'
  const direct=mode==='direct'||hybrid
  const watching=mode==='screen'||direct
  const surface=capture.source==='tab'?shareable(capture.stream):undefined
  const [observer,setObserver]=useState('')
  const [sent,count]=useState(0)
  const [seen,report]=useState<Observation>()
  const [visionError,miss]=useState(false)
  const [shared,setShared]=useState(false)
  const [streamed,setStreamed]=useState(false)
  const [combined,setCombined]=useState(false)
  const [correction,correct]=useState('')
  const [proposal,propose]=useState<Observation>()
  function combine(on:boolean){setMode(on?'hybrid':'off')}
  const pendingQuestion=useRef('')
  const pendingFix=useRef('')
  function arm(on:boolean){setMode(on?'voice':'off')}
  function watch(on:boolean){setMode(on?'screen':'off')}
  function stream(on:boolean){setMode(on?'direct':'off')}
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
    if(!connected||!(link instanceof VoiceLink)||!question||!recording)return
    // Invalidate immediately on edit. Give the user time to finish typing a threshold.
    const timer=window.setTimeout(()=>link.context(seq,question),JSON.parse(question).question?720:0)
    return ()=>window.clearTimeout(timer)
  },[question,connected,recording])
  useEffect(()=>{selected('')},[book.program,book.action.skill,book.action.args[0],book.action.args[2]])

  useLayoutEffect(()=>{
    const link=active.current
    if(!watching||!recording||!connected||!observer||!link||!surface||!capture.stream)return
    const stop=sampleScreen(capture.stream,surface,capture.elapsed,frame=>{
      if(link!==active.current||!link.image(frame))return false
      if(hybrid)correct('')
      count(frame.seq)
      setShared(true)
      return true
    },()=>{warn('screen');arm(false)})
    return stop
  },[watching,hybrid,recording,connected,observer,surface,capture.stream])

  function receive(event:VoiceEvent){
    switch(event.type){
      case 'state':change(event.phase);return
      case 'ready':
        name(event.model)
        setObserver(event.observer??'')
        if(event.observer||event.direct){count(0);report(undefined);miss(false)}
        if(event.observer&&direct)setStreamed(true)
        if(hybrid&&event.observer){setCombined(true);propose(undefined);correct('')}
        return
      case 'correction':
        if(pendingQuestion.current)pendingFix.current=event.text
        correct(event.text)
        return
      case 'observation':
        miss(false);report(event)
        if(hybrid)propose(event)
        else if(event.question)pendingQuestion.current=event.question
        return
      case 'vision_error':miss(true);return
      case 'closed':{
        active.current=undefined
        pendingQuestion.current=''
        pendingFix.current=''
        setObserver('');name('');change('off');arm(false)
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
    if(event.type==='words'){
      line.role=event.speaker
      line.text=captionText(event.text)
      // Omni can rephrase an observer question. A short yes/no belongs to what was heard.
      if(line.role==='assistant'&&line.text.endsWith('?')&&(direct||pendingQuestion.current)){
        if(line.text!==pendingQuestion.current)pendingFix.current=''
        pendingQuestion.current=line.text
        if(!hybrid)report(last=>last?.question?{...last,question:line.text}:last)
      }
      if(line.role==='user'&&index===-1&&pendingQuestion.current){
        // A short answer after a correction refers to the corrected value. Keep both sources explicit.
        line.question=pendingQuestion.current+(pendingFix.current?'\n'+(language==='vi'?'Đính chính: ':'Correction: ')+pendingFix.current:'')
        pendingQuestion.current=''
        pendingFix.current=''
      }
    }
    if(event.type==='cut'){line.cut=true;line.text=''}
    if(event.type==='caption'&&!line.cut)line.text+=event.text
    if(event.type==='heard'){
      if(pendingQuestion.current){line.question=pendingQuestion.current;pendingQuestion.current=''}
      if(!event.text)warn('unclear')
      line.text=event.text
    }
    history.current=index===-1?[...previous,line]:previous.map((v,i)=>i===index?line:v)
    // Join streaming fragments in memory before detection. Mask the rendered
    // transcript and the final text passed into the recorder separately.
    render(history.current.map(item=>({...item,text:maskLocal(item.text),question:item.question&&maskLocal(item.question)})))
  }

  // A single owner for the whole recording, including both the picker and the in-record toggle.
  useLayoutEffect(()=>{
    if(!recording||!enabled){
      active.current?.finish()
      if(capture.phase!=='choosing'&&capture.phase!=='idle')arm(false)
      return
    }
    if(active.current||finishing||route==='checking')return
    if(route!=='qwen'){warn('unsupported');arm(false);return}
    if(watching&&!surface){
      arm(false)
      if(capture.stream?.getVideoTracks()[0]?.getSettings().displaySurface!=='monitor')warn('blocked')
      return
    }
    if(!supportsDialogue()){warn('unsupported');arm(false);return}
    warn(undefined)
    change('opening')
    const relay=(event:VoiceEvent)=>{if(active.current===link)receive(event)}
    const link=new VoiceLink(relay)
    active.current=link
    void link.start(language,capture.source,watching?surface:undefined,'recorder',hybrid)
  },[enabled,watching,direct,hybrid,capture.phase,capture.source,finishing,route])

  function clear(){
    const link=active.current
    active.current=undefined
    link?.close()
    history.current=[]
    count(0);report(undefined);miss(false);setShared(false);setStreamed(false);setObserver('');pendingQuestion.current=''
    setCombined(false);correct('');propose(undefined);pendingFix.current=''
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

  // Include a screen question only to disambiguate its user's answer. Never copy model narration.
  const copied=useRef(false)
  useLayoutEffect(()=>{
    if(capture.phase!=='ready'){copied.current=false;return}
    if(phase!=='off'||copied.current)return
    copied.current=true
    const words=history.current.filter(line=>line.role==='user'&&line.text).map(line=>line.question?
      'PA: '+line.question+'\n'+(language==='vi'?'Tôi: ':'Me: ')+line.text:line.text).join('\n')
    if(words){
      if(words.length>900)warn('full')
      write(value=>[value,maskLocal(words)].filter(Boolean).join('\n').slice(0,900))
    }
  },[capture.phase,phase,write])
  return {phase,model,enabled,arm,issue,connected,lines,clear,finishing,
    screen:{watching,watch,direct,stream,streamed,surface,observer,sent,seen,visionError,shared,
      hybrid,combine,combined,proposal,correction,available:supportsDialogue()&&route==='qwen'},
    choice:book.action.args[1]===choice?choice:'',available:supportsDialogue()}
}
export type Dialogue=ReturnType<typeof useDialogue>
