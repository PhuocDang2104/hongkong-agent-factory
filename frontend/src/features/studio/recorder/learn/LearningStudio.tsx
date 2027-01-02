import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, AudioLines, ChevronLeft, CircleDot, Database, FileStack, LoaderCircle, LockKeyhole, NotebookPen, Play, Puzzle, RefreshCcw, Repeat2, Trash2 } from 'lucide-react'
import { Wordmark } from '../../Brand'
import { recorderWorkspaceEnabled } from '../../deployment'
import { draftCanvas,home,reviewDraft } from '../../assistant/agents'
import { DemoLink } from '../../assistant/DemoLink'
import invoiceDemo from '../../assistant/invoice-demo.svg'
import { ReviewAgent } from '../../assistant/ReviewAgent'
import { useLanguage } from '../../language'
import { request } from '../flow'
import { useTeaching, type Teaching } from './session'
import { sameRevision, type Context, type Mode } from './contracts'
import { WorkbookView } from './WorkbookView'
import { Home, Recording, Evidence } from './Capture'
import { canShare } from './media'
import { CatalogView, Proposal, Review } from './Review'
import { JournalView } from './JournalView'
import { Assistant, RecordingDetails } from './Assistant'
import { BrowserAgents, BrowserShortcut } from './BrowserAgents'
import { BrowserPractice } from './BrowserPractice'
import { BrowserSamples, InvoiceSheet } from './BrowserSamples'
import { useExtension } from './browserBridge'
import './studio.css'
import './work.css'
import './embedded.css'
import './recording.css'

type EntryProps = {onBack?: () => void}

function DemoCard() {
  const {t}=useLanguage()
  return <DemoLink className="lr-demo-card" description="lr-demo-copy">
    <img src={invoiceDemo} width="156" height="108" alt=""/>
    <span id="lr-demo-copy">
      <strong>{t('Chưa rõ cách hoạt động?','Not sure how it works?')}</strong>
      {t('Xem Nếp đối soát hóa đơn hoặc theo dõi hợp đồng từ một lần làm mẫu.',
        'Watch Nếp reconcile invoices or track contracts from one example.')}
    </span>
    <span id="lr-demo-action"><Play aria-hidden="true" fill="currentColor"/>{t('Xem demo','Watch demo')}</span>
  </DemoLink>
}

function Practice({studio,embedded}:{studio:Teaching;embedded:boolean}) {
  const {t,language}=useLanguage()
  const {book,catalog}=studio
  return <div className="lr-standalone">
    <header>{!embedded&&<><Wordmark/><span>/</span></>}<b>{t('Bảng thực hành','Practice sheet')}</b>
      <button onClick={()=>studio.startRecording('sheet')}>{t('Ghi thao tác','Record steps')}</button>
      {canShare()&&<button onClick={()=>studio.startRecording('sheet',true)}>{t('Ghi thao tác kèm video','Record steps with video')}</button>}
      <a href={'/?view=recorder&lang='+language}><ArrowLeft/>Skill Recorder</a></header>
    <WorkbookView book={book} catalog={catalog}/>
    <footer>{t('Dữ liệu mô phỏng','Synthetic data')} · {catalog.edition}</footer>
  </div>
}

function Content({studio:s,embedded}:{studio:Teaching;embedded:boolean}) {
  const {mode,capture,catalog,draft,job,book,log}=s
  const {t}=useLanguage()
  const [review,show]=useState(false)
  const details=embedded&&<RecordingDetails studio={s} inline/>
  const save=recorderWorkspaceEnabled&&draft?.spec&&<>
    <button className="lr-primary" onClick={()=>show(true)} disabled={s.busy}>
      {t('Lưu thành agent','Save as agent')}<ArrowUpRight/>
    </button>
    {review&&<ReviewAgent source={reviewDraft(draft)} initialTitle={draft.suggestion.title}
      close={()=>show(false)}/>}
  </>
  switch(mode){
    case 'home':return <Home studio={s}/>
    case 'catalog':return <CatalogView catalog={catalog}/>
    case 'record':return <Recording capture={capture} catalog={catalog} book={book} voice={s.voice} discard={s.discard}>
      {details}
    </Recording>
    case 'evidence':return <Evidence voice={s.voice} capture={capture} actions={s.evidence} note={s.text}
      send={proof=>void s.interpret(s.text,proof)} discard={s.discard} busy={s.busy}>
      {details}
    </Evidence>
    case 'journal':return <JournalView book={book} log={log} catalog={catalog} choose={s.choose}/>
    case 'proposal':return draft&&<>
      <Proposal draft={draft} catalog={catalog} submit={s.submit} busy={s.busy} save={save}/>
      <details className="lr-forget"><summary>{t('Quản lý bản nháp','Manage draft')}</summary>
        <button disabled={s.busy} onClick={s.forget}><Trash2/>{t('Xóa bản nháp và chat','Erase draft and chat')}</button></details>
    </>
    case 'review':return job&&<><Review selection={s.selection} selectResult={s.selectResult} job={job} catalog={catalog} advance={s.advance} run={s.run} busy={s.busy||s.previousChanged}
      edit={sameRevision(draft,job.trace.draft)?()=>s.go('proposal'):undefined}/>
      {sameRevision(draft,job.trace.draft)&&save&&<div className="lr-submit">{save}</div>}
    </>
  }
}

