import { Radio } from 'lucide-react'
import { useLanguage } from '../../language'
import { clock, describe, nameOf } from './contracts'
import { MAX_LIVE_FRAMES } from './screenSampler'
import type { Dialogue } from './useDialogue'

export function SharingNotice(){
  const {t}=useLanguage()
  return <>{t('Khi chia sẻ tab hoặc cửa sổ, Qwen nhận tiếng mic, tối đa 32 ảnh và lời thoại qua OpenRouter. Ảnh được che tự động trên máy, OCR có thể bỏ sót. Chỉ dùng dữ liệu giả lập. Video gốc ở lại trên máy. Trợ lý dùng giọng AI.',
    'Sharing a tab or window sends mic audio, up to 32 snapshots and captions to Qwen via OpenRouter. Images are masked on device. OCR can miss details. Only use synthetic data. The video stays on this device. The assistant uses an AI voice.')}</>
}

export function ProgressSteps({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  const {proposal,sent,visionError}=v.screen
  const plan=proposal?.draft
  if(!proposal||!plan?.steps.length)return null
  const stale=visionError||proposal.seq!==sent
  return <div className="lr-progress" data-steps={plan.steps.length} data-complete={!stale&&proposal.complete}>
    <div><b>{t('Bản nháp quy trình','Workflow draft')}</b> · {nameOf(t,plan.source)}
      <span>{stale?t('Cần kiểm tra lại','Check latest edit'):proposal.complete?
        t('Đã kiểm tra tham số','Parameters checked'):t('Cần làm rõ','Needs clarification')}</span></div>
    <ol>{plan.steps.map((step,i)=><li key={i}><b>{nameOf(t,step.skill)}</b> {describe(step,t)}</li>)}</ol>
  </div>
}

export function ScreenStatus({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  const {seen,sent,visionError,correction}=v.screen
  const pending=sent>(seen?.seq??0)
  return <section className="lr-watch-panel lr-combined" data-direct={v.connected?'active':'connecting'}>
    <header><Radio/><b>{v.connected?t('Đang truyền màn hình và mic','Sharing screen and mic'):
      t('Đang kết nối…','Connecting…')}</b></header>
    <p data-observation={seen?.seq} role="status">{visionError?
      t('Chưa đọc được ảnh mới. Kiểm tra lại số trước khi gửi.','Couldn’t verify this edit. Check the values before sending.'):
      pending?t('Đang kiểm tra thay đổi…','Checking the edit…'):
      seen?.text||t('Bạn cứ làm mẫu. Bản nháp sẽ cập nhật theo thao tác của bạn.','Keep demonstrating. Your draft will update as you work.')}</p>
    {correction&&<p className="lr-fix" role="status">{correction}</p>}
    <ProgressSteps voice={v}/>
    <footer><span>{sent>=MAX_LIVE_FRAMES?t('Đã hết lượt ảnh. Video vẫn đang được chia sẻ.','Image limit reached. Video sharing is still on.'):
      t('Đã gửi','Shared')+' · '+sent+'/'+MAX_LIVE_FRAMES+' '+t('ảnh','images')}</span>
      {seen&&<time>{clock(seen.ms)}</time>}</footer>
  </section>
}

export function SharedReminder({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  if(!v.screen.shared)return null
  return <p className="lr-sent-note"><Radio/>{t(
    'Đã dừng chia sẻ và tắt mic. Kiểm tra lại số liệu, ghi chú và bản nháp trước khi gửi.',
    'Sharing stopped and the mic is off. Review the values, notes and draft before submitting.')}</p>
}
