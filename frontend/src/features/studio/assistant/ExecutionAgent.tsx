import { TraceLink } from '../TraceLink'
import {useCallback,useEffect,useRef,useState} from 'react'
import {ArrowUpRight,CheckCircle2,ChevronRight,Globe,LoaderCircle,Play,Square,Trash2} from 'lucide-react'
import {recorderEnabled} from '../deployment'
import {useLanguage} from '../language'
import {cancelExecution,listExecutions,removeExecution,startExecution,watchExecution,
  type ExecutionPlan,type Progress,type SavedExecution} from './execution'
import './execution.css'

type Translate=(vi:string,en:string)=>string

function labels(plan:ExecutionPlan,t:Translate):Record<string,string>{
  return {
    request:t('Yêu cầu','Request'),
    'browser.observe':plan.source_view||t('Đọc tab nguồn','Read source tab'),
    'browser.inspect':plan.target_view||t('Tìm ô đích','Find destination fields'),
    'browser.bind':t('Khớp biểu mẫu','Match form'),
    'connector.rest':'REST API','connector.sheets':'Google Sheets','connector.excel':'Excel',
    'table.read':plan.feed,'factory.result':t('Kết quả Factory','Factory result'),
    lookup:t('Tra theo ','Match by ')+plan.match,take:t('Dòng ','Row ')+plan.position,
    'sheet.compute':plan.calculation,'sheet.derive':plan.approved,report:t('Trả kết quả','Report'),
    hitl:t('Quyền thực hiện','Authorization'),'browser.edit':t('Điền dữ liệu','Fill fields'),
    'browser.recorded':plan.recording,'browser.verify':t('Kiểm tra lại','Verify'),
  }
}

export function ExecutionSteps({plan}:{plan:ExecutionPlan}){
  const {t}=useLanguage()
  const names=labels(plan,t)
  return <div className="exec-diagram">
    <strong>{plan.title}</strong>
    <ol>{plan.nodes.map((node,i)=><li key={node} data-skill={node}>
      {i>0&&<ChevronRight aria-hidden/>}<span>{names[node]??node}</span>
    </li>)}</ol>
    {plan.tabs.length>0&&<small>{t('Ở lần chạy đầu, chọn các tab mẫu và cấp quyền trong tiện ích ATOMS. Bấm “Chạy lại” để dùng lại cùng các tab trong phiên. Có thể thu hồi quyền trong tiện ích.',
      'On the first run, select your sample tabs and allow access in ATOMS. Run again reuses these tabs for the session. Revoke access in the extension.')}</small>}
  </div>
}

function message(code:string,t:Translate){
  switch(code){
    case 'source':return t('Mở trang nguồn, bấm tiện ích ATOMS và chọn “Cho phép tab nguồn”.',
      'Open the source page, select ATOMS in the toolbar and choose “Allow source tab”.')
    case 'target':return t('Mở tab đích, bấm tiện ích ATOMS và chọn “Cho phép và chạy trong phiên này”. Agent sẽ tự điền và kiểm tra kết quả.',
      'On the destination tab, open ATOMS and select “Allow and run for this session”. The agent will fill and verify the fields.')
    case 'working':return t('Đang đọc trang và tìm dữ liệu…','Reading the page and locating data…')
    case 'review':return t('Kiểm tra các thay đổi trong tiện ích ATOMS trên tab đích. Bấm “Duyệt và áp dụng” nếu đúng.',
      'Check the edits in ATOMS on the destination tab. Choose “Approve and apply” if correct.')
    case 'applying':case 'checking':return t('Đang xác minh các ô…','Verifying the fields…')
    case 'verified':return t('Đã kiểm tra kết quả trên trang. Kiểm tra thêm trạng thái lưu của ứng dụng đích.',
      'Verified on the page. Check save status in the destination app.')
    case 'reported':return t('Đã đọc xong dữ liệu.','Report ready.')
    case 'unchanged':return t('Không cần thay đổi ô nào.','No changes needed.')
    case 'busy':case '429':return t('Phiên đang bận. Hoàn tất tác vụ đang chạy rồi thử lại.','Busy. Finish the active task and retry.')
    case 'cancelled':return t('Đã dừng theo yêu cầu.','Stopped at your request.')
    case 'ambiguous':return t('Tìm thấy nhiều kết quả phù hợp. Cần một mã hoặc tên duy nhất.',
      'More than one match. Provide a unique name or key.')
    case 'missing':return t('Chưa tìm thấy dữ liệu hoặc ô phù hợp. Mở đúng trang rồi thử lại.',
      'No matching data or fields. Open the intended page and retry.')
    case 'upgrade':return t('Cài hoặc cập nhật tiện ích ATOMS 2.0 cho Chrome để chạy tác vụ này.',
      'Install or update the ATOMS 2.0 Chrome extension for this task.')
    case 'teach':case 'unsupported':return t('Agent chưa nhận diện được thao tác. Bạn có thể làm mẫu một lần trên biểu mẫu này.',
      'The agent could not resolve the controls. You can demonstrate the form once.')
    case 'stale':case '409':case '422':case 'changed':return t('Dữ liệu, quyền hoặc kỹ năng đã đổi. Kiểm tra lại trang và các ô đã điền trước khi chạy lại.',
      'Data, access or a skill changed. Check the page and any completed edits before retrying.')
    case 'expired':return t('Phiên đã hết hạn. Kiểm tra trang trước khi chạy lại.','Session expired. Check the page before rerunning.')
    default:return t('Phiên bị gián đoạn. Kiểm tra các tab trước khi thử lại.','Session interrupted. Check the tabs before retrying.')
  }
}

