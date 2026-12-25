import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowRight,Database,LockKeyhole,MessagesSquare,MousePointer2,Pause,Play,RotateCcw,Sheet,Workflow} from 'lucide-react'
import {useLanguage} from '../../language'
import type {Desk} from './Apps'
import {Pip} from './Pip'
import {cue} from './story'
import {signed,type Row} from './model'

function useIntroDialog(){
  const modal=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=modal.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return modal
}

export function DemoComplete({row,href,close}:{row:Row;href:string;close:()=>void}){
  const {t}=useLanguage()
  return <Completion href={href} close={close} title={t('Xem cách agent đối soát hóa đơn?','See how the agent reconciled the invoice?')}
    body={t(
      `Agent đã ghi ${row.invoice} vào bảng với chênh lệch ${signed(row.delta)} ₫. Mở Canvas để xem từng bước xử lý hoặc ở lại bảng để tự do khám phá.`,
      `The agent recorded ${row.invoice} with a difference of ${signed(row.delta)} VND. Open Canvas to inspect each step, or stay here to explore the workbook.`)}/>
}

export function Completion({title,body,href,close,label}:{title:string;body:string;href:string;close:()=>void;label?:string}){
  const {t}=useLanguage()
  const modal=useIntroDialog()
  return <dialog ref={modal} className="wk-intro wk-handoff wk-complete" aria-labelledby="complete-title"
    aria-describedby="complete-note" onCancel={close}>
    <div className="demo-speaker"><Pip motion="idle"/>{label??t('Demo đã hoàn tất','Demo complete')}</div>
    <h1 id="complete-title">{title}</h1>
    <p id="complete-note">{body}</p>
    <div className="agent-start">
      <a className="wk-primary" href={href}><Workflow/>{t('Xem Canvas','View Canvas')}</a>
      <button type="button" onClick={close}>{t('Tiếp tục khám phá','Keep exploring')}</button>
    </div>
  </dialog>
}

export function AgentIntro({s,room}:Desk){
  const {t}=useLanguage()
  return <AgentHandoff story={cue(s,t)} start={()=>room.perform('another')} reset={()=>room.send({kind:'reset'})}/>
}

export function AgentHandoff({story,start,reset}:{story:{title:string;body:string};start:()=>void;reset:()=>void}){
  const {t}=useLanguage()
  const modal=useIntroDialog()
  return <dialog className="wk-intro wk-handoff" data-handoff="true" ref={modal} aria-labelledby="agent-title"
    aria-describedby="agent-note" onCancel={e=>e.preventDefault()}>
    <div className="demo-speaker"><Pip motion="idle"/>{t('Phần 2 / 2 · ATOMS thực hiện','Part 2 of 2 · Agent run')}</div>
    <h1 id="agent-title">{story.title}</h1>
    <p id="agent-note">{story.body}</p>
    <div className="agent-start">
      <button type="button" className="wk-primary" onClick={start}>{t('Bắt đầu','Start')}<ArrowRight/></button>
      <button type="button" onClick={reset}><RotateCcw/>{t('Xem lại từ đầu','Restart demo')}</button>
    </div>
  </dialog>
}

export function WalkthroughIntro({start,invoice,demo}:{start:()=>void;invoice:string;demo:boolean}){
  const {t}=useLanguage()
  return <DemoIntro demo={demo} start={start} note={t(`Con trỏ đen phát lại cách người dùng đối soát hóa đơn ${invoice}. ATOMS sẽ học từ bản ghi này rồi tự xử lý một hóa đơn khác.`,
      `The black cursor replays how a user checks invoice ${invoice}. ATOMS will learn from these steps, then check a different invoice on its own.`)}
    access={t('Bạn chỉ xem khi demo đang chạy. Nhấn “Bắt đầu” để xem phần 2. Sau đó, bạn có thể tự do khám phá cả ba ứng dụng.',
      'The demo is view-only. Select Start for part 2, then explore all three apps freely.')} route={<>
      <div><MessagesSquare/><b>Messages</b>{t('Đọc hóa đơn','Read invoice')}</div><ArrowRight/>
      <div><Database/><b>Database</b>{t('Tra đơn mua','Find order')}</div><ArrowRight/>
      <div><Sheet/><b>Sheets</b>{t('Đối soát','Reconcile')}</div>
    </>}/>
}

export function DemoIntro({start,demo,note,route,access}:{start:()=>void;demo:boolean;note:string;route:ReactNode;access:string}){
  const {t}=useLanguage()
  const modal=useIntroDialog()
  const [seconds,tick]=useState(7)
  const [paused,pause]=useState(false)
  useEffect(()=>{
    if(paused)return
    if(!seconds){start();return}
    const timer=window.setTimeout(()=>tick(n=>n-1),1000)
    return ()=>clearTimeout(timer)
  },[seconds,paused,start])
  return <dialog className="wk-intro" ref={modal} aria-labelledby="walk-title" aria-describedby={demo?'walk-note walk-access':'walk-note'}
    onCancel={e=>{e.preventDefault();pause(true)}}>
    <div className="walk-head"><MousePointer2 fill="currentColor" aria-hidden="true"/>{t('Phần 1 / 2 · Bản ghi chuẩn bị sẵn','Part 1 of 2 · Prerecorded example')}</div>
    <h1 id="walk-title">{t('Người dùng làm mẫu','A user demonstrates the task')}</h1>
    <p id="walk-note">{note}</p>
    <div className="walk-route">{route}</div>
    {demo&&<div id="walk-access"><LockKeyhole/>{access}</div>}
    <div className="walk-start">
      <button type="button" onClick={()=>pause(!paused)}
        aria-label={paused?t('Tiếp tục đếm ngược','Resume countdown'):t('Dừng đếm ngược','Pause countdown')}>
        {paused?<Play/>:<Pause/>}{paused?t('Đã dừng tự phát','Autoplay paused'):t('Tự phát sau ','Starts in ')+seconds+t(' giây','s')}
      </button>
      <button type="button" onClick={start}>{t('Xem thao tác mẫu','Watch example')}<ArrowRight/></button>
    </div>
  </dialog>
}
