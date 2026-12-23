import { Check, UserRoundCheck } from 'lucide-react'
import { useLanguage } from '../language'
import { supplierBlocks } from './flow'
import type { Command, Tracker } from './types'

export function TaskReview({state,locked,busy,onCommand}:{
  state:Tracker;locked:boolean;busy:boolean;onCommand:(command:Command)=>void
}){
  const {t}=useLanguage()
  const step=state.holding
  if(!step || state.phase!=='checkpoint')return null
  const rows=state.evidence?.[step] ?? state.rows
  const source: string | undefined = ({ariba:'AR',extract:'AR',risk:'RK',suppliers:'VN',mail:'EM',summary:'EM',} as Record<string,string>)[step]
  const block=supplierBlocks(state.config,t)[step]
  return <>
    <header><UserRoundCheck/><div><small>Human-in-the-loop</small><h2>{block.title}</h2></div></header>
    <div className="task-evidence">
      <p>{t('Kiểm tra dữ liệu của bước này trước khi tiếp tục.', 'Review the output of this step before continuing.')}</p>
      {rows.map(row=>{
        const entry=source && row.sources.find(s=>s.id.startsWith(source+'-'))
        return <div key={row.id}><b>{row.id} · {row.supplier}</b>
          {entry ? <a href={entry.url} target="_blank" rel="noopener noreferrer">{entry.summary} ↗</a>
            : <span>{row.contract} · {row.status}</span>}</div>
      })}
      {!rows.length && <small>{t('Không có hồ sơ phù hợp.', 'No matching records.')}</small>}
    </div>
    <footer>
      <button className="sd-alt" disabled={busy} onClick={()=>onCommand({action:'decline_step',step})}>{t('Từ chối','Decline')}</button>
      <button className="sd-blue" disabled={busy||!locked} onClick={()=>onCommand({action:'accept_step',step})}><Check/>{t('Duyệt và tiếp tục','Approve & continue')}</button>
    </footer>
  </>
}
