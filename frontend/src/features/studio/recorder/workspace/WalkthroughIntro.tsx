import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Database,LockKeyhole,MessagesSquare,MousePointer2,Pause,Play,RotateCcw,Sheet} from 'lucide-react'
import {useLanguage} from '../../language'
import type {Desk} from './Apps'
import {Pip} from './Pip'
import {cue} from './story'
import type {Row} from './model'

function useIntroDialog(){
  const modal=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=modal.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return modal
}

type CompleteProps={row:Row;steps:number;href:string;close:()=>void;restart:()=>void}
export function DemoComplete({row,steps,href,close,restart}:CompleteProps){
  const {t,vi}=useLanguage()
  const modal=useIntroDialog()
  const invoice=<span>{row.invoice}</span>
  const order=<span>{row.code}</span>
  const higher=row.billed>row.amount
  const amount=<strong>{Math.abs(row.delta).toLocaleString(t('vi-VN','en-US'))}{t(' ₫',' VND')}</strong>
  return <dialog ref={modal} className="wk-intro wk-handoff wk-complete" aria-labelledby="complete-title"
    aria-describedby="complete-note" onCancel={close}>
    <div className="demo-speaker"><Pip motion="idle"/>{t('Demo đã hoàn tất','Demo complete')}</div>
    <h1 id="complete-title" tabIndex={-1}>{t('Pip đã học được cách bạn làm việc!','Pip learned how you work!')}</h1>
    <p id="complete-note">{vi?
      <>Pip làm theo {steps} bước bạn đã chỉ và {row.delta===0?
        <>xác nhận hóa đơn {invoice} khớp với đơn mua {order}.</>:
        <>phát hiện hóa đơn {invoice} {higher?'cao':'thấp'} hơn đơn mua {order} {amount}.</>}</>:
      <>Pip followed your {steps} steps and {row.delta===0?
        <>confirmed that invoice {invoice} matched order {order}.</>:
        <>found that invoice {invoice} was {amount} {higher?'higher':'lower'} than order {order}.</>}</>}</p>
    <div className="agent-start">
      <a className="wk-primary" href={href}>{t('Xem Canvas','View Canvas')}<ArrowRight/></a>
      <button type="button" className="complete-explore" onClick={close}>{t('Tiếp tục khám phá','Keep exploring')}</button>
      <button type="button" className="complete-restart" onClick={restart}><RotateCcw/>{t('Xem lại từ đầu','Restart demo')}</button>
    </div>
  </dialog>
}

export function AgentIntro({s,room}:Desk){
  const {t}=useLanguage()
  const modal=useIntroDialog()
  const story=cue(s,t)
  return <dialog className="wk-intro wk-handoff" data-handoff="true" ref={modal} aria-labelledby="agent-title"
    aria-describedby="agent-note" onCancel={e=>e.preventDefault()}>
    <div className="demo-speaker"><Pip motion="idle"/>{t('Phần 2 / 2 · ATOMS thực hiện','Part 2 of 2 · Agent run')}</div>
    <h1 id="agent-title">{story.title}</h1>
    <p id="agent-note">{story.body}</p>
    <div className="agent-start">
      <button type="button" className="wk-primary" onClick={()=>room.perform('another')}>{t('Bắt đầu','Start')}<ArrowRight/></button>
    </div>
  </dialog>
}

export function WalkthroughIntro({start,invoice,demo}:{start:()=>void;invoice:string;demo:boolean}){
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
    <p id="walk-note">{t(`Con trỏ đen phát lại cách người dùng đối soát hóa đơn ${invoice}. ATOMS sẽ học từ bản ghi này rồi tự xử lý một hóa đơn khác.`,
      `The black cursor replays how a user checks invoice ${invoice}. ATOMS will learn from these steps, then check a different invoice on its own.`)}</p>
    <div className="walk-route">
      <div><MessagesSquare/><b>Messages</b>{t('Đọc hóa đơn','Read invoice')}</div><ArrowRight/>
      <div><Database/><b>Database</b>{t('Tra đơn mua','Find order')}</div><ArrowRight/>
      <div><Sheet/><b>Sheets</b>{t('Đối soát','Reconcile')}</div>
    </div>
    {demo&&<div id="walk-access"><LockKeyhole/>{t('Bạn chỉ xem khi demo đang chạy. Nhấn “Bắt đầu” để xem phần 2. Sau đó, bạn có thể tự do khám phá cả ba ứng dụng.',
      'The demo is view-only. Select Start for part 2, then explore all three apps freely.')}</div>}
    <div className="walk-start">
      <button type="button" onClick={()=>pause(!paused)}
        aria-label={paused?t('Tiếp tục đếm ngược','Resume countdown'):t('Dừng đếm ngược','Pause countdown')}>
        {paused?<Play/>:<Pause/>}{paused?t('Đã dừng tự phát','Autoplay paused'):t('Tự phát sau ','Starts in ')+seconds+t(' giây','s')}
      </button>
      <button type="button" onClick={start}>{t('Xem thao tác mẫu','Watch example')}<ArrowRight/></button>
    </div>
  </dialog>
}
