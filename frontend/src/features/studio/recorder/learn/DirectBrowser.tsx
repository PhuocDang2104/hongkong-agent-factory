import {useEffect,useState,type ReactNode} from 'react'
import {ArrowUpRight, CheckCircle2, MousePointer2} from 'lucide-react'
import {useLanguage} from '../../language'
import {maskLocal} from '../../supplier/privacy'
import {recorderSession,request} from '../flow'
import type {BrowserLink,DirectEdit,DirectTask} from './browserBridge'
import './direct.css'

function Review({task,link,id}:{task:DirectTask;link:BrowserLink;id:string}){
  const {t}=useLanguage()
  const [thinking,wait]=useState(false)
  const [error,setError]=useState('')
  const [exclude,omit]=useState<number[]>([])
  const {stage,goal,excerpts,fields,edits}=task
  const selected=excerpts.map((_,i)=>i).filter(i=>!exclude.includes(i))
  async function analyze(){
    wait(true);setError('')
    try{
      const plan=await request<{reason:string;edits:DirectEdit[]}>('learn/browser/plan',{
        goal,fields,excerpts:selected.map(i=>excerpts[i])})
      if(plan.reason!=='ready'){setError(plan.reason);return}
      await link.command('propose',{id,edits:plan.edits.map(e=>({...e,evidence:e.evidence?selected[e.evidence-1]+1:0}))})
    }catch(e){setError((e as Error).message)}
    finally{wait(false)}
  }
  const source=stage==='source'
  const approved=stage==='approve'
  return <section className="br-box br-direct" aria-live="polite" data-stage={stage}>
    <h2>{source?t('Chọn tab nguồn','Select the source tab'):stage==='target'?t('Chọn tab đích','Select the destination tab'):
      approved?t('Duyệt trên tab đích','Approve in the destination tab'):stage==='running'?t('Đang tìm và kiểm tra các ô…','Finding and checking fields…'):
      t('Kiểm tra dữ liệu gửi cho AI','Review data for AI')}</h2>
    <p>{goal}</p>
    {task.source&&<small>{task.source}{task.target?' → '+task.target:''}</small>}
    {(source||stage==='target')&&<p className="br-instruction">{source?
      t('Mở trang có nội dung mẫu. Bấm ATOMS trên thanh công cụ Chrome, chọn “Đọc tab nguồn”.',
      'Open your sample text in another tab. Select ATOMS in the Chrome toolbar and choose “Read source tab”.'):
      t('Mở ATOMS trên tab đích. Cấp quyền trong phiên để tự điền, hoặc chọn đọc tab đích để duyệt từng thay đổi.',
      'Open ATOMS on the destination tab. Allow session access to fill fields, or read the tab to review each edit.')}</p>}
    {stage==='review'&&<>
      {!!excerpts.length&&<div className="br-excerpts">
        <strong>{t('Chọn đoạn cần dùng','Choose excerpts')}</strong>
        {excerpts.map((text,i)=><label key={i}>
          <input type="checkbox" checked={selected.includes(i)} disabled={thinking} onChange={e=>
            omit(e.target.checked?exclude.filter(n=>n!==i):[...exclude,i])}/>{text}</label>)}
      </div>}
      <details open className="br-controls">
        <summary>{fields.length} {t('ô có thể điền','editable fields')} · {task.target}</summary>
        {fields.map((f,i)=><div key={i}>{[...f.row,f.label].join(' · ')} <b>{f.current||'∅'}</b>
          {f.options.length?' ('+f.options.join(', ')+')':''}</div>)}
      </details>
      <small>{t('Chỉ dùng dữ liệu mẫu. Yêu cầu, nội dung đã chọn và các ô trên sẽ được gửi tới nhà cung cấp AI. Bước này chưa ghi dữ liệu.',
        'Synthetic data only. The model provider receives the task, selected excerpts and listed fields. No edits are applied yet.')}</small>
      {error&&<p role="alert">{error==='ambiguous'?t('Chưa xác định được một dòng hoặc giá trị duy nhất. Thu hẹp nội dung nguồn hoặc bổ sung mã dòng.',
        'Ambiguous row or value. Narrow the source or include a unique row key.'):
        error==='unchanged'?t('Các ô đã khớp.','Fields already match.'):
        error==='missing'||error==='unsupported'?t('Thiếu giá trị gốc hoặc ô phù hợp. Hãy kiểm tra lại yêu cầu và dữ liệu.',
        'Missing literal values or compatible fields. Check your task and data.'):
        ['413','422'].includes(error)?t('Dữ liệu quá lớn hoặc có nội dung riêng tư. Hãy dùng mẫu nhỏ hơn.','Large or sensitive input. Try a smaller sample.'):
        t('Chưa phân tích được. Thử lại hoặc bắt đầu phiên mới.','Analysis failed. Retry or start a new session.')}</p>}
    </>}
    {(approved||stage==='running')&&<>
      <ul className="br-steps">{edits.map(e=><li key={e.field}>
        <div>{[e.key,fields[e.field].label].filter(Boolean).join(' · ')}</div>
        <b>{fields[e.field].current||'∅'} → {e.value}</b>
        <small>{e.evidence?excerpts[e.evidence-1]:goal}</small>
      </li>)}</ul>
      {approved&&<p className="br-instruction">{t('Mở lại tiện ích ATOMS trên đúng tab đích. Kiểm tra các ô rồi chọn “Áp dụng trên tab này”.',
        'Open ATOMS again on the destination tab. Check the edits, then choose “Apply in this tab”.')}</p>}
    </>}
    {stage!=='running'&&<div className="br-row">
      <button disabled={link.busy} onClick={()=>void link.command('cancel',{id}).catch(()=>{})}>{t('Hủy phiên','Cancel session')}</button>
      {stage==='review'&&<button className="lr-primary" disabled={link.busy||thinking||!!excerpts.length&&!selected.length}
        onClick={()=>void analyze()}>{thinking?t('Đang tìm ô…','Matching fields…'):t('Đề xuất thay đổi','Suggest edits')}</button>}
    </div>}
  </section>
}

