import { TraceLink } from '../TraceLink'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ArrowDownAZ,Braces,CheckCircle2,Database,FileSpreadsheet,
  Filter,History,LoaderCircle,PanelTop,Play,RotateCw,Save,Settings2,Trash2} from 'lucide-react'
import {AssistantDrawer,PipButton} from './AssistantDrawer'
import {useLanguage} from '../language'
import {request} from '../recorder/flow'
import {nameOf,stamp,type Batch,type Context,type Draft,type Spec} from '../recorder/learn/contracts'
import {activity,agent,dateLabel,detail,draftCanvas,errorFor,home,openTool,readActivityFilter,remove,reviewDraft,run,workspace,
  type Agent,type Source} from './agents'
import {change,controls,explain,variant} from './workflow'
import {AgentDialog,Results,ReviewAgent} from './ReviewAgent'
import './canvas.css'

type Props={id:string|null;receipt:string|null}
type Review={source:Source;title:string}
type ReadyDraft=Draft&{spec:Spec}

function Steps({spec,invoice}:{spec:Spec;invoice:boolean}){
  const {t}=useLanguage()
  return <ol className="pa-flow">
    {spec.nodes.map((step,i)=>{
      const Icon=step.skill==='read'?Database:step.skill==='output'?FileSpreadsheet:step.skill==='filter'?Filter:
        step.skill==='sort'?ArrowDownAZ:step.skill==='select'?PanelTop:Braces
      return <li key={i} data-step={step.skill}>
        <i><Icon/></i>
        <div><strong>{nameOf(t,step.skill)}</strong><span>{explain(step,t,invoice)}</span></div>
      </li>
    })}
  </ol>
}

function Evidence({draft}:{draft:ReadyDraft}){
  const {t}=useLanguage()
  const frames=Object.values(draft.refs).filter(ref=>typeof ref.ms==='number')
  if(!frames.length)return null
  return <details className="pa-evidence">
    <summary>{t('PA đã thấy gì trong video?','What did the assistant see?')} · {frames.length} {t('khung hình','frames')}</summary>
    {draft.findings.observations.map((entry,index)=>{
      const times=entry.evidence.map(id=>draft.refs[id]?.ms).filter((ms):ms is number=>typeof ms==='number')
      return <p key={index}><span>{times.map(stamp).join(' · ')}</span>{entry.fact}</p>
    })}
    {draft.findings.unclear.map((text,index)=><p key={index}>{t('Cần làm rõ','Check this')} · {text}</p>)}
  </details>
}

function EditCopy({item,review,close}:{item:Agent;review:(next:Review)=>void;close:()=>void}){
  const {t}=useLanguage()
  const [program,update]=useState(item.spec.program)
  return <AgentDialog label={t('Chỉnh quy trình trên bản sao','Edit a copy')} close={close}>
    <form onSubmit={e=>{e.preventDefault()
      review({source:variant(item,program),title:item.title.slice(0,67)+t(' · Bản sao',' · Copy')})}}>
      <div className="ag-form">
        <p className="ag-note">{t('Bản gốc sẽ giữ nguyên. Thử lại quy tắc mới trước khi lưu thành agent khác.',
          'Your original stays intact. Test the new rules before saving a separate agent.')}</p>
        {controls(item,t).map(control=>{
          const step=program.steps[control.index]
          const bind={value:step.args[control.field],onChange:(e:{target:{value:string}})=>update(change(program,control,e.target.value))}
          const edited=step.skill==='filter'?{...step,args:step.args.slice(control.field-2,control.field+1)}:step
          return <label className="ag-field" key={control.index+'-'+control.field}>
            {nameOf(t,step.skill)} · {explain(edited,t,item.spec.program.source==='orders')}
            {control.choices?<select {...bind}>
              {control.choices.map(([key,value])=><option key={key} value={key}>{value}</option>)}</select>:
              <input {...bind} type="number" required {...(control.mode==='limit'?{min:1,max:500,step:1}:{step:'any'})}/>}
          </label>
        })}
      </div>
      <div className="ag-actions"><button className="ag-secondary" type="button" onClick={close}>{t('Hủy','Cancel')}</button>
        <button className="ag-solid" disabled={JSON.stringify(program)===JSON.stringify(item.spec.program)}>
          {t('Thử lại và xem trước','Test and preview')}<ArrowRight/></button></div>
    </form>
  </AgentDialog>
}

