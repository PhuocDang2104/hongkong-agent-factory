import {useRef,useState} from 'react'
import {Check,ChevronDown,FileSpreadsheet,FileText,Paperclip,ScanText,X} from 'lucide-react'
import {accepted,DocumentTools,DownloadConversion,readerName,type Reader} from '../documentTools'
import {useLanguage} from '../language'
import {formats,type AttachmentLabel,type useReferences} from './references'
import './intake.css'

type Files=ReturnType<typeof useReferences>
type FileProps={files:Files;disabled:boolean}

export function Attach({files,disabled}:FileProps){
  const {t}=useLanguage()
  const options=useRef<HTMLDialogElement>(null)
  const [reader,choose]=useState<Reader>('default')
  const [opened,show]=useState(false)
  return <>
    <input hidden ref={files.picker} type="file" multiple accept={formats}
      onChange={e=>{void files.attach(Array.from(e.target.files??[]));e.target.value=''}}/>
    <button type="button" className="pip-attach" disabled={disabled||files.items.length>=5}
      aria-label={t('Đính kèm tệp','Attach files')}
      title={t('Thêm tài liệu, bảng tính hoặc ảnh mẫu. Tối đa 5 tệp.','Attach up to 5 sample documents, spreadsheets or images.')}
      onClick={()=>files.picker.current?.click()}><Paperclip aria-hidden="true"/></button>
    <button type="button" className="pip-attach" disabled={disabled||files.items.length>=5}
      aria-label={t('Công cụ tài liệu','Document tools')} title={t('Chọn cách đọc tệp','Choose document reader')}
      onClick={()=>{choose('default');show(true);options.current?.showModal()}}><ScanText aria-hidden="true"/></button>
    <dialog ref={options} className="pip-text-preview pip-readers" aria-label={t('Công cụ tài liệu','Document tools')}
      onClose={()=>show(false)}>
      <div><strong>{t('Công cụ tài liệu','Document tools')}</strong>
        <button type="button" aria-label={t('Đóng','Close')} onClick={()=>options.current?.close()}><X/></button></div>
      {opened&&<DocumentTools kind="any" reader={reader} change={choose} disabled={disabled}/>}
      {opened&&<label>{t('Chọn một tệp mẫu','Choose one sample file')}
        <input type="file" disabled={disabled} accept={reader==='default'?formats:accepted(reader,'any')}
          onChange={e=>{
            const file=e.target.files?.[0]
            e.target.value=''
            if(file){options.current?.close();void files.attach([file],reader)}
          }}/>
      </label>}
    </dialog>
  </>
}

function ReferenceChip({files,item,disabled}:FileProps&{item:Files['items'][number]}){
  const {t}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const Icon=/\.(xlsx|csv|tsv)$/i.test(item.name)?FileSpreadsheet:FileText
  return <div className="pip-file">
    <button type="button" title={t('Xem nội dung Pip đọc được','Preview extracted text')} onClick={()=>dialog.current?.showModal()}>
      <Icon aria-hidden="true"/><span>{item.name}</span>{item.clipped&&<b>{t('Trích đoạn','Partial')}</b>}
    </button>
    <button type="button" title={item.sent?t('Bỏ khỏi ngữ cảnh các lượt sau','Remove from future context'):undefined}
      aria-label={(item.sent?t('Bỏ khỏi ngữ cảnh các lượt sau ','Remove from future context '):t('Bỏ tệp ','Remove '))+item.name}
      onClick={()=>files.remove(item.id)} disabled={disabled}><X/></button>
    <dialog ref={dialog} className="pip-text-preview" aria-label={item.name}>
      <div><strong>{item.name}</strong>
        <button type="button" aria-label={t('Đóng','Close')} onClick={()=>dialog.current?.close()}><X/></button></div>
      <p>{item.clipped?t('Tệp thiếu nội dung hoặc vượt giới hạn 60.000 ký tự.','Some content is missing or exceeds the 60,000 character limit.'):
        t('Văn bản trích xuất dùng làm ngữ cảnh.','Extracted text used for context.')}</p>
      {item.reader!=='default'&&<p>{readerName(item.reader)}</p>}
      {item.artifact&&<DownloadConversion artifact={item.artifact}/>}
      <pre>{item.text}</pre>
    </dialog>
  </div>
}