export function DirectBrowser({link,download}:{link:BrowserLink;download:ReactNode}){
  const {t,language}=useLanguage()
  const [goal,write]=useState('')
  const [single,setSingle]=useState(false)
  const status=link.status
  const task=status?.direct
  useEffect(()=>{
    const id=new URLSearchParams(location.search).get('task')
    if(!id||!window.BroadcastChannel)return
    const channel=new BroadcastChannel('atoms.direct.'+id)
    channel.onmessage=e=>{
      if(typeof e.data?.goal==='string')write(v=>v||e.data.goal)
      channel.close()
    }
    channel.postMessage('ready')
    return ()=>channel.close()
  },[])
  if(!link.online||!status||!['idle','finished','error','direct'].includes(status.phase))return null
  const [major,minor]=status.version.split('.').map(Number)
  if(major===1&&minor<2)return <section className="br-box">
    <h2>{t('Cập nhật ATOMS để thao tác trực tiếp','Update ATOMS to use direct edits')}</h2>
    <p>{t('Giải nén bản mới vào thư mục cũ, bấm tải lại tiện ích tại chrome://extensions rồi tải lại trang này.',
      'Unzip into the existing folder, reload the extension at chrome://extensions, then reload this tab.')}</p>{download}
  </section>
  const instruction=goal.trim().replace(/\s+/g,' ')
  const privateInput=maskLocal(instruction)!==instruction
  const start=()=>void link.command('direct',{session:recorderSession(),goal:instruction,single}).catch(()=>{})
  return <>
    {status.reason==='unchanged'?<p role="status">{t('Các ô đã khớp.','Fields already match.')}</p>:status.directResult&&<p role="status" className="br-output"><CheckCircle2/>{t('Đã kiểm tra lại','Verified')} {status.done}/{status.steps.length}
      {' · '}{t('Kiểm tra trạng thái lưu tại trang đích.','Check save status on the destination site.')}</p>}
    {status.reason==='changed'&&<p role="alert">{t('Trang đã thay đổi hoặc không xác minh được kết quả. Số ô đã kiểm tra',
      'Page changed or verification failed. Verified fields')} {status.done}/{status.steps.length}. {t('Kiểm tra lại trước khi thử tiếp.','Check the page before retrying.')}</p>}
    {task?<Review key={status.id} task={task} link={link} id={status.id!}/>:
      <section className="br-box br-direct">
        <h2><MousePointer2/>{t('Thao tác trực tiếp','Use browser directly')}</h2>
        <p>{t('Chọn các tab và cấp quyền khi bắt đầu. Dùng lại cùng yêu cầu trong phiên để chạy tiếp mà không cần duyệt lại.',
          'Select tabs and authorize once at the start. Repeat the same instructions on those tabs without another prompt.')}</p>
        <div className="br-inline" role="group" aria-label={t('Nguồn dữ liệu','Input source')}>
          <button aria-pressed={!single} onClick={()=>setSingle(false)}>{t('Đọc từ tab khác','Read another tab')}</button>
          <button aria-pressed={single} onClick={()=>setSingle(true)}>{t('Dùng lời nhắn','Use instructions only')}</button>
        </div>
        <label>{t('Việc cần làm','Task')}
          <textarea rows={3} value={goal} maxLength={3000} onChange={e=>write(e.target.value)}
            placeholder={t('Nêu ô cần điền và cách xác định đúng dòng…','Describe the fields and how to identify the row…')}/>
        </label>
        <div className="br-row">
          <button disabled={link.busy||privateInput||!instruction||goal.length>3000} className="lr-primary" data-direct-mode={single?'single':'pair'} onClick={start}>
            {t('Bắt đầu phiên','Start session')}</button>
          <button className="lr-subtle" onClick={()=>{setSingle(false);write(t(
            'Đọc tin nhắn mới nhất. Tìm dòng trùng tên mặt hàng, điền tiến độ và người phụ trách theo nguyên văn. Giữ nguyên các ô khác.',
            'Read the latest message. Match the item name and copy the exact status and owner. Leave other cells unchanged.'))}}>
            {t('Dùng yêu cầu mẫu','Use sample task')}</button>
        </div>
        {privateInput&&<p role="alert">{t('Hãy bỏ dữ liệu riêng tư khỏi yêu cầu và mô tả tên cột cần dùng.',
          'Remove private values from the task and describe the column names to use.')}</p>}
        <small>{t('Mỗi phiên kéo dài 5 phút. Chỉ hỗ trợ văn bản và ô nhập trên web. Không tự gửi biểu mẫu.',
          'Sessions last 5 minutes. Visible text and web fields only. No form submission.')}</small>
      </section>}
    {(!task||['source','target'].includes(task.stage))&&<div className="br-inline br-samples">
      <span>{t('Thử với dữ liệu mẫu','Try synthetic data')}</span>
      {['chat','grid'].map((demo,i)=><a key={demo} href={'/?view=recorder&demo='+demo+'&lang='+language}
        target="_blank" rel="noopener noreferrer">{i?t('Bảng Excel mẫu','Sample Excel sheet'):t('Tin Zalo mẫu','Sample Zalo chat')}<ArrowUpRight/></a>)}
    </div>}
  </>
}