function RunPanel({item,update,historical}:{item:Agent;update:(item:Agent)=>void;historical:boolean}){
  const {t,language}=useLanguage()
  const [batch,select]=useState<Batch>('sample')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const guard=useRef(false)
  const attempt=useRef<{id:string;batch:Batch}|undefined>(undefined)
  const result=item.latest
  async function execute(){
    if(guard.current)return
    guard.current=true;wait(true);fail('')
    if(attempt.current?.batch!==batch)attempt.current={batch,id:crypto.randomUUID()}
    try{
      const latest=await run(item,{batch},attempt.current.id)
      attempt.current=undefined
      update({...item,latest})
    }catch(e){fail((e as Error).message)}
    finally{wait(false);guard.current=false}
  }
  return <>
    <div className="pa-block-head">
      <h2>{historical?t('Kết quả đã lưu','Run history'):t('Chạy agent','Run agent')}</h2>
      {historical?<a href={detail(language,item.id)}>{t('Mở bản hiện tại','Open latest')}<ArrowRight/></a>:
        <a href={activity(language,{scope:item.id,kind:'all'})}><History/>{t('Lịch sử','History')}</a>}
    </div>
    {!historical&&<>
      <div className="pa-run-tools">
        <div className="ag-switch" role="group" aria-label={t('Bộ dữ liệu','Dataset')}>
          {(['sample','changed'] as const).map(value=>
            <button key={value} aria-pressed={batch===value} disabled={busy} onClick={()=>select(value)}>
              {value==='sample'?t('Dữ liệu mẫu','Sample'):t('Dữ liệu khác','Changed data')}</button>)}
        </div>
        <button className="ag-solid" disabled={busy} onClick={()=>void execute()}>
          {busy?<LoaderCircle className="ag-spin"/>:<Play fill="currentColor"/>}
          {busy?t('Đang chạy…','Running…'):t('Chạy ngay','Run now')}
        </button>
      </div>
      {item.recipe&&<a className="pa-in-workspace" href={workspace(language)+'&agent='+item.id}>
        <PanelTop/>{t('Thử hóa đơn mới trong Workspace','Try a new invoice in Workspace')}<ArrowUpRight/></a>}
    </>}
    {error&&<div role="alert" className="ag-error">{errorFor(t,Error(error))}
      {error==='409'&&<button className="ag-secondary" onClick={()=>location.reload()}>{t('Tải lại','Reload')}</button>}</div>}
    {result?<div className="pa-run-result" data-receipt={result.receipt}>
      <div role="status"><CheckCircle2/><strong>{result.rows.length} {t('dòng','rows')}</strong>
        {result.batch==='invoice'?t('Hóa đơn mới','New invoice'):result.batch==='edit'?t('Đã chỉnh','Edited'):
        result.batch==='sample'?t('Dữ liệu mẫu','Sample'):t('Dữ liệu khác','Changed data')}
        <time dateTime={result.at}>{dateLabel(result.at,language)}</time>
      </div>
      <Results source={item.spec.program.source} rows={result.rows} fields={Object.keys(item.spec.columns)} ledger={!!item.recipe}/>
      <TraceLink run={result.receipt}/>
      <p className="ag-note">{t('Biên nhận','Receipt')} · {result.receipt.slice(0,8)}</p>
    </div>:<div className="pa-run-empty">
      <FileSpreadsheet/>
      <strong>{t('Sẵn sàng chạy thử','Ready for a first run')}</strong>
      <p>{t('Chọn bộ dữ liệu ở trên rồi bấm Chạy ngay để xem bảng kết quả.',
        'Choose a dataset above and run the agent to see the results here.')}</p>
    </div>}
  </>
}