export function TurnFiles({files,labels,disabled}:FileProps&{labels?:AttachmentLabel[]}){
  const {t}=useLanguage()
  if(!labels?.length)return null
  return <div className="pip-files pip-turn-files" role="group" aria-label={t('Tệp đã gửi','Sent attachments')}>
    {labels.map(label=>{
      const item=files.items.find(ref=>ref.id===label.id)
      if(item)return <ReferenceChip key={label.id} files={files} disabled={disabled} item={item}/>
      return <span key={label.id} className="pip-file pip-file-archived">
        <FileText aria-hidden="true"/><span>{label.name}</span>
        <small>{t('Ngoài ngữ cảnh','Out of context')}</small>
      </span>
    })}
  </div>
}

export function ReferenceBar({files,disabled}:FileProps){
  const {t}=useLanguage()
  return <>
    {!!files.pending.length&&<div className="pip-files">
      {files.items.filter(item=>!item.sent).map(item=><ReferenceChip key={item.id} item={item} files={files} disabled={disabled}/>)}
    </div>}
    {files.loading&&<div role="status" className="pip-file-state">{t('Đang đọc ','Reading ')}{files.loading}…</div>}
    {files.problem&&<div role="alert" className="pip-file-state">{files.problem}
      <button type="button" aria-label={t('Đóng','Dismiss')} onClick={files.dismiss}><X/></button>
    </div>}
    {!!files.pending.length&&!files.loading&&<div className="pip-file-state">
      {t('Tệp dùng cho các lượt tiếp theo trong tab này. Bấm tên tệp để xem nội dung.','Files stay in context in this tab. Select a file to preview its text.')}
    </div>}
  </>
}

const names={
  goal:['Mục tiêu','Goal'],input:['Nguồn dữ liệu','Input'],logic:['Cách xử lý','Logic'],
  output:['Đầu ra','Output'],trigger:['Khi nào chạy','Trigger'],exceptions:['Ngoại lệ','Exceptions'],approval:['Phê duyệt','Approval'],
}
const states={
  user:['Bạn đã chốt','Confirmed'],app:['Từ ATOMS','From ATOMS'],file:['Từ tệp','From file'],
  assumed:['Cần xác nhận','Unconfirmed'],conflict:['Mâu thuẫn','Conflict'],missing:['Còn thiếu','Missing'],
  irrelevant:['',''],
}
type Conflict={
  schemaVersion:1;conflictId:string;evidenceDigest:string;field:string;anchor:string
  options:{label:string;quote:string;source:'file'|'user';sourceId:string}[]
}
export type Assessment={
  id?:string;conflict?:Conflict;recorder?:'screen'|'setup'|'direct'|'record'|'review'|'blocked'
  blockers:(keyof typeof names)[];decisions:Record<keyof typeof names,{detail:string;status:keyof typeof states}>
}

export function Decisions({review}:{review:Assessment}){
  const {t}=useLanguage()
  const count=review.blockers.length
  const conflict=review.blockers.some(field=>review.decisions[field].status==='conflict')
  const label=conflict?t('Có yêu cầu mâu thuẫn','Conflicting requirements')+' · '+count+t(' mục',' open'):
    count?t('Cần làm rõ '+count+' mục',count===1?'1 open question':count+' open questions'):
      t('Đã đủ thông tin','Requirements checked')
  return <details className="pip-decisions" data-open-issues={!!count}
    onToggle={({currentTarget})=>{
      if(count&&currentTarget.open)currentTarget.scrollIntoView({block:'nearest',inline:'nearest'})
    }}>
    <summary>
      {count?<i/>:<Check aria-hidden="true"/>}
      {label}
      <ChevronDown aria-hidden="true"/>
    </summary>
    <dl>{(Object.keys(names) as (keyof typeof names)[]).map(field=>{
      const fact=review.decisions[field]
      if(fact.status==='irrelevant')return null
      return <div key={field} data-unresolved={review.blockers.includes(field)}>
        <dt>{t(names[field][0],names[field][1])}<small>{t(states[fact.status][0],states[fact.status][1])}</small></dt>
        <dd>{fact.detail}</dd>
      </div>
    })}</dl>
  </details>
}
