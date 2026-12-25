import {clean} from '../../composer'
import {supplierQuery} from '../../supplier/query'
import type {Config} from '../../supplier/types'
import type {Translate} from './types'

export const examplePrompt=(t:Translate)=>t(
  'Thêm Gmail để soạn thư nhắc cho các hồ sơ còn chờ từ 7 ngày. Để tôi duyệt từng thư trước khi gửi.',
  'Add Gmail to draft reminders for unresolved contracts waiting at least 7 days. Let me review each draft before sending.')

export type Turn={question:string;reply:string;version?:number}
type Response={reply:string;days?:number}

// Query treats a delivery verb as an execution request. Separate a trailing human
// review requirement from the edit. Never remove a negation or a request to send.
const manualReview=/[.,;]?\s+(?:(?:de toi|cho toi|toi se|can toi|yeu cau toi) (?:kiem tra va )?duyet tung (?:ban nhap|thu|email|mail) truoc khi gui|(?:let me|i will|i must|i want to) (?:review|approve) each (?:draft|email|reminder) before sending)[.!]?$/
const reviewBranch=/[.,;]?\s+(?:voi|with) (?:hitl|human[ -]in[ -]the[ -]loop) (?:va|and|before|truoc khi) (?:send|gui|sending)[.!]?$/

export function askTracker(text:string,c:Config,vi:boolean,canEdit:boolean):Response{
  const q=clean(text.normalize('NFKC')).trim()
  const request=q.replace(manualReview,'').replace(reviewBranch,'')
  const answer=supplierQuery(request,c,vi)
  if(!answer.config)return {reply:answer.reply.replaceAll('Mail inbox','Teams').replaceAll('Hộp thư đến','Teams')}
  const next=answer.config
  // Only support the outgoing branch in this demonstration. Do not pretend to
  // apply a filter, schedule or another edit that the demo service cannot store.
  const unsupported=(Object.keys(next) as (keyof Config)[]).some(key=>
    key!=='gmail'&&key!=='reminderDays'&&JSON.stringify(c[key])!==JSON.stringify(next[key]))
  if(!next.gmail||unsupported||!/\b(gmail|thu nhac|soan thu|soan email|soan mail|reminders?|drafts?)\b/.test(request)){
    return {reply:vi?'Trong demo này bạn có thể thêm Gmail và chỉnh số ngày chờ. Thử “Thêm Gmail để soạn thư nhắc sau 7 ngày”.':
      'This demo supports adding Gmail and changing the wait time. Try “Add Gmail to draft reminders after 7 days”.'}
  }
  if(!canEdit)return {reply:vi?'Bản này đã được duyệt chạy. Bạn có thể xem bảng và kiểm tra từng thư.':
    'This run has already been approved. You can inspect the sheet and review individual messages.'}
  if(c.gmail&&c.reminderDays===next.reminderDays)return {reply:vi?'Quy trình đã có bước soạn thư với điều kiện này. Bạn vẫn cần duyệt từng thư trước khi gửi.':
    'These reminders are already configured. You still approve each draft before sending it.'}
  return {reply:'',days:next.reminderDays}
}

export function describeUpdate(t:Translate,days:number,count:number){
  if(!count)return t(
    'Không có hồ sơ nào còn chờ từ '+days+' ngày. Bước soạn nháp sẽ không tạo thư với ngưỡng này.',
    'No unresolved contracts have waited '+days+' days. This threshold will not produce any drafts.')
  return t(
    'Sau **Bảng trạng thái**, Gmail sẽ soạn thư cho '+count+' hồ sơ còn chờ từ '+days+' ngày. Bạn duyệt bảng trước, rồi xem từng thư. **Gửi** chỉ mở sau khi bạn duyệt thư đó. Chưa có thư nào được gửi.',
    'After **Status sheet**, Gmail will draft reminders for '+count+' unresolved '+(count===1?'contract':'contracts')+' waiting at least '+days+' days. Review the sheet, then each draft. **Send** unlocks only after you approve that draft. Nothing has been sent.')
}
