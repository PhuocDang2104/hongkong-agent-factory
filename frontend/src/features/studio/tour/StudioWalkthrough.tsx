import { useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, Play, X } from 'lucide-react'
import { Pip } from '../recorder/workspace/Pip'
import { productTourEnabled } from '../deployment'
import { cutout, outline, place, type Box, type Size } from './place'
import { requestButton, requestCard, walkPath, type WalkPage as Page } from './walkPath'
import { chatId, chatName, chatPrompt } from './requests'
import { TourCover } from './TourCover'
import { CopyDemo } from './CopyDemo'
import './studio-walkthrough.css'

type Action = 'skip' | 'own' | 'downloads'
type Props = { navigate: (page: Page) => void; close: (action: Action) => void; hasAgent: boolean }
type Journey = { index:number; cues:ReturnType<typeof walkPath>; exit?:Exclude<Action,'skip'> }
type Stop = {
  id: string
  page: Page
  area: string
  target: string
  compact?: string
  title: string
  text: ReactNode
  example?: string
  next: string
}

const steps: Stop[] = [
  {
    id: 'request', page: 'assistant', area: 'Assistant › Write a Prompt',
    target: '.pa-conversation .pip-chat-compose form', compact: '#lr-message',
    title: 'Describe your task',
    text: 'Start with a request in your own words.',
    example: chatPrompt,
    next: 'Skill Recorder',
  },
  {
    id: 'show', page: 'assistant', area: 'Assistant › Write a Prompt',
    target: '.pa-conversation .pa-record', compact: '.pa-record .pa-open',
    title: 'Skill Recorder',
    text: 'Record how to enter one Teams request in Excel.',
    next: 'Mirror',
  },
  {
    id: 'ideas', page: 'suggestions', area: 'Assistant › Proactive Suggestions',
    target: '.pa-suggestions .pa-incoming', compact: '.pa-suggest-mode',
    title: 'Mirror',
    text: 'Mirror finds repeated steps and suggests a task to automate.',
    next: 'Open Agents',
  },
  {
    id: 'library', page: 'agents', area: 'Agents › 2D',
    target: '.agent-card:has('+requestButton+')',
    compact: requestCard,
    title: 'Find your saved task',
    text: <>Open <strong>{chatName}</strong> to see the steps you just taught.</>,
    next: 'Open Canvas',
  },
  {
    id: 'canvas', page: 'canvas', area: 'Agents › Canvas',
    target: '.workflow-editor .flow-run',
    title: chatName,
    text: 'Read each request, pick out the item and quantity, then add a row.',
    next: 'See run history',
  },
  {
    id: 'history', page: 'archive', area: 'Archive › Activity',
    target: '.run-history .run-card summary, .run-history .run-empty',
    compact: '.archive-views button[aria-pressed="true"]',
    title: 'Find past results here',
    text: 'Your runs appear here. Open a completed run to see the sheet again.',
    next: 'Extensions',
  },
]

const emptyLibrary: Stop = {
  id: 'library', page: 'agents', area: 'Agents › 2D',
  target: '.query-trigger',
  title: 'Build your first agent',
  text: 'Choose New Agent to describe a task. Your saved agents will appear here for you to open, test and run again.',
  next: 'See run history',
}

type Frame = {
  view: Size
  lit?: Box
  card: { top: number; left: number }
  side?: 'top' | 'right' | 'bottom' | 'left'
  offset?: number
  action?: 'run'|'running'|'output'|'viewed'
}

function layout(lit: Box | undefined, size: Size, view: Size): Frame {
  const card = place(lit,size,view)
  if (!lit) return { view,card }
  const side = card.top >= lit.top+lit.height ? 'top'
    : card.top+size.height <= lit.top ? 'bottom'
    : card.left >= lit.left+lit.width ? 'left'
    : card.left+size.width <= lit.left ? 'right' : undefined
  const vertical = side==='left'||side==='right'
  const at = vertical ? lit.top+lit.height/2-card.top : lit.left+lit.width/2-card.left
  const offset = Math.max(26, Math.min(at,(vertical?size.height:size.width)-26))
  return {view,card,lit,side,offset}
}

