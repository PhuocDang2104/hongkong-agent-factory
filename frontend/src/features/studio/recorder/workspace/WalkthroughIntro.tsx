import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Database,MessagesSquare,MousePointer2,Pause,Play,Sheet} from 'lucide-react'
import {useLanguage} from '../../language'

export function WalkthroughIntro({start,invoice}:{start:()=>void;invoice:string}){
  const {t}=useLanguage()
  const modal=useRef<HTMLDialogElement>(null)
  const [seconds,tick]=useState(7)
  const [paused,pause]=useState(false)
  useEffect(()=>{
    const node=modal.current!
    node.showModal()
    return ()=>node.close()
  },[])
  useEffect(()=>{
    if(paused)return
    if(!seconds){start();return}
    const timer=window.setTimeout(()=>tick(n=>n-1),1000)
    return ()=>clearTimeout(timer)
  },[seconds,paused,start])
  return <dialog className="wk-intro" ref={modal} aria-labelledby="walk-title" aria-describedby="walk-note"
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
    <div className="walk-start">
      <button type="button" onClick={()=>pause(!paused)}
        aria-label={paused?t('Tiếp tục đếm ngược','Resume countdown'):t('Dừng đếm ngược','Pause countdown')}>
        {paused?<Play/>:<Pause/>}{paused?t('Đã dừng tự phát','Autoplay paused'):t('Tự phát sau ','Starts in ')+seconds+t(' giây','s')}
      </button>
      <button type="button" onClick={start}>{t('Xem thao tác mẫu','Watch example')}<ArrowRight/></button>
    </div>
  </dialog>
}
