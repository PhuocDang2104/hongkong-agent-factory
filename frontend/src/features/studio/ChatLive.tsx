import { useEffect, useRef, useState } from 'react'
import { ArrowUp, AudioLines, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react'
import { speech } from './speech'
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
}

export function LiveButton({ start, disabled }: { start: () => void; disabled?: boolean }) {
  return <button type="button" className="live-entry" disabled={disabled} onClick={start} aria-label="Chat Live" title="Chat Live">
    <AudioLines /> <span>Chat Live</span>
  </button>
}

export function ChatLive({ name, receipt, reply, busy = false, progress, limit, send, close }: LiveProps) {
  const [language, languageFor] = useState('en-US')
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
      notify('Please shorten your message to ' + limit + ' characters.')
      write(text)
      return
    }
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
  useEffect(() => {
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
    if (!listening) return
    try {
      mic.current = speech.listen(language, hear, submit, reason => { stopInput(); notify(reason) })
    } catch {
      stopInput()
      notify('Could not start the microphone. Check browser permissions or type instead.')
    }
    return () => { mic.current?.(); mic.current = undefined }
  }, [language, listening])
  useEffect(() => {
    if (receipt === previous.current) return
    previous.current = receipt
    if (!reply || !active.current) return
    respond(reply)
    if (!busy) { active.current = false; wait(false) }
    stopOutput()
    if (muted) return
    try {
      say(true)
      speaker.current = speech.speak(reply, error => {
        say(false)
        if (error) { mute(true); notify(error) }
      })
    } catch {
      say(false)
      mute(true)
      notify('Audio unavailable. You can read the response here.')
    }
  }, [receipt, reply, busy, muted])
  const status = speaking ? 'Speaking' : busy ? 'Building' : waiting ? 'Processing' : listening ? 'Listening' : 'Ready'
  return (
    <section className="chat-live" aria-label="Chat Live" data-status={status}>
      <div className="live-bar"><strong><AudioLines /> Chat Live</strong>
        <select aria-label="Speech language" disabled={armed} value={language} onChange={e => languageFor(e.target.value)}>
          <option value="en-US">English</option>
          <option value="vi-VN">Vietnamese</option>
        </select>
      </div>
      <div className="live-feed">
        <div className="live-orb" aria-hidden="true"><div>
          {[15, 25, 43, 30, 51, 35, 18].map((height, index) =>
            <i key={height} style={{ height: height + '%', animationDelay: index * -0.23 + 's' }} />)}
        </div></div>
        <h2 aria-live="polite">{status}</h2>
        <div className="live-name">{name}</div>
        {partial || question || answer ? (
          <div className="live-caption" aria-live="polite">
            {(partial || question) && <div>{partial || question}</div>}
            {answer && !partial && <p>{answer}</p>}
            {busy && progress && <small>{progress}</small>}
          </div>
        ) : (
          <p className="live-intro">{privateWorkspace ? 'Private workspace · Voice services are disabled. Type below to chat.' : speech.input
            ? 'Start the mic to talk. Each finished phrase is sent automatically. Your browser may process speech online.'
            : 'Speech input is unavailable in this browser. Type below to keep chatting.'} Use sample data only.</p>
        )}
        {notice && <p role="status" className="live-note">{notice}</p>}
      </div>
      <div className="live-footer">
        <div className="live-actions">
          <button aria-label={muted ? 'Enable voice replies' : 'Mute voice replies'} disabled={!speech.output}
            title={muted ? 'Enable voice replies' : 'Mute voice replies'} onClick={() => { stopOutput(); mute(!muted) }}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className="live-mic" aria-pressed={armed} disabled={!speech.input || (busy && !armed)}
            aria-label={armed ? 'Stop microphone' : 'Start microphone'}
            onClick={() => {
              if (armed) stopInput()
              else { stopOutput(); notify(''); arm(true) }
            }}>{armed ? <MicOff /> : <Mic />}{armed ? 'Stop mic' : 'Start mic'}</button>
          <button aria-label="End live chat" className="end-live" title="End live chat" onClick={close}><PhoneOff /></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); if (!busy) submit(draft) }}>
          <input value={draft} aria-label="Live message" placeholder="Type a message…" maxLength={limit}
            onChange={e => { stopInput(); write(e.target.value) }} />
          <button className="send" aria-label="Send live message" disabled={busy || waiting || !draft.trim()}><ArrowUp /></button>
        </form>
      </div>
    </section>
  )
}
