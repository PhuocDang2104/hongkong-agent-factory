import {useState} from 'react'
import {ArrowRight,Box,Boxes,ChevronRight,ClipboardCheck,FilePenLine,FileSpreadsheet,ListChecks,Plus,Search,X} from 'lucide-react'
import {useLanguage} from '../language'
import {nameOf} from '../recorder/learn/contracts'
import {activity,dateLabel,detail,draftCanvas,filterQuery,home,openTool,readActivityFilter,workspace,type ActivityFilter,type Entry,type Library,type Summary,type DraftInfo} from './agents'

function DraftLink({draft}:{draft:DraftInfo}){
  const {language,t}=useLanguage()
  return <a href={draft.ready?draftCanvas(language,draft):openTool(language,'proposal')} className="pa-item">
    <i className="pa-glyph pa-pencil"><FilePenLine/></i>
    <div><strong>{draft.title||t('Việc đang làm','Work in progress')}</strong>
      <small>{draft.ready?t('Bản nháp · Chờ kiểm thử','Draft · Ready to test'):t('Cần bổ sung thông tin','Needs clarification')}</small></div>
    <span className="pa-when">{t('Làm tiếp','Continue')}</span><ChevronRight/>
  </a>
}
function SavedLink({item}:{item:Summary}){
  const {language,t}=useLanguage()
  return <a className="pa-item" href={detail(language,item.id)}>
    <i className="pa-glyph">{item.kind==='workspace'?<ListChecks/>:<FileSpreadsheet/>}</i>
    <div><strong>{item.title}</strong><small>
      {nameOf(t,item.source)} · {item.lastRun?t('Đã chạy','Last run'):t('Sẵn sàng','Ready')}
    </small></div>
    <time className="pa-when" dateTime={item.lastRun?.at??item.at}>{dateLabel(item.lastRun?.at??item.at,language)}</time>
    <ChevronRight/>
  </a>
}
type ListProps={data:Library;draft?:DraftInfo|null}

