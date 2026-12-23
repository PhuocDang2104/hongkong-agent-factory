import { systemCopy } from './systemCopy'
import { ChatReply } from './ChatReply'
import { useLanguage } from './language'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, AudioLines, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react'
import { speech } from './speech'
import { privateWorkspace } from './deployment'
import './chat-live.css'

type LiveProps = {
  name: string
  receipt?: object
  reply?: string
  plain?: boolean
  replyLanguage?: 'vi' | 'en'
  onSpeechLanguage?: (locale: 'vi' | 'en') => void
  busy?: boolean
  progress?: string
  limit: number
  send: (text: string) => void
  close: () => void
}

export function LiveButton({ start, disabled }: { start: () => void; disabled?: boolean }) {
  return <button type="button" className="live-entry" disabled={disabled} onClick={start} aria-label="Chat Live" title="Chat Live">
    <AudioLines /> <span>Chat Live</span>
  </button>
}

export function ChatLive({ name, receipt, reply, plain, replyLanguage, onSpeechLanguage, busy = false, progress, limit, send, close }: LiveProps) {
  const { vi, t } = useLanguage()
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
  const received = useRef(false)
  const active = useRef(false)
  const latest = useRef(send)
  latest.current = send
  const listening = armed && !busy && !speaking && !waiting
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
  function submit(value: string) {
    const text = value.trim()
    if (!text || active.current) return
    if (text.length > limit) {
      stopInput()
      notify(t('Vui lòng rút gọn tin nhắn còn ', 'Please shorten your message to ') + limit + t(' ký tự.', ' characters.'))
      write(text)
      return
    }
    received.current = false
    active.current = true
    mic.current?.()
    stopOutput()
    hear('')
    notify('')
    wait(true)
    ask(text)
    respond('')
    write('')
    latest.current(text)
  }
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
  useEffect(() => {
    if (!listening || document.hidden) return
    try {
      mic.current = speech.listen(language, hear, submit, reason => { stopInput(); notify(reason) })
    } catch {
      stopInput()
      notify(t('Không thể bật micrô. Kiểm tra quyền của trình duyệt hoặc nhập tin nhắn.', 'Could not start the microphone. Check browser permissions or type instead.'))
    }
    return () => { mic.current?.(); mic.current = undefined }
  }, [language, listening])
  useEffect(() => {
    if (receipt === previous.current) {
      if (received.current && active.current && !busy) {
        active.current = false
        wait(false)
      }
      return
    }
    previous.current = receipt
    if (!reply || !active.current) return
    received.current = true
    respond(reply)
    if (!busy) { active.current = false; wait(false) }
    stopOutput()
    if (muted || document.hidden) return
    try {
      say(true)
      const spoken = reply.replace(/```[\s\S]*?```|\$\$[\s\S]*?\$\$/g, '').replace(/[#|*]/g, ' ')
      speaker.current = speech.speak(spoken, error => {
        say(false)
        if (error) { mute(true); notify(error) }
      }, replyLanguage ? (replyLanguage === 'vi' ? 'vi-VN' : 'en-US') : language)
    } catch {
      say(false)
      mute(true)
      notify(t('Không phát được âm thanh. Bạn có thể đọc câu trả lời tại đây.', 'Audio unavailable. You can read the response here.'))
    }
  }, [receipt, reply, busy, muted, language, replyLanguage])
  const status = speaking ? 'Speaking' : busy ? 'Building' : waiting ? 'Processing' : listening ? 'Listening' : 'Ready'
  return (
    <section className="chat-live" aria-label="Chat Live" data-status={status}>
      <div className="live-bar"><strong><AudioLines /> Chat Live</strong>
        <select aria-label={t('Ngôn ngữ nói', 'Speech language')} disabled={armed || speaking || waiting} value={language} onChange={e => {
          languageFor(e.target.value)
          onSpeechLanguage?.(e.target.value === 'vi-VN' ? 'vi' : 'en')
        }}>
          <option value="en-US">{t('Tiếng Anh', 'English')}</option>
          <option value="vi-VN">{t('Tiếng Việt', 'Vietnamese')}</option>
        </select>
      </div>
      <div className="live-feed">
        <div className="live-orb" aria-hidden="true"><div>
          {[15, 25, 43, 30, 51, 35, 18].map((height, index) =>
            <i key={height} style={{ height: height + '%', animationDelay: index * -0.23 + 's' }} />)}
        </div></div>
        <h2 aria-live="polite">{vi ? { Speaking: 'Đang nói', Building: 'Đang tạo', Processing: 'Đang xử lý', Listening: 'Đang nghe', Ready: 'Sẵn sàng' }[status] : status}</h2>
        <div className="live-name">{name}</div>
        {partial || question || answer ? (
          <div className="live-caption" aria-live="polite">
            {(partial || question) && <div>{partial || question}</div>}
            {answer && !partial && (plain ? <p className="live-plain">{answer}</p> : <ChatReply text={answer}/>)}
            {busy && progress && <small>{progress}</small>}
          </div>
        ) : (
          <p className="live-intro">{privateWorkspace ? t('Không gian riêng tư · Tính năng giọng nói đã tắt. Nhập tin nhắn bên dưới để trò chuyện.', 'Private workspace · Voice services are disabled. Type below to chat.') : speech.input
            ? t('Bật micrô để nói. Mỗi câu sẽ tự gửi khi bạn ngừng nói. Trình duyệt có thể xử lý giọng nói trực tuyến.', 'Start the mic to talk. Each finished phrase is sent automatically. Your browser may process speech online.')
            : t('Trình duyệt này không hỗ trợ nhận dạng giọng nói. Nhập tin nhắn bên dưới để tiếp tục.', 'Speech input is unavailable in this browser. Type below to keep chatting.')} {t('Chỉ dùng dữ liệu mẫu.', 'Use sample data only.')}</p>
        )}
        {speaking && <button type="button" className="live-interrupt" onClick={stopOutput}>
          {armed ? t('Ngắt lời để nói', 'Interrupt and speak') : t('Dừng phát', 'Stop playback')}
        </button>}
        {notice && <p role="status" className="live-note">{systemCopy(notice, vi)}</p>}
      </div>
      <div className="live-footer">
        <div className="live-actions">
          <button aria-label={muted ? t('Bật trả lời bằng giọng nói', 'Enable voice replies') : t('Tắt trả lời bằng giọng nói', 'Mute voice replies')} disabled={!speech.output}
            title={muted ? t('Bật trả lời bằng giọng nói', 'Enable voice replies') : t('Tắt trả lời bằng giọng nói', 'Mute voice replies')} onClick={() => { stopOutput(); mute(!muted) }}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className="live-mic" aria-pressed={armed} disabled={!speech.input || (busy && !armed)}
            aria-label={armed ? t('Tắt micrô', 'Stop microphone') : t('Bật micrô', 'Start microphone')}
            onClick={() => {
              if (armed) stopInput()
              else { stopOutput(); notify(''); arm(true) }
            }}>{armed ? <MicOff /> : <Mic />}{armed ? t('Tắt micrô', 'Stop mic') : t('Bật micrô', 'Start mic')}</button>
          <button aria-label={t('Kết thúc trò chuyện', 'End live chat')} className="end-live" title={t('Kết thúc trò chuyện', 'End live chat')} onClick={() => { stopInput(); stopOutput(); close() }}><PhoneOff /></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); if (!busy) submit(draft) }}>
          <input value={draft} aria-label={t('Tin nhắn', 'Live message')} placeholder={t('Nhập tin nhắn…', 'Type a message…')} maxLength={limit}
            onChange={e => { stopInput(); write(e.target.value) }} />
          <button className="send" aria-label={t('Gửi tin nhắn trực tiếp', 'Send live message')} disabled={busy || waiting || !draft.trim()}><ArrowUp /></button>
        </form>
      </div>
    </section>
  )
}
