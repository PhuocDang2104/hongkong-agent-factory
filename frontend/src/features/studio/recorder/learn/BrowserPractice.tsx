import {useState} from 'react'
import {ClipboardCheck, PackageOpen} from 'lucide-react'
import {useLanguage} from '../../language'
import {Wordmark} from '../../Brand'

export function BrowserPractice({embedded=false}:{embedded?:boolean}){
  const {t}=useLanguage()
  const [preview,show]=useState<string[]>()
  return <div className="br-demo">
    <header>{!embedded&&<div><Wordmark/></div>}<span>{t('Dữ liệu mô phỏng','Synthetic data')}</span></header>
    <article>
      <p className="lr-kicker"><PackageOpen/>{t('Điều phối nội bộ','Internal operations')}</p>
      <h1>{t('Phiếu công việc','Work order')}</h1>
      <p>{t('Dùng dữ liệu mẫu để xem trước. Skill Recorder có thể giữ giá trị đã lọc trong bản ghi khi bạn chia sẻ tab này.',
        'Preview with synthetic data. Skill Recorder can keep filtered values with the recording when you share this tab.')}</p>
      <label>{t('Mã tham chiếu','Reference')}<input id="reference" placeholder="PO-001" maxLength={60}/></label>
      <label>{t('Giá trị','Value')}<input id="amount" type="number" placeholder="100" min={0}/></label>
      <label>{t('Nhóm xử lý','Team')}<select id="team" defaultValue="ops">
        <option value="ops">{t('Vận hành','Operations')}</option>
        <option value="data">{t('Dữ liệu','Data')}</option>
        <option value="support">{t('Hỗ trợ','Support')}</option>
      </select></label>
      <label className="br-inline"><input type="checkbox" id="urgent"/>{t('Ưu tiên','High priority')}</label>
      <button type="button" className="lr-primary" onClick={()=>{
        const input=(id:string)=>document.getElementById(id) as HTMLInputElement
        const team=document.getElementById('team') as HTMLSelectElement
        show([input('reference').value,input('amount').value,team.selectedOptions[0].text,
          input('urgent').checked?t('Ưu tiên','High priority'):t('Thường','Normal')])
      }}>{t('Xem trước phiếu','Preview work order')}</button>
      {preview&&<output className="br-output"><ClipboardCheck/>{preview.join(' · ')}</output>}
    </article>
  </div>
}
