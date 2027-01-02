import { Check, ChevronLeft, ChevronRight, LockKeyhole, MousePointer2, ScanSearch, UserRound } from 'lucide-react'
import { useLanguage } from '../language'
import { Pip } from '../recorder/workspace/Pip'
import { SymbolIcon } from '../supplier/SymbolIcon'
import { contracts, tasks } from './exampleAgent'
import { DemoControl } from './DemoControl'
import { useDemoClock } from './useDemoClock'
import type { CSSProperties } from 'react'
import './mirror-demo.css'

const rowTime = 1940
const reveal = 4600
const end = reveal + 1600

export function MirrorDemo({askToBuild = false}: {askToBuild?: boolean}) {
  const {t} = useLanguage()
  const clock = useDemoClock(end)
  const {time, playing, done} = clock
  const active = Math.min(1, Math.floor(time / rowTime))
  const phase = time - active * rowTime
  const sheet = phase >= 800
  const count = active + Number(phase >= 1450)
  const proposed = time >= reveal
  const steps = [
    {icon:'join', text:t('Ghép hợp đồng và đánh giá theo mã.','Match contracts to risk reviews by ID.')},
    {icon:'sheet', text:t('Cập nhật bảng trạng thái nhà cung cấp.','Update the supplier status sheet.')},
    {icon:'gmail', text:t('Soạn thư nhắc để bạn duyệt sau 7 ngày.','Draft reminders after 7 days for your review.')},
  ] as const
  const label = !proposed
    ? t('Khi bạn bật Mirror, Pip phát hiện những thao tác lặp lại.','With Mirror on, Pip spots repeated steps across your tabs.')
    : askToBuild ? t('Để mình tự động hóa việc này cho bạn nhé?','Want me to automate these steps for you?')
    : t('Pip đề xuất một agent để bạn xem xét.','Pip suggests an agent you can review before building.')
  return <div className="cp-story">
    <div className="cp-note" role="status">
      {proposed ? <Pip motion={playing?'working':'idle'}/> : <i className="cp-human"><UserRound/></i>}
      <span key={label}>{label}</span>
    </div>
    <div className="cp-demo" data-demo="mirror" data-playing={playing} data-complete={done}
      style={{'--copy-progress':time/end*100+'%'} as CSSProperties}>
      <div className="mp-window" data-proposed={proposed}>
        <div className="mp-tabs" aria-hidden><i/><span data-active={!sheet}><SymbolIcon id="ariba"/>{t('Hợp đồng','Contracts')}</span>
          <span data-active={sheet}><SymbolIcon id="sheet"/>{t('Trạng thái','Status sheet')}</span></div>
        <div className="mp-address" aria-hidden><ChevronLeft/><ChevronRight/><span><LockKeyhole/>Lotus Storage / {sheet?'Tracker':'Ariba'}</span><ScanSearch/></div>
        <div className="mp-work" aria-hidden>
          <b>{sheet ? t('Theo dõi nhà cung cấp','Supplier reviews') : t('Hợp đồng đang xử lý','Open contracts')}</b>
          <div className="mp-row"><span>{t('Mã hợp đồng','Contract ID')}</span><span>{t('Thẩm định','Risk review')}</span><span>{t('Số ngày','Days')}</span></div>
          {contracts.map(({id,cleared,days},i)=>{
            const visible = !sheet || count>i
            return <div className="mp-row" key={id} data-target={i===active && phase>280}>
              <span>{visible && id}</span><span>{visible && (cleared ? t('Đã duyệt','Cleared') : t('Đang chờ','Pending'))}</span><span>{visible && days}</span>
            </div>
          })}
          <div className="mp-row"><span/><span/><span/></div>
        </div>
        {!proposed && <div aria-hidden className="mp-pointer" data-sheet={sheet} data-tab={phase>480 && phase<890 || phase>1660 && active===0} data-row={active}>
          <MousePointer2/>{phase>320 && phase<1460 && <span>{contracts[active].id}</span>}
        </div>}
        {proposed && <div className="mp-suggestion">
          <div><Pip motion="idle"/><div><small>{t('Đề xuất của Pip','Pip suggests')}</small><b>{tasks.contracts.name}</b></div></div>
          <ul>{steps.map(({text,icon},i)=>time >= reveal+320+i*390 && <li key={icon}><SymbolIcon id={icon}/>{text}</li>)}</ul>
        </div>}
      </div>
      <div className="cp-log">
        <span className="mp-status" role="status">{proposed ? <><Check/>{t('Chỉ tạo bản mẫu','Sample build only')}</> :
          count===2 ? t('Đã nhận ra thao tác lặp lại','Repeated steps detected') :
          sheet ? t('Cập nhật bảng trạng thái','Updating the status sheet') : t('Đọc hợp đồng','Reading contract')+' '+contracts[active].id}</span>
        <DemoControl {...clock}/>
      </div>
    </div>
  </div>
}
