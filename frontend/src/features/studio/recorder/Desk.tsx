import { TraceLink } from '../TraceLink'
import { useState } from 'react'
import { ArrowRight, Check, FileSpreadsheet, ListRestart, Play, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../language'
import { labels, money, signed, type Job, type Order, type Phase, type Row } from './flow'

const reasons: Record<string,[string,string]> = {
  missing_acceptance:['Thiếu nghiệm thu','Missing acceptance'], duplicate_invoice:['Trùng hóa đơn','Duplicate invoice'],
  amount_mismatch:['Lệch tiền','Amount mismatch'], acceptance_mismatch:['Lệch nghiệm thu','Acceptance mismatch'],
  missing_order:['Thiếu PO','Missing PO'], multiple_orders:['Trùng PO','Multiple POs'],
}
const phases: Record<Phase,[string,string,string]> = {
  CONFIRM:['CONFIRM','Xác nhận nhiệm vụ','Confirm task'], PROPOSE:['PROPOSE','Dựng workflow','Build workflow'],
  BUILD:['TEST','Kiểm thử 6 hồ sơ','Test 6 invoices'], TESTED:['APPROVE','Duyệt bản thử','Approve release'],
  APPROVED:['APPLY','Áp dụng tại bàn mẫu','Apply to demo desk'], APPLIED:['','Đang hoạt động','Active'],
  BLOCKED:['','Kiểm thử chưa đạt','Tests failed'],
}
const groups: [number,string,string][] = [[2,'Yêu cầu','Requirements'],[4,'Thiết kế','Design'],[7,'Lắp ráp','Build'],[9,'Kiểm thử','Quality'],[10,'Phát hành','Release']]
export function Results({rows}: {rows:Row[]}) {
  const {vi,t} = useLanguage()
  const visible = rows.filter(r=>r.visible)
  const [inspect, select] = useState('')
  const row = visible.find(r=>r.code===inspect)
  return <section className="rec-paper rec-sheet">
    <h2><FileSpreadsheet/>{t('Sổ đối soát','Reconciliation ledger')}<small>{visible.length}/{rows.length} {t('dòng','rows')}</small></h2>
    {!visible.length ? <p className="rec-notice">{t('Các dòng đều khớp. Bộ lọc ngoại lệ đang ẩn chúng.','Everything matches. The exceptions filter hides matched rows.')}</p> :
      <div className="rec-scroll"><table><thead><tr><th>PO</th><th>{t('Hóa đơn','Invoice')}</th><th>{t('Tiền hóa đơn','Billed')}</th><th>{t('Giá PO','PO value')}</th><th>Δ VND</th><th>{t('Kết quả','Outcome')}</th></tr></thead>
        <tbody>{visible.map(r=><tr key={r.code}>
          <td><button className="rec-link" onClick={()=>select(r.code===inspect?'':r.code)}>{r.code}</button></td>
          <td>{r.invoice}</td><td>{money(r.billed)}</td><td>{r.amount===null?'—':money(r.amount)}</td>
          <td className={r.delta?'rec-variance':''}>{r.delta===null?'—':signed(r.delta)}</td>
          <td>{r.reasons.length ? r.reasons.map(key=>reasons[key]?.[vi?0:1]).join(' · ') : t('Khớp','Matched')}</td>
        </tr>)}</tbody>
      </table></div>}
    {row && <p className="rec-notice">{row.vendor} · {row.invoice} · {row.code} · DC-04 · {row.reasons.length ? t('Chuyển kiểm tra thủ công','Needs manual review') : t('Đủ nghiệm thu và cùng số tiền','Accepted and amounts match')}</p>}
  </section>
}

export function Desk({job,orders,busy,advance,run,edit}:{
  job: Job; orders:Order[]; busy:boolean; advance:(a:string)=>void
  run:(code:string,billed:number|null)=>void; edit:()=>void
}) {
  const {vi,t} = useLanguage()
  const {phase,spec,report,result} = job
  const approved = phase==='APPLIED'
  const [code,pick] = useState(result?.code ?? 'ALL')
  const current = orders.find(o=>o.code===code)
  const [amount, change] = useState('')
  const action = phases[phase]
  return <>
    <div className="rec-title">
      <div><div className="rec-eyebrow">{approved?t('Bàn agent mẫu','Demo agent desk'):phase==='TESTED'?t('Duyệt kết quả · Factory','Review · Factory'):'LangGraph Factory'} · v{job.version}</div>
        <h1>{job.trace.title}</h1></div>
      <button onClick={edit} disabled={busy}><ListRestart/>{t('Sửa bản ghi','Edit recording')}</button>
    </div>
    <section className="rec-paper rec-plan">
      <div className="rec-stages">{groups.map(([n,v,e],i)=>
        <div key={n} className={job.events.length>=n?'complete':''}><b>{job.events.length>=n?<Check/>:i+1}</b>{vi?v:e}</div>)}</div>
      <div className="rec-rule">
        <h2><ShieldCheck/>{t('Quy tắc đối soát','Matching rules')}<small>DC-04</small></h2>
        <p>{t('Đọc tin nhắn → Tra theo PO và nhà cung cấp → Kiểm tra nghiệm thu, tiền và trùng hóa đơn → Ghi sổ mẫu.',
          'Read the message → Match PO and supplier → Check acceptance, amount and duplicates → Prepare the demo ledger.')}</p>
        <strong>{labels[spec.sign][vi?0:1]} · {labels[spec.scope][vi?0:1]}</strong>
        <details><summary>{t('Xem đặc tả và đầu ra Factory','View specification and Factory outputs')}</summary>
          <ol>{job.events.map(event=><li key={event.role}>{event.role} · {event.artifact}</li>)}</ol>
          <pre>{JSON.stringify(spec,null,2)}</pre></details>
      </div>
      <div className="rec-foot">
        <span>{phase==='CONFIRM'?t('Chạy thủ công, chỉ dùng dữ liệu mẫu.','Manual runs with synthetic data only.'):
          report?.passed ? t('6/6 ca thử đạt','6/6 checks passed') + (approved ? t(' · Đã áp dụng',' · Applied') : '') : phase}</span>
        {action[0] && <button className="solid" disabled={busy} onClick={()=>advance(action[0])}>{action[vi?1:2]}<ArrowRight/></button>}
      </div>
    </section>
    {report?.passed && <>
      <section className="rec-paper rec-run">
        <form onSubmit={e=>{e.preventDefault();run(code,current && amount!=='' ? Number(amount) : null)}}>
          <label>{t('Hồ sơ thử','Test invoice')}<select value={code} disabled={busy} onChange={e=>{pick(e.target.value);change('')}}>
            <option value="ALL">{t('Cả 6 hóa đơn','All 6 invoices')}</option>
            {orders.map(o=><option key={o.code} value={o.code}>{o.code}</option>)}
          </select></label>
          {current && <label>{t('Tiền hóa đơn (VND)','Billed amount (VND)')}<input disabled={busy} type="number" min={0} max={999999999999} step={1}
            value={amount} onChange={e=>change(e.target.value)} placeholder={String(current.billed)}/></label>}
          <button className="solid" disabled={busy}><Play/>{approved ? t('Chạy agent','Run agent') : t('Chạy thử','Preview')}</button>
        </form>
        <p role="status">{result ? <>{result.code} · {result.repeat ? t('Đã chạy trước đó, không ghi trùng','Repeated input, no duplicate rows') :
          result.receipt ? t('Đã cập nhật sổ mẫu','Demo ledger updated') : t('Xem trước, chưa ghi sổ','Preview only')}
          {result.receipt && ' · '+result.receipt.slice(0,8)}</> : t('Bảng dưới là kết quả kiểm thử. Chọn PO để thử số tiền mới.','Test results below. Choose one PO to try a different amount.')}</p>
        <TraceLink run={result?.traceRun}/>
      </section>
      <Results rows={result?.rows ?? report.rows}/>
    </>}
  </>
}
