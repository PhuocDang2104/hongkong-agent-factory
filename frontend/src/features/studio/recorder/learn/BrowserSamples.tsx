import {useState} from 'react'
import {MessagesSquare,Sheet} from 'lucide-react'
import {useLanguage} from '../../language'

// Standalone practice pages. No extension bridge, selectors, recording, or bindings.
export function BrowserSamples({sheet}:{sheet:boolean}){
  const {t}=useLanguage()
  const [message,edit]=useState('')
  const [thread,setThread]=useState([t('Máy in để Lan phụ trách nhé. Đang chờ báo giá.',
    'Lan is in charge of Printer. Waiting for quote.')])
  const [rows,setRows]=useState([
    ['MH-24',t('Màn hình','Monitor'),'4','VP-1','12/08',t('Đã đặt','Ordered'),'Huy'],
    ['MH-32',t('Máy in','Printer'),'2','VP-2','14/08',t('Mới','New'),''],
    ['MH-57',t('Bàn phím','Keyboard'),'12','VP-3','17/08',t('Đã nhận','Received'),'An'],
  ])
  return <div className="br-practice" data-sheet={sheet}>
    <div className="br-bar" role="heading" aria-level={1}>{sheet?<Sheet/>:<MessagesSquare/>}
      <strong>{sheet?t('Excel · Tiến độ mua sắm','Excel · Purchasing'):t('Zalo · Nhóm mua sắm','Zalo · Purchasing')}</strong>
      <small>{t('Mô phỏng · Dữ liệu mẫu','Simulation · Synthetic data')}</small>
    </div>
    {sheet?<section>
      <table><thead><tr>{['A · ID',t('B · Mặt hàng','B · Item'),t('C · SL','C · Qty'),t('D · Phòng','D · Office'),
        t('E · Hạn','E · Due'),t('F · Tiến độ','F · Status'),t('G · Phụ trách','G · Owner')].map(c=><th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((row,i)=><tr key={row[0]}>{row.map((v,j)=><td key={j}>{j<5?v:
          <input aria-label={j===5?t('F · Tiến độ','F · Status'):t('G · Phụ trách','G · Owner')}
            value={v} onChange={e=>setRows(rows.map((r,y)=>y===i?r.map((old,x)=>x===j?e.target.value:old):r))}/>}</td>)}</tr>)}</tbody>
      </table>
    </section>:<article>
      {thread.map((text,i)=><p key={i}>{text}</p>)}
      <form onSubmit={e=>{e.preventDefault();if(message.trim()){setThread([...thread,message.trim()]);edit('')}}}>
        <input aria-label={t('Tin nhắn mẫu','Sample message')} placeholder={t('Thử thêm tin nhắn khác…','Try another message…')}
          value={message} maxLength={350} onChange={e=>edit(e.target.value)}/>
        <button disabled={!message.trim()}>{t('Thêm tin','Add message')}</button>
      </form>
    </article>}
    <div className="br-note">{t('Mẫu chỉ tồn tại trên tab này. Tải lại để đặt lại dữ liệu.','This sample lives in this tab only. Reload to reset it.')}</div>
  </div>
}

// These sheets only render synthetic source data and blank inputs. They never run an
// agent, bind a field, check a duplicate or persist an edit on the user's behalf.
export function InvoiceSheet({incoming}:{incoming:boolean}){
  const {t}=useLanguage()
  const [index,select]=useState(0)
  const rows=[
    ['HD-102','An Phát',t('2.500.000 đồng','2,500,000 VND'),'28/12'],
    ['HD-305','Minh Long',t('3.740.000 đồng','3,740,000 VND'),'15/01'],
  ]
  const title=incoming?t('Đầu vào','Incoming'):t('Chờ duyệt','Pending')
  const file=incoming?'Hoa_don_thang_12.xlsx':'Theo_doi_thanh_toan.xlsx'
  const fields=['A · '+t('Mã hóa đơn','Invoice number'),(incoming?'B':'C')+' · '+t('Nhà cung cấp','Supplier'),
    'D · '+t('Số tiền','Amount'),(incoming?'F':'E')+' · '+t('Hạn trả','Due date')]
  return <div className="br-practice" data-sheet="true">
    <div className="br-bar" role="heading" aria-level={1}>
      <Sheet aria-hidden/><strong>{file}</strong>
      <small>{t('Mô phỏng · Dữ liệu mẫu','Simulation · Synthetic data')}</small>
    </div>
    <section className="br-invoice" aria-label={title}>
      <header>
        <h2>{title}</h2>
        {incoming?<label>{t('Hóa đơn hiện tại','Current invoice')}
          <select value={index} onChange={e=>select(Number(e.target.value))}>
            {rows.map(([id],i)=><option key={id} value={i}>{id}</option>)}
          </select>
        </label>:<span>{t('Dòng mới · Chưa lưu','New row · Unsaved')}</span>}
      </header>
      {incoming?<dl className="br-cells">
        {fields.map((name,i)=><div key={name}><dt>{name}</dt><dd>{rows[index][i]}</dd></div>)}
      </dl>:<div className="br-cells" role="group" aria-label={t('Dòng mới','New row')}>
        {[...fields,'F · '+t('Ghi chú','Notes')].map((name,i)=><label key={name}>
          <span>{name}</span><input autoComplete="off" defaultValue={i===fields.length?t('Giữ nguyên','Keep unchanged'):''}/>
        </label>)}
      </div>}
    </section>
    <div className="br-note">{t('Dữ liệu chỉ tồn tại trong tab này. Tải lại để đặt lại bảng.',
      'This practice sheet lives in this tab only. Reload to reset it.')}</div>
  </div>
}