function Studio({context,onBack}:EntryProps & {context:Context}) {
  const embedded=!!onBack
  const s=useTeaching(context)
  const {t,language}=useLanguage()
  const {mode,recording}=s
  const layout=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(embedded)layout.current?.closest('.lr-app')?.scrollTo(0,0)
  },[embedded,mode])
  const extension=useExtension(mode==='browser')
  const options=new URLSearchParams(location.search)
  const fromAssistant=recorderWorkspaceEnabled&&options.get('from')==='pa'
  const handoff=fromAssistant&&mode==='proposal'&&!!s.draft?.spec&&
    !['proposal','review'].includes(options.get('tool')??'')
  const compact=fromAssistant&&!recording&&!(mode==='journal'&&s.log.active)&&
    !(mode==='proposal'&&s.draft?.suggestion.state==='clarify')
  const back=recorderWorkspaceEnabled?home(language):'/?view=agents&lang='+language
  const atHome=mode==='home'
  const backLabel=atHome?t('Quay lại Trợ lý','Back to Assistant'):t('Quay lại Skill Recorder','Back to Skill Recorder')
  function backToRecorder() {
    if(!recording)return s.go('home')
    if(mode==='record'&&(s.capture.phase==='choosing'||s.capture.phase==='error'))return s.discard()
    if(window.confirm(t('Bỏ bản ghi hiện tại và quay lại Skill Recorder?',
      'Discard this recording and go back to Skill Recorder?')))s.discard()
  }
  function nav(modeId:Mode,label:string,icon:React.ReactNode) {
    const current=recording?'home':mode
    const record=modeId==='home'&&atHome
    return <button aria-current={current===modeId?'page':undefined} disabled={recording||s.busy||(record&&!canShare())}
      data-recorder-dom={record?'':undefined}
      aria-describedby={record?'lr-share-notice':undefined}
      onClick={()=>record?s.startRecording('tab'):s.go(modeId)}>{icon}{label}</button>
  }
  useEffect(()=>{
    if(mode==='proposal'&&s.draft?.suggestion.state==='clarify'&&window.innerWidth<900){
      document.querySelector('.lr-assistant')?.scrollIntoView({block:'start'})
    }
  },[mode,s.draft])
  useEffect(()=>{
    if(handoff)location.replace(draftCanvas(language,s.draft))
  },[handoff,language,s.draft])
  if(handoff)return <div className="lr-empty" role="status"><LoaderCircle className="lr-spin"/>
    {t('Đang mở bản nháp…','Opening draft…')}</div>
  if(atHome&&options.has('sheet'))return <Practice studio={s} embedded={embedded}/>
  const tools=<>
    {nav('home',t('Ghi thao tác','Record'),<CircleDot/>)}
    {nav('browser',t('Agent web','Browser agents'),<Puzzle/>)}
    {!embedded&&nav('journal',t('Việc lặp lại','Patterns'),<Repeat2/>)}
    {!embedded&&nav('catalog',t('Nguồn và skill','Sources'),<Database/>)}
    {s.draft&&nav('proposal',t('Bản nháp','Draft'),<NotebookPen/>)}
    {s.job&&!s.previousChanged&&nav('review',t('Duyệt','Review'),<FileStack/>)}
  </>
  const Panel=embedded?'div':'main'
  const showAssistant=!embedded||mode==='proposal'||mode==='review'||mode==='journal'
  return <>
    {onBack?<div className="lr-toolbar">
      <div className="lr-title">
        <button type="button" className="lr-back-assistant" aria-label={backLabel} title={backLabel}
          disabled={!atHome&&s.busy&&!s.stale} onClick={atHome?onBack:backToRecorder}>
          <ArrowLeft aria-hidden="true"/></button>
        Skill Recorder
      </div>
      {s.capture.live && s.capture.stream
        ? <span className="lr-local-video"><LockKeyhole aria-hidden="true"/>{t('Video gốc chỉ lưu trên máy bạn','Original video stays on this device')}</span>
        : <div className="lr-tabs" role="navigation" aria-label={t('Công cụ ghi thao tác','Recorder tools')}>{tools}</div>}
    </div>:<header className="lr-header">
      <div>
        <a href={recording?undefined:back} className="lr-brand"><Wordmark/></a>
        <span className="lr-divider"/><b>Skill Recorder</b>
        <div className="lr-header-end">
          {!recording&&<a className={fromAssistant?'lr-pa-back':'lr-agents'} href={back}><ArrowLeft/>{recorderWorkspaceEnabled?t('Trợ lý','Assistant'):t('Về Agent','Agents')}</a>}
        </div>
      </div>
    </header>}
    <div className="lr-layout" data-focus={compact} ref={layout}>
      <div className="lr-left">
        {!embedded&&!fromAssistant&&<nav aria-label={t('Công cụ','Tools')}>{tools}</nav>}
        {s.error && <div className="lr-error" role="alert">{s.error}
          {s.stale&&<button onClick={()=>location.reload()}><RefreshCcw/>{t('Tải lại','Reload')}</button>}</div>}
        <Panel className="lr-content" aria-busy={s.busy}>
          {!fromAssistant&&mode!=='home'&&!recording&&!(embedded&&mode==='browser'&&!extension.online)&&
          <button className="lr-back lr-subtle" disabled={s.busy} onClick={()=>s.go('home')}>
            <ChevronLeft/>{t('Ghi mới','New recording')}</button>}
          {mode==='browser'?<BrowserAgents link={extension}/>:<Content studio={s} embedded={embedded}/>}
          {!fromAssistant&&(mode==='home'||(mode==='review'&&s.job?.result?.receipt))&&
            <BrowserShortcut link={extension} open={()=>s.go('browser')}/>}
        </Panel>
        {embedded&&atHome&&<DemoCard/>}
        {!embedded&&!fromAssistant&&!recording&&<footer className="lr-links">
          <a href={'/?view=recorder&recipe=invoice&lang='+language}>
            <AudioLines/>{t('Bài hướng dẫn hóa đơn','Guided invoice exercise')}<ArrowUpRight/></a>
        </footer>}
      </div>
      {showAssistant&&<Assistant studio={s} compact={compact} extension={extension.status}/>}
    </div>
  </>
}