// Only the local example can be run from the tour. Other steps use a modal
// to keep the underlying controls visible without performing their actions.
export function StudioWalkthrough(props:Props) {
  const [started,start]=useState(()=>steps.some(s=>s.id===history.state?.studioWalkthrough))
  const intro=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const dialog=intro.current
    if(!dialog) return
    dialog.showModal()
    dialog.querySelector('h1')?.focus({preventScroll:true})
    return ()=>dialog.close()
  },[started])
  if(started) return <TourSteps {...props}/>
  function skip(){
    const url=new URL(location.href)
    url.searchParams.delete('walk')
    history.replaceState(history.state,'',url)
    props.close('skip')
  }
  return <dialog ref={intro} className="tour-card tour-intro" aria-labelledby="tour-welcome"
    onCancel={e=>{e.preventDefault();skip()}} onKeyDown={e=>e.stopPropagation()}>
    <TourCover/>
    <h1 id="tour-welcome" tabIndex={-1}>Welcome to ATOMS</h1>
    <p>Build AI agents that handle repetitive tasks for you. No code needed.</p>
    <button className="tc-blue" onClick={()=>start(true)}>Start tour <ArrowRight/></button>
    <button className="tc-close" aria-label="Skip tour" title="Skip tour" onClick={skip}><X/></button>
  </dialog>
}

