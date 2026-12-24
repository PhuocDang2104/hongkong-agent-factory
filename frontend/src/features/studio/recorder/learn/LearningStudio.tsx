import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, AudioLines, BookOpen, ChevronLeft, CircleDot, Database, FileStack, LoaderCircle, NotebookPen, Puzzle, RefreshCcw, Repeat2, Trash2 } from 'lucide-react'
import { Wordmark } from '../../Brand'
import { LanguageProvider, useLanguage } from '../../language'
import { request } from '../flow'
import { useTeaching, type Teaching } from './session'
import { sameRevision, type Context, type Mode } from './contracts'
import { useWorkbook } from './workbook'
import { WorkbookView } from './WorkbookView'
import { Home, Recording, Evidence } from './Capture'
import { CatalogView, Proposal, Review } from './Review'
import { JournalView } from './JournalView'
import { Assistant } from './Assistant'
import { BrowserAgents, BrowserShortcut } from './BrowserAgents'
import { BrowserPractice } from './BrowserPractice'
import { useExtension } from './browserBridge'
import './studio.css'
import './work.css'

function Practice({context}:{context:Context}) {
  const {t,language}=useLanguage()
  const book=useWorkbook(context.catalog,t)
  return <div className="lr-standalone">
    <header><Wordmark/><span>/</span><b>{t('Bảng thực hành','Practice sheet')}</b>
      <a href={'/?view=recorder&lang='+language}><ArrowLeft/>Skill Recorder</a></header>
    <WorkbookView book={book} catalog={context.catalog}/>
    <footer>{t('Dữ liệu mô phỏng','Synthetic data')} · {context.catalog.edition}</footer>
  </div>
}

function Content({studio:s}:{studio:Teaching}) {
  const {mode,capture,catalog,draft,job,book,log}=s
  const {t}=useLanguage()
  switch(mode){
    case 'home':return <Home capture={capture} book={book} voice={s.voice} open={()=>s.go('record')} disabled={s.busy}/>
    case 'catalog':return <CatalogView catalog={catalog}/>
    case 'record':return <Recording capture={capture} catalog={catalog} book={book} voice={s.voice} discard={s.discard}/>
    case 'evidence':return <Evidence voice={s.voice} capture={capture} actions={s.evidence} note={s.text}
      send={proof=>void s.interpret(s.text,proof)} discard={s.discard} busy={s.busy}/>
    case 'journal':return <JournalView book={book} log={log} catalog={catalog} choose={s.choose}/>
    case 'proposal':return draft&&<>
      <Proposal draft={draft} catalog={catalog} submit={s.submit} busy={s.busy}/>
      <details className="lr-forget"><summary>{t('Quản lý bản nháp','Manage draft')}</summary>
        <button disabled={s.busy} onClick={s.forget}><Trash2/>{t('Xóa bản nháp và chat','Erase draft and chat')}</button></details>
    </>
    case 'review':return job&&<Review selection={s.selection} selectResult={s.selectResult} job={job} catalog={catalog} advance={s.advance} run={s.run} busy={s.busy||s.previousChanged}
      edit={sameRevision(draft,job.trace.draft)?()=>s.go('proposal'):undefined}/>
  }
}

