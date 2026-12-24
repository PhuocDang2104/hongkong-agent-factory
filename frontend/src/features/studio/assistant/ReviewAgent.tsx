import {createPortal} from 'react-dom'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowRight,Check,CheckCircle2,ChevronRight,FileCheck2,LoaderCircle,RotateCw,ShieldCheck,X} from 'lucide-react'
import {useLanguage} from '../language'
import {explain} from './workflow'
import {people} from '../recorder/workspace/query'
import {nameOf,type Row,type Batch} from '../recorder/learn/contracts'
import {column,detail,errorFor,review,save,signLabel,type Agent,type Source,type Test} from './agents'
import './review.css'

export function Results({rows,fields,ledger=false,source}:{rows:Row[];fields:string[];ledger?:boolean;source:string}){
  const {t,vi}=useLanguage()
  const format=new Intl.NumberFormat(vi?'vi-VN':'en-US',{maximumFractionDigits:6})
  if(!rows.length)return <p className="ag-none">{t('Không có dòng nào thỏa điều kiện.','No matching rows.')}</p>
  const purchase=source==='orders'
  const money=purchase?['amount','billed','delta']:[]
  const order=ledger?['invoice','code','billed','amount','delta']:fields
  const label=(k:string)=>purchase&&k==='code'?'PO':purchase&&k==='amount'?t('Giá trị PO','PO amount'):column(k,t)
  return <div className="ag-table" role="region" aria-label={t('Dữ liệu kết quả','Result data')} tabIndex={0}>
    <table data-dense={order.length>=3}><thead><tr>{order.map(k=><th key={k} data-num={typeof rows[0][k]==='number'}>
      {label(k)}
    </th>)}</tr></thead>
      <tbody>{rows.map((row,i)=><tr key={i}>{order.map(k=>{
        const value=row[k]
        const diff=k==='delta'&&typeof value==='number'
        const supplier=purchase&&k==='vendor'&&typeof value==='string'?people[value]?.[1]:undefined
        return <td key={k} data-title={label(k)} data-num={typeof value==='number'} data-variance={diff&&value!==0} title={money.includes(k)?'VND':undefined}>
          {typeof value==='number'?(diff&&value>0?'+':'')+format.format(value):supplier?supplier+' · '+value:value}
        </td>
      })}</tr>)}</tbody></table>
  </div>
}

type DialogProps={label:string;close:()=>void;children:ReactNode;locked?:boolean;className?:string}
export function AgentDialog({label,close,children,locked,className=''}:DialogProps){
  const {t}=useLanguage()
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const current=ref.current!
    const before=document.activeElement
    current.showModal()
    if(current.classList.contains('pa-drawer')&&window.matchMedia('(pointer:fine)').matches)
      current.querySelector('textarea')?.focus({preventScroll:true})
    return ()=>{current.close();if(before instanceof HTMLElement)before.focus({preventScroll:true})}
  },[])
  return createPortal(<dialog className={'ag-modal '+className} ref={ref} aria-label={label}
    onClick={e=>{if(e.target===e.currentTarget&&!locked)close()}}
    onCancel={e=>{e.preventDefault();if(!locked)close()}}>
    <div className="ag-in">
      <div className="ag-head"><h2>{label}</h2>
        <button type="button" className="ag-icon" aria-label={t('Đóng','Close')} onClick={close} disabled={locked}><X/></button>
      </div>
      {children}
    </div>
  </dialog>,document.body)
}

