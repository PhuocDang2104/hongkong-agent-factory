import {createElement,useLayoutEffect,useRef,useState,type ReactNode,type ComponentType} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ChevronDown,ExternalLink,LockKeyholeOpen,Maximize,Minimize,
  Plus,RotateCcw,RotateCw,SlidersHorizontal,X} from 'lucide-react'
import {Pip} from './Pip'
import {useLanguage} from '../../language'
import './workspace.css'

type FrameProps<Tab extends string>={
  apps:readonly Tab[];current:Tab;target?:string;icons:Record<Tab,ComponentType>
  title:(app:Tab)=>string;name:(app:Tab)=>string;url:(app:Tab)=>string;invalidAddress:string
  go:(app:Tab)=>void;pause:()=>void;ask:()=>void;restart:()=>void
  pane?:Tab;panes?:readonly Tab[];detach?:(app:Tab)=>string;returnLink?:ReactNode
  watching:boolean;complete:boolean;busy:boolean;planning?:boolean
  nav?:ReactNode;children:ReactNode;overlay?:ReactNode;epoch?:number
}

// Both walkthroughs use this browser. The selected scenario supplies only its applications and state.
export function BrowserFrame<Tab extends string>({apps,current,target,icons,title,name,url,invalidAddress,
  go,pause,ask,restart,pane,panes,detach,returnLink,watching,complete,busy,planning,nav,children,overlay,epoch=0}:FrameProps<Tab>){
  const {t,vi,setLanguage}=useLanguage()
  const [closed,hide]=useState<Tab[]>([])
  const [history,record]=useState<{tabs:Tab[];i:number}>({tabs:[current],i:0})
  const [reload,refresh]=useState(0)
  const [draft,edit]=useState<string>()
  const [full,fullscreen]=useState(!!document.fullscreenElement)
  const picker=useRef<HTMLDetailsElement>(null)
  const address=useRef<HTMLInputElement>(null)
  const visible=pane?[pane]:apps.filter(app=>app===current||app===target||!closed.includes(app))
  const openName=(app:Tab)=>t('Mở tab riêng','Open separate tab')+' · '+name(app)
  const tabIcon=(app:Tab)=>createElement(icons[app])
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
    go(app)
  }
  const close=(app:Tab)=>{
    if(visible.length===1)return
    hide([...closed,app])
    if(app===current)go(visible.find(v=>v!==app)!)
  }
  return <main className="wk-stage" inert={watching}>
    <div className="wk-tabs">
      {!pane&&<details ref={picker} className="wk-picker" onBlur={e=>{
        if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
      }} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false}}>
        <summary aria-label={t('Danh sách tab','Tab list')} onClick={pause}><ChevronDown/></summary>
        <div>{apps.map(app=>{
          return <button key={app} onClick={()=>go(app)}>{tabIcon(app)}{name(app)}<small>{url(app).split('/')[0]}</small></button>
        })}</div>
      </details>}
      {pane?<div className="wk-tab-slot" data-current="true"><span className={'wk-tab wk-'+current}>
        {tabIcon(current)}{name(current)} · {title(current)}</span></div>:
        visible.map(app=><div key={app} className="wk-tab-slot" data-current={current===app} data-open={panes?.includes(app)}>
          <button data-work={app} aria-current={app===current?'page':undefined} className={'wk-tab wk-'+app}
            onClick={()=>go(app)}>{tabIcon(app)}<span>{name(app)}<small> – {title(app)}</small></span></button>
          {detach&&detach(app)&&<a className="wk-pop" title={openName(app)} aria-label={openName(app)} href={detach(app)}
            target="_blank" rel="noopener noreferrer"><ArrowUpRight/></a>}
          {visible.length>1&&<button className="wk-close" disabled={busy} title={t('Đóng tab','Close tab')+' '+name(app)}
            onClick={()=>close(app)}><X/></button>}
        </div>)}
      {!pane&&<button className="wk-plus" title={t('Mở ứng dụng','Open app')} onClick={()=>{
        pause()
        const menu=picker.current
        if(menu){menu.open=true;menu.querySelector('button')?.focus()}
      }}><Plus/></button>}
      <div className="wk-window">
        {returnLink}
        <span>{pane?t('Tab liên kết','Linked tab'):t('Dữ liệu mẫu','Sample data')}</span>
        {!watching&&<button className="wk-ask" aria-label={t('Mở trợ lý','Open assistant')}
          title={t('Hỏi về công việc đang làm','Ask about this work')} disabled={busy||planning}
          onClick={()=>ask()}><Pip motion="idle"/></button>}
        <button className="wk-lang" onClick={()=>setLanguage(vi?'en':'vi')}>{vi?'EN':'VI'}</button>
        {document.fullscreenEnabled&&<button title={t('Toàn màn hình','Full screen')} onClick={()=>{
          void (full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>undefined)
        }}>{full?<Minimize/>:<Maximize/>}</button>}
      </div>
    </div>
    <div className="wk-nav">
      {!pane&&<>
        <button disabled={history.i===0||busy} title={t('Quay lại','Back')} onClick={()=>move(history.i-1)}><ArrowLeft/></button>
        <button disabled={history.i===history.tabs.length-1||busy} title={t('Tiến tới','Forward')} onClick={()=>move(history.i+1)}><ArrowRight/></button>
      </>}
      <button title={t('Tải lại ứng dụng','Reload app')} disabled={busy} onClick={()=>{pause();refresh(n=>n+1)}}><RotateCw/></button>
      <form className="wk-address" onSubmit={e=>{
        e.preventDefault()
        const host=(draft??url(current)).toLowerCase().trim().replace(/^https?:\/\//,'').split('/')[0].replace(/\.atoms\.test$/,'')
        const match=apps.find(app=>app===host||url(app).split('/')[0].replace(/\.atoms\.test$/,'')===host)
        if(match&&!pane){
          address.current?.blur()
          go(match)
        }else if(address.current){
          address.current.setCustomValidity(invalidAddress)
          address.current.reportValidity()
        }
      }}>
        <SlidersHorizontal/><input ref={address} aria-label={t('Địa chỉ mô phỏng','Practice address')} autoComplete="off"
          readOnly={!!pane||busy} value={draft??url(current)} list="wk-addresses" spellCheck={false}
          onFocus={e=>{pause();e.target.select()}} onChange={e=>{e.target.setCustomValidity('');edit(e.target.value)}}
          onBlur={e=>{e.target.setCustomValidity('');edit(undefined)}} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.blur()}}/>
        <datalist id="wk-addresses">{apps.map(app=><option key={app} value={url(app)}/>)}</datalist>
        {!pane&&detach&&detach(current)&&<a href={detach(current)} title={t('Tách tab hiện tại','Detach current app')}
          target="_blank" rel="noopener noreferrer"><ExternalLink/></a>}
      </form>
      {complete&&<div className="wk-unlocked">
        <LockKeyholeOpen/>{t('Tự do khám phá','Free mode')}
      </div>}
      {complete&&!pane&&<button className="wk-restart" onClick={()=>restart()}>
        <RotateCcw/>{t('Xem lại từ đầu','Restart demo')}</button>}
      {nav}
    </div>
    <div className="wk-view" key={epoch+'-'+current+'-'+reload}>{children}</div>
    {overlay}
  </main>
}
