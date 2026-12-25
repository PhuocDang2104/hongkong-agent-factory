import {Check, FilePenLine, Inbox, Send, Trash2} from 'lucide-react'
import {useLanguage} from '../../language'
import {SymbolIcon} from '../../supplier/SymbolIcon'
import type {Draft} from '../../supplier/types'
import type {CaseRow} from './types'

type Props={
  drafts:Draft[];rows:CaseRow[];selected:string;select:(id:string)=>void;busy:boolean
  edits:Record<string,string>;edit:(text:string,id:string)=>void
  decide:(action:'approve'|'send'|'reject',id:string,body?:string)=>void
  sheet:()=>void
}

export function Mail({drafts,rows,selected,select,edits,edit,decide,busy,sheet}:Props){
  const {t}=useLanguage()
  const active=drafts.find(d=>d.id===selected)??drafts[0]
  const row=rows.find(r=>r.id===active?.id)
  const labels={pending:t('Chờ duyệt','Pending'),approved:t('Đã duyệt','Approved'),sent:t('Đã gửi nội bộ','Sent internally'),rejected:t('Đã từ chối','Rejected')}
  const count=(state:Draft['status'])=>drafts.filter(d=>d.status===state).length
  const text=active?.status==='pending'?(edits[active.id]??active.body):active?.body
  return <section className="sr-mail" aria-label="Gmail">
    <header><SymbolIcon id="gmail"/><strong>Gmail</strong><span>{t('Chỉ gửi vào hộp thư nội bộ giả lập','Delivery to the simulated local outbox only')}</span></header>
    <aside>
      <strong><FilePenLine size={17}/>{t('Thư nháp','Drafts')} ({drafts.length})</strong>
      {drafts.map(d=><button key={d.id} disabled={busy} onClick={()=>select(d.id)} aria-pressed={active===d}>
        <b>{d.id}</b><span data-status={d.status}>{labels[d.status]}</span><small>{d.subject.replace(d.id+' · ','')}</small>
      </button>)}
    </aside>
    {active&&row?<article>
      <h2>{active.subject}</h2>
      <div><span>{t('Đến','To')}</span> {row.owner} &lt;{active.to}&gt;</div>
      <label>{t('Nội dung','Message')}
        <textarea readOnly={active.status!=='pending'||busy} maxLength={4000} value={text} onChange={e=>edit(e.target.value,active.id)}/>
      </label>
      <footer>
        {active.status==='pending'&&<button className="sr-main" disabled={busy||!text.trim()} onClick={()=>decide('approve',active.id,text)}>
          <Check size={17}/>{t('Duyệt thư','Approve draft')}</button>}
        {active.status==='approved'&&<button className="sr-main" disabled={busy} onClick={()=>decide('send',active.id)}>
          <Send size={16}/>{t('Gửi nội bộ','Send')}</button>}
        {['approved','pending'].includes(active.status)?<button disabled={busy} onClick={()=>decide('reject',active.id)}>
          <Trash2 size={15}/>{t('Từ chối','Reject')}</button>:<b>{labels[active.status]}</b>}
        <button disabled={busy} onClick={sheet}>{t('Xem bảng','View sheet')}</button>
      </footer>
    </article>:<article><Inbox/><p>{t('Duyệt bảng để tạo thư nháp cho các hồ sơ cần nhắc.', 'Review the status sheet to prepare reminders.')}</p>
      <button className="sr-main" onClick={sheet}>Status sheet</button></article>}
    <footer role="status">{(['pending','approved','sent','rejected'] as const).map(key=><span key={key}>{labels[key]} <b>{count(key)}</b></span>)}</footer>
  </section>
}
