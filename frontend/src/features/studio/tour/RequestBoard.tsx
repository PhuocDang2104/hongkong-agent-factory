import { ArrowRight, List, Plus, SendHorizontal, Smile, UserRound, UsersRound } from 'lucide-react'
import { ExcelMark, TeamsMark } from './RequestApps'
import './request-sheet.css'

type RequestRow = {message:string;item:string;quantity:string|number}
type Props = {
  rows:RequestRow[]
  active:number
  motion:boolean
  select?:(index:number)=>void
  filled?:number
  selecting?:boolean
  entry?:{item:string;quantity:string;column:'item'|'quantity'}
}

// One workspace for the two demonstrations and the completed run. Only the
// completed run exposes controls for matching a message to its row.
export function RequestBoard({rows,active,motion,select,entry,filled=rows.length,selecting=true}:Props) {
  const lesson=!select
  return <div className="request-sheet" data-motion={motion} data-lesson={lesson}>
    <section className="rq-teams" aria-label="Teams chat">
      <div className="rq-app"><TeamsMark/>Teams</div>
      <div className="rq-thread"><UsersRound/><span>Equipment requests</span></div>
      {rows.map(({message},i)=>{
        const bubble=<><i><UserRound/></i><span>{message}</span></>
        return <div key={i} className="rq-message" data-selected={active===i}>
          {select ? <button className="rq-bubble" type="button" aria-pressed={active===i} aria-label={message}
            onPointerEnter={e=>{if(e.pointerType==='mouse')select(i)}} onFocus={()=>select(i)} onClick={()=>select(i)}>
            {bubble}
          </button> : <div className="rq-bubble">{bubble}</div>}
          {active===i && i<filled && <div className="rq-link" aria-hidden="true"><ArrowRight/></div>}
        </div>
      })}
      <div className="rq-compose" aria-hidden="true">
        <div><span>Type a message</span><Smile/><Plus/><SendHorizontal/></div>
      </div>
    </section>
    <section className="rq-excel" aria-label="Excel">
      <div className="rq-app"><ExcelMark/>Excel<span>Requests.xlsx</span></div>
      <table aria-label="Requests from Teams">
        <thead>
          <tr className="rq-columns" aria-hidden="true"><th/><th>A</th><th>B</th></tr>
          <tr><th aria-label="Row 1" data-number="1"/><th scope="col">Item</th><th scope="col">Quantity</th></tr>
        </thead>
        <tbody>{rows.map(({item,quantity},i)=><tr key={i} className="cp-row" data-filled={i<filled}
          data-selected={active===i && selecting}
          onPointerEnter={select ? e=>{if(e.pointerType==='mouse')select(i)} : undefined}
          onClick={select ? ()=>select(i) : undefined}>
          <th scope="row" aria-label={'Row '+(i+2)} data-number={i+2}/>
          <td data-typing={active===i && entry?.column==='item'}>{select ? <button onFocus={()=>select(i)} type="button" aria-pressed={active===i}
            aria-label={'Show message for '+item+', quantity '+quantity}>{item}</button> : i<filled ? item : active===i && entry?.item}</td>
          <td data-typing={active===i && entry?.column==='quantity'}>{i<filled ? quantity : active===i && entry?.quantity}</td>
        </tr>)}</tbody>
        <tfoot aria-hidden="true"><tr><th data-number={rows.length+2}/><td/><td/></tr></tfoot>
      </table>
      <div className="rq-tabs" aria-hidden="true"><List/><span>Requests</span></div>
    </section>
  </div>
}