type Props={source:Source;initialTitle:string;close:()=>void;hint?:ReactNode;onSaved?:(a:Agent)=>void}
export function ReviewAgent({source,initialTitle,close,hint,onSaved}:Props){
  const {t,language}=useLanguage()
  const [title,rename]=useState(initialTitle.slice(0,80))
  const [tested,show]=useState<Test>()
  const [saved,finish]=useState<Agent>()
  const [batch,select]=useState<Batch>('sample')
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  const [pending,wait]=useState(false)
  const guard=useRef(false)
  const payload=JSON.stringify(source)
  useEffect(()=>{
    const task=new AbortController()
    review(JSON.parse(payload),task.signal).then(value=>{
      if(!task.signal.aborted)show(value)
    }).catch(e=>{if(!task.signal.aborted)fail((e as Error).message)})
    return ()=>task.abort()
  },[payload,attempt])
  async function confirm(){
    if(!tested||guard.current||!tested.report.passed||!title.trim()||error==='409')return
    guard.current=true;wait(true);fail('')
    try{
      const agent=await save(tested,title)
      finish(agent);onSaved?.(agent)
    }catch(e){fail((e as Error).message)}
    finally{guard.current=false;wait(false)}
  }
  const heading=saved?t('Đã lưu agent','Agent saved'):t('Xem lại trước khi lưu','Review before saving')
  return <AgentDialog label={heading} close={close} locked={pending} className="ag-review">
    {saved?<div className="ag-done" role="status">
      <CheckCircle2/><h3>{saved.title}</h3>
      <p>{t('Mở lại trong Agent của tôi trên trình duyệt này. Bạn có thể chạy với dữ liệu mới bất cứ lúc nào.',
        'Find it under My agents in this browser. You can run it again with new data.')}</p>
      <small>{t('Biên nhận lưu','Saved receipt')} · {saved.receipt.slice(0,8)}</small>
      <div className="ag-actions">
        <button className="ag-secondary" onClick={close}>{t('Ở lại đây','Stay here')}</button>
        <a className="ag-solid" href={detail(language,saved.id)}>{t('Mở agent','Open agent')}<ArrowRight/></a>
      </div>
    </div>:<>
      {!tested&&!error&&<div role="status" className="ag-progress"><LoaderCircle className="ag-spin"/>
        <strong>{t('Factory đang dựng và thử quy trình','Factory is building and testing your workflow')}</strong>
        <span>{t('Kiểm tra trên bảng mẫu và một bộ dữ liệu khác.','Checking both the sample and a different set of records.')}</span>
      </div>}
      {tested&&<form onSubmit={e=>{e.preventDefault();void confirm()}}>
        <div className="ag-form">
          <label className="ag-field">{t('Tên agent','Agent name')}
            <input value={title} autoComplete="off" maxLength={80} required disabled={pending}
              onChange={e=>rename(e.target.value)}/>
          </label>
          {hint&&<div className="ag-hint">{hint}</div>}
          {tested.recipe?<div className="ag-rule">
            <span>{t('Đọc hóa đơn','Read invoice')}</span><ChevronRight/><span>{t('Tra PO','Find PO')}</span>
            <ChevronRight/><strong>{signLabel(tested.recipe,t)}</strong><ChevronRight/><span>Sheets</span>
          </div>:<ol className="ag-chain">{tested.spec.program.steps.map((step,i)=><li key={i}>
              <b>{nameOf(t,step.skill)}</b> · {explain(step,t,tested.spec.program.source==='orders')}
            </li>)}</ol>}
          <div className="ag-proof"><ShieldCheck/>{t('Đã kiểm thử trên 2 bộ dữ liệu','Tested on 2 datasets')}</div>
          <div className="ag-switch" role="group" aria-label={t('Kết quả thử','Test output')}>
            <button type="button" aria-pressed={batch==='sample'} onClick={()=>select('sample')}>{t('Dữ liệu mẫu','Sample')}</button>
            <button type="button" aria-pressed={batch==='changed'} onClick={()=>select('changed')}>{t('Dữ liệu khác','Changed data')}</button>
          </div>
          <Results source={tested.spec.program.source} rows={batch==='sample'?tested.report.rows:tested.report.changed}
            fields={Object.keys(tested.spec.columns)} ledger={!!tested.recipe}/>
          <p className="ag-note"><FileCheck2/>{tested.recipe?
            t('Đơn vị đồng. Agent học cách tính, không cố định số hóa đơn.','Amounts in VND. The agent saves the rule, not a particular invoice.'):
            t('Chỉ chạy với dữ liệu mẫu. Không ghi ra hệ thống bên ngoài.','Sandbox only. Nothing is written to external systems.')}</p>
          <details className="ag-verify"><summary>{t('Xem kiểm tra của Factory','Factory checks')}</summary>
            <p>{tested.events.map(e=>e.role).join(' → ')}</p>
            <p>{t('Nguồn và kỹ năng đã đối chiếu. Cấu trúc bảng và kết quả khớp ở cả hai lượt chạy.',
              'Bindings verified. Both runs match the expected columns and results.')}</p></details>
        </div>
        <div className="ag-actions">
          <button className="ag-secondary" type="button" disabled={pending} onClick={close}>{t('Quay lại','Back')}</button>
          <button className="ag-solid" disabled={pending||!title.trim()||!tested.report.passed||error==='409'}>
            {pending?<LoaderCircle className="ag-spin"/>:<Check/>}{t('Xác nhận và lưu','Confirm and save')}
          </button>
        </div>
      </form>}
      {error&&<div className="ag-error" role="alert">
        {error==='422'&&tested?t('Kiểm tra lại tên agent. Chỉ dùng tên công việc, tránh thông tin riêng tư.',
          'Use a task name without private information.'):errorFor(t,Error(error))}
        {(!tested||error==='409')&&<button type="button" className="ag-secondary" onClick={()=>{
          show(undefined);fail('');retry(n=>n+1)
        }}><RotateCw/>{t('Kiểm tra lại','Recheck')}</button>}
      </div>}
    </>}
  </AgentDialog>
}
