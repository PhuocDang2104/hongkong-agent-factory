import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {ArrowRight,CircleAlert,FlaskConical,Hand,LoaderCircle,MessageCircleQuestion,Pause,Play,RotateCcw,
  SkipForward,Volume2,VolumeX} from 'lucide-react'
import {LanguageProvider,useLanguage} from '../../language'
import type {Desk} from './Apps'
import {Browser} from './Browser'
import {Panels,type Panel} from './Panels'
import {Room} from './room'
import {Pointer,usePlayback} from './Playback'
import {another,isApp,money,next,signed} from './model'
import {cue,label} from './story'
import './workspace.css'
import './apps.css'
import './player.css'
import './work.css'

function Caption({s,room,open}:Desk&{open:(p:Panel)=>void}){
  const {t}=useLanguage()
  const story=cue(s,t)
  const op=next(s)
  const finished=s.status==='finished'
  const manual=s.control==='manual'
  const result=s.rows.at(-1)
  const stage=s.issue?'blocked':s.status
  const order=s.source.orders.find(r=>r.code===s.query)
  const name=s.round==='challenge'?t('Thử thách','Challenge'):s.round==='teach'||manual?t('Bạn làm mẫu','Your turn'):
    s.round==='lesson'?t('Làm mẫu','Demonstration'):t('PA chạy lại','Agent replay')
  return <div className="wk-coach">
    <section className={'wk-caption '+stage} aria-live="polite" aria-atomic="true">
      <div><b>{s.issue?t('Đã dừng','Stopped'):finished?t('Đã kiểm tra','Verified'):
        s.control==='pause'?t('Tạm dừng','Paused'):name} · {Math.min(10,s.steps.length+Number(!finished&&!s.issue))}/10</b>
        <strong>{story.title}</strong>
        {finished&&result&&<span>{result.row.invoice} · {signed(result.row.delta)} ₫</span>}
      </div>
      <p>{story.body} {manual&&op&&op!=='another'&&<em>{t('Chọn','Select')} “{label(op,t)}”</em>}</p>
    </section>
    <div className="wk-buffer">{s.steps.includes('read')&&<>
      <span>{s.message.invoice}</span><span>{s.message.code}</span><span>{money(s.message.billed)} ₫</span>
      {order&&s.steps.includes('price')&&<span>PO · {money(order.amount)} ₫</span>}
    </>}</div>
    {s.status==='blocked'&&<button className="wk-primary" onClick={()=>{
      if(s.issue==='network')room.send({kind:'retry'})
      else if(s.issue==='stale')location.reload()
      else if(s.issue==='limit')open('reset')
      else open('challenge')
    }}>{s.issue==='network'?t('Thử lại','Retry'):s.issue==='stale'||s.issue==='limit'?t('Bắt đầu lại','Restart'):
      t('Thay dữ liệu','Edit input')}<ArrowRight/></button>}
    {finished&&another(s)&&<button className="wk-primary" data-work="another" onClick={()=>room.perform('another')}>
      {s.round==='lesson'?t('Giao cho PA','Let PA take over'):t('Hóa đơn tiếp theo','Next invoice')}<ArrowRight/></button>}
  </div>
}

