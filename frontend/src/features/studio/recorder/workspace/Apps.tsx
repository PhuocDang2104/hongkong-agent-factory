import {useLayoutEffect,useRef,useState} from 'react'
import {Check,CheckCheck,ChevronDown,Copy,Database,FileText,ChevronRight,Files,MessageSquare,
  PanelRight,Paperclip,Search,SendHorizontal,Sheet,X} from 'lucide-react'
import {useLanguage} from '../../language'
import {money,next,type App} from './model'
import {label} from './story'
import type {Room} from './room'
import {Copyable,CopyButton,Cmd,type Desk} from './Controls'
import {DatabaseApp} from './DatabaseApp'
import {Sheets} from './Sheets'
import {people} from './query'

export type {Desk} from './Controls'
export const icons={messages:MessageSquare,database:Database,sheets:Sheet}
export function SpaceTab({room,app,current,title}:{room:Room;app:App;current:App;title:string}){
  const {t}=useLanguage()
  const Icon=icons[app]
  return <button data-work={app} aria-current={app===current?'page':undefined} className={'wk-tab wk-'+app}
    onClick={()=>room.perform(app)}><Icon/><span>{label(app,t)}<small> – {title}</small></span></button>
}

function Messages({s,room}:Desk){
  const {t}=useLanguage()
  const contacts=[s.message,...s.practice.filter(item=>item.invoice!==s.message.invoice)]
  const m=contacts.find(item=>item.invoice===s.work.thread)??s.message
  const guide=s.guide&&m===s.message&&s.status==='working'
  const journal=s.work.sent.filter(item=>item.thread===m.invoice)
  const scroller=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=scroller.current
    if(box)box.scrollTop=box.scrollHeight
  },[m.invoice,journal.at(-1)?.id])
  const [search,filter]=useState('')
  const [view,select]=useState<'all'|'files'|'saved'>('all')
  const [details,show]=useState(false)
  const [note,write]=useState(()=>s.work.drafts[m.invoice]??'')
  const hour=(at:number)=>new Date(at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
  const person=(po:string)=>people[s.source.orders.find(r=>r.code===po)?.vendor??'']??['Thu Minh','Hà An','TM']
  const [name,supplier,initials]=person(m.code)
  const copied=s.steps.includes('read')
  const time=s.round==='lesson'?'09:12':'09:26'
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const list=contacts.filter(item=>(view!=='saved'||s.rows.some(r=>r.row.invoice===item.invoice))
    &&(person(item.code).join(' ')+' '+item.invoice+' '+item.code+' '+s.work.sent.filter(x=>x.thread===item.invoice).map(x=>x.text).join(' ')).toLowerCase().includes(search.toLowerCase()))
  return <div className="wk-messages">
    <div className="msg-top">
      <b><i className="msg-waffle"/>Messages</b>
      <label><Search/><input type="search" placeholder={t('Tìm người, tin nhắn hoặc mã PO','Search people, messages or PO numbers')}
        aria-label={t('Tìm tin nhắn','Search messages')} value={search} onFocus={pause} onChange={e=>filter(e.target.value)}/></label>
      <div><span>{t('Phòng kế toán','Accounting')}</span><i className="msg-avatar self">AN</i></div>
    </div>
    <div className="msg-side">
      {([['all',MessageSquare,t('Trò chuyện','Chat')],['files',Files,t('Tệp','Files')],['saved',CheckCheck,t('Đã xử lý','Processed')]] as const)
        .map(([v,Icon,title])=><button key={v} aria-pressed={view===v} onClick={()=>{pause();select(v)}}><Icon/>{title}</button>)}
    </div>
    <aside className="msg-list">
      <h2>{view==='files'?t('Tệp đã nhận','Received files'):view==='saved'?t('Đã xử lý','Processed'):t('Trò chuyện','Chat')}
        <button title={t('Tìm trong trò chuyện','Find chats')} onClick={()=>document.querySelector<HTMLInputElement>('.msg-top input')?.focus()}>
          <Search/></button></h2>
      <div><ChevronDown/>{t('Gần đây','Recent')}</div>
      {list.map(item=>{
        const i=contacts.indexOf(item)
        const [who,org,id]=person(item.code)
        const last=s.work.sent.findLast(x=>x.thread===item.invoice)
        const done=s.rows.some(r=>r.row.invoice===item.invoice)
        return <button className="msg-contact" key={item.invoice} aria-current={item===m?'true':undefined} disabled={s.status==='checking'}
          onClick={()=>{
            filter('')
            if(item!==m)room.work({type:'thread',code:item.invoice})
            else {pause();show(view==='files'||!details)}
          }}>
          <i className={'msg-avatar a'+i}>{view==='files'?<FileText/>:id}</i>
          <span><b>{view==='files'?item.invoice+'.pdf':who}</b>
            <time>{last?hour(last.at):!i?time:['09:26','09:03','08:47','08:32','08:10','07:55'][i]}</time>
            <small>{last?t('Bạn','You')+' · '+last.text:org+' · '+item.invoice+' / '+item.code}</small></span>
          {done&&<CheckCheck/>}
        </button>
      })}
      {!list.length&&<p>{t('Chưa có cuộc trò chuyện phù hợp.','No matching conversations.')}</p>}
    </aside>
    <article className="msg-chat">
      <div className="msg-person">
        <i className="msg-avatar">{initials}</i><strong>{name}</strong>
        <button aria-pressed={!details} onClick={()=>show(false)}>{t('Trò chuyện','Chat')}</button>
        <button aria-pressed={details} onClick={()=>{pause();show(true)}}>{t('Đã chia sẻ','Shared')}</button>
        <button title={t('Thông tin hóa đơn','Invoice details')} onClick={()=>{pause();show(!details)}}><PanelRight/></button>
      </div>
      <div className="msg-conversation">
        <div className="msg-log" ref={scroller}>
          <div className="msg-day">{t('Hôm nay','Today')}</div>
          <div className="msg-in"><i className="msg-avatar">{initials}</i>
            <div><small>{name} · {supplier} · {time}</small>
              <p>{t('Chào An, bên mình vừa xuất xong hóa đơn đợt này rồi nhé.','Hi An, we just issued the invoice for this delivery.')}</p>
            </div>
          </div>
          <div className="msg-out"><small>{t('Bạn','You')} · {time}</small>
            <p>{t('Gửi mình mã đơn với tổng tiền để mình đối soát nhé.','Can you send the PO number and total so I can reconcile it?')}</p></div>
          <div className="msg-in"><i className="msg-avatar">{initials}</i>
            <div><small>{name} · {supplier} · {time}</small>
              <div className="msg-bill">
                <p>{t('Đây An nhé, mình gửi kèm bản PDF luôn.','Here you go. I attached the PDF too.')}</p>
                <dl>
                  <div><dt>{t('Số hóa đơn','Invoice ID')}</dt><dd><Copyable data={m.invoice} room={room} op={guide?"read":undefined}>{m.invoice}</Copyable></dd></div>
                  <div><dt>{t('Đơn mua','Order')}</dt><dd><Copyable data={m.code} room={room} op={guide?"read":undefined}>{m.code}</Copyable></dd></div>
                  <div><dt>{t('Tổng tiền','Total')}</dt><dd><Copyable data={String(m.billed)} room={room} op={guide?"read":undefined}>{money(m.billed)} ₫</Copyable></dd></div>
                </dl>
                <button className="msg-attachment" onClick={()=>{pause();show(!details)}}>
                  <FileText/><span>{m.invoice}_{supplier}.pdf<small>PDF · {t('Xem trước','Preview')}</small></span><ChevronRight/>
                </button>
                {s.teaching?.active?<button className="msg-copy" onClick={()=>room.send({kind:'invoice',message:m})}>
                  <Copy/>{t('Sao chép thông tin','Copy details')}</button>:guide?<Cmd room={room} s={s} op="read" style="msg-copy">
                  {copied?<Check/>:<Copy/>}{copied?t('Đã sao chép','Copied'):t('Sao chép thông tin','Copy details')}</Cmd>:
                  <CopyButton style="msg-copy" title={t('Sao chép thông tin','Copy details')} value={[m.invoice,m.code,m.billed].join('\t')}/>}
                {s.guide&&m!==s.message&&<button onClick={()=>room.send({kind:'start',round:'teach',message:m})}>
                  {t('Làm mẫu với hóa đơn này','Teach with this invoice')}</button>}
              </div>
            </div>
          </div>
          {journal.map(item=><div className="msg-out sent" key={item.id}>
            <small>{t('Bạn','You')} · {hour(item.at)} · {t('Đã gửi trong mô phỏng','Sent in simulation')}</small>
            <p>{item.text}</p></div>)}
        </div>
        {details&&<aside className="msg-info">
          <h3>{t('Hóa đơn điện tử','Electronic invoice')}<button onClick={()=>show(false)}><X/></button></h3>
          <small>{t('Chứng từ mô phỏng','Sample document')}</small>
          <strong>{supplier}</strong><p>{m.invoice} · {m.code}</p><hr/>
          <p>{t('Tổng thanh toán','Total due')}</p><strong>{money(m.billed)} ₫</strong>
        </aside>}
      </div>
      <form className="msg-reply" onSubmit={e=>{
        e.preventDefault()
        if(!note.trim())return
        room.work({type:'message',message:{thread:m.invoice,id:crypto.randomUUID(),at:Date.now(),text:note.trim()}})
        write('')
      }}>
        <input maxLength={1000} value={note} onChange={e=>write(e.target.value)} onFocus={pause}
          onBlur={()=>{if(note!==(s.work.drafts[m.invoice]??''))room.work({type:'draft',code:m.invoice,value:note})}}
          aria-label={t('Soạn tin nhắn','Compose message')}
          placeholder={t('Nhập tin nhắn… (chỉ gửi trong mô phỏng)','Message… (simulation only)')}/>
        <button type="button" title={t('Mở tệp','View attachment')} onClick={()=>{pause();show(!details)}}><Paperclip/></button>
        <button type="submit" disabled={!note.trim()} aria-label={t('Gửi tin nhắn','Send message')} title={t('Gửi tin nhắn','Send message')}><SendHorizontal/></button>
      </form>
    </article>
  </div>
}

export function AppBody({s,room,app}:Desk&{app:App}){
  if(app==='messages')return <Messages key={s.work.thread} s={s} room={room}/>
  if(app==='database')return <DatabaseApp s={s} room={room}/>
  return <Sheets s={s} room={room}/>
}
