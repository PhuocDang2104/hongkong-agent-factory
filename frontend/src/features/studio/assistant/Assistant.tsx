import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Activity,ArrowLeft,ArrowUpRight,Bot,CircleDot,Database,FileVideo,LogIn,MessageCircle,
  MonitorUp,Moon,MousePointer2,Play,Plus,Puzzle,Repeat2,Settings2,Sun} from 'lucide-react'
import {LanguageProvider,LanguageSwitch,useLanguage} from '../language'
import {recorderEnabled,recorderWorkspaceEnabled} from '../deployment'
import {preference,savePreference} from '../preference'
import {Wordmark} from '../Brand'
import {SharedAssistant} from '../SharedAssistant'
import {employeeSession,staff} from '../employee'
import {Pip} from '../recorder/workspace/Pip'
import {sameRevision} from '../recorder/learn/contracts'
import {detail,draftCanvas,home,library,openTool,workspace,type Library} from './agents'
import {ActivityList,AgentList,Recent} from './Library'
import {AgentCanvas} from './AgentCanvas'
import './assistant.css'

type Tab='home'|'agents'|'activity'

function Menu({label,icon,children,side='right'}:{label:string;icon:ReactNode;children:ReactNode;side?:'left'|'right'}){
  const ref=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    function outside(e:Event){
      const menu=ref.current
      if(menu?.open&&!menu.contains(e.target as Node))menu.open=false
    }
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[])
  return <details className="pa-menu" data-side={side} ref={ref}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false}}
    onKeyDown={e=>{if(e.key==='Escape'&&ref.current){
      ref.current.open=false;ref.current.querySelector('summary')?.focus()
    }}}>
    <summary title={label} aria-label={label}>{icon}</summary>
    <div className="pa-menu-list">{children}</div>
  </details>
}

function Settings(){
  const {language,t}=useLanguage()
  const role=employeeSession()
  return <Menu icon={<Settings2/>} label={t('Cài đặt và công cụ','Settings and tools')}>
    <strong>{role?staff[role].name:t('Phiên khách','Guest session')}</strong>
    {recorderEnabled&&<>
      <a href={openTool(language,'catalog')}><Database/>{t('Nguồn và kỹ năng','Sources and skills')}</a>
      <a href={openTool(language,'browser')}><Puzzle/>{t('Tiện ích trình duyệt','Browser extension')}</a>
      <a href={openTool(language,'journal')}><Repeat2/>{t('Việc lặp lại','Recurring tasks')}</a>
    </>}
    <hr/>
    {role?<a href={'/?view=settings&from=pa&lang='+language}><Settings2/>{t('Tài khoản','Account')}</a>:
      <a href={'/login?lang='+language}><LogIn/>{t('Đăng nhập','Sign in')}</a>}
  </Menu>
}

function Header({tab,dark,toggleTheme}:{tab:Tab;dark:boolean;toggleTheme:()=>void}){
  const {language,t}=useLanguage()
  const themeLabel=dark?t('Chế độ sáng','Light mode'):t('Chế độ tối','Dark mode')
  const studio=t('Mở Studio','Open Studio')
  return <header className="pa-top">
    <div className="pa-top-start">
      <a className="pa-brand" href={'/?lang='+language} aria-label={t('Trang giới thiệu ATOMS','ATOMS landing page')}><Wordmark/></a>
      <a className="pa-studio" href={'/?view=agents&mode=2d&lang='+language} aria-label={studio} title={studio}>
        <ArrowLeft/>Studio
      </a>
    </div>
    {recorderWorkspaceEnabled&&<nav aria-label={t('Điều hướng chính','Main navigation')}>
      {([['home',MessageCircle,t('Trợ lý','Assistant')],['agents',Bot,t('Agent của tôi','My agents')],
        ['activity',Activity,t('Hoạt động','Activity')]] as const).map(([id,Icon,text])=>
        <a key={id} href={home(language,id)} aria-current={id===tab?'page':undefined}><Icon/>{text}</a>)}
    </nav>}
    <div className="pa-top-tools">
      <LanguageSwitch compact/>
      <button type="button" className="pa-theme" aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
        {dark?<Sun/>:<Moon/>}
      </button>
      <Settings/>
    </div>
  </header>
}

function Welcome(){
  const {t}=useLanguage()
  return <div className="pa-greeting">
    <Pip motion="idle"/>
    <h1>{t('Hôm nay bạn muốn làm gì?','What would you like to do today?')}</h1>
  </div>
}