function Entry({onBack}:EntryProps) {
  const [context,load]=useState<Context>()
  const [failed,fail]=useState(false)
  const {t}=useLanguage()
  useEffect(()=>{
    const task=new AbortController()
    void request<Context>('learn/context',undefined,task.signal).then(load).catch(()=>{
      if(!task.signal.aborted)fail(true)
    })
    return ()=>task.abort()
  },[])
  return <div className="lr-app">
    {context?<Studio context={context} onBack={onBack}/>:<div className="lr-empty">
      {!onBack&&<Wordmark/>}{failed?<><p role="alert">{t('Chưa đọc được knowledge graph.','Cannot read the knowledge graph.')}</p>
        <button onClick={()=>location.reload()}>{t('Thử lại','Retry')}</button></>:
        <p role="status"><LoaderCircle className="lr-spin"/>{t('Đang đọc graph và skill…','Reading graph and skills…')}</p>}</div>}
  </div>
}

export function LearningStudio({onBack}:EntryProps) {
  const demo=new URLSearchParams(location.search).get('demo')
  return demo==='chat'||demo==='grid'?<BrowserSamples sheet={demo==='grid'}/>:
    demo==='incoming'||demo==='pending'?<InvoiceSheet incoming={demo==='incoming'}/>:
    demo==='dispatch'?<div className="lr-app"><BrowserPractice embedded={!!onBack}/></div>:<Entry onBack={onBack}/>
}
