import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {CheckCheck,ChevronDown,Files,MessageSquare,PanelRight,Paperclip,Search,SendHorizontal} from 'lucide-react'
import {useLanguage} from '../../language'

export type MessageView='all'|'files'|'saved'
type Props={
  product:string;placeholder:string;department:string;name:string;initials:string;infoLabel:string
  hasContacts:boolean;contacts:ReactNode;children:ReactNode;info:ReactNode
  view:MessageView;select:(next:MessageView)=>void;details:boolean;show:(yes:boolean)=>void;pause:()=>void
  search:string;filter:(query:string)=>void;thread:string;journal:{id:string;text:string;at:number}[]
  draft:string;saveDraft:(value:string)=>void;send:(message:string)=>void
}

export function MessageWindow({product,placeholder,department,name,initials,infoLabel,contacts,children,info,
  hasContacts,view,select,details,show,pause,search,filter,thread,journal,draft,saveDraft,send}:Props){
  const {t}=useLanguage()
  const scroller=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=scroller.current
    if(box)box.scrollTop=box.scrollHeight
  },[thread,journal.at(-1)?.id])
  const [note,write]=useState(draft)
  const hour=(at:number)=>new Date(at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
  return <div className="wk-messages">
    <div className="msg-top">
      <b><i className="msg-waffle"/>{product}</b>
      <label><Search/><input type="search" placeholder={placeholder}
        aria-label={t('Tìm tin nhắn','Search messages')} value={search} onFocus={pause} onChange={e=>filter(e.target.value)}/></label>
      <div><span>{department}</span><i className="msg-avatar self">AN</i></div>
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
      {contacts}
      {!hasContacts&&<p>{t('Chưa có cuộc trò chuyện phù hợp.','No matching conversations.')}</p>}
    </aside>
    <article className="msg-chat">
      <div className="msg-person">
        <i className="msg-avatar">{initials}</i><strong>{name}</strong>
        <button aria-pressed={!details} onClick={()=>show(false)}>{t('Trò chuyện','Chat')}</button>
        <button aria-pressed={details} onClick={()=>{pause();show(true)}}>{t('Đã chia sẻ','Shared')}</button>
        <button title={infoLabel} onClick={()=>{pause();show(!details)}}><PanelRight/></button>
      </div>
      <div className="msg-conversation">
        <div className="msg-log" ref={scroller}>
          <div className="msg-day">{t('Hôm nay','Today')}</div>
          {children}
          {journal.map(item=><div className="msg-out sent" key={item.id}>
            <small>{t('Bạn','You')} · {hour(item.at)} · {t('Đã gửi trong mô phỏng','Sent in simulation')}</small>
            <p>{item.text}</p></div>)}
        </div>
        {details&&info}
      </div>
      <form className="msg-reply" onSubmit={e=>{
        e.preventDefault()
        if(!note.trim())return
        send(note.trim())
        write('')
      }}>
        <input maxLength={1000} value={note} onChange={e=>write(e.target.value)} onFocus={pause}
          onBlur={()=>{if(note!==draft)saveDraft(note)}}
          aria-label={t('Soạn tin nhắn','Compose message')}
          placeholder={t('Nhập tin nhắn… (chỉ gửi trong mô phỏng)','Message… (simulation only)')}/>
        <button type="button" title={t('Mở tệp','View attachment')} onClick={()=>{pause();show(!details)}}><Paperclip/></button>
        <button type="submit" disabled={!note.trim()} aria-label={t('Gửi tin nhắn','Send message')} title={t('Gửi tin nhắn','Send message')}><SendHorizontal/></button>
      </form>
    </article>
  </div>
}