function CanvasBody({current,update,historical}:{current:Agent|ReadyDraft;update:(item:Agent)=>void;historical:boolean}){
  const {t,language}=useLanguage()
  const [panel,open]=useState<'edit'|'remove'|'chat'|null>(null)
  const [review,show]=useState<Review>()
  const [saved,remember]=useState<Agent>()
  const [error,fail]=useState('')
  const [pending,wait]=useState(false)
  const {spec}=current
  const item='phase' in current?current:undefined
  const draft='suggestion' in current?current:undefined
  const title=item?.title||draft?.suggestion.title||t('Quy trình mới','New workflow')
  const close=()=>open(null)
  useEffect(()=>{document.title=title+' · ATOMS'},[title])
  async function erase(){
    if(!item||pending)return
    wait(true);fail('')
    try{await remove(item);location.replace(home(language,'agents'))}
    catch(e){wait(false);fail((e as Error).message)}
  }
  return <main className="pa-canvas-body">
    <div className="pa-canvas-title">
      <div>
        <small>{historical&&item?.latest?<><History/>{t('Lượt chạy','Run')} · {dateLabel(item.latest.at,language)}</>:
          item?<><CheckCircle2/>{t('Đã lưu','Saved')} · {dateLabel(item.at,language)}</>:t('Bản nháp','Draft')}</small>
        <h1>{title}</h1>
      </div>
      {item&&!historical?<div className="pa-canvas-controls">
        {controls(item,t).length>0&&<button className="ag-secondary" onClick={()=>open('edit')}><Settings2/>{t('Chỉnh bản sao','Edit a copy')}</button>}
        <button className="ag-icon" onClick={()=>{fail('');open('remove')}} title={t('Xóa agent','Delete agent')}
          aria-label={t('Xóa agent','Delete agent')}><Trash2/></button>
      </div>:draft&&(saved?<a className="ag-solid" href={detail(language,saved.id)}>{t('Mở agent','Open agent')}<ArrowRight/></a>:
        <button className="ag-solid" onClick={()=>show({source:reviewDraft(draft),title})}>
          <Save/>{t('Lưu thành agent','Save as agent')}</button>)}
    </div>
    <div className="pa-canvas-grid">
      <section className="pa-definition">
        <div className="pa-block-head"><h2>{t('Quy trình','Workflow')}</h2>
          <span>{spec.nodes.length} {t('bước','steps')}</span>
        </div>
        <Steps spec={spec} invoice={spec.program.source==='orders'}/>
        <details className="pa-meta">
          <summary>{t('Chi tiết kỹ thuật','Technical details')}</summary>
          <p>{t('Nguồn','Source')} · {spec.program.source}</p>
          {spec.nodes.map(({pin},i)=><div key={i}>{pin.id} · {pin.tool}</div>)}
          <p>{t('Phiên bản','Version')} · {spec.digest.slice(0,12)}</p>
          {item&&<p>Factory · {Array.from(new Set(item.events.map(x=>x.role))).join(' → ')}</p>}
        </details>
      </section>
      <section className="pa-output">
        {item?<RunPanel item={item} update={update} historical={historical}/>:draft&&<>
          <div className="pa-block-head"><h2>{t('Xem trước kết quả','Preview')}</h2>
            <span>{draft.preview?.rows.length??0} {t('dòng','rows')}</span></div>
          <Results source={spec.program.source} fields={Object.keys(spec.columns)} rows={draft.preview?.rows??[]}/>
          <p className="ag-note">{t('Factory sẽ chạy thử trên hai bộ dữ liệu và chờ bạn xác nhận trước khi lưu.',
            'Factory will test two datasets and ask for confirmation before saving.')}</p>
          <Evidence draft={draft}/>
          <a className="pa-in-workspace" href={openTool(language,'proposal')}>
            <Settings2/>{t('Chi tiết nâng cao','Advanced details')}<ArrowUpRight/></a>
        </>}
      </section>
    </div>
    <PipButton open={()=>open('chat')}/>
    {panel==='edit'&&item&&<EditCopy item={item} close={close} review={next=>{close();show(next)}}/>}
    {panel==='remove'&&item&&<AgentDialog label={t('Xóa agent?','Delete agent?')} locked={pending} close={close}>
      <div className="ag-form"><strong>{title}</strong>
        <div>{t('Agent và lịch sử chạy của nó sẽ bị xóa vĩnh viễn.','This permanently removes this agent and its run history.')}</div>
      </div>
      {error&&<div role="alert" className="ag-error">{errorFor(t,Error(error))}</div>}
      <div className="ag-actions">
        <button disabled={pending} className="ag-secondary" onClick={close}>{t('Hủy','Cancel')}</button>
        <button className="ag-solid pa-remove" disabled={pending} onClick={()=>void erase()}>{t('Xác nhận xóa','Confirm deletion')}</button>
      </div>
    </AgentDialog>}
    {panel==='chat'&&<AssistantDrawer context={title} close={close} view={item?
        {page:'agent',saved:item.id,receipt:item.latest?.receipt,history_run:historical}:
        {page:'proposal',draft:{id:current.id,version:draft!.version}}}
        intro={t('Bạn muốn hỏi gì về quy trình này?','What would you like to know about this workflow?')}
        adopt={next=>location.assign(draftCanvas(language,next))}/>}
    {review&&<ReviewAgent initialTitle={review.title} source={review.source} close={()=>show(undefined)}
      onSaved={remember}/>}
  </main>
}

