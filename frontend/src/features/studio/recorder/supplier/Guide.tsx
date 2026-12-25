import {useRef} from 'react'
import {ArrowRight,ClipboardCheck,Ellipsis,FlaskConical,ListOrdered,MessageCircleQuestion,Workflow} from 'lucide-react'
import {useLanguage} from '../../language'
import {Modal} from '../workspace/Panels'
import type {CaseRow} from './types'

export type Panel='results'|'reset'|'challenge'|'trace'|'assistant'
export function Results({show,canChallenge}:{show:(panel:Panel)=>void;canChallenge:boolean}){
  const {t}=useLanguage()
  const menu=useRef<HTMLDetailsElement>(null)
  const open=(panel:Panel)=>{
    if(menu.current)menu.current.open=false
    show(panel)
  }
  const settings=t('Tùy chọn demo','Demo options')
  return <section className="wk-player" aria-label={t('Điều khiển phát','Playback controls')} data-docked="true">
    <button className="guide-home" onClick={()=>open('results')}><ClipboardCheck/><b>{t('Kết quả','Results')}</b></button>
    <details className="guide-settings" ref={menu} onBlur={e=>{
      if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false
    }} onKeyDown={e=>{if(e.key==='Escape')menu.current?.querySelector('summary')?.click()}}>
      <summary title={settings} aria-label={settings}><Ellipsis/></summary>
      <div className="guide-tools"><div className="guide-extras">
        {canChallenge&&<button className="wk-challenge" onClick={()=>open('challenge')}>
          <FlaskConical/>{t('Thử thách ATOMS','Challenge ATOMS')}</button>}
        <button className="wk-tape" onClick={()=>open('trace')}><ListOrdered/>{t('Bản ghi','Log')}</button>
        <button onClick={()=>open('assistant')}><MessageCircleQuestion/>{t('Hỏi PA','Ask PA')}</button>
        <button onClick={()=>{if(menu.current)menu.current.open=false;location.hash='canvas'}}><Workflow/>{t('Xem Canvas','View Canvas')}</button>
      </div></div>
    </details>
  </section>
}

export function ReviewPanel({panel,rows,remaining,close,reset,challenge}:{
  panel:'reset'|'challenge'|'trace';rows:CaseRow[];remaining:CaseRow[]
  close:()=>void;reset:()=>void;challenge:(row:CaseRow)=>void
}){
  const {t}=useLanguage()
  const titles={reset:t('Xem lại từ đầu?','Start over?'),challenge:t('Thử thách ATOMS','Challenge ATOMS'),trace:t('Bản ghi','Log')}
  return <Modal title={titles[panel]} close={close}>
    {panel==='reset'?<section>
      <p>{t('Bảng hợp đồng và các thư nháp của lượt này sẽ được đặt lại.','This resets the contract sheet and drafts for this run.')}</p>
      <button className="wk-primary" onClick={reset}>{t('Xem lại','Restart')}<ArrowRight/></button>
    </section>:panel==='challenge'?<section>
      <p>{t('Chọn một hợp đồng khác để ATOMS kiểm tra theo các bước vừa học.','Choose another contract for ATOMS to check using the demonstrated steps.')}</p>
      <div className="wk-presets">{remaining.map(row=><button key={row.id} onClick={()=>challenge(row)}>
        {row.id} · {row.supplier}</button>)}</div>
    </section>:<section>{rows.map((row,i)=><p key={row.id}>
      <b>{i?'ATOMS':t('Người dùng mẫu','User demo')} · {row.id}</b><br/>
      {row.stage} · {row.risk} · {row.vendorId} → {row.status} · {row.ownerName}
    </p>)}</section>}
  </Modal>
}
