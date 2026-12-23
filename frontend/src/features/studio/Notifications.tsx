import { useEffect, useRef, useState } from 'react'
import { Activity, Bell, CheckCheck, CircleCheck, ClipboardCheck, X } from 'lucide-react'
import { scoped } from './employee'
import { useServer } from './enterprise'
import { building, starter } from './factory'
import { useLanguage } from './language'
import { receiptSummary, sessionTitle } from './presets'
import type { Operations } from './useOperations'
import type { Workshop } from './useWorkshop'

type Props = {work:Workshop; ops:Operations; inspect:(id:string)=>void; activity:()=>void}
type Notice = {at:number; title:string; text:string; review?:boolean; build?:boolean; open:()=>void}

function NotificationFeed({items,seen,close}:{items:Notice[]; seen:number; close:()=>void}) {
  const {vi,t} = useLanguage()
  if (!items.length) return <div className="notification-empty">
    <Bell aria-hidden="true"/>
    <strong>{t('Chưa có thông báo','No notifications yet')}</strong>
    <p>{t('Kết quả tạo và chạy agent sẽ xuất hiện tại đây.', 'Agent builds and run results will appear here.')}</p>
  </div>

  const locale = vi ? 'vi-VN' : 'en-GB'
  const day = new Intl.DateTimeFormat(locale, {dateStyle:'medium'})
  const clock = new Intl.DateTimeFormat(locale, {hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate()-1)
  const groups = new Map<string,Notice[]>()
  for (const item of items) {
    const date = day.format(item.at)
    const group = groups.get(date)
    if (group) group.push(item)
    else groups.set(date,[item])
  }
  return <div className="notification-feed">
    {Array.from(groups, ([date,group])=>{
      const label = date===day.format(today) ? t('Hôm nay','Today')
        : date===day.format(yesterday) ? t('Hôm qua','Yesterday') : date
      return <div className="notification-day" key={date}>
        <h3 title={date}>{label}</h3>
        {group.map((item,i)=>{
          const status = item.review ? 'review' : item.build ? 'ready' : 'activity'
          const Icon = item.review ? ClipboardCheck : item.build ? CircleCheck : Activity
          const unread = item.at>seen
          const time = clock.format(item.at)
          return <button className="notification-row" key={item.at+'-'+i} data-unread={unread}
            onClick={()=>{ close(); item.open() }}>
            <span className="notification-symbol" data-status={status}><Icon aria-hidden="true"/></span>
            <span className="notification-copy"><b>{item.title}</b><span>{item.text}</span></span>
            <span className="notification-meta">
              <time dateTime={new Date(item.at).toISOString()} title={date+' · '+time}>{time}</time>
              {unread && <i role="img" aria-label={t('Chưa đọc','Unread')}/>}
            </span>
          </button>
        })}
      </div>
    })}
  </div>
}

export function Notifications({work,ops,inspect,activity}:Props) {
  const {vi,t} = useLanguage()
  const server = useServer()
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open,toggle] = useState(false)
  const key = scoped('atoms.notifications.read')
  const [seen,mark] = useState(() => {
    try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 }
  })
  useEffect(() => {
    if (!open) return
    const outside = (e:PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown',outside)
    return () => document.removeEventListener('pointerdown',outside)
  },[open])
  const items:Notice[] = []
  for (const desk of ops.desks) {
    const last = ops.records[desk.id]?.history[0]
    if (last) items.push({at:last.at, title:desk.title, text:receiptSummary(last.summary,vi),
      open:()=>{ server.close(); work.pick(desk.id); activity() }})
    const revision = desk.session.versions.at(-1)
    if (!revision || desk.id === starter.id || building(revision)) continue
    items.push({at:(revision.checkpoints.at(-1) ?? revision.started)*1000,
      title:sessionTitle(desk.session,vi), build:true, review:!!revision.error,
      text:revision.error ? t('Cần kiểm tra bản dựng','Build needs review') : t('Agent sẵn sàng','Agent ready'),
      open:()=>inspect(desk.id)})
  }
  if (server.active && server.job) {
    const event = server.events[0]
    const last = server.data?.runs.find(run => run.desk_id === server.job?.desk_id)
    if (last) items.push({at:Date.parse(last.at), title:server.job.title,
      text:t('Kết quả chạy', 'Run result') + ' · ' + last.status, review:last.status === 'REVIEW', open:activity})
    if (event && event.artifact !== last?.id) items.push({at:Date.parse(event.at), title:server.job.title,
      text:[server.data?.departments?.[event.department ?? '']?.name,event.status].filter(Boolean).join(' · '),
      review:event.status==='WAITING', open:server.showCanvas})
  }
  const latest = items.filter(item=>Number.isFinite(item.at)).sort((a,b)=>b.at-a.at).slice(0,10)
  const unread = latest.filter(item=>item.at>seen).length
  function markRead() {
    const at = latest[0]?.at ?? 0
    // The action disappears once all rows are read. Keep Escape inside the bell.
    trigger.current?.focus()
    mark(at)
    try { localStorage.setItem(key,String(at)) } catch { /* Remains read for this tab. */ }
  }
  const close = () => { toggle(false); trigger.current?.focus() }
  const title = t('Thông báo','Notifications')
  return <div className="notification-center" ref={box}
    onBlur={e=>{ if (!e.currentTarget.contains(e.relatedTarget)) toggle(false) }}
    onKeyDown={e=>{ if (e.key==='Escape') { e.stopPropagation(); close() } }}>
    <button className="icon" ref={trigger} onClick={()=>toggle(!open)}
      aria-label={title} aria-expanded={open} title={title}>
      <Bell/>{unread>0 && <i aria-hidden="true"/>}
    </button>
    {open && <section aria-label={title} className="notification-list">
      <div className="notification-head">
        <h2>{title}{unread>0 && <span role="img" aria-label={unread+t(' chưa đọc',' unread')}>{unread}</span>}</h2>
        {unread>0 && <button className="notification-read" onClick={markRead}
          aria-label={t('Đánh dấu tất cả là đã đọc','Mark all read')}>
          <CheckCheck aria-hidden="true"/>{t('Đọc tất cả','Mark all read')}
        </button>}
        <button className="notification-close" onClick={close} aria-label={t('Đóng thông báo','Close notifications')}><X/></button>
      </div>
      <NotificationFeed items={latest} seen={seen} close={close}/>
    </section>}
  </div>
}
