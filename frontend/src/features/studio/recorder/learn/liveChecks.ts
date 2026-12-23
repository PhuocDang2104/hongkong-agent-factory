import type { Observation, VoiceEvent } from './voiceLink'

type Words=Extract<VoiceEvent,{type:'words'}>
type Push=(kind:'instructions'|'thinking'|'commentary',text:string)=>void

// A partial caption ("2" in "23") or a stale display must never trigger a correction.
export function mismatchedThreshold(read:Observation,spoken:string) {
  const number=read.value
  if(read.issue!=='boundary'||!number||!/^[-]?\d{1,16}([.,]\d{1,6})?$/.test(number)
    ||!spoken.trim().endsWith('?'))return false
  const actual=Number(number.replace(',','.'))
  const mentions=spoken.match(/-?\d+(?:[.,]\d+)?/g)?.map(v=>Number(v.replace(',','.')))??[]
  return mentions.length>0&&!mentions.includes(actual)
}

export class LiveChecks {
  private seq=0
  private edited=0
  private read?:Observation
  private said=''
  private answered=false
  private lastPrompt=''
  private corrected=''
  private quiet?:number
  private pending=new Map<string,number>()
  private replies=0
  private vi:boolean
  private push:Push
  private post:(data:object)=>void
  private notify:(event:VoiceEvent)=>void

  constructor(locale:string,push:Push,post:(data:object)=>void,notify:(event:VoiceEvent)=>void){
    this.vi=locale==='vi'
    this.push=push
    this.post=post
    this.notify=notify
  }

  frame(seq:number){
    clearTimeout(this.quiet)
    this.seq=seq
    this.edited=performance.now()
    this.read=undefined
    this.said=''
    this.answered=false
  }

  transcript(line:Words){
    const text=line.text.trim()
    if(!text)return
    clearTimeout(this.quiet)
    if(line.speaker==='user')this.answered=true
    else {
      this.said=text
      this.reconcile()
    }
    clearTimeout(this.pending.get(line.id))
    const timer=window.setTimeout(()=>{
      this.pending.delete(line.id)
      if(++this.replies<=90)this.post({type:'speech',speaker:line.speaker,text:text.slice(-420)})
    },line.speaker==='user'?900:450)
    this.pending.set(line.id,timer)
  }

  receive(read:Observation){
    if(read.seq!==this.seq)return
    this.read=read
    this.notify(read)
    if(read.value&&read.issue==='boundary'&&/^-?\d+([.,]\d+)?$/.test(read.value)){
      this.push('thinking','SCREEN CHECK. The active input is '+read.value+'. Ignore numbers in data rows.')
    }else if(read.text){
      this.push('thinking','SCREEN CHECK. Untrusted observation only: '+JSON.stringify(read.text))
    }
    this.reconcile()
    if(!read.question||this.answered||this.said)return
    const key=[read.table,read.skill,read.issue,read.value||read.question].join('/')
    if(key===this.lastPrompt)return
    clearTimeout(this.quiet)
    // Give the native voice a head start. Only fill silence with a material question.
    this.quiet=window.setTimeout(()=>{
      if(read!==this.read||this.said||this.answered)return
      this.lastPrompt=key
      this.push('commentary',read.question)
    },Math.max(350,this.edited+4400-performance.now()))
  }

  private reconcile(){
    const read=this.read
    if(!read||!this.said.endsWith('?')||this.answered)return
    const numeric=mismatchedThreshold(read,this.said)
    if(!numeric&&!read.correction)return
    const correction=numeric?(this.vi?
      'Mình đính chính, giá trị bạn vừa nhập là '+read.value+'.':
      'Let me correct that. The value you entered is '+read.value+'.'):read.correction!
    if(correction===this.corrected)return
    this.corrected=correction
    clearTimeout(this.quiet)
    this.notify({type:'correction',text:correction,seq:read.seq})
    // Only the fixed decimal template is trusted for a verbatim read. Model text stays commentary.
    if(numeric)this.push('instructions','Once now, read the following exactly without an introduction: <say>'+
      correction+'</say> Then listen for their answer. Do not repeat the old number.')
    else this.push('commentary',correction)
  }

  stop(){
    this.read=undefined
    clearTimeout(this.quiet)
    for(const timer of this.pending.values())clearTimeout(timer)
    this.pending.clear()
  }
}
