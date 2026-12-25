import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ChevronLeft, LoaderCircle, Shapes, Sparkles, X } from 'lucide-react'
import { HistoryControls } from '../CanvasActions'
import type { WorkflowBack } from '../WorkflowLayout'
import { account, equal } from '../shared'
import { paQueryEnabled } from '../deployment'
import { Pip } from '../recorder/workspace/Pip'
import { useLanguage } from '../language'
import { defaults, type Command, type Config, type NodePositions, type Tracker } from './types'
import { retarget } from './flow'
import { SupplierCanvas } from './SupplierCanvas'
import { Schedule } from './Schedule'
import { TaskReview } from './TaskReview'
import { Sheet, Gmail } from './Review'
import { maskLocal } from './privacy'
import './editor.css'

const empty:Tracker = {revision:0,phase:'idle',config:defaults,scheduled:false,runId:'',at:0,provider:'',rows:[],drafts:[]}
const emptyPositions:NodePositions = {}
const subscribe = (listener:()=>void) => account!.subscribe(listener)
type Panel = 'task'|'sheet'|'gmail'|'settings'|'replace'|'schedule'|''
type Props = {
  back:WorkflowBack; showActivity:()=>void; hiddenPanel:boolean; openQuery:()=>void
}

function Window({name, title, close, children, busy}:{
  name:Panel; title:string; close:()=>void; children:ReactNode; busy:boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const {t} = useLanguage()
  // Put the inbox in the browser's top layer before mounting the nested draft.
  const [shown,setShown]=useState(false)
  useLayoutEffect(()=>{
    const box = dialog.current!
    box.showModal()
    setShown(true)
    return ()=>box.close()
  },[])
  return <dialog ref={dialog} aria-label={title} className={'supplier-dialog sd-'+name}
    onCancel={e=>{e.preventDefault(); if(!busy) close()}}
    onKeyDown={e=>e.stopPropagation()}>
    <button className="sd-close" disabled={busy} onClick={close} aria-label={t('Đóng','Close')}><X /></button>
    {shown && children}
  </dialog>
}

export function SupplierEditor({back,showActivity,hiddenPanel,openQuery}:Props) {
  const { t } = useLanguage()
  const store = account!
  const synced = useSyncExternalStore(subscribe,()=>store.read<Tracker>('tracker') ?? empty)
  const config = useSyncExternalStore(subscribe,()=>store.read<Config>('supplierConfig') ?? defaults)
  const positions = useSyncExternalStore(subscribe,()=>store.read<NodePositions>('supplierPositions') ?? emptyPositions)
  const status = useSyncExternalStore(subscribe,()=>store.status)
  const undo = useSyncExternalStore(subscribe,()=>store.trackerUndo)
  const redo = useSyncExternalStore(subscribe,()=>store.trackerRedo)
  const [local,setLocal] = useState(empty)
  const state = synced.revision >= local.revision ? synced : local
  const [modal,setModal] = useState({name:'' as Panel,revision:0})
  const open = (name:Panel)=>setModal({name,revision:state.revision})
  const panel = modal.name
  const [skills,showSkills]=useState(false)
  const [action,change] = useState<Command['action']>()
  const working = !!action
  const [error,warn] = useState('')
  const busy = working || status === 'saving'
  const locked = equal({...defaults,...config},{...defaults,...state.config})
  const pending = ['checkpoint','review','drafts'].includes(state.phase)
  const close = () => open('')
  useEffect(()=>{
    const settings = () => setModal({name:'settings',revision:state.revision})
    const schedule = () => setModal({name:'schedule',revision:state.revision})
    window.addEventListener('atoms:supplier-settings',settings)
    window.addEventListener('atoms:supplier-schedule',schedule)
    return ()=>{
      window.removeEventListener('atoms:supplier-settings',settings)
      window.removeEventListener('atoms:supplier-schedule',schedule)
    }
  },[state.revision])
  // A modal is an approval of the exact revision that was opened. Never carry a
  // stale edit over to a new run or a decision taken by a second browser.
  useEffect(()=>{
    if (!working && state.revision > modal.revision && panel && panel !== 'settings') {
      setModal({name:'',revision:0})
      warn(t('Hồ sơ vừa thay đổi. Hãy mở lại để kiểm tra.', 'This run changed. Reopen the node to review the latest version.'))
    }
  },[state.revision,modal.revision,working,panel,t])

  const save = (next:Config, layout?:NodePositions) => {
    if(pending||working)return
    void store.write({supplierConfig:retarget(config,next),...(layout?{supplierPositions:layout}:{})})
  }
  const command = async (c:Command) => {
    if (busy || (panel && modal.revision !== state.revision)) return
    if (c.action === 'preview' && (pending || state.scheduled) && panel !== 'replace') return open('replace')
    if (c.action === 'run' && !locked) return
    warn('')
    change(c.action)
    try {
      const next = await store.tracker(['preview','run'].includes(c.action) ? {...c,config} : c,state.revision)
      setLocal(next)
      const showDraft=state.phase!=='drafts' && next.phase==='drafts'
      setModal({name:showDraft||panel==='gmail'?'gmail':'',revision:next.revision})
    } catch {
      close()
      warn(t('Chưa xác nhận được. Kiểm tra kết nối và tải lại trạng thái trước khi thử lại.',
        'Could not confirm this change. Check sync and reload the latest state before retrying.'))
    } finally { change(undefined) }
  }
  const labels = {
    task:t('Duyệt tác vụ','Task review'), sheet:t('Bảng trạng thái','Supplier status'), gmail:'Gmail', settings:t('Cài đặt quy trình','Workflow settings'),
    replace:t('Chạy thử lại?','Start another preview?'), schedule:t('Lịch chạy','Daily schedule'),
  }
  const review = {state,busy,locked,onCommand:command}
  const history={
    undo:!undo||working||pending?undefined:()=>store.travelTracker(false),
    redo:!redo||working||pending?undefined:()=>store.travelTracker(true)
  }
  return <section className="workflow-editor supplier-editor">
    <header className="flow-bar">
      <button className="sd-back" onClick={back.go} aria-label={back.label} title={back.label}><ChevronLeft/></button>
      <strong>Supplier Status Tracker</strong>
      <HistoryControls {...history} />
      <button className="flow-action sd-add" onClick={()=>showSkills(!skills)} aria-expanded={skills}
        aria-label={t('Thêm kỹ năng','Add skill')}><Shapes/><span>{t('Thêm kỹ năng','Add skill')}</span></button>
      {!hiddenPanel && <button className="flow-chat-toggle" onClick={()=>{showSkills(false);openQuery()}}
        aria-label={paQueryEnabled?t('Chat với Pip','Chat with Pip'):t('Trợ lý workflow','Workflow Assistant')}>
        {paQueryEnabled?<Pip motion="idle"/>:<Sparkles/>}<span>{paQueryEnabled?'Pip':t('Trợ lý workflow','Workflow Assistant')}</span></button>}
    </header>
    {error && <div className="sd-warning" role="alert">{error}<button onClick={()=>warn('')}><X/></button></div>}
    <SupplierCanvas {...review} history={history} addSkill={()=>showSkills(true)} reading={action==='preview'||action==='run'} config={config} positions={positions} onConfig={save}
      skills={skills} closeSkills={()=>showSkills(false)} onTask={()=>open('task')}
      onPositions={p=>void store.write({supplierPositions:p})} onActivity={showActivity}
      onSheet={()=>open('sheet')} onGmail={()=>open('gmail')} onSettings={()=>open('settings')}/>
    {panel && <Window name={panel} title={labels[panel]} close={close} busy={working}>
      {panel === 'task' && <TaskReview {...review}/>}
      {panel === 'settings' && <Settings config={config} save={c=>{save(c);close()}}/>}
      {panel === 'sheet' && <Sheet {...review} close={close}/>}
      {panel === 'gmail' && <Gmail key={state.runId} {...review}/>}
      {panel === 'replace' && <div className="sd-pad">
        <h2>{labels.replace}</h2>
        <p>{t('Lần chạy thử mới sẽ thay thế bảng và các thư chưa gửi, đồng thời tắt lịch hiện tại. Lịch sử và thư đã gửi vẫn được giữ.',
          'A new preview replaces this sheet and unsent drafts and pauses the schedule. Activity and sent messages are retained.')}</p>
        <button className="sd-blue" disabled={busy} onClick={()=>command({action:'preview'})}>{t('Chạy thử lại','Replace & preview')}</button>
      </div>}
      {panel === 'schedule' && <Schedule {...review} config={config} save={save} close={close}/>}
      {working && <LoaderCircle className="sd-spin"/>}
    </Window>}
  </section>
}

function Settings({config,save}:{config:Config;save:(c:Config)=>void}) {
  const {t} = useLanguage()
  const [next,set] = useState(config)
  const numeric = (key:'minDays'|'limit'|'hour'|'reminderDays',label:string,min=0,max=365) =>
    <label>{label}<input type="number" required min={min} max={max} defaultValue={next[key]}
      onChange={e=>set({...next,[key]:e.target.valueAsNumber})}/></label>
  const toggle = (key:'mail'|'extract'|'mailSummary'|'gmail'|'readyOnly'|'activeOnly',label:string) =>
    <label><input type="checkbox" checked={next[key]??true} onChange={e=>set({...next,[key]:e.target.checked})}/>{label}</label>
  return <form className="sd-pad" onSubmit={e=>{e.preventDefault();save({...next,owner:maskLocal(next.owner.trim())})}}>
    <h2>{t('Cài đặt quy trình','Workflow settings')}</h2>
    <p>{t('Thay đổi có hiệu lực sau khi chạy thử và duyệt lại.', 'Preview and approve changes before they take effect.')}</p>
    <div className="sd-fields">
      <label>{t('Người phụ trách','Owner')}<input maxLength={40} value={next.owner} placeholder="Risk, Linh…" onChange={e=>set({...next,owner:e.target.value})}/></label>
      <label>{t('Sắp xếp','Sort by')}<select value={next.sort} onChange={e=>set({...next,sort:e.target.value as Config['sort']})}>
        <option value="age">{t('Chờ lâu nhất','Longest wait')}</option><option value="supplier">{t('Nhà cung cấp','Supplier')}</option>
      </select></label>
      {numeric('minDays',t('Thời gian chờ tối thiểu (ngày)','Min. days waiting'))}
      {numeric('limit',t('Số dòng tối đa','Row limit'),1,100)}
      {numeric('reminderDays',t('Nhắc sau (ngày)','Remind after (days)'))}
      <label>{t('Ngôn ngữ thư','Email language')}<select value={next.language} onChange={e=>set({...next,language:e.target.value as Config['language']})}>
        <option value="en">English</option><option value="vi">Tiếng Việt</option>
      </select></label>
    </div>
    <div className="sd-checks">
      {toggle('activeOnly',t('Chỉ đang hoạt động','Active suppliers only'))}
      {toggle('readyOnly',t('Chỉ sẵn sàng ký','Ready to sign only'))}
      {toggle('mail',t('Đọc luồng email','Read email threads'))}
      {toggle('extract','VNPT Extract')}
      {toggle('mailSummary','VNPT Summary')}
      {toggle('gmail',t('Soạn thư nhắc','Draft reminders'))}
    </div>
    <button className="sd-blue">{t('Lưu thay đổi','Save changes')}</button>
  </form>
}
