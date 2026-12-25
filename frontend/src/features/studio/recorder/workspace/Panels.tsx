import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowRight, CircleAlert, Dices, FlaskConical, X} from 'lucide-react'
import {useLanguage} from '../../language'
import {AssistantDrawer} from '../../assistant/AssistantDrawer'
import {draftCanvas,openTool} from '../../assistant/agents'
import {recorderWorkspaceEnabled} from '../../deployment'
import {ReviewAgent} from '../../assistant/ReviewAgent'
import {programForTable} from './training'
import {TeachingHelp} from './TeachingTools'
import {another,appOf,isApp,money,recorded,sign,signed,valid,type Command,type Message,type State} from './model'
import {label,cue} from './story'
import type {Desk} from './Apps'

export type Panel='challenge'|'trace'|'assistant'|'reset'|'teach'|'save'|'finish'
export function newInvoice(s:State):Message{
  const base=another(s)??s.practice[0]
  let n=100+s.rows.length
  while(s.rows.some(r=>r.row.invoice==='HD-'+n))n++
  return {...base,invoice:'HD-'+n}
}
export function Modal({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
  const {t}=useLanguage()
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    const before=document.activeElement
    dialog.showModal()
    return ()=>{dialog.close();if(before instanceof HTMLElement)before.focus({preventScroll:true})}
  },[])
  return <dialog ref={ref} className="wk-modal" aria-label={title}
    onClick={e=>{if(e.currentTarget===e.target)close()}}
    onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();close()}}}>
    <div>
      <div className="wk-modal-head"><h2>{title}</h2>
        <button className="wk-icon" onClick={close} aria-label={t('Đóng','Close')}><X/></button></div>
      {children}
    </div>
  </dialog>
}

function Challenge({s,room,close}:{close:()=>void}&Desk){
  const {t}=useLanguage()
  const first=newInvoice(s)
  const amount=(code:string)=>s.source.orders.find(o=>o.code===code)?.amount
  const [code,po]=useState(first.code)
  const [invoice,id]=useState(first.invoice)
  const [cost,price]=useState(String((amount(first.code)??first.billed)+5200000))
  const bill={invoice,code,billed:Number(cost)}
  const duplicate=s.rows.some(r=>r.row.invoice===invoice)
  function pick(kind:'missing'|'duplicate'|'large'|'random'){
    if(kind==='duplicate'&&s.rows.length){
      const row=s.rows.at(-1)!.row
      po(row.code);id(row.invoice);price(String(row.billed));return
    }
    const order=s.source.orders[Math.floor(Math.random()*s.source.orders.length)]
    const selected=kind==='random'?order.code:kind==='missing'?'PO-999':first.code
    id(first.invoice);po(selected)
    const change=kind==='large'?5200000:Math.floor(Math.random()*16000001)-8000000
    price(String(Math.max(0,(amount(selected)??first.billed)+change)))
  }
  return <form onSubmit={e=>{
    e.preventDefault()
    if(!cost||!valid(bill))return
    room.send({kind:'start',round:'challenge',message:bill});close()
  }}>
    <p>{s.recipe.length?t('ATOMS sẽ áp dụng các bước đã học cho tin nhắn mới. Thứ tự đơn mua sẽ được đảo để kiểm tra cách tra cứu.',
      'ATOMS will use the learned steps on a new message with the order list reversed.'):
      t('Chưa có bản ghi hoàn chỉnh. ATOMS sẽ dùng quy trình mẫu.','No complete recording yet. PA will use the sample workflow.')}
      {s.agentId&&t(' Kết quả đã xác minh sẽ được lưu trong Hoạt động.',' Verified results will appear in Activity.')}</p>
    <div className="wk-presets">
      <button type="button" onClick={()=>pick('large')}>{t('Lệch 5,2 triệu','5.2M over')}</button>
      <button type="button" onClick={()=>pick('missing')}>{t('Thiếu PO','Missing PO')}</button>
      {!!s.rows.length&&<button type="button" onClick={()=>pick('duplicate')}>{t('Trùng hóa đơn','Duplicate')}</button>}
      <button type="button" onClick={()=>pick('random')}><Dices/>{t('Ngẫu nhiên','Shuffle')}</button>
    </div>
    <div className="wk-editors">
      <label>{t('Số hóa đơn','Invoice ID')}<input value={invoice} maxLength={13} placeholder="HD-123" pattern="[A-Z]{1,6}-[0-9]{1,6}"
        onChange={e=>id(e.target.value.toUpperCase())}/></label>
      <label>{t('Đơn mua','PO number')}<input list="wk-pos" value={code} maxLength={9} placeholder="PO-008"
        onChange={e=>po(e.target.value.toUpperCase())}/><datalist id="wk-pos">{s.source.orders.map(r=><option key={r.code} value={r.code}/>)}</datalist></label>
      <label>{t('Tiền hóa đơn (đồng)','Invoice total (VND)')}<input value={cost} inputMode="numeric" maxLength={16}
        onChange={e=>price(e.target.value.replace(/[.,\s]/g,''))}/></label>
    </div>
    <div className="wk-sample"><small>{t('Tin nhắn mới','New message')}</small>
      <p>{t('Mình gửi hóa đơn','Here’s invoice')} <b>{invoice}</b> · <b>{code}</b> · <b>{/^\d{1,12}$/.test(cost)?money(Number(cost)):'—'} ₫</b></p>
    </div>
    <p className="wk-small">{t('Chỉ dùng dữ liệu mẫu. Mã dạng HD-123, PO-123. Số tiền là số nguyên không âm.',
      'Synthetic data only. Use HD-123, PO-123 and a non-negative whole amount.')}</p>
    {duplicate&&<div className="wk-warn"><CircleAlert/>{t('Đã có số hóa đơn này. Bạn có thể thử kiểm tra trùng.',
      'This invoice is already present. Try duplicate detection.')}</div>}
    <button className="wk-primary" type="submit" disabled={!/^\d{1,12}$/.test(cost)||!valid(bill)}>
      <FlaskConical/>{t('Chạy thử thách','Run challenge')}</button>
  </form>
}

