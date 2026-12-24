import {useRef,useState} from 'react'
import {ArrowRight,ChevronDown,CircleDot,Database,MessageSquare,MonitorUp,Square,Video,X} from 'lucide-react'
import {useLanguage} from '../../language'
import {openTool} from '../../assistant/agents'
import {AgentDialog} from '../../assistant/ReviewAgent'
import type {Desk} from './Apps'
import type {Panel} from './Panels'
import {programForTable} from './training'

export function TeachingTools({room,s,open}:Desk&{open:(p:Panel)=>void}){
  const {t,language}=useLanguage()
  const {loadingGuide}=room.snapshot()
  const menu=useRef<HTMLDetailsElement>(null)
  const active=s.teaching?.active
  const progress=programForTable(s)
  if(room.pane)return <small>{active?t('Đang ghi','Recording'):t('Tab liên kết','Linked tab')}</small>
  return <div className="wk-lessons">
    {active&&<span className="wk-steps" role="status">{progress?
      progress.steps.length+t(' bước',' steps'):t('Đang ghi','Recording')}</span>}
    <button className="wk-record" data-active={!!active} disabled={loadingGuide}
      onClick={()=>active?open('finish'):room.capture()}>
      {active?<Square fill="currentColor"/>:<CircleDot/>}
      {loadingGuide?t('Đang mở…','Starting…'):active?t('Dừng và xem','Stop & review'):t('Bắt đầu ghi','Start recording')}
    </button>
    <details ref={menu} className="wk-alternatives" onBlur={e=>{
      if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
    }} onKeyDown={e=>{if(e.key==='Escape'&&menu.current){
      menu.current.open=false;menu.current.querySelector('summary')?.focus()
    }}}>
      <summary aria-label={t('Cách ghi khác','More capture options')}><ChevronDown/></summary>
      <div>
        <a href={openTool(language,'capture')}><MonitorUp/>{t('Ghi màn hình','Record screen')}</a>
        <a href={openTool(language,'video')}><Video/>{t('Dùng video có sẵn','Use a video')}</a>
        {active&&<button onClick={()=>{if(menu.current)menu.current.open=false;room.send({kind:'finishTeaching'})}}>
          {t('Hủy bản ghi, giữ bảng','Discard recording and keep sheet')}</button>}
      </div>
    </details>
  </div>
}

export function TeachingHint({s,room}:Desk){
  const {t}=useLanguage()
  const [hidden,hide]=useState(false)
  const active=s.teaching?.active
  const loading=room.snapshot().loadingGuide
  if(hidden||room.pane||s.app!=='sheets'||s.work.sheet!=='blank'||Object.keys(s.work.blank).length)return null
  return <section className="wk-hint" aria-label={t('Bắt đầu làm mẫu','Start demonstrating')}>
    <button className="wk-hint-close" aria-label={t('Ẩn gợi ý','Hide tip')} onClick={()=>hide(true)}><X/></button>
    <strong>{active?t('Đang ghi thao tác trong Workspace','Recording Workspace actions'):
      t('Bạn muốn bắt đầu từ đâu?','Where would you like to start?')}</strong>
    <p>{active?t('Chỉ ghi bước xử lý dữ liệu mẫu. Tin nhắn bạn gõ và câu SQL ở lại đây.',
      'Only sample data operations are captured. Typed messages and SQL stay here.'):
      t('Chọn một cách làm mẫu để bắt đầu ghi. Bạn cũng có thể tự dùng ba ứng dụng trước.',
        'Choose a task to start recording, or explore the three apps first.')}</p>
    <div>
      <button disabled={loading} onClick={()=>active?room.perform('messages'):room.capture('messages')}>
        <MessageSquare/>{active?t('Mở hóa đơn','Open an invoice'):t('Ghi từ hóa đơn','Record an invoice')}</button>
      <button disabled={loading} onClick={()=>active?room.perform('database'):room.capture('database')}>
        <Database/>{active?t('Lấy dữ liệu','Get data'):t('Ghi từ Database','Record a query')}</button>
    </div>
  </section>
}

export function TeachingHelp({s,room,close}:Desk&{close:()=>void}){
  const {t,language}=useLanguage()
  return <AgentDialog label={t('Cần thêm một bước','One more step')} close={close}>
    <div className="ag-form wk-help-record">
      <p>{s.teaching?.transferred?
        t('Bảng đã thay đổi. Giữ nguyên dữ liệu gốc, thêm công thức giữa hai cột số ở cột trống kế bên rồi thử lại.',
          'The table changed. Keep the original data and put a formula between two number columns in the next empty column.'):
        t('Chưa có quy tắc nào có thể chạy lại. Bạn có thể làm mẫu theo một trong hai cách sau.',
          'No reusable rule yet. Try either of these examples.')}</p>
      <button className="ag-secondary" onClick={()=>{close();room.perform('messages')}}>
        <MessageSquare/>{t('Messages · Sao chép thông tin trên một hóa đơn','Messages · Copy details from an invoice')}<ArrowRight/>
      </button>
      <button className="ag-secondary" onClick={()=>{close();room.perform('database')}}>
        <Database/>{t('Database · Chạy SELECT hoặc chuyển bảng sang Sheets','Database · Run SELECT or export to Sheets')}<ArrowRight/>
      </button>
      <p>{t('Với thao tác khác, bạn có thể dùng video hoặc ghi màn hình.','For other tasks, use video or record your screen.')}</p>
      <a href={openTool(language,'capture')}>{t('Ghi màn hình','Record screen')}</a>
    </div>
    <div className="ag-actions">
      <button className="ag-secondary" onClick={()=>{room.send({kind:'finishTeaching'});close()}}>{t('Hủy bản ghi','Discard')}</button>
      <button className="ag-solid" onClick={close}>{t('Ghi tiếp','Keep recording')}</button>
    </div>
  </AgentDialog>
}
