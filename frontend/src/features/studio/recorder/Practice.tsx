import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowRight, Check, CircleStop, Database, FileSpreadsheet, Inbox, Play, ScanLine, Search, Undo2, Video, X } from 'lucide-react'
import { useLanguage } from '../language'
import { dayPattern, labels, money, readTrace, sample, type Action, type Order, type Trace } from './flow'

function TabVideo({active}: {active:boolean}) {
  const {t} = useLanguage()
  const capture = useRef<MediaRecorder | null>(null)
  const [url, save] = useState('')
  const [recording, toggle] = useState(false)
  const [pending, setPending] = useState(false)
  const allowed = useRef(active)
  const [failed, fail] = useState(false)
  const alive = useRef(true)
  function stop() {
    const rec = capture.current
    if (rec && rec.state !== 'inactive') rec.stop()
    rec?.stream.getTracks().forEach(track => track.stop())
    capture.current = null
  }
  useEffect(() => () => { alive.current = false; stop() }, [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => { allowed.current = active; if (!active) stop() }, [active])
  async function start() {
    if (pending || !active) return
    setPending(true)
    let stream: MediaStream | undefined
    try {
      fail(false)
      // Chrome can otherwise exclude this very practice tab from the chooser.
      const options = {video:{displaySurface:'browser'}, audio:false, preferCurrentTab:true,
        selfBrowserSurface:'include', monitorTypeSurfaces:'exclude', surfaceSwitching:'exclude'} as const
      stream = await navigator.mediaDevices.getDisplayMedia(options)
      const video = stream.getVideoTracks()[0]
      if (!alive.current || !allowed.current || video.getSettings().displaySurface !== 'browser') throw Error()
      const rec = new MediaRecorder(stream, {videoBitsPerSecond: 1400000})
      capture.current = rec
      const parts: Blob[] = []
      rec.ondataavailable = e => {if (e.data.size) parts.push(e.data)}
      video.onended = stop
      rec.onstop = () => {
        clearTimeout(timer)
        if (alive.current) {
          toggle(false)
          save(URL.createObjectURL(new Blob(parts,{type:rec.mimeType})))
        }
      }
      rec.start(1000)
      const timer = setTimeout(stop, 90000)
      toggle(true)
    } catch {
      stream?.getTracks().forEach(track => track.stop())
      fail(true)
    } finally { setPending(false) }
  }
  if (url) return <details className="rec-film"><summary>{t('Xem video trên máy','Review local video')}</summary>
    <video controls src={url}/><button onClick={() => save('')}><X/>{t('Xóa video','Delete video')}</button></details>
  if (!active || !navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) return null
  return <div className="rec-film">
    <button disabled={pending} onClick={recording ? stop : start}><Video/>{recording ? t('Dừng video','Stop video') : t('Quay thêm tab mẫu','Record sample tab')}</button>
    <small>{failed ? t('Chỉ chọn một thẻ mẫu. Vẫn có thể ghi thao tác.','Select a sample tab. Action recording still works.')
      : t('Tùy chọn · chỉ lưu tạm trên máy, tối đa 90 giây','Optional · local only, up to 90 seconds')}</small>
  </div>
}

function Calculation({act}: {act:(a:Action)=>void}) {
  const {t} = useLanguage()
  const [value, set] = useState('')
  const [invalid, warn] = useState(false)
  return <form className="rec-calc" onSubmit={e=>{
    e.preventDefault()
    const normalized = value.replace(/\s/g,'').toUpperCase()
    if (normalized==='0' || normalized==='=B2-C2' || normalized==='=C2-B2')
      act(normalized==='0' ? 'zero' : normalized==='=B2-C2' ? 'formula_plus' : 'formula_minus')
    else warn(true)
  }}>
    <span>ƒx</span>
    <input aria-label={t('Chênh lệch','Difference')} value={value} onChange={e=>{warn(false);set(e.target.value)}}
      placeholder={t('Nhập 0 hoặc công thức','Enter 0 or a formula')}/>
    <button type="submit" className="solid">{t('Nhập','Enter')}</button>
    <button type="button" onClick={()=>act('formula_plus')}>=B2-C2</button>
    <button type="button" onClick={()=>act('formula_minus')}>=C2-B2</button>
    {invalid && <small role="alert">{t('Hãy dùng 0, =B2-C2 hoặc =C2-B2.','Use 0, =B2-C2 or =C2-B2.')}</small>}
  </form>
}

const day = ['PO-001','PO-008','PO-009','PO-010','PO-014','PO-014','PO-011'].map((ref,i) =>
  ({ref,actions:i===6 ? ['open'] as Action[] : [...sample,'save'] as Action[]}))
const count = dayPattern(day)

type Props = {
  order: Order; trace: Trace; busy:boolean; playing:boolean; paused:boolean
  change:(change:Partial<Trace>)=>void; act:(a:Action)=>void
  start:(source:Trace['source'])=>void; pause:()=>void; build:()=>void
}
export function Practice({order,trace,busy,playing,paused,act,change,start,pause,build}: Props) {
  const {t,vi} = useLanguage()
  const {actions}=trace
  const state = readTrace(actions)
  const {po,billed,step,sign,scope,looked,calculated} = state
  const ready = step === 'ready'
  const done = step === 'review'
  const disabled = busy || playing || paused
  const [showDay, reveal] = useState(false)
  const name = (act:Action) => labels[act][vi?0:1]
  return <>
    <div className="rec-title"><div>
      <div className="rec-eyebrow">{ready ? t('Bài thực hành','Practice task') : done ? t('Xem lại bản ghi','Review recording') :
        playing ? t('Đang phát mẫu','Playing sample') : paused ? t('Đã tạm dừng','Paused') :
          <><i className="rec-dot"/>{trace.source==='practice' ? t('Đang ghi thao tác','Recording actions') : t('Bản ghi mẫu','Sample recording')}</>}</div>
      <h1>{t('Đối soát hóa đơn','Invoice reconciliation')}</h1></div>
      {ready ? <button className="solid" disabled={disabled} onClick={()=>start('practice')}><ScanLine/>{t('Bắt đầu ghi','Start recording')}</button> :
        <div className="rec-buttons">{!done && <button onClick={pause} disabled={busy}>{paused ? t('Tiếp tục','Resume') : t('Tạm dừng','Pause')}</button>}
          <button disabled={disabled} onClick={()=>change({actions:actions.slice(0,-1)})}>
            <Undo2/>{t('Hoàn tác','Undo')}</button></div>}
    </div>
    {ready && <div className="rec-intro">
      <p>{t('Chuyển thông tin từ tin nhắn vào sổ. Trợ lý sẽ học cách bạn tính và lọc từng dòng.',
        'Copy details from the message to the ledger. Teach the assistant how to calculate and filter each row.')}</p>
      <div className="rec-buttons">
        <button onClick={()=>start('sample')}><Play/>{t('Dùng bản ghi mẫu','Use sample recording')}</button>
        <button aria-expanded={showDay} onClick={()=>reveal(!showDay)}>{t('Một ngày làm việc mẫu','Sample workday')}</button>
      </div>
      {showDay && <div className="rec-day">
        <span>{t('Mình nhận thấy bạn đã tra PO và lập bảng cùng cách trên ','I found the same lookup and ledger steps on ')}{count}{t(' hồ sơ khác nhau.',' different invoices.')}</span>
        <button onClick={()=>start('day')}>{t('Dùng gợi ý','Use suggestion')}<ArrowRight/></button>
      </div>}
    </div>}
    <div className="rec-sources">
      <section className={'rec-paper'+(step==='map'?' highlight':'')}>
        <h2><Inbox/>{t('Tin nhắn hóa đơn','Invoice inbox')}<small>HD-010</small></h2>
        <div className="rec-sender"><b>01</b><div><strong>SUP-01</strong><small>{t('Nhà cung cấp mẫu','Sample supplier')} · 09:12</small></div></div>
        <p>{t('Mình gửi hóa đơn gia hạn giám sát. Bạn kiểm tra giúp mình nhé.','Here’s the monitoring renewal invoice. Could you check it for me?')}</p>
        {([['map_po',order.code,po],['map_amount',money(order.billed)+' ₫',billed]] as const).map(([a,value,used])=>
          <button key={a} className={'rec-copy'+(used?' copied':'')} disabled={disabled || step!=='map'||used}
            aria-label={name(a)} onClick={()=>act(a)}>
            <span>{a==='map_po' ? t('Mã đơn','Order') : t('Số tiền','Amount')}</span>
            <strong>{value}</strong>{used?<Check/>:<ArrowDownToLine/>}
          </button>)}
      </section>
      <section className={'rec-paper'+(step==='lookup'?' highlight':'')}>
        <h2><Database/>{t('Tra đơn hàng','Order register')}<small>PO</small></h2>
        <div className="rec-search"><Search/>{po ? order.code+' · '+order.vendor : t('Mã PO và nhà cung cấp','PO number and supplier')}</div>
        {looked ? <dl className="rec-details">
          <dt>{t('Giá trị PO','PO total')}</dt><dd>{money(order.amount)} ₫</dd>
          <dt>{t('Nghiệm thu','Acceptance')}</dt><dd>{order.receipt}</dd>
          <dt>{t('Đã nhận','Accepted')}</dt><dd>{money(order.accepted ?? 0)} ₫</dd>
        </dl> : <div className="rec-lookup">
          <p>{t('Tra theo cả hai trường để khớp đúng nhà cung cấp.','Match both fields to identify the correct supplier.')}</p>
          <button className={step==='lookup'?'solid':''} disabled={disabled||step!=='lookup'} onClick={()=>act('lookup')}>
            {name('lookup')} <ArrowRight/></button>
        </div>}
      </section>
    </div>
    <section className="rec-paper rec-sheet">
      <h2><FileSpreadsheet/>{t('Sổ đối soát','Reconciliation ledger')}<small>VND</small></h2>
      <div className="rec-scroll"><table><thead><tr>
        <th></th><th>A · PO</th><th>B · {t('Hóa đơn','Invoice')}</th><th>C · PO (₫)</th><th>D · {t('Chênh lệch','Difference')}</th>
      </tr></thead><tbody><tr><th>2</th><td>{po?order.code:'—'}</td><td>{billed?money(order.billed):'—'}</td>
        <td>{looked?money(order.amount):'—'}</td><td className={looked?'rec-selected':''}>{calculated?'0':'—'}</td>
      </tr></tbody></table></div>
      {step==='calculate' && !disabled && <Calculation act={act}/>}
      {(step==='save' || done) && <div className="rec-foot">
        <span>{sign && name(sign)} · {scope && name(scope)}</span>
        {step==='save' && <button className="solid" disabled={disabled} onClick={()=>act('save')}><CircleStop/>{t('Lưu dòng và dừng ghi','Save row and stop')}</button>}
      </div>}
    </section>
    {done && <section className="rec-paper rec-review">
      <h2>{t('Kiểm tra trước khi dựng','Review before building')}</h2>
      <label>{t('Tên agent','Agent name')}<input value={trace.title} maxLength={60} onChange={e=>change({title:e.target.value})}/></label>
      <div className="rec-buttons">{(['invoice_minus_po','po_minus_invoice','exceptions','all'] as const).map(option=>
        <button key={option} disabled={busy || sign===option || scope===option} aria-pressed={sign===option || scope===option}
          onClick={()=>act(option)}>{name(option)}</button>)}</div>
      <button className="solid" onClick={build} disabled={busy || !trace.title.trim()}>{t('Tạo bản nháp','Create draft')}<ArrowRight/></button>
    </section>}
    {!ready && <div className="rec-trail">
      <h3>{t('Dấu vết thao tác','Recorded steps')} · {actions.length}</h3>
      <ol>{actions.map((a,i)=><li key={i}>{name(a)}</li>)}</ol>
    </div>}
    {!ready && <TabVideo active={!done && !paused && trace.source==='practice'}/>}
  </>
}
