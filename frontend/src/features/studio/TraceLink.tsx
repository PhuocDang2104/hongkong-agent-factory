import { useEffect, useState } from 'react'
import { Activity, ExternalLink } from 'lucide-react'
import { useLanguage } from './language'
import { watchTrace } from './runtimeTrace'
import './trace-link.css'

// Receipts never supply a hyperlink. Resolve the opaque run through this deployment.
export function TraceLink({run}:{run?:string}) {
  const {t}=useLanguage()
  const key=run?.replaceAll('-','')
  const [link,setLink]=useState<{key:string;url:string}>()
  useEffect(()=>{
    if(!key)return
    return watchTrace(key,url=>setLink({key,url}))
  },[key])
  if(!link||key!==link.key)return null
  const label=t('Xem trace','View Trace')
  return <a className="runtime-trace" href={link.url} target="_blank" rel="noopener noreferrer"
    title={label+' · Langfuse'} aria-label={label}>
    <Activity aria-hidden/><span>{label}</span><ExternalLink aria-hidden/>
  </a>
}
