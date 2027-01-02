import { useEffect, useRef, useState } from 'react'
import { Check, MousePointer2, Pause, Play, RotateCcw } from 'lucide-react'
import { RequestBoard } from './RequestBoard'
import { preference } from '../preference'
import { Pip } from '../recorder/workspace/Pip'
import { requests } from './requests'
import './copy-demo.css'

export type Tool = 'mirror' | 'recorder'
const labels = ['Copy','Select cell','Paste']
const cycle = 2650
const pasteAt = 1920
const thinking = 15
const replay = 16
const finished = replay+5
const demoRows=requests.map(r=>({...r}))

// Anchor the pointer to rendered bubbles and cells, including when the
// compact layout hides the row numbers or changes the height of a row.
function anchors(board:HTMLElement){
  const base=board.getBoundingClientRect()
  const points=(selector:string)=>[...board.querySelectorAll(selector)].map(node=>{
    const box=node.getBoundingClientRect()
    return {x:box.left-base.left+box.width*.76,y:box.top-base.top+box.height*.79}
  })
  return {from:points('.rq-bubble span'),to:points('tbody td:first-of-type')}
}

// One clock covers the person, Pip's explanation and Pip's demonstration.
// The replay only moves synthetic requests within this illustration.
export function CopyDemo({tool}:{tool:Tool}) {
  const mirror=tool==='mirror'
  const [still]=useState(()=>preference('motion')==='false' || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [running,play]=useState(!still)
  const [beat,show]=useState(still ? finished : 0)
  const stage=useRef<HTMLDivElement>(null)
  const pointer=useRef<HTMLDivElement>(null)
  const elapsed=useRef(0)
  const done=beat===finished
  const trial=beat>=replay
  const recap=beat===thinking
  const repeats=mirror ? 3 : 1
  const speed=mirror ? 1 : .74
  const learnUntil=340+(repeats*cycle+(mirror?280:680))/speed
  const replayAt=learnUntil+2300
  const end=replayAt+340+(cycle+680)/.74
  const row=trial ? repeats : recap ? repeats-1 : Math.floor(beat/5)
  const phase=done || recap ? 4 : trial ? beat-replay : beat%5
  const count=row+Number(phase>=4)
  const recorded=phase>=4 ? 3 : phase>=3 ? 2 : phase>=1 ? 1 : 0
  const action=done?'Replay':running?'Pause':'Play'
  const {message,item,quantity}=requests[mirror?3:1]

  useEffect(()=>{
    const board=stage.current?.querySelector<HTMLElement>('.cp-desks')
    if(!running || !board) return
    let points=anchors(board)
    const observer=new ResizeObserver(()=>{points=anchors(board)})
    observer.observe(board)
    let raf=0,last=0,previous=-1
    const tick=(now:number)=>{
      const root=stage.current, cursor=pointer.current
      if(!root || !cursor) return
      if(last && !document.hidden) elapsed.current+=Math.min(now-last,80)
      last=now
      const time=elapsed.current
      if(time>=end) { show(finished); play(false); return }
      root.style.setProperty('--copy-progress',time/end*100+'%')
      if(time>=learnUntil && time<replayAt) {
        if(previous!==thinking) {previous=thinking;show(thinking)}
        raf=requestAnimationFrame(tick)
        return
      }
      const pip=time>=replayAt
      const local=Math.max(0,time-(pip ? replayAt : 0)-340)*(pip ? .74 : speed)
      const index=pip ? 0 : Math.min(Math.floor(local/cycle),repeats-1)
      const t=local-index*cycle
      const phase=t<460 ? 0 : t<1010 ? 1 : t<1580 ? 2 : t<pasteAt ? 3 : 4
      const next=pip ? replay+phase : index*5+phase
      if(previous!==next) { previous=next;show(next) }
      const ease=(value:number)=>{
        const x=Math.min(1,Math.max(0,value))
        return x*x*(3-2*x)
      }
      const approach=ease(t/430), travel=ease((t-1000)/570)
      const line=pip ? repeats : index
      const from=points.from[line],to=points.to[line]
      const start=index ? points.to[index-1] : {x:from.x-22,y:from.y+12}
      const x=start.x+(from.x-start.x)*approach+(to.x-from.x)*travel
      const y=start.y+(from.y-start.y)*approach+(to.y-from.y)*travel-Math.sin(travel*Math.PI)*12
      cursor.style.left=x+'px'
      cursor.style.top=y+'px'
      cursor.style.transform=t>460 && t<620 || t>1580 && t<1740 ? 'scale(.77)' : 'none'
      raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>{observer.disconnect();cancelAnimationFrame(raf)}
  },[running,mirror,end,repeats,speed,learnUntil,replayAt])

  function begin(){
    elapsed.current=0
    show(0)
    play(true)
  }

  const line=trial
    ? done ? mirror ? <>I spotted <b>3 repeats</b> and logged <b>{message}</b> next.</>
        : <>I replayed your steps to add <b>{message}</b>.</>
      : <>My turn. I’ll put <b>{item}</b> under Item and <b>{quantity}</b> under Qty.</>
    : mirror
      ? recap ? <>You did that <b>3 times</b>. I can log the next request for you.</>
        : <>Start a Mirror session. I’ll look for steps you repeat.</>
      : recap ? <>Got it. One row per request, with the <b>item</b> and <b>quantity</b>.</>
        : <>Show me how you enter <b>2 laptops</b> in Excel. I’ll learn the steps.</>

  return <div className="cp-story">
    <div className="cp-note" role="status" aria-atomic="true">
      <Pip motion={!running || still?'idle':trial?'working':'thinking'}/>
      <span key={trial+'-'+done+'-'+recap}>{line}</span>
    </div>
    <div className="cp-demo" ref={stage} data-demo={tool} data-playing={running} data-complete={done} data-trial={trial}>
      <div className="cp-desks" aria-hidden="true">
        <RequestBoard rows={demoRows} active={phase>=1 ? row : -1}
          filled={count} selecting={phase>=3} motion={running && !still}/>
        <div className="cp-cursor" ref={pointer} hidden={done || recap}>
          {trial && phase>=1 && phase<4 && <span className="cp-payload">{message}</span>}
          {trial ? <Pip motion={running?'working':'idle'}/> : <MousePointer2/>}
        </div>
      </div>
      <div className="cp-log">
        {trial ? <span className="cp-result">
          {done ? <><Check/>Request added</> : 'Filling the next row…'}
        </span> : mirror ? <div className="cp-count">
          <b>{count}×</b><span>{count>=2?'Same steps again':'Teams to Excel'}</span>
        </div> : <div className="cp-steps">
          {labels.map((name,i)=><span key={name} data-saved={recorded>i}>
            {recorded>i ? <Check/> : <i/>}{name}
          </span>)}
        </div>}
        <button type="button" className="cp-control" onClick={()=>done?begin():play(!running)}
          aria-label={action+' example'} title={action}>
          {done?<RotateCcw/>:running?<Pause/>:<Play/>}
        </button>
      </div>
    </div>
  </div>
}