function Studio({context}:{context:Context}) {
  const s=useTeaching(context)
  const {t,language,setLanguage,vi}=useLanguage()
  const {mode,recording}=s
  const extension=useExtension(mode==='browser')
  function nav(modeId:Mode,label:string,icon:React.ReactNode) {
    return <button aria-current={mode===modeId?'page':undefined} disabled={recording||s.busy} onClick={()=>s.go(modeId)}>{icon}{label}</button>
  }
  useEffect(()=>{
    if(mode==='proposal'&&s.draft?.suggestion.state==='clarify'&&window.innerWidth<900){
      document.querySelector('.lr-assistant')?.scrollIntoView({block:'start'})
    }
  },[mode,s.draft])
  return <>
    <header className="lr-header">
      <div>
        <a href={recording?undefined:'/?view=agents&lang='+language} className="lr-brand"><Wordmark/></a>
        <span className="lr-divider"/><b>Skill Recorder</b>
        <span className="lr-test">{t('Thử nghiệm','Test')}</span>
        <div className="lr-header-end">
          {!recording&&<a className="lr-agents" href={'/?view=agents&lang='+language}><ArrowLeft/>{t('Về Agent','Agents')}</a>}
          <button disabled={s.voice.enabled} aria-label={vi?'English':'Tiếng Việt'} onClick={()=>setLanguage(vi?'en':'vi')}>{vi?'EN':'VI'}</button>
        </div>
      </div>
    </header>
    <div className="lr-layout">
      <div className="lr-left">
        <nav aria-label={t('Công cụ','Tools')}>
          {nav('home',t('Ghi thao tác','Record'),<CircleDot/>)}
          {nav('browser',t('Agent web','Browser agents'),<Puzzle/>)}
          {nav('journal',t('Việc lặp lại','Patterns'),<Repeat2/>)}
          {nav('catalog',t('Nguồn và skill','Sources'),<Database/>)}
          {s.draft&&nav('proposal',t('Bản nháp','Draft'),<NotebookPen/>)}
          {s.job&&!s.previousChanged&&nav('review',t('Duyệt','Review'),<FileStack/>)}
        </nav>
        {s.error && <div className="lr-error" role="alert">{s.error}
          {s.stale&&<button onClick={()=>location.reload()}><RefreshCcw/>{t('Tải lại','Reload')}</button>}</div>}
        <main aria-busy={s.busy}>
          {mode!=='home'&&!recording&&<button className="lr-back lr-subtle" disabled={s.busy} onClick={()=>s.go('home')}>
            <ChevronLeft/>{t('Ghi mới','New recording')}</button>}
          {mode==='browser'?<BrowserAgents link={extension}/>:<Content studio={s}/>}
          {(mode==='home'||(mode==='review'&&s.job?.result?.receipt))&&
            <BrowserShortcut link={extension} open={()=>s.go('browser')}/>}
        </main>
        {!recording&&<footer className="lr-links">
          <a href={'/?view=recorder&sheet=incidents&lang='+language} target="_blank" rel="noopener noreferrer">
            <BookOpen/>{t('Mở bảng mẫu ở tab khác','Open practice in a new tab')}<ArrowUpRight/></a>
          <a href={'/?view=recorder&recipe=invoice&lang='+language}>
            <AudioLines/>{t('Bài hướng dẫn hóa đơn','Guided invoice exercise')}<ArrowUpRight/></a>
        </footer>}
      </div>
      <Assistant studio={s} extension={extension.status}/>
    </div>
  </>
}

function Entry() {
  const [context,load]=useState<Context>()
  const [failed,fail]=useState(false)
  const {t}=useLanguage()
  const standalone=new URLSearchParams(location.search).has('sheet')
  useEffect(()=>{
    const task=new AbortController()
    void request<Context>('learn/context',undefined,task.signal).then(load).catch(()=>{
      if(!task.signal.aborted)fail(true)
    })
    return ()=>task.abort()
  },[])
  return <div className="lr-app">
    {context?(standalone?<Practice context={context}/>:<Studio context={context}/>):<div className="lr-empty">
      <Wordmark/>{failed?<><p role="alert">{t('Chưa đọc được knowledge graph.','Cannot read the knowledge graph.')}</p>
        <button onClick={()=>location.reload()}>{t('Thử lại','Retry')}</button></>:
        <p role="status"><LoaderCircle className="lr-spin"/>{t('Đang đọc graph và skill…','Reading graph and skills…')}</p>}</div>}
  </div>
}

export function LearningStudio() {
  const demo=new URLSearchParams(location.search).get('demo')==='dispatch'
  return <LanguageProvider>{demo?<div className="lr-app"><BrowserPractice/></div>:<Entry/>}</LanguageProvider>
}
