import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {CircleAlert,LoaderCircle} from 'lucide-react'
import {home} from '../../assistant/agents'
import {LanguageProvider,useLanguage} from '../../language'
import {preference} from '../../preference'
import type {Desk} from './Apps'
import {Browser} from './Browser'
import {Panels,type Panel} from './Panels'
import {Room} from './room'
import {Pointer,usePlayback} from './Playback'
import {isApp,next} from './model'
import {Guide} from './Guide'
import {WalkthroughIntro} from './WalkthroughIntro'
import {label} from './story'
import './workspace.css'
import './apps.css'
import './player.css'
import './work.css'
import './teach.css'

function Experience({s,room}:Desk){
  const {t}=useLanguage()
  const [panel,show]=useState<Panel|undefined>(s.agentId&&!room.pane&&!s.rows.length?'challenge':undefined)
  const pageTitle=room.pane?label(room.pane,t):!s.guide?label(s.app,t):t('Đối soát hóa đơn','Invoice reconciliation')
  useEffect(()=>{
    document.title=pageTitle+' · ATOMS Workspace'
  },[pageTitle])
  const [theme]=useState(()=>preference('theme')==='dark'?'dark':'light')
  // An explicit restart gets its own notice. Turning PA back on in free mode stays paused.
  const [seen,acknowledge]=useState(s.control==='play'?null:s.epoch)
  const intro=s.guide&&!room.pane&&s.round==='lesson'&&s.control==='play'&&!s.steps.length&&seen!==s.epoch
  const start=useCallback(()=>acknowledge(s.epoch),[s.epoch])
  const playback=usePlayback({s,room},!!panel||intro)
  const {failed,waiting}=playback
  const op=next(s)
  const playing=s.control==='play'&&!!op
  const busy=s.status==='checking'||s.status==='planning'
  const canDrive=s.guide&&(s.status==='working'||op==='another')
  const root=useRef<HTMLDivElement>(null)
  function open(name:Panel){
    if(busy)return
    if(playing)room.send({kind:'control',value:'pause'})
    show(name)
  }
  useEffect(()=>{
    const main=root.current
    if(!main)return
    function hotkey(e:KeyboardEvent){
      if(e.target instanceof HTMLElement&&e.target.closest('input,button,textarea,select,a,dialog,[contenteditable]'))return
      if(!intro&&!panel&&canDrive&&e.code==='Space'&&!e.repeat){
        e.preventDefault()
        room.send({kind:'control',value:playing?'pause':'play'})
      }
    }
    window.addEventListener('keydown',hotkey)
    return ()=>window.removeEventListener('keydown',hotkey)
  },[room,playing,canDrive,panel,intro])
  const visible=!room.pane||room.pane===s.app
  const target=visible&&op&&!(room.pane&&isApp(op))?op:undefined
  return <div className="wk" ref={root} data-theme={theme} data-guide={s.guide} data-state={s.status} data-active={s.app} data-control={s.control} data-round={s.round} data-model={s.plan?.model} data-plan-id={s.plan?.requestId}
    data-factory-release={s.plan?.factory.release} data-factory-digest={s.plan?.factory.digest}>
    {intro&&<WalkthroughIntro invoice={s.message.invoice} start={start}/>}
    <Browser s={s} room={room} open={open}>
      {s.guide&&<Guide key={s.epoch} s={s} room={room} open={open} playback={playback} target={target}/>}
    </Browser>
    {s.guide&&<>
    {failed&&<div className="wk-notice" role="status">{t('Chưa phát được giọng đọc. Lời hướng dẫn vẫn tiếp tục bằng chữ.',
      'Narration is unavailable. The walkthrough continues with captions.')}</div>}
    {!intro&&target!=='another'&&<Pointer key={s.epoch} op={target} active={playing&&!panel} agent={!!s.plan}/>}
    </>}
    {(s.guide||s.teaching)&&panel&&<Panels panel={panel} waiting={waiting} s={s} room={room} close={()=>show(undefined)}/>}
  </div>
}

function Connect(){
  const {t,language}=useLanguage()
  const [room]=useState(()=>new Room())
  const {state,lost,invalidAgent}=useSyncExternalStore(room.subscribe,room.snapshot)
  useEffect(room.start,[room])
  if(invalidAgent)return <div className="wk wk-loading" role="alert"><CircleAlert/>
    {t('Không mở được lượt chạy. Hãy kiểm tra lại phiên bản agent.','Unable to start this run. Check the agent version.')}
    <a href={home(language,'agents')}>{t('Agent của tôi','My agents')}</a></div>
  if(lost)return <div className="wk wk-loading" role="alert"><CircleAlert/>
    {t('Đã mất liên kết với cửa sổ chính.','Disconnected from the main workspace.')}
    <a href={'/?view=workspace&lang='+language}>{t('Mở Workspace mới','Open new workspace')}</a></div>
  if(!state)return <div className="wk wk-loading" role="status"><LoaderCircle/>{t('Đang mở bàn làm việc…','Opening workspace…')}</div>
  return <Experience key={String(state.guide)} room={room} s={state}/>
}
export function Workspace(){
  return <LanguageProvider><Connect/></LanguageProvider>
}