function Shortcuts(){
  const {t,language}=useLanguage()
  if(!recorderWorkspaceEnabled)return <div className="pa-shortcuts">
    <a href={'/?view=canvas&lang='+language} aria-label={t('Mở Query','Open Query')}>
      <i><MessageCircle/></i>
      <span><b>{t('Mở Query','Open Query')}</b><small>{t('Tự viết yêu cầu trong dự án mới','Start a blank project in Studio')}</small></span>
      <ArrowUpRight/>
    </a>
    {recorderEnabled?<a href={'/?view=recorder&lang='+language}>
      <i><MonitorUp/></i>
      <span><b>Skill Recorder</b><small>{t('Dạy agent bằng thao tác mẫu','Teach an agent by example')}</small></span>
      <ArrowUpRight/>
    </a>:<a href={'/?view=skills&lang='+language}>
      <i><Puzzle/></i>
      <span><b>{t('Kỹ năng và công cụ','Skills and tools')}</b><small>{t('Chọn kỹ năng cho agent','Choose skills for your agent')}</small></span>
      <ArrowUpRight/>
    </a>}
  </div>
  return <div className="pa-shortcuts">
    <a className="pa-demo" href={workspace(language)}>
      <i><Play fill="currentColor"/></i>
      <span><b>{t('Xem demo','Watch demo')}</b><small>{t('Đối soát hóa đơn · khoảng 1 phút','Invoice reconciliation · about 1 min')}</small></span>
      <ArrowUpRight/>
    </a>
    <a className="pa-teach" href={workspace(language,'teach')}>
      <i><MousePointer2 fill="currentColor"/><CircleDot/></i>
      <span><b>{t('Dạy bằng thao tác','Teach by doing')}</b><small>{t('Làm mẫu trong Workspace trống','Demonstrate in a blank Workspace')}</small></span>
      <ArrowUpRight/>
    </a>
  </div>
}

function TeachMenu(){
  const {language,t}=useLanguage()
  return <Menu label={t('Thêm cách làm mẫu','More ways to teach')} icon={<Plus/>} side="left">
    <a href={openTool(language,'capture')}><MonitorUp/>{t('Ghi màn hình','Record screen')}</a>
    <a href={openTool(language,'video')}><FileVideo/>{t('Dùng video có sẵn','Use a video')}</a>
    <a href={openTool(language,'browser')}><Puzzle/>{t('Ghi bằng tiện ích','Record with extension')}</a>
    <a href={openTool(language,'catalog')}><Database/>{t('Xem nguồn dữ liệu','See data sources')}</a>
  </Menu>
}

function Hub({tab}:{tab:Tab}){
  const {language,t}=useLanguage()
  const [dark,setDark]=useState(()=>preference('theme')==='dark')
  function toggleTheme(){
    setDark(!dark)
    savePreference('theme',dark?'light':'dark')
  }
  useEffect(()=>{
    const sync=()=>setDark(preference('theme')==='dark')
    window.addEventListener('pageshow',sync)
    window.addEventListener('storage',sync)
    return ()=>{window.removeEventListener('pageshow',sync);window.removeEventListener('storage',sync)}
  },[])
  const [data,set]=useState<Library>()
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    // Saved Recorder agents and their activity exist only in the isolated workspace.
    if(!recorderWorkspaceEnabled)return
    let controller:AbortController|undefined
    function refresh(){
      if(document.hidden)return
      controller?.abort()
      controller=new AbortController()
      const {signal}=controller
      void library(signal).then(value=>{if(!signal.aborted){set(value);fail(false)}})
        .catch(()=>{if(!signal.aborted)fail(true)})
    }
    refresh()
    const revisit=(e:PageTransitionEvent)=>{if(e.persisted)refresh()}
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('pageshow',revisit)
    return ()=>{controller?.abort();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pageshow',revisit)}
  },[attempt,tab])
  useEffect(()=>{
    document.title=({home:t('Trợ lý','Assistant'),agents:t('Agent của tôi','My agents'),activity:t('Hoạt động','Activity')})[tab]+' · ATOMS'
  },[tab,language])
  const draft=data?.draft
  const applied=draft?.ready&&data?.agents.find(a=>sameRevision(a.fromDraft,draft))
  const active=applied?null:draft
  const resume=draft?.ready?{draft,saved:!!applied,href:applied?detail(language,applied.id):draftCanvas(language,draft)}:undefined
  const issue=failed?<div className="pa-load-error" role="alert">
    {t('Chưa tải được danh sách agent.','Cannot load your agents yet.')}
    <button onClick={()=>retry(n=>n+1)}>{t('Thử lại','Retry')}</button></div>:null
  return <div className="pa-shell ag-ui" data-tab={tab} data-theme={dark?'dark':'light'}>
    <Header tab={tab} dark={dark} toggleTheme={toggleTheme}/>
    {tab==='home'?<main className="pa-desk">
      <SharedAssistant view={{page:'assistant',section:t('Trang trợ lý','Assistant home')}}
        context={t('Trợ lý','Assistant')} adopt={next=>location.assign(recorderWorkspaceEnabled
          ?draftCanvas(language,next):openTool(language,'proposal'))}
        hub={{resume,greeting:<Welcome/>,shortcuts:<Shortcuts/>,tools:recorderWorkspaceEnabled&&<TeachMenu/>,
          recent:recorderWorkspaceEnabled&&<>{issue}<Recent data={data} draft={active}/></>}}/>
    </main>:<main className="pa-listing">
      {issue}
      {data?(tab==='agents'?<AgentList data={data} draft={active}/>:<ActivityList data={data}/>):
        !failed&&<p role="status">{t('Đang mở…','Opening…')}</p>}
    </main>}
  </div>
}

export function Assistant(){
  if(!recorderWorkspaceEnabled)return <LanguageProvider><Hub tab="home"/></LanguageProvider>
  const params=new URLSearchParams(location.search)
  const id=params.get('agent')
  const tab=params.get('tab')
  return <LanguageProvider>
    {id||params.has('draft')?<AgentCanvas id={id} receipt={params.get('run')}/>:
      <Hub tab={tab==='agents'||tab==='activity'?tab:'home'}/>}
  </LanguageProvider>
}
