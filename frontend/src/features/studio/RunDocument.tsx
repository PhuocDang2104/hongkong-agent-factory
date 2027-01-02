import { useEffect, useRef, useState } from 'react'
import { readRank } from './ranking'
import { RankSheet, CanvasWindow } from './RankSheet'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Download, FileText, X } from 'lucide-react'
import type { Desk, Receipt } from './operations'
import { readable, summaryDocument, type BriefFile } from './summaryDocument'
import { useLanguage } from './language'
import './run-document.css'
import { TraceLink } from './TraceLink'
import { TableResult } from './assistant/TableResult'
import { registerOf } from './manualRegister'
import { RegisterDownload, RegisterLink } from './RegisterControls'
import { productTourEnabled } from './deployment'
import { chatId } from './tour/requests'
import { RequestSheet } from './tour/RequestSheet'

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
      <TraceLink run={file.entry.traceRun}/>
      <a href={href} download={filename} aria-label={t('Tải HTML','Download HTML')}><Download/><span>{t('Tải HTML','Download HTML')}</span></a>
      <button onClick={close} aria-label={t('Đóng tài liệu','Close document')}><X/></button>
    </header>
    <iframe title={file.title} sandbox="allow-popups allow-popups-to-escape-sandbox allow-downloads" srcDoc={html}/>
  </dialog>,document.body)
}

export function RunViewer({desk,entry,close,stepName}:{desk:Desk;entry:Receipt;close:()=>void;stepName?:string}){
  const {vi,t}=useLanguage()
  const rev=desk.session.versions[entry.version-1]
  const title=stepName??rev?.spec.title??desk.title
  if(entry.sheet){
    if(productTourEnabled && desk.id===chatId && entry.sheet.columns.join('|')==='Item|Quantity')
      return <RequestSheet sheet={entry.sheet} close={close}/>
    const register=registerOf(rev?.factory?.graph)
    return <CanvasWindow title={title} close={close} actions={<>
      {register && entry.version===desk.version && <RegisterLink desk={desk}/>}
      {register && <RegisterDownload sheet={entry.sheet}/>}
      <TraceLink run={entry.traceRun}/>
    </>}>
      <TableResult sheet={entry.sheet} source={register?'register_rows':rev?.factory?.table?.design.source??''}/>
    </CanvasWindow>
  }
  const rows=entry.lines.map(readRank)
  if(rows.length && rows.every(r=>r!==undefined))return <RankSheet title={title} traceRun={entry.traceRun} rows={rows} at={entry.at} close={close} provenance={entry.summary}/>
  if(!readable(entry))return <CanvasWindow close={close} title={title}><div className="flow-items">{t('Không có kết quả phù hợp.','No matches.')}</div></CanvasWindow>
  return <Reader file={{title,plan:stepName?undefined:rev?.policy,entry,vi}} close={close}/>
}

export function RunDocument({desk,entry,auto=false}:{desk:Desk;entry?:Receipt;auto?:boolean}){
  const {t}=useLanguage()
  const [open,show]=useState(auto)
  if(!entry||(!entry.sheet&&!readable(entry)))return null
  const rev=desk.session.versions[entry.version-1]
  const title=rev?.spec.title??desk.title
  const sheet=entry.sheet||readRank(entry.lines[0])
  return <>
    <button type="button" className="read-brief" onClick={()=>show(true)} aria-haspopup="dialog">
      <FileText/><span><b>{sheet?t('Mở bảng','Open sheet'):t('Mở tài liệu','Open document')}</b><small>{productTourEnabled && desk.id===chatId?'Excel':entry.sheet?'Factory':sheet?'CSV':'HTML'} · {title}</small></span><ArrowUpRight/>
    </button>
    {open&&<RunViewer desk={desk} entry={entry} close={()=>show(false)}/>}
  </>
}
