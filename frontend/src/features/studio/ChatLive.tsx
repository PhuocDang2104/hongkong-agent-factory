import { systemCopy } from './systemCopy'
import { ChatReply } from './ChatReply'
import { useLanguage } from './language'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, AudioLines, ChevronDown, Globe2, Mic, MicOff, PhoneOff, Square, Volume2, VolumeX } from 'lucide-react'
import { VoiceWave } from './VoiceWave'
import { speech as browserSpeech } from './speech'
import { qwenSpeech } from './qwenSpeech'
import { useVoiceRoute } from './voiceRoute'
import { privateWorkspace } from './deployment'
import './chat-live.css'

type LiveProps = {
  name: string
  receipt?: object
  reply?: string
  busy?: boolean
  progress?: string
  limit: number
  send: (text: string) => void
  close: () => void
  proactive?: boolean
  performing?: boolean
  interrupt?: () => void
  proactiveControl?: ReactNode
}

export function LiveButton({ start, disabled }: { start: () => void; disabled?: boolean }) {
  return <button type="button" className="live-entry" disabled={disabled} onClick={start} aria-label="Chat Live" title="Chat Live">
    <AudioLines /> <span>Chat Live</span>
  </button>
}

export function ChatLive({
  name, receipt, reply, busy = false, progress, limit, send, close,
  proactive = false, performing = false, interrupt, proactiveControl,
}: LiveProps) {
  const { vi, t } = useLanguage()
  const route = useVoiceRoute()
  const speech = route === 'qwen' ? qwenSpeech : browserSpeech
  const voiceEnabled = route === 'qwen' || route === 'browser'
  const [speechLanguage, languageFor] = useState<string>()
  const language = speechLanguage ?? (vi ? 'vi-VN' : 'en-US')
  const [armed, arm] = useState(false)
  const [muted, mute] = useState(!speech.output)
  const [speaking, say] = useState(false)
  const [waiting, wait] = useState(false)
  const [partial, hear] = useState('')
  const [answer, respond] = useState('')
  const [question, ask] = useState('')
  const [draft, write] = useState('')
  const [notice, notify] = useState('')
  const mic = useRef<(() => void) | undefined>(undefined)
  const speaker = useRef<(() => void) | undefined>(undefined)
  const previous = useRef(receipt)
  const active = useRef(false)
  const received = useRef(false)
  const editing = proactive && performing
  const wasEditing = useRef(editing)
  const [turn, nextTurn] = useState(0)
  const canSubmit = editing || (!busy && !waiting)
  // Recognizers end at the first final result. Keep listening for a correction
  // while ATOMS moves, but never feed a synthesized answer back into the editor.
  const listening = armed && !speaking && canSubmit
  function stopInput() {
    mic.current?.()
    mic.current = undefined
    hear('')
    arm(false)
  }
  function stopOutput() {
    speaker.current?.()
    speaker.current = undefined
    say(false)
  }
  function resetTurn() {
    mic.current?.()
    mic.current = undefined
    nextTurn(n => n + 1)
    stopOutput()
    hear('')
    active.current = false
    wait(false)
    if (editing) interrupt?.()
  }
  function stopEdit() {
    resetTurn()
    notify(t('Đã dừng thao tác trên Canvas.', 'Canvas action stopped.'))
  }
  function submit(value: string) {
    const text = value.trim()
    if (!text || document.hidden || (!editing && (busy || active.current))) return
    if (proactive && /^(?:(?:please|hey atoms|atoms)\s*,?\s*)?(?:stop|cancel|stop editing|dừng|dừng lại|ngừng|thôi|huỷ|hủy|hủy bỏ)[.!…]*$/iu.test(text.normalize())) {
      write('')
      stopEdit()
      return
    }
    if (text.length > limit) {
      stopInput()
      notify(t('Vui lòng rút gọn tin nhắn còn ', 'Please shorten your message to ') + limit + t(' ký tự.', ' characters.'))
      write(text)
      return
    }
    resetTurn()
    notify('')
    received.current = false
    active.current = true
    wait(true)
    ask(text)
    respond('')
    write('')
    send(text)
  }
  const latest = useRef(submit)
  useLayoutEffect(() => { latest.current = submit })
  useLayoutEffect(() => {
    const suspend = () => { stopInput(); stopOutput(); mute(true) }
    const visibility = () => { if (document.hidden) suspend() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('studio:suspend-audio', suspend)
    window.addEventListener('pagehide', suspend)
    return () => {
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('studio:suspend-audio', suspend)
      document.removeEventListener('visibilitychange', visibility)
      mic.current?.()
      speaker.current?.()
    }
  }, [])
  useLayoutEffect(() => {
    if (!voiceEnabled || !listening || document.hidden) return
    try {
      mic.current = speech.listen(language, hear, text => latest.current(text), reason => { stopInput(); notify(reason) })
    } catch {
      stopInput()
      notify(t('Không thể bật micrô. Kiểm tra quyền của trình duyệt hoặc nhập tin nhắn.', 'Could not start the microphone. Check browser permissions or type instead.'))
    }
    return () => { mic.current?.(); mic.current = undefined }
  }, [language, listening, turn, voiceEnabled, speech])
  useEffect(() => {
    const ended = wasEditing.current && !editing
    wasEditing.current = editing
    if (receipt === previous.current) {
      // Esc or a manual takeover may end a cursor action without a chat turn.
      if (active.current && !busy && (ended || received.current)) {
        active.current = false
        wait(false)
      }
      return
    }
    previous.current = receipt
    if (!reply || !active.current || (receipt && 'role' in receipt && receipt.role === 'You')) return
    received.current = true
    respond(reply)
    if (!busy) { active.current = false; wait(false) }
    stopOutput()
    if (!voiceEnabled || muted || document.hidden || (route === 'qwen' && !armed)) return
    try {
      mic.current?.()
      mic.current = undefined
      say(true)
      const spoken = reply.replace(/```[\s\S]*?```|\$\$[\s\S]*?\$\$/g, '').replace(/[#|*]/g, ' ')
      speaker.current = speech.speak(spoken, error => {
        say(false)
        if (error) { mute(true); notify(error) }
      }, language)
    } catch {
      say(false)
      mute(true)
      notify(t('Không phát được âm thanh. Bạn có thể đọc câu trả lời tại đây.', 'Audio unavailable. You can read the response here.'))
    }
  }, [receipt, reply, busy, muted, language, editing, speech, route, voiceEnabled, armed])
  const status = speaking ? 'Speaking' : editing ? 'Editing' : busy ? 'Building' : waiting ? 'Processing' : listening ? 'Listening' : 'Ready'
  return (
    <section className="chat-live" aria-label="Chat Live" data-status={status} data-transcribing={!!partial}>
      <div className="live-bar">
        <strong>
          <span className="live-brand">
            <img src="/ai-tools.svg#symbol" width="28" height="28" alt="" />
            <img src="/ai-tools.svg#letters" width="68" height="13" alt="AI tools" />
          </span>
          Chat Live
        </strong>
        <label className="live-language">
          <Globe2 size={15} aria-hidden="true"/>
          <select aria-label={t('Ngôn ngữ nói', 'Speech language')} disabled={armed || speaking || waiting} value={language} onChange={e => languageFor(e.target.value)}>
            <option value="en-US">{t('Tiếng Anh', 'English')}</option>
            <option value="vi-VN">{t('Tiếng Việt', 'Vietnamese')}</option>
          </select>
          <ChevronDown size={14} aria-hidden="true"/>
        </label>
      </div>
      <div className="live-feed">
        <VoiceWave />
        <h2 aria-live="polite">{vi ? { Speaking: 'Đang nói', Editing: 'Đang chỉnh sửa', Building: 'Đang tạo', Processing: 'Đang xử lý', Listening: 'Đang nghe', Ready: 'Sẵn sàng' }[status] : status}</h2>
        <div className="live-name">{name}</div>
        {editing && listening && <small className="live-correction">{t('Nói “dừng lại” hoặc yêu cầu chỉnh tiếp.', 'Say “stop” or give a correction.')}</small>}
        {partial || question || answer ? (
          <div className="live-caption" aria-live="polite">
            {(partial || question) && <div>{partial || question}</div>}
            {answer && !partial && <ChatReply text={answer}/>}
            {busy && progress && <small>{progress}</small>}
          </div>
        ) : (
          <p className="live-intro">{privateWorkspace ? t('Giọng nói đã tắt trong không gian riêng tư. Hãy nhập tin nhắn bên dưới.', 'Voice is off in this private workspace. Type below to chat.') : voiceEnabled && speech.input
            ? listening ? t('Bạn cứ nói. Mỗi câu sẽ tự gửi khi bạn ngừng nói.', 'Go ahead. Each phrase sends when you pause.')
              : t('Bật micrô để nói. Mỗi câu sẽ tự gửi khi bạn ngừng nói.', 'Start your mic. Each phrase sends when you pause.')
            : t('Trình duyệt này không hỗ trợ micrô. Hãy nhập tin nhắn bên dưới.', 'Speech input is unavailable. Type below to chat.')}
            <small>{route === 'qwen' ? t('Qwen xử lý âm thanh khi bật micrô. ', 'Qwen processes audio when the mic is on. ') : voiceEnabled && speech.input && t('Trình duyệt có thể xử lý giọng nói trực tuyến. ', 'Your browser may process speech online. ')}{t('Chỉ dùng dữ liệu mẫu.', 'Use sample data only.')}</small>
          </p>
        )}
        {notice && <p role="status" className="live-note">{systemCopy(notice, vi)}</p>}
      </div>
      <div className="live-footer">
        {(speaking || editing) && <div className="live-interruption">
          <button type="button" onClick={editing ? stopEdit : stopOutput}>
            <Square size={12} fill="currentColor" />
            {editing ? t('Dừng chỉnh sửa', 'Stop editing') : armed ? t('Ngắt lời để nói', 'Interrupt and speak') : t('Dừng phát', 'Stop playback')}
          </button>
        </div>}
        <div className="live-actions">
          <button aria-label={muted ? t('Bật trả lời bằng giọng nói', 'Enable voice replies') : t('Tắt trả lời bằng giọng nói', 'Mute voice replies')} disabled={!voiceEnabled || !speech.output}
            title={muted ? t('Bật trả lời bằng giọng nói', 'Enable voice replies') : t('Tắt trả lời bằng giọng nói', 'Mute voice replies')} onClick={() => { stopOutput(); mute(!muted) }}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className="live-mic" aria-pressed={armed} disabled={!voiceEnabled || !speech.input || (busy && !editing && !armed)}
            aria-label={armed ? t('Tắt micrô', 'Stop microphone') : t('Bật micrô', 'Start microphone')}
            onClick={() => {
              if (armed) stopInput()
              else { stopOutput(); notify(''); arm(true) }
            }}>{armed ? <MicOff /> : <Mic />}{armed ? t('Tắt micrô', 'Stop mic') : t('Bật micrô', 'Start mic')}</button>
          <button aria-label={t('Kết thúc trò chuyện', 'End live chat')} className="end-live" title={t('Kết thúc trò chuyện', 'End live chat')}
            onClick={() => { stopInput(); stopOutput(); if (editing) interrupt?.(); close() }}><PhoneOff /></button>
        </div>
        <form className={proactiveControl ? 'live-with-tools' : undefined} onSubmit={e => { e.preventDefault(); submit(draft) }}>
          <input value={draft} aria-label={t('Tin nhắn', 'Live message')} placeholder={t('Nhập tin nhắn…', 'Type a message…')} maxLength={limit}
            onChange={e => { stopInput(); write(e.target.value) }} />
          {proactiveControl}
          <button className="send" aria-label={t('Gửi tin nhắn trực tiếp', 'Send live message')} disabled={!canSubmit || !draft.trim()}><ArrowUp /></button>
        </form>
      </div>
    </section>
  )
}