export function Recent({data,draft}:{data?:Library;draft?:DraftInfo|null}){
  const {language,t}=useLanguage()
  if(!draft&&!data?.agents.length)return null
  return <section className="pa-recent">
    <div className="pa-section-title"><h2>{t('Gần đây','Recent')}</h2>
      <a href={home(language,'agents')}>{t('Xem tất cả','View all')}<ArrowRight/></a>
    </div>
    {draft&&<DraftLink draft={draft}/>}
    {data?.agents.slice(0,draft?2:3).map(item=><SavedLink key={item.id} item={item}/>)}
  </section>
}
function Office(){
  const {t,language}=useLanguage()
  return <a className="pa-office" href={'/?view=agents&mode=3d&from=pa&lang='+language}>
    <Boxes/>{t('Văn phòng 3D','3D office')}<ChevronRight/>
  </a>
}
export function AgentList({data,draft}:ListProps){
  const {t,language}=useLanguage()
  const [search,filter]=useState('')
  const norm=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('đ','d')
  const found=(name:string)=>norm(name).includes(norm(search.trim()))
  const agents=data.agents.filter(agent=>found(agent.title+' '+nameOf(t,agent.source)))
  const matching=draft&&found(draft.title)
  return <>
    <div className="pa-list-title">
      <div><h1>{t('Agent của tôi','My agents')}</h1>
        <p>{t('Bản nháp và các agent bạn đã lưu trên trình duyệt này.','Drafts and agents saved in this browser.')}</p>
      </div>
      <a className="ag-solid" href={home(language)+'&new=1'}><Plus/>{t('Tạo agent','New agent')}</a>
    </div>
    <div className="pa-list-tools">
      <label><Search/><input type="search" value={search} onChange={e=>filter(e.target.value)}
        placeholder={t('Tìm theo tên hoặc nguồn','Search by name or source')} aria-label={t('Tìm agent','Search agents')}/></label>
      <Office/>
    </div>
    {matching&&draft&&<DraftLink draft={draft}/>}
    {agents.map(item=><SavedLink key={item.id} item={item}/>)}
    {!matching&&!agents.length&&<div className="pa-blank">
      <Box/><h2>{search?t('Không tìm thấy agent','No matches'):t('Chưa có agent nào được lưu','No saved agents yet')}</h2>
      {search?<button className="ag-secondary" onClick={()=>filter('')}>{t('Bỏ tìm kiếm','Clear search')}</button>:
      <><p>{t('Làm mẫu một việc hoặc trò chuyện với trợ lý để bắt đầu.','Show a task or describe one to your assistant.')}</p>
        <a href={workspace(language)}>{t('Xem demo','Watch demo')}<ArrowRight/></a></>}
    </div>}
  </>
}
function ActivityEntry({entry,item,filters}:{entry:Entry;item:Summary;filters:ActivityFilter}){
  const {t,language}=useLanguage()
  const invoice=entry.invoice
  const amount=invoice&&new Intl.NumberFormat(language==='vi'?'vi-VN':'en-US',{signDisplay:'exceptZero'}).format(invoice.delta)
  const label=entry.kind==='saved'?t('Đã lưu','Saved'):
    entry.batch==='invoice'?t('Đã đối soát','Reconciled'):entry.batch==='changed'?t('Chạy dữ liệu khác','Changed dataset'):
    entry.batch==='edit'?t('Chạy dữ liệu đã chỉnh','Edited data'):t('Chạy dữ liệu mẫu','Sample run')
  return <a className="pa-item" href={detail(language,item.id)+(entry.kind==='run'?'&run='+entry.receipt+filterQuery(filters):'')}>
    <i className={'pa-glyph '+(entry.kind==='run'?'pa-execute':'')}>{entry.kind==='run'?<ClipboardCheck/>:<Box/>}</i>
    <div><strong>{item.title}</strong><small>{invoice?invoice.invoice+' · '+invoice.code+' · '+amount+' ₫':label+(entry.count===undefined?'':' · '+entry.count+t(' dòng',' rows'))}
      <span className="pa-code"> · {entry.receipt.slice(0,8)}</span></small>
    </div>
    <time className="pa-when" dateTime={entry.at}>{dateLabel(entry.at,language)}</time><ChevronRight/>
  </a>
}
export function ActivityList({data}:{data:Library}){
  const {language,t}=useLanguage()
  const [filters,setFilters]=useState(()=>readActivityFilter(location.search))
  const {scope,kind}=filters
  const current=data.agents.find(a=>a.id===scope)
  const entries=data.activity.filter(x=>(!scope||scope===x.id)&&(kind==='all'||x.kind===kind))
  function filter(value:ActivityFilter['kind']){
    const next={...filters,kind:value}
    history.replaceState(history.state,'',activity(language,next))
    setFilters(next)
  }
  return <>
    <div className="pa-list-title">
      <div><h1>{t('Hoạt động','Activity')}</h1>
        {scope?<div className="pa-scope">
          {current?<a href={detail(language,current.id)} title={current.title}>{current.title}</a>:
            <span>{t('Không tìm thấy agent','Agent not found')}</span>}
          <a href={activity(language,{scope:null,kind})} aria-label={t('Bỏ lọc agent','Clear agent filter')}
            title={t('Bỏ lọc agent','Clear agent filter')}><X/></a>
        </div>:<p>{t('Lịch sử lưu và chạy agent trong môi trường thử.','Saved agents and sandbox runs in this browser.')}</p>}</div>
      <div className="ag-switch" role="group" aria-label={t('Loại hoạt động','Activity type')}>
        {([['all',t('Tất cả','All')],['saved',t('Đã lưu','Saved')],['run',t('Lượt chạy','Runs')]] as const).map(([value,title])=>
          <button key={value} aria-pressed={value===kind} onClick={()=>filter(value)}>{title}</button>)}
      </div>
    </div>
    {entries.map(entry=>{
      const item=data.agents.find(a=>a.id===entry.id)
      return item&&<ActivityEntry key={entry.receipt} entry={entry} item={item} filters={filters}/>
    })}
    {!entries.length&&<div className="pa-blank"><ClipboardCheck/>
      <h2>{kind==='run'?t('Chưa có lượt chạy','No runs yet'):t('Chưa có hoạt động','No activity yet')}</h2>
      <p>{t('Khi một agent chạy xong, bạn có thể mở lại đúng kết quả ở đây.','Completed runs will appear here with their results.')}</p>
      {current?<a href={detail(language,current.id)}>{t('Mở agent','Open agent')}<ArrowRight/></a>:
        <a href={home(language,'agents')}>{t('Agent của tôi','My agents')}<ArrowRight/></a>}
    </div>}
  </>
}
