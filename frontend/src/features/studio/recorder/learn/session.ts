import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../language'
import { request } from '../flow'
import { prepareProject, projectUrl } from '../../assistant/queryProject'
import { messageFor, nameOf, revision, sameRevision, type Batch, type Context, type Draft, type Edit, type Mode, type Program, type Proof, type Workflow } from './contracts'
import { useCapture } from './useCapture'
import { useDialogue } from './useDialogue'
import { useWorkbook } from './workbook'
import { useJournal } from './journal'

export function useTeaching(initial:Context) {
  const {language,t}=useLanguage()
  const [draft,replace]=useState(initial.draft)
  const [job,build]=useState(initial.job)
  const [screen,show]=useState<Mode>(()=>{
    const route=new URLSearchParams(location.search).get('tool')
    if(route==='proposal'&&initial.draft)return 'proposal'
    if(route==='review'&&initial.job)return 'review'
    return route==='browser'||route==='catalog'||route==='journal'?route:'home'
  })
  const capture=useCapture()
  // No recording exists yet if the browser closed the share picker or failed to start capture.
  const mode=screen==='record'&&capture.startFailed?'home':screen
  const [chatBusy,lockChat]=useState(false)
  const [selection,selectResult]=useState<{batch:Batch;edit?:Edit}>({batch:initial.job?.result?.code??'changed',edit:initial.job?.result?.edit})
  const [text,write]=useState('')
  const [extra,attach]=useState<Program>()
  const [pending,setPending]=useState('')
  const [stale,invalidate]=useState(false)
  const [error,fail]=useState('')
  const task=useRef<AbortController|undefined>(undefined)
  const log=useJournal()
  const book=useWorkbook(initial.catalog,t,mode==='journal'&&log.active)
  const voice=useDialogue(capture,book,write)
  const busy=!!pending||stale||voice.finishing||chatBusy
  const editing=mode==='proposal'||mode==='review'&&sameRevision(draft,job?.trace.draft)
  const workspace=mode==='record'&&capture.phase==='ready'?'evidence':mode
  const recording=workspace==='record'||workspace==='evidence'
  const previousChanged=draft?.id===job?.trace.draft.id && !sameRevision(draft,job?.trace.draft)
  useEffect(()=>{
    try {
      const handoff=sessionStorage.getItem('atoms.recorder.handoff')
      if(handoff){write(handoff);sessionStorage.removeItem('atoms.recorder.handoff')}
    } catch { /* allow manually entering the request */ }
    return ()=>task.current?.abort()
  },[])
  useEffect(()=>{if(!recording)window.scrollTo(0,0)},[workspace,recording])

  async function command<T>(endpoint:string,body:object,apply:(value:T)=>void) {
    if(task.current||stale)return
    const controller=new AbortController()
    task.current=controller
    setPending(endpoint);fail('')
    try {
      const value=await request<T>('learn/'+endpoint,body,controller.signal)
      if(!controller.signal.aborted)apply(value)
    } catch(e) {
      if(controller.signal.aborted)return
      if((e as Error).message==='409')invalidate(true)
      fail(messageFor(t,e))
    } finally {
      if(task.current===controller){task.current=undefined;setPending('')}
    }
  }
  function go(next:Mode) {
    if(task.current||recording||chatBusy)return
    if(next!=='record'&&(capture.startFailed||capture.review==='manual-demo'))capture.clear()
    if(next!=='record')voice.clear()
    if(mode==='journal'&&log.active)log.status('paused')
    if(next==='journal'||mode==='journal')book.reset()
    if(next!==mode&&next!=='record')write('')
    fail(stale?error:'')
    show(next)
  }
  function startRecording(kind:'tab'|'sheet',withVideo=false) {
    if(busy||recording||task.current)return
    book.reset()
    go('record')
    voice.screen.combine(kind==='tab'&&capture.review==='automatic'&&voice.screen.available)
    void capture.start(kind,withVideo)
  }
  function discard() {
    if(task.current)return
    voice.clear()
    capture.clear()
    book.reset()
    attach(undefined)
    write('')
    if(!stale)fail('')
    show('home')
  }
  function adopt(next:Draft){
    replace(next);build(null);attach(undefined);write('');fail('');show('proposal')
    selectResult({batch:'changed'})
  }
  function interpret(message:string,proof:Proof) {
    if(!proof.frames?.length&&!proof.actions)return
    return command<Draft>('interpret',{
      previous:revision(draft),locale:language,revise:false,consent:true,...proof,
      ...(message.trim()?{message:message.trim()}:{}),
    },value=>{
      replace(value)
      write('');attach(undefined)
      show('proposal')
      if(proof) {voice.clear();capture.clear();book.reset()}
    })
  }
  function submit() {
    if(!draft?.spec)return
    const {program,digest}=draft.spec
    const brief='Skill Recorder · '+nameOf(t,program.source)+' → '+
      program.steps.map(step=>nameOf(t,step.skill)).join(' → ')+' → Sheets'
    try{
      const project=prepareProject(brief,{draft:revision(draft),job:revision(job),digest})
      location.assign(projectUrl(language,project.id))
    }catch{
      fail(t('Cần bật bộ nhớ phiên để mở dự án Query.', 'Enable session storage to open the Query project.'))
    }
  }
  function forget(){
    if(draft)void command('forget',revision(draft),()=>{replace(null);write('');show('home')})
  }
  function choose(program:Program) {attach(program);write('');show('evidence')}
  const advance=(action:string)=>void command<Workflow>('advance',{action,job:revision(job)},build)
  const run=(batch:Batch,edit?:Edit)=>void command<Workflow>('run',{batch,edit,job:revision(job)},build)
  const evidence=extra??(capture.source==='sheet'&&book.program.steps.length?book.program:undefined)
  const guide=workspace==='record'&&capture.phase==='recording'&&capture.source==='sheet'
    || workspace==='journal'&&log.active ? book.guide:undefined
  return {catalog:initial.catalog,model:initial.model,mode:workspace,startRecording,recording,busy,pending,error,stale,
    go,discard,capture,book,voice,log,choose,draft,job,editing,previousChanged,text,write,guide,forget,
    submit,advance,run,evidence,interpret,adopt,selection,selectResult,lockChat}
}
export type Teaching=ReturnType<typeof useTeaching>