function Recording({s}:Desk){
  const {t}=useLanguage()
  const [i,pick]=useState(-1)
  const row=s.rows[i]
  const list=row?.entries??s.entries
  const steps=row?.steps??s.steps
  const origin=(op:Command)=>isApp(op)?op:op==='another'?'messages':appOf[op]
  return <section className="wk-trace">
    <label>{t('Lượt thao tác','Run')}<select value={i} onChange={e=>pick(Number(e.target.value))}>
      <option value={-1}>{t('Hiện tại','Current')} · {s.message.invoice}</option>
      {s.rows.map((r,j)=><option key={r.fingerprint} value={j}>{r.row.invoice} · {signed(r.row.delta)} ₫</option>)}
    </select></label>
    <p>{t('Chỉ ghi thao tác bên trong ba ứng dụng mẫu. Bản ghi được giữ đến khi tải lại trang chính.',
      'Only the three sample apps are recorded. Reloading the main page clears this session.')}</p>
    <details><summary>{t('Các bước dùng để chạy lại','Reusable actions')} · {steps.length}/10</summary>
      <ol>{steps.map(k=><li key={k}>{label(k,t)}</li>)}</ol></details>
    {row&&<small>{t('Đã kiểm tra bằng LangGraph','Checked by LangGraph')} · {row.fingerprint.slice(0,12)}</small>}
    <h3>{t('Nhật ký','Activity')} · {list.length}</h3>
    {!list.length&&<p>{t('Chưa có thao tác.','No actions yet.')}</p>}
    <ol>{list.map((entry,j)=><li key={j}><b>{label(entry.op,t)}</b>
      <small>{entry.actor==='tour'?t('Người dùng mẫu','Sample user'):entry.actor==='user'?t('Bạn','You'):'ATOMS'}
        {' · '}{label(origin(entry.op),t)}{entry.tab!=='main'&&t(' · tab riêng',' · separate tab')}</small></li>)}</ol>
  </section>
}
type Props=Desk & {panel:Panel;close:()=>void;waiting:boolean}
export function Panels({panel,close,room,s,waiting}:Props){
  const {t,language}=useLanguage()
  const tableSaved=useRef(false)
  if(panel==='save'){
    const row=s.rows.at(-1)
    if(!row||s.status!=='finished'||room.pane||recorded(s,row.line)?.changed){
      return <Modal title={t('Dữ liệu đã thay đổi','Data has changed')} close={close}>
        <p>{t('Hãy chạy lại một lượt để xác minh dòng vừa sửa.','Run another challenge to verify the edited row.')}</p></Modal>
    }
    return <ReviewAgent key={row.fingerprint} source={{kind:'workspace',fingerprint:row.fingerprint}}
      initialTitle={t('Đối soát hóa đơn','Invoice reconciliation')} close={close} onSaved={agent=>room.attach(agent,row.fingerprint)}
      hint={t('Vừa kiểm tra','Just verified')+' · '+row.row.invoice+' / '+row.row.code+' · '+signed(row.row.delta)+' ₫'}/>
  }
  if(panel==='finish'){
    const program=programForTable(s)
    if(!program||room.pane)return <TeachingHelp s={s} room={room} close={close}/>
    return <ReviewAgent key={JSON.stringify(program)} source={{kind:'table',revision:s.source.revision,program}}
      initialTitle={t('Tổng hợp đơn mua','Purchase order report')} close={()=>{
        if(tableSaved.current)room.send({kind:'finishTeaching'})
        close()
      }} onSaved={()=>{tableSaved.current=true}}/>
  }
  const titles={challenge:t('Thử thách PA','Challenge PA'),trace:t('Bản ghi thao tác','Recording'),
    assistant:t('Hỏi trợ lý','Ask PA'),reset:t('Xem lại từ đầu?','Start over?'),teach:t('Tự ghi một quy trình','Record a workflow')}
  const m=s.message
  if(panel==='assistant')return <AssistantDrawer key={s.demo?'demo':'personal'} close={close} disabled={waiting}
        intro={waiting?t('Mình đang dừng thuyết minh…','Pausing narration…'):s.teaching?
          t('Bạn muốn làm mẫu công việc nào?','Which task would you like to demonstrate?'):
          t('Bạn muốn hỏi về bước đang xem hay kết quả đối soát?', 'Ask about this step or the reconciliation result.')}
        context={'Workspace · '+label(room.pane??s.app,t)}
        view={{page:'workspace',workspaceDemo:s.demo?'invoice':undefined,section:room.pane??s.app,agent:JSON.stringify(s.teaching?{
          activeRecording:s.teaching.active,source:s.teaching.table?.table,program:programForTable(s),
          sheet:s.work.sheet
        }:{
          message:m,step:cue(s,t).title,completed:s.steps,rule:sign(s),issue:s.issue,
          current_cells:s.cells,matched:s.source.orders.find(r=>r.code===s.query)?.amount,
          recent_rows:s.rows.filter(r=>!recorded(s,r.line)?.changed).slice(-4).map(r=>r.row)
        }).slice(0,1600)}} adopt={next=>location.assign(recorderWorkspaceEnabled?draftCanvas(language,next):openTool(language,'proposal'))}/>
  return <Modal title={titles[panel]} close={close}>
    {panel==='challenge'?<Challenge s={s} room={room} close={close}/>:
      panel==='trace'?<Recording s={s} room={room}/>:
      <section>
        <p>{panel==='reset'?t('Mình sẽ xóa toàn bộ trang Đối soát, kể cả các ô bạn tự nhập, và bản ghi hướng dẫn. Sheet1 và tin nhắn vẫn được giữ.',
          'This clears the Reconciliation sheet, including your own edits, and the walkthrough recordings. Sheet1 and messages are kept.'):
          t('Bạn sẽ làm mẫu trên hóa đơn mới. Có thể đổi thứ tự điền ô hoặc đảo chiều phép trừ. Khi ghi xong, PA sẽ dùng đúng bản ghi đó cho lượt kế tiếp.',
          'Demonstrate on a new invoice. Change field order or reverse the subtraction. Once the row is saved, PA uses those steps on the next invoice.')}</p>
        <button className="wk-primary" onClick={()=>{
          room.send(panel==='reset'?{kind:'reset'}:{kind:'start',message:newInvoice(s),round:'teach'})
          close()
        }}>{panel==='reset'?t('Xem lại','Restart'):t('Bắt đầu ghi','Start recording')}<ArrowRight/></button>
      </section>}
  </Modal>
}