function Experience({s,room}:Desk){
  const {t}=useLanguage()
  const [panel,show]=useState<Panel>()
  const pageTitle=room.pane?label(room.pane,t):!s.guide?label(s.app,t):t('Đối soát hóa đơn','Invoice reconciliation')
  useEffect(()=>{
    document.title=pageTitle+' · ATOMS Workspace'
  },[pageTitle])
  const {audio,toggle,failed,waiting}=usePlayback({s,room},!!panel)
  const op=next(s)
  const manual=s.control==='manual',playing=s.control==='play'&&!!op
  const busy=s.status==='checking'
  const canDrive=s.guide&&(s.status==='working'||op==='another')
  const root=useRef<HTMLDivElement>(null)
  const play=()=>room.send({kind:'control',value:playing?'pause':'play'})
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
      if(!panel&&canDrive&&e.code==='Space'&&!e.repeat){
        e.preventDefault()
        room.send({kind:'control',value:playing?'pause':'play'})
      }
    }
    window.addEventListener('keydown',hotkey)
    return ()=>window.removeEventListener('keydown',hotkey)
  },[room,playing,canDrive,panel])
  const visible=!room.pane||room.pane===s.app
  const target=visible&&op&&!(room.pane&&isApp(op))?op:undefined
  return <div className="wk" ref={root} data-guide={s.guide} data-state={s.status} data-active={s.app} data-control={s.control} data-round={s.round}>
    <Browser s={s} room={room} open={open}/>
    {s.guide&&<>
    {failed&&<div className="wk-notice" role="status">{t('Chưa phát được giọng đọc. Lời hướng dẫn vẫn tiếp tục bằng chữ.',
      'Narration is unavailable. The walkthrough continues with captions.')}</div>}
    <footer className="wk-player">
      <div className="wk-progress"><i style={{width:(s.steps.length*10)+'%'}}/></div>
      <div className="wk-buttons">
          <button className="wk-icon" disabled={busy} aria-label={t('Xem lại từ đầu','Restart walkthrough')} title={t('Xem lại từ đầu','Restart walkthrough')}
            onClick={()=>open('reset')}><RotateCcw/></button>
          <button className="wk-play" aria-label={playing?t('Tạm dừng','Pause'):t('Tiếp tục','Resume')} disabled={!canDrive}
            title={t('Phát hoặc dừng · phím cách','Play or pause · Space')} onClick={play}>
            {busy?<LoaderCircle/>:playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
          {!room.pane&&<button className="wk-icon" disabled={!canDrive} aria-label={t('Bước tiếp theo','Next step')}
            title={t('Bước tiếp theo','Next step')} onClick={()=>{
              room.send({kind:'control',value:'pause'})
              room.advance(room.snapshot().state!.revision)
            }}><SkipForward/></button>}

        {!room.pane&&<button aria-pressed={audio} className="wk-narrate" aria-label={t('Thuyết minh bằng OpenAI','Narrate with OpenAI')}
          title={t('Thuyết minh bằng OpenAI','Narrate with OpenAI')} onClick={toggle}>
          {audio?<Volume2/>:<VolumeX/>}</button>}
        {!room.pane&&<select aria-label={t('Tốc độ','Playback speed')} value={s.speed}
          onChange={e=>room.send({kind:'speed',value:Number(e.target.value)})}>
          {[.75,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
        </select>}
      </div>
      <Caption room={room} s={s} open={open}/>
      <div className="wk-options">
        <button disabled={busy} onClick={()=>open('assistant')}><MessageCircleQuestion/>{t('Hỏi PA','Ask PA')}</button>
        {canDrive&&op!=='another'?<button className="wk-primary" onClick={()=>room.send({kind:'control',value:manual?'play':'manual'})}>
          {manual?<Play/>:<Hand/>}{manual?t('Giao lại cho PA','Let PA continue'):t('Tôi tự làm','Take control')}</button>:
          <button disabled={busy} onClick={()=>open('challenge')}><FlaskConical/>{t('Đổi dữ liệu','Change inputs')}</button>}
      </div>
    </footer>
    <Pointer key={s.epoch} op={target} active={playing&&!panel} person={s.round==='lesson'?t('Mẫu','Demo'):'PA'}/>
    </>}
    {s.guide&&panel&&<Panels panel={panel} waiting={waiting} s={s} room={room} close={()=>show(undefined)}/>}
  </div>
}

function Connect(){
  const {t,language}=useLanguage()
  const [room]=useState(()=>new Room())
  const {state,lost}=useSyncExternalStore(room.subscribe,room.snapshot)
  useEffect(room.start,[room])
  if(lost)return <div className="wk wk-loading" role="alert"><CircleAlert/>
    {t('Đã mất liên kết với cửa sổ chính.','Disconnected from the main workspace.')}
    <a href={'/?view=workspace&lang='+language}>{t('Mở Workspace mới','Open new workspace')}</a></div>
  if(!state)return <div className="wk wk-loading" role="status"><LoaderCircle/>{t('Đang mở bàn làm việc…','Opening workspace…')}</div>
  return <Experience key={String(state.guide)} room={room} s={state}/>
}
export function Workspace(){
  return <LanguageProvider><Connect/></LanguageProvider>
}
