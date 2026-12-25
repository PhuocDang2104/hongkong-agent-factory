import {useState} from 'react'
import {ArrowDownWideNarrow, Check, ExternalLink, FileSpreadsheet, ListFilter, Plus, Search} from 'lucide-react'
import {useLanguage} from '../../language'
import type {CaseRow,SourceApp} from './types'

const links:Record<string,[SourceApp,string]>={
  'SAP Ariba':['ariba','Ariba'],'Risk platform':['risk','Risk'],'Supplier register':['suppliers','VN'],'Teams inbox':['teams','Teams'],
}
type Props={
  rows:CaseRow[];selected:string;select:(id:string)=>void;insert?:string
  visit:(app:SourceApp,id:string)=>void;review?:()=>void;busy:boolean;preview:boolean
}

export function StatusSheet({rows, selected, select, visit, review, busy, insert, preview}:Props){
  const {t}=useLanguage()
  const [query,search]=useState('')
  const [filter,set]=useState('all')
  const [asc,reverse]=useState(false)
  const active=rows.find(row=>row.id===selected)??rows[0]
  const visible=rows.filter(row=>{
    if(filter==='ready'&&!row.ready || filter==='waiting'&&row.ready || filter==='eligible'&&!row.eligible)return false
    return [row.supplier,row.id,row.vendorId,row.owner,row.title,row.status].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  if(asc)visible.reverse()
  const count=rows.filter(row=>row.eligible).length
  const ready=rows.filter(row=>row.ready).length
  return <section className="sr-sheet" aria-label="Status sheet">
    <header>
      <FileSpreadsheet size={32} color="#13814b"/>
      <div><strong>Supplier Status Tracker</strong>
        <small>{preview?t('Bản xem trước','Preview'):t('Mua sắm','Procurement')} · {rows.length} {t('hợp đồng','contracts')} · {ready} {t('có thể trình ký','ready to sign')}</small></div>
      {review&&<button className="sr-main" disabled={busy} onClick={review}><Check size={16}/>{t('Xác nhận và soạn nháp','Confirm & draft')}</button>}
    </header>
    <div className="sr-formula">
      <label><Search size={15}/><input type="search" value={query} placeholder={t('Tìm trong bảng','Find in sheet')}
        aria-label={t('Tìm trong bảng','Find in sheet')} onChange={e=>search(e.target.value)}/></label>
      <ListFilter size={16}/>
      <select value={filter} onChange={e=>set(e.target.value)} aria-label={t('Lọc trạng thái','Filter status')}>
        <option value="all">{t('Tất cả','All contracts')} ({rows.length})</option>
        <option value="ready">{t('Có thể trình ký','Ready to sign')} ({ready})</option>
        <option value="waiting">{t('Đang chờ','Waiting')} ({rows.length-ready})</option>
        <option value="eligible">{t('Cần nhắc','Needs reminder')} ({count})</option>
      </select>
      {review&&<span>{t('Duyệt cả '+rows.length+' hợp đồng, kể cả dòng ẩn. Sẽ tạo '+count+' nháp.',
        'Review all '+rows.length+' contracts including hidden rows. Creates '+count+' drafts.')}</span>}
    </div>
    <div className="sr-grid">
      <table><thead>
        <tr aria-hidden="true"><th/>{'ABCDEFGHI'.split('').map(x=><th key={x}>{x}</th>)}</tr>
        <tr><th>1</th><th>{t('Hợp đồng','Contract')}</th><th>{t('Nhà cung cấp','Supplier')}</th>
          <th aria-sort={asc?'ascending':'descending'}><button onClick={()=>reverse(!asc)}>{t('Ngày chờ','Days')} <ArrowDownWideNarrow size={14}/></button></th>
          <th>Ariba</th><th>Risk</th><th>{t('Trạng thái','Status')}</th><th>{t('Phụ trách','Owner')}</th>
          <th>{t('Nguồn','Sources')}</th><th>Teams</th></tr>
      </thead>
      <tbody>{visible.map((row,i)=><tr data-row={row.id} key={row.id} data-active={active===row}>
        <th>{i+2}</th><td><button onClick={()=>select(row.id)}>{row.id}</button><small>{row.title}</small></td>
        <td>{row.supplier}<small>{row.vendorId} · {row.active?'Active':'Inactive'}</small></td>
        <td>{row.days}</td><td>{row.stage}</td>
        <td>{row.riskHistory.length>0?'v'+row.riskHistory.at(-1)?.version+' · ':''}{row.risk}</td>
        <td data-result={row.id}><span data-ready={row.ready}>{row.status}</span></td>
        <td>{row.ownerName}<small>{row.owner.split(' · ')[1]}</small></td>
        <td><div>{row.sources.map(source=>links[source.system]&&<button key={source.id} title={source.system+' · '+source.id}
          aria-label={source.system+' · '+row.id} onClick={()=>visit(links[source.system][0],row.id)}>{links[source.system][1]}<ExternalLink size={10}/></button>)}</div></td>
        <td>{row.thread}</td>
      </tr>)}
      {insert&&<tr><th>{visible.length+2}</th><td colSpan={9}><span data-insert><Plus size={16}/>{insert}</span></td></tr>}
      {!visible.length&&!insert&&<tr><td colSpan={10}>{t('Không có hợp đồng phù hợp.','No matching contracts.')}</td></tr>}
      </tbody></table>
    </div>
    <footer><strong>Status sheet</strong>
      {active&&visible.includes(active)&&<span>{active.id} · {active.next} · {active.ownerName}</span>}
      <small>{visible.length}/{rows.length}</small>
    </footer>
  </section>
}
