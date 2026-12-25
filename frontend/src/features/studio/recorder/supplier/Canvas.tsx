import {useState} from 'react'
import {ArrowRight, Check, Clock3, Eye, History, Workflow} from 'lucide-react'
import {useLanguage} from '../../language'
import {supplierBlocks,supplierLayout} from '../../supplier/flow'
import {SymbolIcon} from '../../supplier/SymbolIcon'
import type {NodeId} from '../../supplier/types'
import type {App, DemoSession} from './types'

type Props={session:DemoSession;go:(app:App)=>void;busy:boolean;run:()=>void}
const destination:Partial<Record<NodeId,App>>={mail:'teams',ariba:'ariba',risk:'risk',suppliers:'suppliers',sheet:'sheet',gmail:'gmail',send:'gmail'}

export function Canvas({session,go,run,busy}:Props){
  const {t,language}=useLanguage()
  const {tracker,records,activity}=session
  const {config,phase}=tracker
  const {spots,links}=supplierLayout(config)
  const copy=supplierBlocks(config,t)
  copy.mail={title:'Teams inbox',subtitle:'Procurement × Risk',detail:t('Dùng hội thoại làm ngữ cảnh cho từng hợp đồng.','Use Teams threads as context for each agreement.')}
  copy.summary={...copy.summary,subtitle:t('Tóm tắt Teams','Teams summary'),detail:t('Tách trao đổi theo mã hợp đồng, kể cả khi tin nhắn nhắc tới hai hợp đồng.', 'Keep contract IDs when a message discusses more than one agreement.')}
  const [focus,inspect]=useState<NodeId>('join')
  const [log,show]=useState(false)
  const target=destination[focus]
  const info=copy[focus]
  const ready=records.filter(row=>row.ready).length
  const next=phase==='review'?'sheet':'gmail'
  function position(id:NodeId){
    const point=spots.find(n=>n.id===id)!.position
    return {x:point.x+12,y:point.y*.58+12}
  }
  return <section className="sr-canvas" aria-label="Supplier Status Tracker">
    <header><Workflow size={24}/><div><b>Supplier Status Tracker</b>
      <small>{t('Canvas dựng sẵn','Prebuilt Canvas')} · {spots.length} {t('bước','steps')} · {tracker.provider}</small></div>
      <button aria-pressed={log} onClick={()=>show(!log)}><History size={16}/>{t('Hoạt động','Activity')}</button>
    </header>
    <div className="sr-plan">
      <div><Clock3 size={16}/>08:00 ICT · {t('Lịch minh họa','Example schedule')}</div>
      <span>{t('Toàn bộ hợp đồng, kể cả khi không có tin mới. Chờ lâu nhất xếp trước. Soạn nhắc từ 7 ngày, chỉ cho hồ sơ chưa sẵn sàng.',
        'All contracts, even without new messages. Oldest first. Remind only on unfinished cases waiting at least 7 days.')}</span>
    </div>
    {log?<ol>{activity.map((entry,index)=><li key={index}>
      <time>{new Date(entry.at).toLocaleTimeString(language,{timeZone:'Asia/Ho_Chi_Minh'})} ICT</time> {entry.summary}</li>)}</ol>:
      <div className="sr-map">
        <div>
          <svg viewBox="0 0 1190 392" aria-hidden="true">
            {links.map(([a,b])=>{
              const start=position(a),end=position(b)
              const x=start.x+132, y=start.y+36, to=end.x, top=end.y+36
              const mid=(x+to)/2
              return <path key={a+'-'+b} data-focus={a===focus||b===focus}
                d={'M'+x+' '+y+' C'+mid+' '+y+' '+mid+' '+top+' '+to+' '+top+' m-6 -4 l6 4 -6 4'}/>
            })}
          </svg>
          {spots.map(({id})=>{
            const {x,y}=position(id)
            return <button key={id} style={{left:x,top:y}} aria-pressed={focus===id}
              data-node={id} onClick={()=>inspect(id)}>
              <span><SymbolIcon id={id}/>{copy[id].title}</span>
              {id==='sheet'||id==='gmail'?<em><Eye size={12}/>{id==='sheet'?t('Duyệt bảng','Review sheet'):t('Duyệt từng thư','Review drafts')}</em>:<small>{copy[id].subtitle}</small>}
            </button>
          })}
        </div>
      </div>}
    {!log&&<div className="sr-inspect"><strong>{info.title}</strong> {info.detail}
      {target&&<button onClick={()=>go(target)}>{t('Mở','Open')} <ArrowRight size={14}/></button>}</div>}
    <footer><div><b>{phase==='preview'?t('Xem trước','Preview'):t('Kết quả','Result')} · {records.length} {t('hợp đồng','contracts')}</b>
      <small>{ready} {t('có thể trình ký','ready to sign')} · {records.length-ready} {t('đang chờ','waiting')}</small></div>
      <button onClick={()=>go('sheet')}>{t('Xem bảng','View sheet')}</button>
      {phase==='preview'?<button className="sr-main" onClick={run} disabled={busy}><Check size={16}/>{t('Duyệt và chạy','Approve & run')}</button>:
        <button className="sr-main" onClick={()=>go(next)}>{next==='sheet'?t('Duyệt bảng','Review sheet'):'Gmail'} <ArrowRight size={15}/></button>}
    </footer>
  </section>
}