export function AgentCanvas({id,receipt}:Props){
  const {t,language}=useLanguage()
  const [current,update]=useState<Agent|ReadyDraft>()
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    const task=new AbortController()
    const {signal}=task
    async function load(){
      if(id)return agent(id,signal,receipt)
      const {draft}=await request<Context>('learn/context',undefined,signal)
      if(!draft?.spec)throw Error('NO_DRAFT')
      const params=new URLSearchParams(location.search)
      const key=params.get('draft')
      if(key&&key!=='1'&&(draft.id!==key||String(draft.version)!==params.get('version')))throw Error('NEWER_DRAFT')
      return {...draft,spec:draft.spec}
    }
    load().then(next=>{if(!signal.aborted)update(next)}).catch(e=>{if(!signal.aborted)fail((e as Error).message)})
    return ()=>task.abort()
  },[id,receipt,attempt])
  return <div className="pa-shell pa-canvas ag-ui">
    <header className="pa-canvas-head">
      <a href={receipt?activity(language,readActivityFilter(location.search)):home(language,id?'agents':'home')}><ArrowLeft/>
        {receipt?t('Hoạt động','Activity'):id?t('Agent của tôi','My agents'):t('Trợ lý','Assistant')}</a>
      <span>Canvas</span>
      <a href={home(language)} aria-label={t('Trợ lý ATOMS','ATOMS assistant')}>ATOMS</a>
    </header>
    {current?<CanvasBody current={current} update={update} historical={!!receipt}/>:error?<div className="pa-blank">
      <p role="alert">{error==='NEWER_DRAFT'?t('Bản nháp này đã được thay.','This draft has been replaced.'):error==='NO_DRAFT'?t('Bản nháp chưa sẵn sàng. Hãy tiếp tục cùng trợ lý.','The draft is not ready yet. Continue with the assistant.'):errorFor(t,Error(error))}</p>
      {error==='NEWER_DRAFT'?<a className="ag-secondary" href={draftCanvas(language)}>
        {t('Mở bản nháp hiện tại','Open current draft')}</a>:
        <button className="ag-secondary" onClick={()=>{fail('');retry(n=>n+1)}}><RotateCw/>{t('Tải lại','Reload')}</button>}
      <a href={home(language)}>{t('Về trợ lý','Assistant home')}<ArrowRight/></a>
    </div>:<div className="pa-blank" role="status"><LoaderCircle className="ag-spin"/>{t('Đang mở…','Opening…')}</div>}
  </div>
}
