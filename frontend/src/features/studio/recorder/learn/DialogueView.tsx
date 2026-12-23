import { AudioLines, Mic, MicOff, Volume2 } from 'lucide-react'
import { useLanguage } from '../../language'
import type { Dialogue } from './useDialogue'

function Disclosure(){
  const {t}=useLanguage()
  return <small>{t('Gửi tiếng mic và ngữ cảnh bảng mẫu cho OpenAI khi ghi. PA dùng giọng AI. Video vẫn ở máy bạn.',
    'Stream mic audio and practice context to OpenAI while recording. AI voice. Video stays local.')}</small>
}

export function VoiceOption({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  if(!v.available)return null
  return <label className="lr-voice-option">
    <input type="checkbox" checked={v.enabled&&!v.screen.watching} onChange={e=>v.arm(e.target.checked)}/>
    <span><b>{t('Bật hội thoại trực tiếp','Enable live voice')} · {t('chỉ mic','mic only')}</b><Disclosure/></span>
  </label>
}

export function VoiceIssue({voice:v}:{voice:Dialogue}){
  const {t}=useLanguage()
  if(!v.issue)return null
  const message={
    rtc:t('Kết nối WebRTC bị ngắt. Mic và luồng trực tiếp đã tắt. Bạn vẫn có thể ghi cục bộ hoặc chọn chia sẻ ảnh với Sol.',
      'WebRTC disconnected. Mic and streaming are off. Continue locally or choose Sol snapshots.'),
    codec:t('Cần trình duyệt hỗ trợ WebRTC với H.264. Hãy thử Chrome trên máy tính.',
      'WebRTC with H.264 is required. Try desktop Chrome.'),
    blocked:t('PA chỉ xem trực tiếp được tab hoặc cửa sổ. Ghi hình cục bộ vẫn hoạt động.', 'Live analysis needs a tab or window. Local recording is still available.'),
    screen:t('Đã tắt mic và gửi ảnh vì nguồn chia sẻ bị gián đoạn. Bạn vẫn có thể xem lại video.', 'Sharing interrupted. Mic and frame sharing stopped. You can still review the video.'),
    permission:t('Mic bị chặn. Cho phép mic trên trình duyệt rồi bật lại.','Microphone blocked. Allow access in your browser and try again.'),
    busy:t('Đang có phiên khác hoặc đã hết lượt. Thử lại sau nhé.','Voice is busy or at capacity. Try again later.'),
    failed:t('Hội thoại bị ngắt. Mic đã tắt, bạn vẫn có thể ghi tiếp.','Voice disconnected. Mic off. You can keep recording.'),
    unsupported:t('Trình duyệt chưa hỗ trợ hội thoại.','Live voice isn’t supported in this browser.'),
    incomplete:t('Có thể thiếu câu cuối. Kiểm tra ghi chú trước khi gửi.','The last sentence may be missing. Check your note.'),
    full:t('Ghi chú tối đa 900 ký tự. Kiểm tra phần cuối trước khi gửi.','Notes are limited to 900 characters. Check the last lines.'),
    unclear:t('Có câu chưa nghe rõ. Kiểm tra ghi chú trước khi gửi.','Some speech was unclear. Check the note before sharing.'),
  }
  return <p role="alert" className="lr-voice-warning">{message[v.issue]}</p>
}

export function VoiceControl({voice:v,paused}:{voice:Dialogue;paused:boolean}){
  const {t}=useLanguage()
  if(!v.available)return null
  const status={
    off:t('Mic tắt','Mic off'),opening:t('Chờ quyền mic…','Allow microphone…'),
    connecting:t('Đang kết nối…','Connecting…'),listening:t('PA đang nghe','Listening'),
    speech:t('Bạn đang nói','You’re speaking'),thinking:t('PA đang nghĩ…','Thinking…'),
    talking:t('PA đang nói','Assistant speaking'),finishing:t('Mic tắt · Đang chép lời…','Mic off · Finishing…'),
  }
  const on=v.enabled&&!paused
  const Icon=v.phase==='talking'?Volume2:v.phase==='speech'?AudioLines:Mic
  return <div className="lr-voice" data-phase={v.phase}>
    <div className="lr-voice-state" role="status">
      {on?<Icon/>:<MicOff/>}
      <div><b>{status[v.phase]}</b>
        {on?<small>{t('Bạn có thể ngắt lời PA','Speak to interrupt')}</small>:
          !paused&&!v.finishing?<Disclosure/>:null}</div>
    </div>
    {!paused&&<button type="button" aria-pressed={on} disabled={v.finishing} onClick={()=>v.arm(!on)}>
      {on?<MicOff/>:<AudioLines/>}{on?(v.screen.watching?t('Tắt xem và thoại','End live sharing'):t('Tắt hội thoại','End voice')):t('Bật hội thoại','Start voice')}</button>}
  </div>
}

export function VoiceTranscript({voice:v,review}:{voice:Dialogue;review:boolean}){
  const {t}=useLanguage()
  if(!v.lines.length)return null
  return <div className="lr-transcript">
    <div className="lr-small"><AudioLines/>{t('Hội thoại','Voice chat')} · {t('Giọng AI','AI voice')}</div>
    {v.lines.map(line=><p key={line.id} data-speaker={line.role} className={line.role==='user'?'lr-user':''}>
      {line.cut?<em>{t('Đã ngắt lời','Interrupted')}</em>:line.text||<em>{v.phase==='off'?
        t('Chưa nghe rõ','Unclear'):t('Đang nghe…','Listening…')}</em>}</p>)}
    {v.choice&&!review&&<p className="lr-prefill" role="status">
      {t('Đã điền dấu ','Prefilled ')}<strong>{v.choice}</strong>{t('. Kiểm tra rồi bấm Áp dụng.','. Check it, then select Apply.')}</p>}
    {review&&<p className="lr-prefill">{v.finishing?t('Đang hoàn tất ghi chú…','Finishing notes…'):
      v.screen.shared?t('Kiểm tra ghi chú. Câu hỏi được giữ cùng lời bạn trả lời để làm rõ ngữ cảnh.',
        'Review the note. Screen questions are paired with your answers for context.'):
      t('Kiểm tra số và điều kiện trong ghi chú. Chỉ lời của bạn được thêm vào.','Check the numbers and conditions in your note. Only your words were added.')}</p>}
  </div>
}
