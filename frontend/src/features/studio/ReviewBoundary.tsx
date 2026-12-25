import { Check, UserRound, X } from 'lucide-react'
import { useLanguage } from './language'

export type Boundary = {
  status:'locked'|'waiting'|'approved'|'declined'
  label:string
  open:()=>void
  decide?:(allow:boolean)=>void
  disabled?:boolean
  blocked?:boolean
}

/** Render only the controls. The owner of the run rechecks the approval and its revision. */
export function ReviewBoundary({gate,name}:{gate:Boundary;name:string}) {
  const {t}=useLanguage()
  const approve=t('Duyệt bước ','Approve step ')+name
  const decline=t('Từ chối bước ','Decline step ')+name
  const title='Human-in-the-loop · '+name+' · '+gate.label
  return <span className="task-approval supplier-gate nodrag nopan" data-state={gate.status}
    onKeyDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <button type="button" className="review-owner" onClick={gate.open} aria-label={title} title={title}>
      <UserRound strokeWidth={2.2}/>
      {gate.status==='approved'&&<Check className="review-mark"/>}
    </button>
    {gate.decide ? <>
      <button className="review-no" type="button" title={decline} aria-label={decline}
        disabled={gate.disabled} onClick={()=>gate.decide?.(false)}><X/></button>
      <button className="review-yes" type="button" title={approve} aria-label={approve}
        disabled={gate.disabled||gate.blocked} onClick={()=>gate.decide?.(true)}><Check/></button>
    </> : gate.status==='declined' ? <button type="button" className="review-state" onClick={gate.open}>{gate.label}</button>
      : <span className="review-state">{gate.label}</span>}
  </span>
}
