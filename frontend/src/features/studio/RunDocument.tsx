import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Download, FileText, X } from 'lucide-react'
import type { Desk, Receipt } from './operations'
import { readable, summaryDocument, type BriefFile } from './summaryDocument'
import { useLanguage } from './language'
import './run-document.css'

function Reader({file,close}:{file:BriefFile;close:()=>void}){
  const {t}=useLanguage()
  const dialog=useRef<HTMLDialogElement>(null)
  const [{html,filename}]=useState(()=>summaryDocument(file,location.origin))
  const [href,link]=useState('')
  useEffect(()=>{
    const el=dialog.current!
    const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
    link(url)
    el.showModal()
    return ()=>{el.close();URL.revokeObjectURL(url)}
  },[html])
  return createPortal(<dialog ref={dialog} className="run-reader" aria-label={file.title}
    onCancel={close} onKeyDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <header><FileText/><strong>{file.title}</strong>
      <a href={href} download={filename} aria-label={t('Tải HTML','Download HTML')}><Download/><span>{t('Tải HTML','Download HTML')}</span></a>
      <button onClick={close} aria-label={t('Đóng tài liệu','Close document')}><X/></button>
    </header>
    <iframe title={file.title} sandbox="allow-popups allow-popups-to-escape-sandbox allow-downloads" srcDoc={html}/>
  </dialog>,document.body)
}

export function RunDocument({desk,entry,auto=false}:{desk:Desk;entry?:Receipt;auto?:boolean}){
  const {vi,t}=useLanguage()
  const [open,show]=useState(auto)
  if(!entry||!readable(entry))return null
  const rev=desk.session.versions[entry.version-1]
  const title=rev?.spec.title??desk.title
  return <>
    <button type="button" className="read-brief" onClick={()=>show(true)} aria-haspopup="dialog">
      <FileText/><span><b>{t('Mở tài liệu','Open document')}</b><small>HTML · {title}</small></span><ArrowUpRight/>
    </button>
    {open&&<Reader file={{title,plan:rev?.policy,entry,vi}} close={()=>show(false)}/>}
  </>
}
