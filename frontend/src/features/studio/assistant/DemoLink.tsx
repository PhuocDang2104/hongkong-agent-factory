import {useId, useRef, useState, type MouseEvent, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {ArrowUpRight, Files, ReceiptText, X} from 'lucide-react'
import {useLanguage} from '../language'
import {preference} from '../preference'
import {workspace} from './agents'
import {openDemoTab, plainClick} from './demoTab'
import './demo-link.css'

type Props = {children: ReactNode; className?: string; description?: string}

export function DemoLink({children, className, description}: Props) {
  const {t,language}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const id=useId()
  const [blocked,retry]=useState('')
  const href=workspace(language)
  const choices=[
    {url:href, Icon:ReceiptText, title:t('Đối soát hóa đơn','Invoice reconciliation'),
      text:t('So hóa đơn với đơn mua, ghi chênh lệch vào Sheets.', 'Check a purchase order and log the difference in Sheets.')},
    {url:href+'&demo=supplier', Icon:Files, title:'Supplier Status Tracker',
      text:t('Từ Teams đến SAP Ariba. Hợp đồng nào có thể trình ký?', 'From Teams to SAP Ariba. Which contract is ready to sign?')},
  ]
  function open(event:MouseEvent<HTMLAnchorElement>){
    if(!plainClick(event))return
    if(openDemoTab(event.currentTarget.href)){
      event.preventDefault()
      dialog.current?.close()
    }else if(blocked)dialog.current?.close()
    else{
      event.preventDefault()
      retry(event.currentTarget.href)
    }
  }
  return <>
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}
      aria-label={t('Xem demo','Watch demo')} aria-describedby={description} aria-haspopup="dialog" title={t('Mở trong tab mới','Opens in a new tab')}
      onClick={event=>{
        if(!plainClick(event))return
        event.preventDefault()
        retry('')
        dialog.current?.showModal()
      }}>{children}</a>
    {createPortal(<dialog className="pa-scenarios" ref={dialog} aria-labelledby={id}
      data-dark={preference('theme')==='dark'} onClose={()=>retry('')}>
      <header>
        <h2 id={id}>{blocked?t('Trình duyệt đã chặn tab mới','Your browser blocked the demo'):
          t('Chọn demo','Choose a demo')}</h2>
        <button type="button" onClick={()=>dialog.current?.close()} aria-label={t('Đóng','Close')}><X size={19}/></button>
      </header>
      {blocked?<><p>{t('Cho phép mở cửa sổ bật lên rồi thử lại.', 'Allow pop-ups for this site, then try again.')}</p>
        <footer><button type="button" onClick={()=>dialog.current?.close()}>{t('Hủy','Cancel')}</button>
          <a href={blocked} target="_blank" rel="noopener noreferrer" onClick={open}>{t('Thử lại','Try again')}</a></footer></>:
        choices.map(({url,Icon,title,text})=><a key={url} href={url} target="_blank" rel="noopener noreferrer"
          onClick={open} aria-label={title}>
          <i><Icon size={22}/></i>
          <span><strong>{title}</strong><small>{text}</small></span>
          <ArrowUpRight size={18}/>
        </a>)}
    </dialog>,document.body)}
  </>
}
