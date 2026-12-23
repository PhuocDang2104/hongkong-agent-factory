import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, CheckCheck, CircleCheck, Inbox, Link2, LockKeyhole, Search, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { localizedPath, useLanguage } from '../language'
import { recorderEnabled } from '../deployment'
import { SymbolIcon } from './SymbolIcon'
import { maskLocal } from './privacy'
import type { Command, Row, Tracker } from './types'

type Props = { state:Tracker; busy:boolean; locked:boolean; onCommand:(c:Command)=>void }
function Links({row}:{row:Row}) {
  const {t} = useLanguage()
  return <div className="sd-sources">
    <h3><Link2/>{row.id} · {row.next}</h3>
    {row.sources.map(s=><a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">
      <span><b>{s.system}</b> · {s.id}<ArrowUpRight/></span>
      <small>{s.summary}</small>
    </a>)}
    <span className="sd-protect"><LockKeyhole/>{t('Chỉ đọc','Read only')}</span>
  </div>
}

export function SheetTable({state,label,action}:{
  state:Pick<Tracker,'rows'|'at'>; label:string; action?:ReactNode
}) {
  const {t,vi} = useLanguage()
  const [query,search] = useState('')
  const [filter,choose] = useState('all')
  const [selected,inspect] = useState('')
  const ready = state.rows.filter(r=>r.ready).length
  const visible = state.rows.filter(r=>(filter === 'all' || r.ready === (filter === 'ready')) &&
    [r.id,r.contract,r.supplier,r.owner,r.status,r.risk].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  return <>
    <header><SymbolIcon id="sheet"/><div>
      <h2>{t('Theo dõi nhà cung cấp','Supplier status')}</h2>
      <small>{new Date(state.at).toLocaleString(vi?'vi-VN':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})} ICT · {label}</small>
    </div>{action}</header>
    <div className="sd-toolbar">
      {([['all',t('Tất cả','All'),state.rows.length],['ready','Ready to sign',ready],['waiting',t('Chờ xử lý','Follow up'),state.rows.length-ready]] as const)
        .map(([key,label,count])=><button key={key} aria-pressed={filter===key} onClick={()=>choose(key)}>{label} <b>{count}</b></button>)}
      <label><Search/><input type="search" aria-label={t('Tìm hồ sơ','Search records')} placeholder={t('Tìm hồ sơ','Search records')} value={query} onChange={e=>search(e.target.value)}/></label>
    </div>
    <div className="sd-grid">
      <table>
        <thead><tr>
          <th>#</th><th>{t('Nhà cung cấp','Supplier')}</th><th>{t('Hợp đồng','Contract')}</th>
          <th>{t('Rủi ro','Risk')}</th><th>{t('Chờ','Waiting')}</th>
          <th>{t('Phụ trách','Owner')}</th><th>{t('Trạng thái','Status')}</th><th>{t('Nguồn','Sources')}</th>
        </tr></thead>
        <tbody>
          {visible.map((r,i)=>{
            const expanded = selected === r.id
            const toggle = ()=>inspect(expanded?'':r.id)
            return <Rows key={r.id} expanded={expanded} row={r}>
              <td>{i+1}</td>
              <td><button onClick={toggle} aria-expanded={expanded}><b>{r.supplier}</b>
                <small data-inactive={!r.active}>{r.active?t('Hoạt động','Active'):t('Ngừng hoạt động','Inactive')}</small></button></td>
              <td><a href={r.sources[0].url} target="_blank" rel="noopener noreferrer">{r.id}<ArrowUpRight/></a><small>{r.contract}</small></td>
              <td>{r.risk}</td><td data-aged={r.days>=30}>{r.days}{t(' ngày','d')}</td><td>{r.owner}</td>
              <td><span className="sd-tag" data-tone={r.ready?'green':r.status==='On hold'?'red':'orange'}>{r.ready&&<Check/>}{r.status}</span></td>
              <td><button aria-label={t('Nguồn của ','Sources for ')+r.id} aria-expanded={expanded} onClick={toggle}><Link2/>{r.sources.length}</button></td>
            </Rows>
          })}
        </tbody>
      </table>
      {!visible.length && <p className="sd-empty">{t('Không tìm thấy hồ sơ.','No matching contracts.')}</p>}
    </div>
  </>
}

