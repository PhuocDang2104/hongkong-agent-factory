import {useEffect,useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,LockKeyhole,Workflow as WorkflowIcon} from 'lucide-react'
import type {Workflow} from '../../enterprise'
import {WorkflowGraph} from '../../EnterpriseCanvas'
import {useLanguage} from '../../language'
import {preference} from '../../preference'
import {request} from '../flow'
import './replay-canvas.css'

type Snapshot = {
  run:string
  release:string
  digest:string
  version:number
  skills:string[]
  workflow:Workflow
}

function Inspector({snapshot}:{snapshot:Snapshot}){
  const {t}=useLanguage()
  const {workflow,skills}=snapshot
  const [selected,pick]=useState(workflow.nodes[0].id)
  const index=workflow.nodes.findIndex(node=>node.id===selected)
  const step=workflow.nodes[index]
  const labels:Record<string,[string,string]>={
    'message@1':[t('Đọc hóa đơn','Read invoice'),t('Tin nhắn','Messages')],
    'deduplicate@1':[t('Kiểm tra trùng','Check duplicates'),t('Số hóa đơn','Invoice ID')],
    'lookup.po@1':[t('Tra đơn mua','Find order'),t('Mã PO','PO number')],
    'subtract@1':[t('Tính chênh lệch','Calculate difference'),t('Số tiền','Amounts')],
    'ledger.row@1':[t('Đối soát','Reconcile'),t('Kiểm tra','Review')],
    'output@1':[t('Ghi kết quả','Write result'),'Sheets'],
  }
  const help:Record<string,string>={
    'message@1':t('Đọc số hóa đơn, mã đơn mua và số tiền từ tin nhắn mới.',
      'Read the invoice ID, purchase order number and amount from the new message.'),
    'deduplicate@1':t('Nếu bảng đã có số hóa đơn này, agent dừng trước khi ghi thêm dòng.',
      'Stop before writing a new row if the invoice ID is already in the ledger.'),
    'lookup.po@1':t('Tìm đơn mua theo mã PO. Agent chỉ tiếp tục khi tìm thấy đúng một đơn.',
      'Look up the PO number. Continue only when exactly one order matches.'),
    'subtract@1':step.config.reverse?t('Lấy giá trị đơn mua trừ tiền hóa đơn.','Subtract the invoice total from the PO amount.')
      :t('Lấy tiền hóa đơn trừ giá trị đơn mua.','Subtract the PO amount from the invoice total.'),
    'ledger.row@1':t('Đánh dấu hóa đơn có chênh lệch để người dùng kiểm tra.',
      'Flag an invoice for review if its amount differs from the order.'),
    'output@1':t('Trả về dòng đã đối soát để Workspace xác minh và ghi vào bảng.',
      'Return the reconciled row for Workspace to verify and write to the sheet.'),
  }
  return <>
    <WorkflowGraph flow={workflow} selected={selected} pick={pick} locks={new Set(skills)}
      passed labels={labels} label={t('Quy trình đối soát','Reconciliation workflow')}
      count={workflow.nodes.length+t(' bước',' steps')+' · '+workflow.edges.length+t(' kết nối',' connections')}/>
    <footer className="replay-inspector">
      <div aria-live="polite">
        <small>{t('Bước','Step')} {index+1}/{workflow.nodes.length} · {step.skill}</small>
        <h2>{labels[step.skill]?.[0]??step.id}</h2>
        <p>{help[step.skill]}</p>
      </div>
      <nav aria-label={t('Xem từng bước','Inspect steps')}>
        <button type="button" aria-label={t('Bước trước','Previous step')} disabled={index===0}
          onClick={()=>pick(workflow.nodes[index-1].id)}><ChevronLeft/></button>
        <button type="button" aria-label={t('Bước sau','Next step')} disabled={index===workflow.nodes.length-1}
          onClick={()=>pick(workflow.nodes[index+1].id)}><ChevronRight/></button>
      </nav>
    </footer>
  </>
}

export default function ReplayCanvas({run}:{run:string}){
  const {t,language}=useLanguage()
  const [snapshot,load]=useState<Snapshot>()
  const [error,fail]=useState('')
  const [attempt,retry]=useState(0)
  const title=t('Đối soát hóa đơn','Invoice reconciliation')
  useEffect(()=>{document.title=title+' · Canvas · ATOMS'},[title])
  useEffect(()=>{
    const controller=new AbortController()
    if(!/^[0-9a-f]{32}$/.test(run)){fail('409');return}
    void request<Snapshot>('learn/workspace/canvas/'+run,undefined,controller.signal).then(data=>{
      if(data.run!==run||data.workflow.kind!=='ledger'||!data.workflow.nodes.length)throw Error('409')
      if(!controller.signal.aborted)load(data)
    }).catch(e=>{if(!controller.signal.aborted)fail((e as Error).message)})
    return ()=>controller.abort()
  },[run,attempt])
  return <main className={'studio replay-canvas'+(preference('theme')==='dark'?' evening':'')}
    data-factory-release={snapshot?.release} data-factory-digest={snapshot?.digest} data-plan-id={snapshot?.run}>
    <header>
      <a href={'/?view=workspace&mode=free&scratch=1&lang='+language} aria-label={t('Về Workspace','Back to Workspace')}>
        <ArrowLeft/><span>Workspace</span>
      </a>
      <WorkflowIcon className="replay-icon"/>
      <div><small>Canvas{snapshot&&' · v'+snapshot.version+' · '+snapshot.release.slice(0,8)}</small><h1>{title}</h1></div>
      <span className="replay-lock"><LockKeyhole/>{t('Chỉ xem','Read only')}</span>
    </header>
    {snapshot?<Inspector snapshot={snapshot}/>:error?<section role="alert">
      {error==='409'?t('Lượt chạy đã hết hạn hoặc thuộc phiên khác. Hãy mở lại demo.',
        'This run expired or belongs to another session. Reopen the demo.')
        :t('Chưa tải được quy trình.','Could not load this workflow.')}
      {error==='409'?<a href={'/?view=workspace&lang='+language}>{t('Xem lại demo','Restart demo')}</a>:
        <button type="button" onClick={()=>{fail('');retry(n=>n+1)}}>{t('Thử lại','Retry')}</button>}
    </section>:<section role="status">{t('Đang mở Canvas…','Opening Canvas…')}</section>}
  </main>
}
