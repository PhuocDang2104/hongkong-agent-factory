import {useState} from 'react'
import {Check,CheckCheck,ChevronRight,Copy,FileText,X} from 'lucide-react'
import {useLanguage} from '../../language'
import {MessageWindow,type MessageView} from '../workspace/MessageWindow'
import {CopyButton} from '../workspace/Controls'
import {firstId,nextId,type CaseRow} from './types'

export type Message={id:string;at:number;text:string;thread:string}
type Props={
  rows:CaseRow[];row:CaseRow;completed:CaseRow[];watching:boolean;copied:boolean
  select:(id:string)=>void;open:(id:string)=>void
  sent:Message[];send:(value:string)=>void;draft:string;saveDraft:(value:string)=>void
}

const initials=(name:string)=>name.split(' ').map(word=>word[0]).slice(0,2).join('')
export function Teams({rows,row,completed,watching,copied,select,open,sent,send,draft,saveDraft}:Props){
  const {t}=useLanguage()
  const [search,filter]=useState('')
  const [view,choose]=useState<MessageView>('all')
  const [details,show]=useState(false)
  const contacts=[row,...rows.filter(item=>item!==row)]
  const done=(id:string)=>completed.some(item=>item.id===id)
  const name=(item:CaseRow)=>item.id===nextId?'Mai Linh':item.ownerName
  const list=contacts.filter(item=>(view!=='saved'||done(item.id))&&
    [item.id,item.supplier,item.title,name(item),item.thread].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const person=name(row)
  const stamp=row.id===firstId?'08:00':'08:04'
  const buddy=row.id===firstId||row.id===nextId
  return <MessageWindow key={row.id} product="Teams" name={person} initials={initials(person)}
    thread={row.id} journal={sent.filter(item=>item.thread===row.id)}
    placeholder={t('Tìm người, tin nhắn hoặc mã hợp đồng','Search people, messages or contracts')}
    department={t('Phòng Mua sắm','Procurement')} infoLabel={t('Thông tin hợp đồng','Contract details')}
    view={view} select={choose} details={details} show={show} pause={()=>{}} search={search} filter={filter}
    draft={draft} saveDraft={saveDraft} send={send} hasContacts={!!list.length}
    contacts={list.map(item=><button key={item.id} className="msg-contact" data-pick={item.id}
      aria-current={item.id===row.id?'true':undefined} onClick={()=>{
        filter('');select(item.id);show(view==='files'||(item.id===row.id&&!details))
      }}>
      <i className={'msg-avatar a'+(contacts.indexOf(item)%6)}>{view==='files'?<FileText/>:initials(name(item))}</i>
      <span><b>{view==='files'?item.id+'.pdf':name(item)}</b>
        <time>{item.id===firstId?'08:00':item.id===nextId?'08:04':'07:'+String(59-contacts.indexOf(item)*3)}</time>
        <small>{item.supplier} · {item.id}</small></span>
      {done(item.id)&&<CheckCheck/>}
    </button>)}
    info={<aside className="msg-info">
      <h3>{row.id}<button onClick={()=>show(false)}><X/></button></h3>
      <small>{row.supplier}</small><strong>{row.title}</strong><p>{row.thread}</p>
      <button onClick={()=>open(row.id)}>SAP Ariba <ChevronRight/></button>
    </aside>}>
    <div className="msg-in"><i className="msg-avatar">{initials(person)}</i>
      <div><small>{person} · {buddy?'Risk':row.owner.split(' · ')[1]} · {stamp}</small>
        <p>{buddy?t('An ơi, Lotus Storage có hai hợp đồng. Em xem giúp chị hợp đồng nào trình ký được nhé.',
          'An, could you check which of the two Lotus Storage contracts can go for signature?'):row.thread}</p>
      </div>
    </div>
    <div className="msg-out"><small>{t('Bạn','You')} · {stamp}</small>
      <p>{t('Chị gửi em mã hợp đồng để em kiểm tra với Risk nhé.','Could you send the contract ID so I can check with Risk?')}</p></div>
    <div className="msg-in"><i className="msg-avatar">{initials(person)}</i>
      <div><small>{person} · Procurement × Risk · {stamp}</small>
        <div className="msg-bill">
          <p>{row.id===firstId?t('Hồ sơ bảo trì vẫn thiếu bằng chứng bảo mật.','Maintenance still needs the security evidence.'):
            row.id===nextId?t('Còn đây là hồ sơ mở rộng, bên chị vừa duyệt xong.','This one is for expansion. We just cleared it.'):row.title}</p>
          <dl>
            <div><dt>{t('Hợp đồng','Contract')}</dt><dd>{row.id}</dd></div>
            <div><dt>{t('Nhà cung cấp','Supplier')}</dt><dd>{row.supplier}</dd></div>
          </dl>
          <button className="msg-attachment" data-fact onClick={()=>open(row.id)}>
            <FileText/><span>{row.id} · {row.title}<small>{t('Mở trong SAP Ariba','Open in SAP Ariba')}</small></span><ChevronRight/>
          </button>
          {watching?<button type="button" className="msg-copy" data-work="read">
            {copied?<Check/>:<Copy/>}{copied?t('Đã sao chép','Copied'):t('Sao chép thông tin','Copy details')}</button>:
            <CopyButton style="msg-copy" title={t('Sao chép thông tin','Copy details')} value={[row.id,row.supplier,row.title].join('\t')}/>}
        </div>
      </div>
    </div>
  </MessageWindow>
}
