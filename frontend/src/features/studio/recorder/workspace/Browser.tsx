import {useState,type ReactNode} from 'react'
import {home,detail} from '../../assistant/agents'
import {TeachingHint,TeachingTools} from './TeachingTools'
import {symbol} from '../../Brand'
import {useLanguage} from '../../language'
import {apps,demoCanvas,next,type App} from './model'
import {DemoComplete} from './WalkthroughIntro'
import {AppBody,icons,type Desk} from './Apps'
import {BrowserFrame} from './BrowserFrame'
import type {Panel} from './Panels'
import {label} from './story'

type Props=Desk&{open:(p:Panel)=>void;children?:ReactNode}
export function Browser({s,room,open,children}:Props){
  const {language,t}=useLanguage()
  const current=room.pane??s.app
  const [dismissed,dismiss]=useState(false)
  const canvas=!room.pane&&!dismissed&&demoCanvas(s,language)
  const busy=s.status==='checking'
  const {loadingGuide,savingFailed,failed,panes,single}=room.snapshot()
  const sheet=s.work.sheet==='blank'?'Sheet1':t('Đối soát hóa đơn','Invoice ledger')
  const title={messages:t('Tin nhắn','Chat'),database:s.work.db.table,sheets:s.work.title||sheet}
  const paths={messages:'chat/'+(s.work.thread||s.message.invoice).toLowerCase(),database:'finance/public/'+s.work.db.table,sheets:'workbooks/'+s.work.sheet}
  const url=(app:App)=>app+'.atoms.test/'+paths[app]
  return <BrowserFrame<App> apps={apps} current={current} target={next(s)} icons={icons} name={app=>label(app,t)}
    title={app=>title[app]} url={url} invalidAddress={t('Chọn messages, database hoặc sheets.','Choose messages, database or sheets.')}
    go={app=>room.perform(app)} pause={()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}}
    ask={()=>open('assistant')} restart={()=>open('reset')} pane={room.pane} panes={panes} detach={single?undefined:app=>room.url(app)}
    watching={s.demo==='watching'} complete={s.demo==='complete'} busy={busy} planning={s.status==='planning'} epoch={s.epoch}
    returnLink={(s.agentId||s.teaching||!room.scratch)&&<a className="wk-return" href={s.agentId?detail(language,s.agentId):home(language)}
          aria-label={s.agentId?t('Về agent','Back to agent'):t('Về trợ lý','Back to assistant')}>
          <img src={symbol} alt=""/>{s.agentId?t('Về agent','Back to agent'):t('Trợ lý','Assistant')}</a>}
    nav={<>
      {children}
      {(failed||savingFailed)&&<span className="wk-warning" role="alert">{savingFailed?t('Chưa lưu vào phiên','Session storage unavailable'):
        t('Chưa kết nối được PA','PA unavailable')}</span>}
      {s.teaching&&<TeachingTools s={s} room={room} open={open}/>}
      {!room.pane&&!s.teaching&&!s.guide&&<button className="wk-practice" onClick={room.togglePractice} disabled={loadingGuide||busy}>
        {loadingGuide?t('Đang mở…','Loading…'):t('Thực hành có hướng dẫn','Guided practice')}</button>}
    </>}
    overlay={canvas&&s.plan?.row&&<DemoComplete row={s.plan.row} href={canvas} close={()=>{
      dismiss(true)
      requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.wk-player .guide-home')?.focus({preventScroll:true}))
    }}/>}>
    <AppBody s={s} room={room} app={current}/>
    {s.teaching&&<TeachingHint s={s} room={room}/>}
  </BrowserFrame>
}
