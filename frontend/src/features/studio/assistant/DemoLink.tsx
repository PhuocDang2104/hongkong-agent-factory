import {useEffect, useId, useRef, useState, type MouseEvent, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {ArrowUpRight, X} from 'lucide-react'
import {useLanguage} from '../language'
import {guidePreview} from '../deployment'
import {preference} from '../preference'
import {Nep} from '../recorder/workspace/Nep'
import {Pip} from '../recorder/workspace/Pip'
import {workspace} from './agents'
import {openDemoTab, plainClick} from './demoTab'
import invoice from './invoice-demo.svg'
import supplier from './supplier-demo.svg'
import './demo-link.css'

type Props = {children: ReactNode; className?: string; description?: string}

export function DemoLink({children, className, description}: Props) {
  const {t,language}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const id=useId()
  const [blocked,retry]=useState('')
  const href=workspace(language)
  const choices=[
    {key:'invoice',url:guidePreview?'/?view=pa&guide=invoices':href,image:invoice,Agent:Pip,title:t('Đối soát hóa đơn','Invoice reconciliation'),
      text:t('Đối chiếu hóa đơn với đơn mua và ghi chênh lệch vào Sheets.', 'Check a purchase order and log the difference in Sheets.')},
    {key:'supplier',url:guidePreview?'/?view=pa&guide=contracts':href+'&demo=supplier',image:supplier,Agent:Nep,title:'Supplier Status Tracker',
      text:t('Dùng Teams và SAP Ariba để tìm hợp đồng có thể trình ký.', 'Use Teams and SAP Ariba to find contracts ready to sign.')},
  ]
  const close=()=>dialog.current?.close()

  useEffect(()=>{
    if(blocked&&dialog.current?.open)heading.current?.focus({preventScroll:true})
  },[blocked])

  function open(event:MouseEvent<HTMLAnchorElement>){
    if(!plainClick(event))return
    if(openDemoTab(event.currentTarget.href)){
      event.preventDefault()
      close()
    }else if(blocked)close()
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
        heading.current?.focus({preventScroll:true})
      }}>{children}</a>
    {createPortal(<dialog className="pa-scenarios" ref={dialog} aria-labelledby={id}
      aria-describedby={blocked?id+'-retry':undefined} data-dark={preference('theme')==='dark'} onClose={()=>retry('')}>
      <div className="pa-scenarios-head">
        <h2 id={id} ref={heading} tabIndex={-1}>{blocked?t('Trình duyệt đã chặn tab mới','Your browser blocked the demo'):
          t('Chọn demo','Choose a demo')}</h2>
        <button className="pa-scenarios-close" type="button" onClick={close} aria-label={t('Đóng','Close')}>
          <X size={18} aria-hidden="true"/>
        </button>
      </div>
      {blocked?<>
        <p className="pa-scenarios-retry" id={id+'-retry'}>{t('Cho phép mở cửa sổ bật lên rồi thử lại.', 'Allow pop-ups for this site, then try again.')}</p>
        <div className="pa-scenarios-actions">
          <button type="button" onClick={close}>{t('Hủy','Cancel')}</button>
          <a href={blocked} target="_blank" rel="noopener noreferrer" onClick={open}>{t('Thử lại','Try again')}</a>
        </div>
      </>:<ul className="pa-scenarios-list">
        {choices.map(({key,url,image,Agent,title,text})=><li key={key}>
          <a className="pa-scenario" data-demo={key} href={url} target="_blank" rel="noopener noreferrer" onClick={open}
            aria-label={title} aria-describedby={id+'-'+key}>
            <span className="pa-scenario-art">
              <img src={image} width="156" height="108" alt=""/>
              <Agent motion="idle"/>
            </span>
            <span className="pa-scenario-copy"><strong>{title}</strong><small id={id+'-'+key}>{text}</small></span>
            <ArrowUpRight className="pa-scenario-arrow" size={18} aria-hidden="true"/>
          </a>
        </li>)}
      </ul>}
    </dialog>,document.body)}
  </>
}