function TourSteps({navigate,close,hasAgent}:Props) {
  const [stops] = useState(()=>hasAgent ? steps : [...steps.slice(0,3),emptyLibrary,steps[5]])
  const [{index,cues,exit},setJourney] = useState<Journey>(()=>{
    const resume=stops.findIndex(s=>s.id===history.state?.studioWalkthrough)
    return {index:Math.max(0,resume),cues:resume<0 ? walkPath(undefined,'assistant') : []}
  })
  const cue=cues[0]
  const step = stops[index]
  const canvas = !cue && step.id==='canvas'
  const last = index===stops.length-1
  const modal = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const currentPage = useRef<Page | null>(null)
  const [frame,setFrame] = useState<Frame>()
  const visit = useEffectEvent((page:Page) => navigate(page))

  function leave(action:Action) {
    const url=new URL(location.href)
    url.searchParams.delete('walk')
    url.searchParams.delete('example')
    history.replaceState({...history.state,studioWalkthrough:undefined},'',url)
    modal.current?.close()
    close(action)
  }
  function go(to:number) {
    setJourney({index:to,cues:walkPath(step.page,stops[to].page)})
  }
  function finish(action:Exclude<Action,'skip'>){
    setJourney({index,cues:walkPath(step.page,action==='downloads'?'settings':'assistant'),exit:action})
  }
  function proceed() {
    if(exit && cues.length===1) return leave(exit)
    setJourney(current=>current.cues[0]===cue ? {...current,cues:current.cues.slice(1)} : current)
  }
  const nextCue=useEffectEvent(proceed)
  function forward() {
    if(last) finish('downloads')
    else go(index+1)
  }
  useLayoutEffect(()=>{
    const dialog=modal.current!
    if(canvas) dialog.show()
    else dialog.showModal()
    return ()=>dialog.close()
  },[canvas])

  useLayoutEffect(()=>{
    const page=cue ? cue.open : step.page
    if(page && currentPage.current!==page) {
      currentPage.current=page
      visit(page)
    }
    const card=panel.current!
    const dialog=modal.current!
    card.scrollTop=0
    next.current?.focus({preventScroll:true})
    let raf=0, previous='', scrolled:HTMLElement | undefined
    let visibleFor=0, tick=performance.now()
    let viewed:HTMLElement|null=null
    const start=performance.now()
    const measure=()=>{
      if(!dialog.open) return
      raf=requestAnimationFrame(measure)
      // Studio replaces the history state when switching pages. Retain only the
      // current step on this entry; a new link always starts at the beginning.
      if(history.state?.studioWalkthrough!==step.id)
        history.replaceState({...history.state,studioWalkthrough:step.id},'')
      const view:Size={width:dialog.clientWidth,height:dialog.clientHeight}
      const size:Size={width:card.offsetWidth,height:card.offsetHeight}
      const find=(selector?:string)=>selector?document.querySelector<HTMLElement>(selector):null
      const sample = productTourEnabled && canvas && new URLSearchParams(location.search).get('project')===chatId
      const output=sample ? find('.workflow-editor .canvas-artifact') : null
      const node=cue ? find(cue.target) : output ?? find(step.target)
      let target=node
      let lit=node && outline(node.getBoundingClientRect(),view,5)
      if(!cue && (!node || !lit || !layout(lit,size,view).side) && step.compact) {
        target=find(step.compact)??node
        // Keep the current Assistant tab in sight if even the compact
        // recorder control would be covered by the animation.
        if(step.id==='show' && target && !layout(outline(target.getBoundingClientRect(),view,5),size,view).side)
          target=find('.pa-modes button[aria-pressed=true]')??target
      }
      if (target && target!==scrolled && !canvas) {
        target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
        scrolled=target
      }
      lit=target && outline(target.getBoundingClientRect(),view,5)
      if (cue) {
        const now=performance.now()
        // Count only time the control could actually be seen. Missing controls
        // on compact layouts fall back to the label instead of blocking the tour.
        if (!document.hidden && (lit || now-start>=320)) visibleFor+=Math.min(now-tick,80)
        tick=now
        if (visibleFor>=cue.hold) { nextCue(); return }
      }
      const measured=layout(lit??undefined,size,view)
      if(sample && node) {
        if(output) {
          if(viewed!==output && document.querySelector('.request-sheet')) viewed=output
          measured.action=viewed===output?'viewed':'output'
        }
        else if(node.textContent?.trim()==='Run' && !node.matches(':disabled')) measured.action='run'
        else if(node.textContent?.trim()==='Running…') measured.action='running'
      }
      const value=JSON.stringify(measured)
      if(previous===value) return
      // Give lazy Canvas and the sample inbox a moment to appear. Navigation
      // remains available even if a target is unavailable in a particular view.
      if(!lit && performance.now()-start<220) return
      previous=value
      setFrame(measured)
    }
    measure()
    return ()=>cancelAnimationFrame(raf)
  },[step,canvas,cue])

  // The sample's native Run button and its resulting document stay usable.
  // A document viewer owns keyboard focus until the reader dismisses it.
  const onCanvasKey=useEffectEvent((e:KeyboardEvent)=>{
    if(document.querySelector('dialog:modal')) return
    if(e.key==='Escape') {
      e.preventDefault()
      e.stopPropagation()
      leave('skip')
    } else if(e.key==='Tab') {
      const selector=frame?.action==='output' || frame?.action==='viewed' ? '.canvas-artifact' : frame?.action==='run' ? '.flow-run:enabled' : ''
      const target=selector && document.querySelector<HTMLButtonElement>('.workflow-editor '+selector)
      const list=[...panel.current!.querySelectorAll<HTMLButtonElement>('button:enabled')]
      if(target) list.push(target)
      const at=list.indexOf(document.activeElement as HTMLButtonElement)
      e.preventDefault()
      list.at(e.shiftKey ? at<=0 ? -1 : at-1 : (at+1)%list.length)?.focus()
    }
  })
  useLayoutEffect(()=>{
    if(!canvas) return
    const handle=(e:KeyboardEvent)=>onCanvasKey(e)
    document.addEventListener('keydown',handle,true)
    return ()=>document.removeEventListener('keydown',handle,true)
  },[canvas])

  const side=frame?.side
  const pointer=side==='top'||side==='bottom'?{left:frame?.offset}:{top:frame?.offset}
  const ready=frame?.action==='output'
  const viewed=frame?.action==='viewed'
  const canRun=frame?.action==='run'
  const running=frame?.action==='running'
  function runSample(){
    if (!canRun || !productTourEnabled || new URLSearchParams(location.search).get('project')!==chatId) return
    document.querySelector<HTMLButtonElement>('.workflow-editor .flow-run:enabled')?.click()
  }
  function openSheet(){
    document.querySelector<HTMLButtonElement>('.workflow-editor .canvas-artifact')?.click()
  }
  const explanation=ready ? <>Open the sheet to match each Teams message to its Excel row.</>
    : viewed ? <>You can revisit this sheet in <strong>Activity</strong>.</>
    : frame?.action==='running' ? 'Adding one row per Teams message…'
    : canRun ? <>Select <strong>Run sample</strong> to log four Teams requests in Excel.</>
    : step.text
  return <dialog ref={modal} className="studio-guide" data-stop={cue?undefined:step.id} data-action={canvas?frame?.action:undefined}
    data-cue={cue?.label} data-phase={cue ? cue.open?'arrive':'point' : 'explain'}
    aria-labelledby="studio-guide-title" aria-describedby={cue?undefined:'studio-guide-description'}
    onCancel={e=>{e.preventDefault();leave('skip')}}
    onKeyDown={e=>{
      e.stopPropagation()
      if(e.ctrlKey||e.altKey||e.metaKey) return
      if(cue) {
        if(e.key==='ArrowRight' && !e.repeat) { e.preventDefault();proceed() }
        return
      }
      if(e.key==='ArrowLeft' && index>0) { e.preventDefault();go(index-1) }
      if(e.key==='ArrowRight' && !last) { e.preventDefault();go(index+1) }
    }}>
    <div className="sg-shade" style={frame?.lit ? {clipPath:cutout(frame.view,frame.lit)} : undefined}/>
    {frame?.lit && <div className="sg-outline" style={frame.lit}/>}
    <div className="sg-anchor" key={cue ? cue.label : step.id} style={frame?.card} data-ready={!!frame}>
      {side && <i className="sg-pointer" data-side={side} style={pointer}/>}
      {cue ? <section className="sg-waypoint" ref={panel}>
        <button ref={next} onClick={proceed} aria-label={'Continue to '+cue.label}>
          <Pip motion="idle"/>
          <span id="studio-guide-title" role="status">{cue.label}</span>
          <ChevronRight aria-hidden/>
        </button>
        <button className="sg-close" aria-label="Skip tour" title="Skip tour" onClick={()=>leave('skip')}><X/></button>
      </section> : <section className="sg-panel" ref={panel}>
        <header>
          <span className="sg-path">{step.area}</span>
          <button className="sg-skip" aria-label="Skip tour" title="Skip tour" onClick={()=>leave('skip')}><X/></button>
        </header>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="studio-guide-title">{ready||viewed?'Your sheet is ready':step.title}</h2>
          <div id="studio-guide-description" className={step.id==='show'||step.id==='ideas'?'cp-sr':undefined}>
            <p>{explanation}</p>
            {step.example && <blockquote>“{step.example}”</blockquote>}
          </div>
        </div>
        {(step.id==='show'||step.id==='ideas') && <CopyDemo tool={step.id==='show'?'recorder':'mirror'}/>}
        <footer>
          <span className="sg-count" aria-label={'Step '+(index+1)+' of '+stops.length}>
            <b>{index+1}</b> / {stops.length}
          </span>
          {index>0 && <button className="sg-back" onClick={()=>go(index-1)} aria-label="Back">
            <ArrowLeft aria-hidden/><span>Back</span>
          </button>}
          <button ref={next} className="sg-next" aria-describedby="studio-guide-title studio-guide-description"
            aria-disabled={running} onClick={canRun?runSample:ready?openSheet:running?undefined:forward}>
            {canRun?<><Play aria-hidden/>Run sample</>:running?'Running…':<>{ready?'Open sheet':step.next}<ArrowRight aria-hidden/></>}
          </button>
        </footer>
        {(canRun||running||ready) && <button className="sg-own" onClick={forward}>Skip to run history</button>}
        {viewed && <button className="sg-own" onClick={openSheet}>Open sheet</button>}
        {last && <button className="sg-own" onClick={()=>finish('own')}>Start with my own task</button>}
      </section>}
    </div>
  </dialog>
}