function ExecutionAgent({agent,reload,initialKey=''}:{agent:SavedExecution;reload:()=>void;initialKey?:string}){
  const {language,t}=useLanguage()
  const [run,set]=useState<Progress>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [lookup,write]=useState(initialKey)
  const active=run&&run.stage!=='finish'
  const receipt=run?.receipt??(!active?agent.last:undefined)
  const code=error||receipt?.status||run?.stage
  const lock=useRef(false)
  const status=useRef<HTMLDivElement>(null)
  const browser=agent.tabs.length>0
  useEffect(()=>{
    if(!browser||run?.stage==='finish')return
    let current=true,misses=0
    let timer=0
    async function check(){
      const value=await watchExecution().catch(()=>undefined)
      if(!current)return
      if(value?.agent===agent.id&&(!run||value.id===run.id)){
        set(value)
        misses=0
        if(value.stage==='finish'){reload();return}
      }else if(run&&++misses>=4){
        fail('lost')
        set(undefined)
        return
      }
      if(run||value?.agent===agent.id)timer=window.setTimeout(check,1050)
    }
    void check()
    return ()=>{current=false;window.clearTimeout(timer)}
  },[browser,agent.id,run?.id,run?.stage,reload])
  useEffect(()=>{
    if(code)status.current?.scrollIntoView({block:'nearest'})
  },[code])
  async function act(action:'run'|'cancel'|'remove'){
    if(lock.current)return
    if(action==='remove'&&!confirm(t('Xóa agent này khỏi hồ sơ hiện tại?','Delete this agent from this profile?')))return
    lock.current=true;wait(true);fail('')
    try{
      if(action==='remove'){await removeExecution(agent);reload();return}
      const result=action==='cancel'&&run?await cancelExecution(run.id):await startExecution(agent,lookup.trim())
      set(result)
      if(result.stage==='finish')reload()
    }catch(e){fail((e as Error).message)}
    finally{lock.current=false;wait(false)}
  }
  return <section className="exec-agent" aria-label={agent.title}>
    <ExecutionSteps plan={agent}/>
    <details><summary>{t('Yêu cầu đã lưu','Saved task')}</summary><p>{agent.goal}</p></details>
    {agent.match&&!agent.tabs.includes('source')&&!active&&<label>{t('Tra mã khác','Use a different key')} · {agent.match}
      <input maxLength={80} value={lookup} onChange={e=>write(e.target.value)}
        placeholder={t('Để trống để dùng yêu cầu gốc','Leave empty for the original request')}/></label>}
    {code&&<div className="exec-state" ref={status} role="status" data-state={code}>
      <div>{active?<LoaderCircle aria-hidden className="exec-working"/>:
        receipt&&['verified','reported','unchanged'].includes(code)?<CheckCircle2 aria-hidden/>:null}
        <span>{message(code,t)}</span></div>
      {active&&run.steps!==undefined&&run.steps>0&&<small>{t('Số bước đã xử lý','Steps processed')} · {run.steps}</small>}
      {receipt&&!error&&<small>{new Date(receipt.at*1000).toLocaleString(language==='vi'?'vi-VN':'en-US')}
        {receipt.total?' · '+receipt.done+'/'+receipt.total:''}</small>}
      <TraceLink run={receipt?.run}/>
      {receipt?.authorization&&<small>{receipt.authorization==='session'?
        t('Đã dùng quyền trong phiên','Used session access'):t('Đã duyệt từng thay đổi','Edits reviewed individually')}</small>}
      {run?.report&&Object.entries(run.report).map(([key,v])=><p key={key}>
        <strong>{key==='excerpts'?t('Nội dung','Excerpts'):key}</strong> · {Array.isArray(v)?v.join(' · '):v}</p>)}
      {['teach','unsupported','upgrade','missing'].includes(code)&&<a href={'/?view=recorder&tool=browser&lang='+language}
        target="_blank" rel="noopener noreferrer">{code==='upgrade'?t('Cài tiện ích','Get extension'):t('Dạy bằng thao tác','Teach by doing')} <ArrowUpRight/></a>}
    </div>}
    <div className="exec-actions">
      {active?<button disabled={busy||['applying','checking'].includes(run.stage)} onClick={()=>void act('cancel')}>
        <Square/>{t('Dừng phiên','Stop run')}</button>:<>
        <button className="exec-primary" data-run-agent={agent.id} data-run-digest={agent.digest}
          disabled={busy} onClick={()=>void act('run')}><Play/>{busy?t('Đang mở…','Starting…'):
          receipt?t('Chạy lại','Run again'):t('Chạy agent','Run agent')}</button>
        <button aria-label={t('Xóa agent đã lưu','Delete saved agent')} disabled={busy} onClick={()=>void act('remove')}><Trash2/></button>
      </>}
      {browser&&<details><summary>{t('Trang mẫu','Practice pages')}</summary>
        {[['chat',t('Tin nhắn','Messages')],['grid',t('Bảng tính','Sheet')],
          ['incoming',t('Hóa đơn đầu vào','Incoming invoices')],['pending',t('Bảng chờ duyệt','Pending sheet')],
          ['dispatch',t('Phiếu','Form')]].map(([demo,label])=><a key={demo} href={'/?view=recorder&demo='+demo+'&lang='+language}
          target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight/></a>)}
      </details>}
    </div>
  </section>
}

