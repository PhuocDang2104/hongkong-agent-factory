import { LoaderCircle, Radio, ScanEye, ScanLine } from 'lucide-react'
import { useLanguage } from '../../language'
import { clock, describe, nameOf } from './contracts'
import { MAX_LIVE_FRAMES } from './screenSampler'
import { directSupported } from './directLive'
import type { Dialogue } from './useDialogue'

function CombinedNotice(){
  const {t}=useLanguage()
  return <small>{t('GPT Live nhận video và mic để trò chuyện bằng giọng AI. Sol kiểm tra tối đa 32 ảnh và lời thoại để sửa nhầm, dựng nháp. Gửi đến OpenAI, chỉ dùng dữ liệu giả lập.',
    'GPT Live receives video and mic audio for AI voice chat. Sol checks up to 32 images and recent speech to correct mistakes and draft steps. Shared with OpenAI. Synthetic data only.')}</small>
}

export function ProgressSteps({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  const {proposal,sent,visionError}=v.screen
  const plan=proposal?.draft
  if(!proposal||!plan?.steps.length)return null
  const stale=visionError||proposal.seq!==sent
  return <div className="lr-progress" data-steps={plan.steps.length} data-complete={!stale&&proposal.complete}>
    <div><b>{t('Nháp của Sol','Sol’s draft')}</b> · {nameOf(t,plan.source)}
      <span>{stale?t('Cần kiểm tra lại','Check latest edit'):proposal.complete?
        t('Đã kiểm tra tham số','Parameters checked'):t('Cần làm rõ','Needs clarification')}</span></div>
    <ol>{plan.steps.map((step,i)=><li key={i}><b>{nameOf(t,step.skill)}</b> {describe(step,t)}</li>)}</ol>
  </div>
}

function CombinedPanel({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  const {seen,sent,visionError,correction}=v.screen
  const pending=sent>(seen?.seq??0)
  return <section className="lr-watch-panel lr-combined" data-direct={v.connected?'active':'connecting'}>
    <header><Radio/><b>{v.connected?t('Đang truyền màn hình và mic','Sharing screen and mic'):
      t('Đang kết nối…','Connecting…')}</b><span>GPT Live + Sol</span></header>
    <p data-observation={seen?.seq} role="status">{visionError?
      t('Sol chưa đọc được ảnh mới. Kiểm tra lại số trước khi gửi.','Sol could not verify this edit. Check the values before sending.'):
      pending?t('Sol đang kiểm tra thay đổi…','Sol is checking the edit…'):
      seen?.text||t('Bạn cứ làm mẫu. Sol sẽ dựng nháp khi nhận ra thao tác.','Keep demonstrating. Sol will draft the steps it recognizes.')}</p>
    {correction&&<p className="lr-fix" role="status">{correction}</p>}
    <ProgressSteps voice={v}/>
    <footer><span>{sent>=MAX_LIVE_FRAMES?t('Đã hết lượt ảnh. Live vẫn đang nhận video.','Image limit reached. Live still receives video.'):
      t('Gửi cho Sol','Sent to Sol')+' · '+sent+'/'+MAX_LIVE_FRAMES+' '+t('ảnh','images')}</span>
      {seen&&<time>{clock(seen.ms)}</time>}</footer>
  </section>
}

function DirectNotice(){
  const {t}=useLanguage()
  return <small>{directSupported()?t('Truyền liên tục hình ảnh tab hoặc cửa sổ và tiếng mic thẳng đến OpenAI. GPT Live hỏi bằng giọng AI. Chỉ dùng dữ liệu giả lập.',
    'Stream tab or window video and mic audio directly to OpenAI. GPT Live asks in an AI voice. Use synthetic data only.'):
    t('Trình duyệt cần hỗ trợ WebRTC và H.264. Hãy thử Chrome máy tính.','Requires WebRTC and H.264. Try desktop Chrome.')}</small>
}

function Notice(){
  const {t}=useLanguage()
  return <small>{t('Gửi tiếng mic và tối đa 32 ảnh khi màn hình thay đổi cho OpenAI. GPT Live hỏi bằng giọng AI, Sol đọc thao tác. Chỉ dùng dữ liệu giả lập.',
    'Share mic audio and up to 32 changed frames with OpenAI. GPT Live speaks with an AI voice and Sol reads the steps. Use synthetic data only.')}</small>
}

export function ScreenOption({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  const {watching,watch,direct,stream}=v.screen
  if(!v.available)return null
  return <>
    <label className="lr-watch-option lr-combined-option">
      <input type="checkbox" disabled={!directSupported()} checked={v.screen.hybrid} onChange={e=>v.screen.combine(e.target.checked)}/>
      <span><b><Radio/>GPT Live + Sol <em>{t('Song song','Parallel')}</em></b><CombinedNotice/></span>
    </label>
    <label className="lr-watch-option lr-rtc-option">
      <input type="checkbox" disabled={!directSupported()} checked={direct&&!v.screen.hybrid} onChange={e=>stream(e.target.checked)}/>
      <span><b><Radio/>GPT Live · WebRTC <em>{t('Thử nghiệm','Experimental')}</em></b><DirectNotice/></span>
    </label>
    <label className="lr-watch-option">
      <input type="checkbox" checked={watching&&!direct} onChange={e=>watch(e.target.checked)}/>
      <span><b><ScanEye/>{t('Cho PA xem và hỏi trực tiếp','Let PA watch and ask live')} · Sol</b><Notice/></span>
    </label>
  </>
}

export function ScreenStatus({voice:v,paused}:{voice:Dialogue;paused:boolean}){
  const {t}=useLanguage()
  const {watching,watch,seen,sent,observer,surface,visionError,shared}=v.screen
  if(!v.available||paused||!surface)return null
  if(!watching)return <section className="lr-watch-off">
    {v.enabled?<small>{t('Chỉ có mic. Tắt hội thoại để chuyển sang chia sẻ ảnh trực tiếp.',
      'Voice only. End voice to switch to live screen analysis.')}</small>:
      <div className="lr-video-modes">
        <button disabled={v.finishing||!directSupported()} onClick={()=>v.screen.combine(true)}><Radio/>GPT Live + Sol</button>
        <CombinedNotice/>
        <button disabled={v.finishing||!directSupported()} onClick={()=>v.screen.stream(true)}><Radio/>GPT Live · WebRTC</button>
        <DirectNotice/>
        <button disabled={v.finishing} onClick={()=>watch(true)}><ScanEye/>{t('Cho PA xem và hỏi','Share with PA')}</button>
        <Notice/>
      </div>}
  </section>
  if(v.screen.hybrid)return <CombinedPanel voice={v}/>
  if(v.screen.direct)return <section className="lr-watch-panel lr-rtc-panel" data-direct={v.connected?'active':'connecting'}>
    <header><Radio/><b role="status">{v.connected?t('Đang truyền màn hình và mic','Sharing screen and mic'):
      t('Đang kết nối WebRTC…','Connecting WebRTC…')}</b><span>GPT Live · WebRTC</span></header>
    <p>{t('Bạn cứ làm mẫu. Khi cần làm rõ, PA sẽ hỏi. Sol chỉ phân tích khi bạn gửi bản ghi.',
      'Demonstrate the steps. PA can ask for clarification. Sol analyzes the recording only after you submit it.')}</p>
  </section>
  const full=sent>=MAX_LIVE_FRAMES
  const pending=!!observer&&sent>(seen?.seq??0)&&!visionError
  const status=full?t('Đã đạt giới hạn ảnh','Frame limit reached'):
    !observer?t('Chờ kết nối','Connecting'):pending?t('Đang đọc thao tác','Checking the screen'):
    shared?t('Đang theo dõi thay đổi','Watching for changes'):t('Chờ ảnh đầu tiên','Waiting for first frame')
  return <section className="lr-watch-panel" aria-label={t('PA xem trực tiếp','Live screen assistant')}>
    <header>{pending?<LoaderCircle className="lr-spin"/>:<ScanLine/>}
      <b role="status">{status}</b>
      <span>{sent}/{MAX_LIVE_FRAMES} {t('ảnh đã gửi','frames sent')}</span>
    </header>
    {visionError?<p role="alert">{t('Chưa đọc được ảnh này. Mình sẽ thử lại khi màn hình thay đổi.',
      'Could not read this frame. I’ll try again when the screen changes.')}</p>:
      <p data-observation={seen?.seq}>{seen?.text||t('Bạn cứ làm mẫu. Khi có lựa chọn chưa rõ, mình sẽ hỏi bằng giọng nói.',
        'Go ahead with your task. I’ll ask out loud about any unclear choices.')}</p>}
    {seen?.question&&<p className="lr-live-question">{seen.question}</p>}
    <footer><span>{t('Mic và ảnh gửi đến OpenAI','Mic and frames shared with OpenAI')}</span>
      {seen&&<time>{clock(seen.ms)}</time>}</footer>
  </section>
}

export function SharedReminder({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  if(!v.screen.shared)return null
  if(v.screen.combined)return <p className="lr-sent-note"><Radio/>{t(
    'Đã dừng truyền hình và mic. Sol đã nhận ảnh và lời thoại. Kiểm tra lại con số và nháp trước khi gửi.',
    'Streaming stopped. Sol received snapshots and captions. Check the values and draft before submitting.')}</p>
  if(v.screen.streamed)return <p className="lr-sent-note"><Radio/>{t(
    'Đã ngắt WebRTC. GPT Live đã nhận hình và tiếng mic. Chọn riêng ảnh và ghi chú để Sol dựng workflow.',
    'WebRTC ended. GPT Live received video and mic audio. Choose frames and notes separately for Sol.')}</p>
  return <p className="lr-sent-note"><ScanEye/>{t(
    'Đã dừng chia sẻ trực tiếp. PA đã nhận ảnh mẫu và tiếng mic. Bạn chọn riêng nội dung gửi để dựng workflow.',
    'Live sharing ended. PA received screen samples and mic audio. Choose what to share for the workflow separately.')}</p>
}
