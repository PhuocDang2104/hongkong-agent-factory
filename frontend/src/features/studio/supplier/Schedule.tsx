import { useState } from 'react'
import { CalendarClock, Check, Clock3, Globe2, Pause, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../language'
import type { Command, Config, Tracker } from './types'

const zone='Asia/Ho_Chi_Minh'
const pad=(n:number)=>String(n).padStart(2,'0')
const clock=(hour:number,minute=0)=>pad(hour)+':'+pad(minute)

export function Schedule({state,config,busy,locked,save,onCommand,close}:{
  state:Tracker;config:Config;busy:boolean;locked:boolean;save:(config:Config)=>void
  onCommand:(cmd:Command)=>void;close:()=>void
}){
  const {t,vi}=useLanguage()
  const enabled=state.scheduled
  const active=state.scheduleTime ?? clock(state.config.hour)
  const canStart=locked && ['checkpoint','review','drafts','complete'].includes(state.phase)
  const [time,setTime]=useState(canStart||enabled ? active : clock(config.hour,config.minute))
  const [hours,minutes]=time.split(':').map(Number)
  const valid=/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)
  const changed=valid && time!==active
  const day=86400000, offset=7*3600000
  const now=Date.now()
  const today=Math.floor((now+offset)/day)
  const last=Math.floor((state.at+offset)/day)
  const start=today*day-offset+(60*hours+minutes)*60000
  const next=start+(start<=now || last>=today ? day : 0)
  const waiting=canStart && state.phase!=='complete'
  const locale=vi?'vi-VN':'en-US'
  return <form className="sc-form" onSubmit={e=>{
    e.preventDefault()
    if(busy||!valid)return
    if(canStart) onCommand({action:'schedule',time})
    else if(!enabled) {save({...config,hour:hours,minute:minutes});close()}
  }}>
    <div className="sc-heading"><span><CalendarClock/></span>
      <div><h2>{t('Lịch chạy','Daily schedule')}</h2><small>Supplier Status Tracker</small></div>
    </div>
    <div className="sc-time">
      <div><Clock3/><label htmlFor="schedule-at">{t('Mỗi ngày lúc','Every day at')}</label>
        <span data-on={enabled}>{enabled?t('Đang bật','Active'):t('Đang tắt','Off')}</span>
      </div>
      <input type="time" id="schedule-at" required value={time} onChange={e=>setTime(e.target.value)}
        step={60} disabled={enabled&&!canStart}/>
      <small><Globe2/>Asia/Ho_Chi_Minh · UTC+7</small>
      <div className="sc-options">
        {['07:00','08:00','09:00','14:00'].map(at=><button key={at} type="button"
          disabled={enabled&&!canStart} aria-pressed={at===time} onClick={()=>setTime(at)}>{at}</button>)}
      </div>
    </div>
    {valid && canStart && <div className="sc-preview">
      <b>{t('Lần chạy dự kiến','Next scheduled run')}</b>
      <strong>{new Intl.DateTimeFormat(locale,{timeZone:zone,weekday:'short',day:'numeric',month:'short'}).format(next)} · {time} ICT</strong>
    </div>}
    <div className="sc-rule"><ShieldCheck/><span>{!canStart
      ? t('Chạy thử và duyệt bản này để bật lịch. Bạn có thể chọn trước giờ chạy.', 'Preview and approve this version to enable the schedule. You can preset the hour now.')
      : waiting ? t('Lịch sẽ chờ bạn hoàn tất lượt duyệt hiện tại. Thư không tự gửi.', 'Waiting for the current review to finish. Reminders always require approval.')
      : t('Lịch tạo bảng mới. Bạn vẫn duyệt bảng và từng thư trước khi gửi.', 'Each run prepares a new sheet. You approve the sheet and each reminder.')}</span></div>
    <footer>
      {enabled ? <button type="button" className="sd-alt" disabled={busy} onClick={()=>onCommand({action:'pause'})}><Pause/>{t('Tạm dừng','Pause schedule')}</button>
        : <button type="button" className="sd-alt" disabled={busy} onClick={close}>{t('Hủy','Cancel')}</button>}
      <button type="submit" className="sd-blue" disabled={busy||!valid||(enabled&&(!canStart||!changed))||(!canStart&&time===clock(config.hour,config.minute))}>
        <Check/>{enabled?t('Lưu thay đổi','Save changes'):canStart?t('Bật lịch hằng ngày','Enable daily schedule'):t('Lưu giờ chạy','Save hour')}</button>
    </footer>
  </form>
}