export function ExecutionLibrary({active,compact,filter='',lookup}:{active?:string;compact?:boolean;filter?:string;lookup?:string}){
  const [agents,set]=useState<SavedExecution[]>()
  const [issue,fail]=useState(false)
  const [stamp,update]=useState(0)
  const reload=useCallback(()=>update(n=>n+1),[])
  useEffect(()=>{
    if(!recorderEnabled)return
    const abort=new AbortController()
    void listExecutions(abort.signal).then(r=>{if(!abort.signal.aborted){set(r.agents);fail(false)}})
      .catch(()=>{if(!abort.signal.aborted)fail(true)})
    window.addEventListener('atoms:workflows',reload)
    return ()=>{abort.abort();window.removeEventListener('atoms:workflows',reload)}
  },[stamp,reload])
  const {t}=useLanguage()
  if(!recorderEnabled)return null
  if(active){
    if(issue)return <button onClick={reload}>{t('Chưa đọc được agent. Thử lại','Could not load agent. Retry')}</button>
    if(!agents)return <p role="status">{t('Đang mở agent…','Opening agent…')}</p>
    const found=agents.find(item=>item.id===active)
    return found?<ExecutionAgent key={found.id} agent={found} reload={reload} initialKey={lookup}/>:<p>{t('Agent không còn trong hồ sơ này.','Agent no longer in this profile.')}</p>
  }
  const rows=agents?.filter(a=>a.title.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()))
  if(!rows?.length)return null
  return <details className={'exec-library'+(compact?' exec-compact':'')}>
    <summary><Globe/>{t('Agent web và API','Web and API agents')} · {rows.length}</summary>
    {rows.map(item=><details key={item.id}><summary>{item.title}</summary>
      <ExecutionAgent agent={item} reload={reload}/></details>)}
  </details>
}
