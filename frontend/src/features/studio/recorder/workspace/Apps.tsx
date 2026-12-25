import {useState} from 'react'
import {Check,CheckCheck,ChevronRight,Copy,Database,FileText,MessageSquare,Sheet,X} from 'lucide-react'
import {MessageWindow} from './MessageWindow'
import {useLanguage} from '../../language'
import {money,next,type App} from './model'
import {Copyable,CopyButton,Cmd,type Desk} from './Controls'
import {DatabaseApp} from './DatabaseApp'
import {Sheets} from './Sheets'
import {people} from './query'

export type {Desk} from './Controls'
export const icons={messages:MessageSquare,database:Database,sheets:Sheet}
function Messages({s,room}:Desk){
  const {t}=useLanguage()
  const contacts=[s.message,...s.practice.filter(item=>item.invoice!==s.message.invoice)]
  const m=contacts.find(item=>item.invoice===s.work.thread)??s.message
  const guide=s.guide&&m===s.message&&s.status==='working'
  const journal=s.work.sent.filter(item=>item.thread===m.invoice)
  const [search,filter]=useState('')
  const [view,select]=useState<'all'|'files'|'saved'>('all')
  const [details,show]=useState(false)
  const hour=(at:number)=>new Date(at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
  const person=(po:string)=>people[s.source.orders.find(r=>r.code===po)?.vendor??'']??['Thu Minh','Hà An','TM']
  const [name,supplier,initials]=person(m.code)
  const copied=s.steps.includes('read')
  const time=s.round==='lesson'?'09:12':'09:26'
  const pause=()=>{if(s.control==='play'&&next(s))room.send({kind:'control',value:'pause'})}
  const list=contacts.filter(item=>(view!=='saved'||s.rows.some(r=>r.row.invoice===item.invoice))
    &&(person(item.code).join(' ')+' '+item.invoice+' '+item.code+' '+s.work.sent.filter(x=>x.thread===item.invoice).map(x=>x.text).join(' ')).toLowerCase().includes(search.toLowerCase()))
  return <MessageWindow product="Messages" name={name} initials={initials} thread={m.invoice} journal={journal}
    placeholder={t('Tìm người, tin nhắn hoặc mã PO','Search people, messages or PO numbers')}
    department={t('Phòng kế toán','Accounting')} infoLabel={t('Thông tin hóa đơn','Invoice details')}
    view={view} select={select} details={details} show={show} pause={pause} search={search} filter={filter}
    draft={s.work.drafts[m.invoice]??''} saveDraft={value=>room.work({type:'draft',code:m.invoice,value})}
    send={text=>room.work({type:'message',message:{thread:m.invoice,id:crypto.randomUUID(),at:Date.now(),text}})}
    hasContacts={!!list.length} contacts={list.map(item=>{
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
    info={<aside className="msg-info">
          <h3>{t('Hóa đơn điện tử','Electronic invoice')}<button onClick={()=>show(false)}><X/></button></h3>
          <small>{t('Chứng từ mô phỏng','Sample document')}</small>
          <strong>{supplier}</strong><p>{m.invoice} · {m.code}</p><hr/>
          <p>{t('Tổng thanh toán','Total due')}</p><strong>{money(m.billed)} ₫</strong>
        </aside>}>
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
  </MessageWindow>
}

export function AppBody({s,room,app}:Desk&{app:App}){
  if(app==='messages')return <Messages key={s.work.thread} s={s} room={room}/>
  if(app==='database')return <DatabaseApp s={s} room={room}/>
  return <Sheets s={s} room={room}/>
}
