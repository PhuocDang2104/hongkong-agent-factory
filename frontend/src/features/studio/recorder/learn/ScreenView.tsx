import { LoaderCircle, Radio, ScanEye, ScanLine } from 'lucide-react'
import { useLanguage } from '../../language'
import { clock } from './contracts'
import { MAX_LIVE_FRAMES } from './screenSampler'
import { directSupported } from './directLive'
import type { Dialogue } from './useDialogue'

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
    <label className="lr-watch-option lr-rtc-option">
      <input type="checkbox" disabled={!directSupported()} checked={direct} onChange={e=>stream(e.target.checked)}/>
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
        <button disabled={v.finishing||!directSupported()} onClick={()=>v.screen.stream(true)}><Radio/>GPT Live · WebRTC</button>
        <DirectNotice/>
        <button disabled={v.finishing} onClick={()=>watch(true)}><ScanEye/>{t('Cho PA xem và hỏi','Share with PA')}</button>
        <Notice/>
      </div>}
  </section>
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
  if(v.screen.streamed)return <p className="lr-sent-note"><Radio/>{t(
    'Đã ngắt WebRTC. GPT Live đã nhận hình và tiếng mic. Chọn riêng ảnh và ghi chú để Sol dựng workflow.',
    'WebRTC ended. GPT Live received video and mic audio. Choose frames and notes separately for Sol.')}</p>
  return <p className="lr-sent-note"><ScanEye/>{t(
    'Đã dừng chia sẻ trực tiếp. PA đã nhận ảnh mẫu và tiếng mic. Bạn chọn riêng nội dung gửi để dựng workflow.',
    'Live sharing ended. PA received screen samples and mic audio. Choose what to share for the workflow separately.')}</p>
}