export function Sheet({state,busy,locked,onCommand,close}:Props & {close:()=>void}) {
  const {t,language} = useLanguage()
  const review = state.phase === 'review'
  const preview = state.phase === 'preview'
  const draftCount = state.rows.filter(row=>!row.ready && row.days >= state.config.reminderDays && state.config.gmail).length
  const openSample = t('Mở bảng mẫu trong tab mới','Open sample sheet in new tab')
  return <>
    <SheetTable state={state} label={preview?t('Chạy thử','Preview'):t('Đã chạy','Run')}
      action={recorderEnabled && <a className="sd-sample-link" href={localizedPath('/supplier-status-test',language)}
        target="_blank" rel="noopener noreferrer" title={openSample} aria-label={openSample}><ArrowUpRight/></a>}/>
    <footer>
      <span><ShieldCheck/>{t('Xác nhận toàn bộ bảng. Việc ký vẫn do người có thẩm quyền thực hiện.', 'Review covers the full sheet. Signing remains a human decision.')}</span>
      {locked && (preview || review) ? <button className="sd-blue" disabled={busy} onClick={()=>onCommand({action:preview?'run':'review'})}>
        <CheckCheck/>{preview?t('Duyệt và chạy','Approve & run'):draftCount
          ? t('Xác nhận và soạn '+draftCount+' thư','Confirm & draft '+draftCount+' emails')
          : t('Hoàn tất kiểm tra','Finish review')}</button>
        : <button className="sd-alt" onClick={close}>{t('Về Canvas','Back to canvas')}</button>}
    </footer>
  </>
}

function Rows({children,row,expanded}:{children:ReactNode;row:Row;expanded:boolean}) {
  return <>
    <tr data-expanded={expanded}>{children}</tr>
    {expanded && <tr><td colSpan={8}><Links row={row}/></td></tr>}
  </>
}

export function Gmail({state,busy,locked,onCommand}:Props) {
  const {t} = useLanguage()
  const first = state.drafts.find(d=>d.status==='pending'||d.status==='approved') ?? state.drafts[0]
  const [id,select] = useState(first?.id)
  const [edits,write] = useState<Record<string,string>>({})
  const draft = state.drafts.find(d=>d.id===id)
  const row = state.rows.find(r=>r.id===id)
  const labels = {pending:t('Thư nháp','Draft'),approved:t('Đã duyệt','Approved'),rejected:t('Từ chối','Declined'),sent:t('Đã gửi nội bộ','Sent internally')}
  if (!row || !draft) return <div className="sd-pad">{t('Không có thư cần nhắc.', 'No reminders due.')}</div>
  const pending = draft.status==='pending'
  const approved = draft.status==='approved'
  const body = (pending ? edits[id] : undefined) ?? draft.body
  const safe = maskLocal(body)
  return <>
    <header><SymbolIcon id="gmail"/><h2>Gmail</h2><span>{t('Nhắc việc nhà cung cấp','Supplier follow-ups')}</span></header>
    <div className="sd-mail">
      <nav aria-label={t('Thư nhắc','Reminders')}>
        <h3><Inbox/>{t('Thư nhắc','Reminders')} <b>{state.drafts.length}</b></h3>
        {state.drafts.map(d=><button key={d.id} onClick={()=>select(d.id)} aria-pressed={id===d.id}>
          <b>{state.rows.find(r=>r.id===d.id)?.supplier}</b>
          <small>{d.id} · {labels[d.status]}</small>
        </button>)}
      </nav>
      <article key={id}>
        <h3>{draft.subject}</h3>
        <div className="sd-to"><span>{t('Tới','To')}</span><b>{draft.to}</b><LockKeyhole/></div>
        <textarea value={body} aria-label={t('Nội dung thư','Email body')} maxLength={4000} readOnly={!pending||busy||!locked}
          onChange={e=>write({...edits,[id]:e.target.value})} onBlur={()=>{if(pending&&body!==safe) write({...edits,[id]:safe})}}/>
        <details>
          <summary><Link2/>{t('Xem nguồn','Review sources')} · {row.sources.length}</summary>
          <Links row={row}/>
        </details>
        <div className="sd-decisions">
          {(pending || approved) && <button className="sd-alt" disabled={busy||!locked} onClick={()=>onCommand({action:'reject',id})}>
            <Trash2/>{t('Từ chối','Decline')}</button>}
          {pending ? <button disabled={busy||!safe.trim()||!locked} className="sd-blue" onClick={()=>onCommand({action:'approve',id,body:safe})}>
            <Check/>{t('Duyệt thư','Approve draft')}</button>
            : approved ? <button disabled={busy||!locked} className="sd-blue" onClick={()=>onCommand({action:'send',id})}>
              <Send/>{t('Gửi','Send')}</button>
            : <span data-tone={draft.status==='sent'?'green':'red'} className="sd-tag"><CircleCheck/>{labels[draft.status]}</span>}
        </div>
      </article>
    </div>
    <footer><span><LockKeyhole/>{t('Hộp thư nội bộ. Mỗi email cần được duyệt và gửi riêng.', 'Internal outbox only. Approve and send each reminder separately.')}</span></footer>
  </>
}
