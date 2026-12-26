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
