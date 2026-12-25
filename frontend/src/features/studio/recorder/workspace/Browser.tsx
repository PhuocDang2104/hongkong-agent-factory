import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,Check,ChevronDown,ExternalLink,LockKeyholeOpen,Maximize,Minimize,
  Plus,RotateCcw,RotateCw,SlidersHorizontal,X} from 'lucide-react'
import {home,detail} from '../../assistant/agents'
import {Pip} from './Pip'
import {TeachingHint,TeachingTools} from './TeachingTools'
import {symbol} from '../../Brand'
import {useLanguage} from '../../language'
import {apps,isApp,next,type App} from './model'
import {AppBody,SpaceTab,icons,type Desk} from './Apps'
import type {Panel} from './Panels'
import {label} from './story'

type Props=Desk&{open:(p:Panel)=>void;children?:ReactNode}
export function Browser({s,room,open,children}:Props){
  const {language,vi,setLanguage,t}=useLanguage()
  const current=room.pane??s.app
  const [closed,hide]=useState<App[]>([])
  const [history,record]=useState<{tabs:App[];i:number}>({tabs:[current],i:0})
  const [reload,refresh]=useState(0)
  const [draft,edit]=useState<string>()
  const [full,fullscreen]=useState(!!document.fullscreenElement)
  const [welcome,showWelcome]=useState(s.demo==='complete'&&!room.pane)
  useEffect(()=>{
    if(!welcome)return
    const timer=window.setTimeout(()=>showWelcome(false),8000)
    return ()=>window.clearTimeout(timer)
  },[welcome])
  const dismiss=welcome?()=>showWelcome(false):undefined
  const picker=useRef<HTMLDetailsElement>(null)
  const address=useRef<HTMLInputElement>(null)
  const busy=s.status==='checking'
  const target=next(s)
  const {loadingGuide,savingFailed,failed}=room.snapshot()
  const sheet=s.work.sheet==='blank'?'Sheet1':t('Đối soát hóa đơn','Invoice ledger')
  const title={messages:t('Tin nhắn','Chat'),database:s.work.db.table,sheets:s.work.title||sheet}
  const paths={messages:'chat/'+(s.work.thread||s.message.invoice).toLowerCase(),database:'finance/public/'+s.work.db.table,sheets:'workbooks/'+s.work.sheet}
  const url=(app:App)=>app+'.atoms.test/'+paths[app]
  const openName=(app:App)=>t('Mở tab riêng','Open separate tab')+' · '+label(app,t)
  const visible=room.pane?[room.pane]:apps.filter(app=>app===current||app===target||!closed.includes(app))
  const Icon=icons[current]
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  useLayoutEffect(()=>{
    function update(){fullscreen(!!document.fullscreenElement)}
    document.addEventListener('fullscreenchange',update)
    return ()=>document.removeEventListener('fullscreenchange',update)
  },[])
  useLayoutEffect(()=>{
    // Keep a local browser history, including switches performed by the guided replay.
    if(history.tabs[history.i]!==current){
      const tabs=[...history.tabs.slice(0,history.i+1),current].slice(-50)
      record({tabs,i:tabs.length-1})
    }
    if(closed.includes(current))hide(closed.filter(app=>app!==current))
    if(picker.current)picker.current.open=false
  },[current,history,closed])
  const move=(i:number)=>{
    const app=history.tabs[i]
    if(!app)return
    record({...history,i})
    room.perform(app)
  }
  const close=(app:App)=>{
    if(visible.length===1)return
    hide([...closed,app])
    if(app===current)room.perform(visible.find(v=>v!==app)!)
  }
  return <main className="wk-stage" inert={s.demo==='watching'} onPointerDownCapture={dismiss} onKeyDownCapture={dismiss} onWheelCapture={dismiss}>
    <div className="wk-tabs">
      {!room.pane&&<details ref={picker} className="wk-picker" onBlur={e=>{
        if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
      }} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false}}>
        <summary aria-label={t('Danh sách tab','Tab list')} onClick={pause}><ChevronDown/></summary>
        <div>{apps.map(app=>{
          const AppIcon=icons[app]
          return <button key={app} onClick={()=>room.perform(app)}><AppIcon/>{label(app,t)}<small>{url(app).split('/')[0]}</small></button>
        })}</div>
      </details>}
      {room.pane?<div className="wk-tab-slot" data-current="true"><span className={'wk-tab wk-'+current}>
        <Icon/>{label(current,t)} · {title[current]}</span></div>:
        visible.map(app=><div key={app} className="wk-tab-slot" data-current={current===app} data-open={room.snapshot().panes.includes(app)}>
          <SpaceTab room={room} app={app} current={current} title={title[app]}/>
          {!room.snapshot().single&&<a className="wk-pop" title={openName(app)} aria-label={openName(app)} href={room.url(app)}
            target="_blank" rel="noopener noreferrer"><ArrowUpRight/></a>}
          {visible.length>1&&<button className="wk-close" disabled={busy} title={t('Đóng tab','Close tab')+' '+label(app,t)}
            onClick={()=>close(app)}><X/></button>}
        </div>)}
      {!room.pane&&<button className="wk-plus" title={t('Mở ứng dụng','Open app')} onClick={()=>{
        pause()
        const menu=picker.current
        if(menu){menu.open=true;menu.querySelector('button')?.focus()}
      }}><Plus/></button>}
      <div className="wk-window">
        {(s.agentId||s.teaching||!room.scratch)&&<a className="wk-return" href={s.agentId?detail(language,s.agentId):home(language)}
          aria-label={s.agentId?t('Về agent','Back to agent'):t('Về trợ lý','Back to assistant')}>
          <img src={symbol} alt=""/>{s.agentId?t('Về agent','Back to agent'):t('Trợ lý','Assistant')}</a>}
        <span>{room.pane?t('Tab liên kết','Linked tab'):t('Dữ liệu mẫu','Sample data')}</span>
        {s.demo!=='watching'&&<button className="wk-ask" aria-label={t('Mở trợ lý','Open assistant')}
          title={t('Hỏi về công việc đang làm','Ask about this work')} disabled={busy||s.status==='planning'}
          onClick={()=>open('assistant')}><Pip motion="idle"/></button>}
        <button className="wk-lang" onClick={()=>setLanguage(vi?'en':'vi')}>{vi?'EN':'VI'}</button>
        {document.fullscreenEnabled&&<button title={t('Toàn màn hình','Full screen')} onClick={()=>{
          void (full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>undefined)
        }}>{full?<Minimize/>:<Maximize/>}</button>}
      </div>
    </div>
    <div className="wk-nav">
      {!room.pane&&<>
        <button disabled={history.i===0||busy} title={t('Quay lại','Back')} onClick={()=>move(history.i-1)}><ArrowLeft/></button>
        <button disabled={history.i===history.tabs.length-1||busy} title={t('Tiến tới','Forward')} onClick={()=>move(history.i+1)}><ArrowRight/></button>
      </>}
      <button title={t('Tải lại ứng dụng','Reload app')} disabled={busy} onClick={()=>{pause();refresh(n=>n+1)}}><RotateCw/></button>
      <form className="wk-address" onSubmit={e=>{
        e.preventDefault()
        const host=(draft??url(current)).toLowerCase().trim().replace(/^https?:\/\//,'').split('/')[0].replace(/\.atoms\.test$/,'')
        if(isApp(host)&&!room.pane){
          address.current?.blur()
          room.perform(host)
        }else if(address.current){
          address.current.setCustomValidity(t('Chọn messages, database hoặc sheets.','Choose messages, database or sheets.'))
          address.current.reportValidity()
        }
      }}>
        <SlidersHorizontal/><input ref={address} aria-label={t('Địa chỉ mô phỏng','Practice address')} autoComplete="off"
          readOnly={!!room.pane||busy} value={draft??url(current)} list="wk-addresses" spellCheck={false}
          onFocus={e=>{pause();e.target.select()}} onChange={e=>{e.target.setCustomValidity('');edit(e.target.value)}}
          onBlur={e=>{e.target.setCustomValidity('');edit(undefined)}} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.blur()}}/>
        <datalist id="wk-addresses">{apps.map(app=><option key={app} value={url(app)}/>)}</datalist>
        {!room.pane&&!room.snapshot().single&&<a href={room.url(current)} title={t('Tách tab hiện tại','Detach current app')}
          target="_blank" rel="noopener noreferrer"><ExternalLink/></a>}
      </form>
      {s.demo==='complete'&&<div className="wk-unlocked">
        <LockKeyholeOpen/>{t('Tự do khám phá','Free mode')}
      </div>}
      {s.demo==='complete'&&!room.pane&&<button className="wk-restart" onClick={()=>open('reset')}>
        <RotateCcw/>{t('Xem lại từ đầu','Restart demo')}</button>}
      {children}
      {(failed||savingFailed)&&<span className="wk-warning" role="alert">{savingFailed?t('Chưa lưu vào phiên','Session storage unavailable'):
        t('Chưa kết nối được PA','PA unavailable')}</span>}
      {s.teaching&&<TeachingTools s={s} room={room} open={open}/>}
      {!room.pane&&!s.teaching&&!s.guide&&<button className="wk-practice" onClick={room.togglePractice} disabled={loadingGuide||busy}>
        {loadingGuide?t('Đang mở…','Loading…'):t('Thực hành có hướng dẫn','Guided practice')}</button>}
    </div>
    <div className="wk-view" key={s.epoch+'-'+current+'-'+reload}>
      <AppBody s={s} room={room} app={current}/>
      {s.teaching&&<TeachingHint s={s} room={room}/>}
    </div>
    {welcome&&<div className="wk-welcome" role="status">
      <Check/>
      <div><b>{t('Demo đã kết thúc','Demo complete')}</b>
        <p>{t('Giờ bạn có thể tự do khám phá. Thử sửa một ô hoặc chuyển sang tab khác nhé!',
          'You’re free to explore now. Try editing a cell or switching tabs.')}</p>
      </div>
    </div>}
  </main>
}
