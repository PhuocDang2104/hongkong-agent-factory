import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {MousePointer2} from 'lucide-react'
import {useLanguage} from '../../language'
import {request} from '../flow'
import {waveBlob} from '../learn/media'
import type {Desk} from './Apps'
import {next} from './model'
import {cue,explains} from './story'
import {Pip} from './Pip'

// An agent moves through routine actions quickly, pausing on a decision only.
type PlaybackStep={
  op?:string;revision:number;playing:boolean;agent:boolean;explain:boolean;ms:number;speed?:number
  advance:(revision:number)=>void
}

export function useStepPlayback({op,revision,playing,agent,explain,ms,speed=1,advance}:PlaybackStep){
  const action=useRef(advance)
  useLayoutEffect(()=>{action.current=advance},[advance])
  useEffect(()=>{
    if(!playing||!op)return
    const duration=(agent&&!explain?1050:ms)/speed
    const timer=window.setTimeout(()=>action.current(revision),duration)
    return ()=>window.clearTimeout(timer)
  },[op,playing,revision,agent,explain,ms,speed])
}

export function usePlayback({s,room}:Desk,modalOpen:boolean){
  const {t,language}=useLanguage()
  const [audio,setAudio]=useState(false)
  const [failed,setFailed]=useState(false)
  const [waiting,wait]=useState(false)
  const flight=useRef<Promise<unknown>|null>(null)
  const cache=useRef(new Map<string,Blob>())
  const {body,ms}=cue(s,t)
  const op=next(s)
  const explain=explains(s)
  const narrate=audio&&explain
  const last=!op&&(s.status==='finished'||s.status==='blocked')
  const playing=s.guide&&s.control==='play'&&!room.pane&&!modalOpen&&(!!op||audio&&last)
  const {revision,speed}=s
  useStepPlayback({op,revision,playing:playing&&!narrate,agent:!!s.plan,explain,ms,speed,
    advance:version=>room.advance(version)})
  useEffect(()=>{
    if(!playing||!narrate)return
    const controller=new AbortController()
    const {signal}=controller
    const advance=()=>{if(!signal.aborted)room.advance(revision)}
    let timer=0,limit=0
    let player:HTMLAudioElement|undefined
    function fallback(){
      if(signal.aborted)return
      setFailed(true);setAudio(false)
    }
    async function speak(){
      const key=language+body
      // The server permits one model call per session. A pause stops playback
      // immediately, but an already sent request must settle before chat starts.
      if(flight.current)await flight.current.catch(()=>{})
      if(signal.aborted)return
      let blob=cache.current.get(key)
      if(!blob){
        const sending=request<{audio:string}>('learn/speak',{locale:language,text:body,consent:true},AbortSignal.timeout(22000))
        flight.current=sending
        wait(true)
        try{
          const result=await sending
          blob=waveBlob(result.audio)
        }finally{
          flight.current=null
          wait(false)
        }
        if(cache.current.size>=20)cache.current.delete(cache.current.keys().next().value!)
        cache.current.set(key,blob)
      }
      if(signal.aborted)return
      player=new Audio(URL.createObjectURL(blob))
      player.playbackRate=Math.min(1.6,speed)
      player.onended=()=>{
        window.clearTimeout(limit)
        if(op)timer=window.setTimeout(advance,240)
      }
      player.onerror=fallback
      await player.play()
    }
    limit=window.setTimeout(fallback,22000)
    void speak().catch(fallback)
    return ()=>{
      controller.abort()
      window.clearTimeout(timer);window.clearTimeout(limit)
      if(player){player.onended=null;player.onerror=null;player.pause();URL.revokeObjectURL(player.src)}
    }
  },[playing,op,room,revision,speed,ms,body,language,narrate,s.plan,explain])
  return {audio,failed,waiting,toggle:()=>{setFailed(false);setAudio(!audio)}}
}

export function Pointer({op,active,agent}:{op?:string;active:boolean;agent:boolean}){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const node=ref.current
    if(!op||!node)return
    const control=document.querySelector<HTMLElement>('[data-work="'+op+'"]')
    if(!control)return
    control.setAttribute('data-cue','true')
    const position=()=>{
      const rect=control.getBoundingClientRect()
      if(!rect.width||!rect.height){node.style.visibility='hidden';return}
      const x=rect.left+rect.width*.64,y=rect.top+rect.height*.74
      node.style.left=x+'px'
      node.style.top=y+'px'
      node.dataset.flip=String(x>innerWidth-120)
      node.style.visibility=y>0&&y<innerHeight&&x>0&&x<innerWidth?'visible':'hidden'
    }
    const scroll=control.closest<HTMLElement>('.wk-scroll,.msg-log')
    if(scroll){
      const r=control.getBoundingClientRect(),viewport=scroll.getBoundingClientRect()
      if(r.right>viewport.right-5||r.left<viewport.left+5)scroll.scrollLeft+=r.left-viewport.left-26
      if(r.bottom>viewport.bottom||r.top<viewport.top)scroll.scrollTop+=r.top-viewport.top-72
    }
    position()
    const resize=new ResizeObserver(position)
    resize.observe(control)
    window.addEventListener('resize',position)
    window.addEventListener('scroll',position,true)
    return ()=>{
      control.removeAttribute('data-cue')
      node.style.visibility='hidden'
      resize.disconnect()
      window.removeEventListener('resize',position)
      window.removeEventListener('scroll',position,true)
    }
  },[op,active])
  return <div ref={ref} className={'wk-pointer'+(active?'':' off')} aria-hidden="true">
    <MousePointer2 fill="currentColor"/>{agent&&<span><Pip motion={active?'working':'idle'}/>ATOMS</span>}
  </div>
}
