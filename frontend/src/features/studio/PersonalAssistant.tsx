import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { privateWorkspace, enterpriseEnabled } from './deployment'
import { EvidenceLookup } from './EnterpriseDetails'
import { useLanguage } from './language'
import { dismissDialog } from './factoryMotion'
import { smartbotIntent } from './smartbotIntent'
import {
  ArrowUp, ArrowUpRight, CalendarClock, ChevronDown, Globe, History, ListChecks,
  Mail, Mic, MicOff, PanelsTopLeft, Plus, Trash2, X, type LucideIcon,
} from 'lucide-react'
import {
  deleteChat, emptyChats, newChat, personalChatKey, postMessage, promptLimit,
  restoreChats, updateDraft, type PersonalChats,
} from './personalChat'
import { QwenLive } from './QwenLive'
import { ChatLive, LiveButton } from './ChatLive'
import { speech } from './speech'
import { systemCopy as voiceNotice } from './systemCopy'
import './personal-assistant.css'
import type { AgentView } from './agentGuide'
import { ChatReply, showTurn } from './ChatReply'
import type { Bank } from './bank'
import { briefs, duties } from './bfsi'

const starters: { icon: LucideIcon; label: [string, string]; prompt: [string, string] }[] = [
  {
    icon: CalendarClock, label: ['Lên kế hoạch tập thuyết trình 30 phút', 'Plan a 30-minute pitch rehearsal'],
    prompt: ['Lập kế hoạch 30 phút để tập thuyết trình', 'Plan a 30-minute pitch rehearsal'],
  },
  {
    icon: ListChecks, label: ['Lập danh sách chuẩn bị demo', 'Make a demo checklist'],
    prompt: ['Danh sách việc cần làm: thử mic, mở slide, quay demo', 'Checklist: test the mic, open slides, record a demo'],
  },
  {
    icon: Mail, label: ['Soạn email mời cả nhóm chạy thử lúc 9 giờ', 'Draft a 9 am rehearsal invite'],
    prompt: ['Soạn email: Mời cả nhóm chạy thử lúc 9 giờ', 'Draft an email: Join our rehearsal at 9 am'],
  },
  {
    icon: PanelsTopLeft, label: ['Tìm hiểu cách tạo agent trong Factory', 'Learn to build an agent in Factory'],
    prompt: ['Làm sao để tạo agent trong Factory?', 'How do I build an agent in the factory?'],
  },
]

const employeeStarters: typeof starters = [
  { icon: ListChecks, label: ['Kiểm tra yêu cầu mua sắm', 'Review a purchase request'],
    prompt: ['PR-26-003 còn thiếu gì?', 'What is missing on PR-26-003?'] },
  { icon: CalendarClock, label: ['Rà soát phục hồi dịch vụ', 'Review service recovery'],
    prompt: ['Dịch vụ nào vượt RTO hoặc RPO?', 'Which services missed RTO or RPO?'] },
  { icon: PanelsTopLeft, label: ['Đối soát lô giao dịch', 'Reconcile batches'],
    prompt: ['Lô giao dịch nào bị lệch?', 'Show batch exceptions'] },
  { icon: Mail, label: ['Điểm tin AI', 'Read AI signals'],
    prompt: ['Bản tin AI tuần này', 'AI signals this week'] },
]

// When browser storage is blocked, reopening the dialog still works in this tab.
let temporary: PersonalChats | undefined
function load(language: PersonalChats['language']) {
  if (temporary) return temporary
  try { return restoreChats(localStorage.getItem(personalChatKey), language) }
  catch { return temporary = emptyChats(language) }
}

export function PersonalAssistant({ close: onClose, bank, agentView }: {
  close: () => void; bank?: Bank; agentView: () => AgentView | undefined
}) {
  const { language, vi, t, setLanguage } = useLanguage()
  const modal = useRef<HTMLDialogElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [savedChats, setChats] = useState(() => load(language))
  const chats = { ...savedChats, language }
  const [confirming, confirm] = useState(false)
  const [available, enable] = useState(false)
  const [classify, optIn] = useState(false)
  const [pending, wait] = useState(false)
  const [live, setLive] = useState<false | 'demo' | 'qwen'>(false)
  const endLive = useCallback(() => setLive(false), [])
  const qwenAvailable = !privateWorkspace && import.meta.env.VITE_ATOMS_QWEN_LIVE === '1'
  const [voiceLanguage, setVoiceLanguage] = useState(language)
  const [dictating, setDictating] = useState(false)
  const [caption, setCaption] = useState('')
  const recording = useRef<(() => void) | undefined>(undefined)
  const voiceBar = useRef<HTMLDivElement>(null)
  const wasLive = useRef(false)
  useLayoutEffect(() => {
    if (live) modal.current?.querySelector<HTMLButtonElement>('.live-mic:enabled, .end-live')?.focus()
    else if (wasLive.current) voiceBar.current?.querySelector('button')?.focus()
    wasLive.current = Boolean(live)
  }, [live])
  const request = useRef<AbortController | null>(null)
  const chat = chats.history.find(item => item.id === chats.selected)!
  const { draft } = chat
  const title = t('Trợ lý cá nhân', 'Personal assistant')
  const blank = t('Trò chuyện mới', 'New chat')
  const history = t('Lịch sử trò chuyện', 'Chat history')
  const remove = t('Xóa cuộc trò chuyện', 'Delete chat')
  const last = chat.turns.at(-1)?.reply

  function stopDictation() {
    recording.current?.()
    recording.current = undefined
    setDictating(false)
    setCaption('')
  }
  function dictate() {
    if (dictating) return stopDictation()
    if (pending || confirming || live || !speech.input || recording.current) return
    setCaption('')
    setDictating(true)
    try {
      recording.current = speech.listen(vi ? 'vi-VN' : 'en-US', setCaption, text => {
        stopDictation()
        const updated = draft ? draft.trimEnd() + ' ' + text : text
        if (updated.length > promptLimit) {
          setCaption(t('Bản nháp quá dài. Hãy đọc lại câu ngắn hơn.', 'Draft too long. Try a shorter phrase.'))
          return
        }
        save(updateDraft(chats, updated))
        input.current?.focus()
      }, reason => {
        stopDictation()
        setCaption(voiceNotice(reason, vi))
      })
    } catch {
      stopDictation()
      setCaption(t('Không thể bật micrô. Bạn có thể nhập tin nhắn.', 'Microphone unavailable. You can type instead.'))
    }
  }
  useLayoutEffect(() => {
    const hidden = () => { if (document.hidden) stopDictation() }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', stopDictation)
    window.addEventListener('studio:suspend-audio', stopDictation)
    return () => {
      recording.current?.()
      window.removeEventListener('studio:suspend-audio', stopDictation)
      window.removeEventListener('pagehide', stopDictation)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [language, chat.id])
  function close() {
    window.dispatchEvent(new Event('studio:suspend-audio'))
    request.current?.abort()
    dismissDialog(modal.current, onClose)
  }

  useEffect(() => {
    if (!privateWorkspace && !import.meta.env.DEV) return
    const probe = new AbortController()
    fetch('/api/vnpt/capabilities', { mode: 'same-origin', cache: 'no-store', signal: probe.signal, redirect: 'error' })
      .then(async r => r.ok ? r.json() : null)
      .then(value => { if (!probe.signal.aborted) enable(value?.smartbot === true) })
      .catch(() => {})
    return () => { probe.abort(); request.current?.abort() }
  }, [])

  useLayoutEffect(() => {
    const panel = modal.current!
    const opener = document.activeElement
    panel.showModal()
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus()
    return () => {
      panel.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    showTurn(log.current, '.pa-turn')
  }, [chat.id, chat.turns, live])
  useLayoutEffect(() => {
    if (confirming) cancel.current?.focus()
  }, [confirming])

  function save(next: PersonalChats) {
    try {
      localStorage.setItem(personalChatKey, JSON.stringify(next))
      temporary = undefined
    } catch { temporary = next }
    setChats(next)
  }
  function switchChat(next: PersonalChats) {
    stopDictation()
    optIn(false)
    save(next)
    confirm(false)
    input.current?.focus()
  }
  async function send(text: string) {
    if (recording.current || dictating || live || request.current || !text.trim() || text.length > promptLimit) return
    let intent
    if (classify && available && !last?.waiting) {
      const controller = new AbortController()
      request.current = controller
      wait(true)
      intent = await smartbotIntent(text.trim(), AbortSignal.any([controller.signal, AbortSignal.timeout(4500)]))
      if (controller.signal.aborted) return
      request.current = null
      wait(false)
    }
    const next = postMessage(chats, text, intent, bank, agentView())
    if (next === chats) return
    save(next)
    input.current?.focus()
  }

  return (
    <dialog ref={modal} className="personal-assistant" lang={chats.language} aria-label={title}
      onClick={event => {
        if (event.target !== event.currentTarget || confirming) return
        const box = event.currentTarget.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) close()
      }}
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => {
        // React also delivers the cancel event from the diagram's nested dialog.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        if (live) { setLive(false); return }
        if (dictating) { stopDictation(); return }
        if (confirming) { confirm(false); input.current?.focus() }
        else close()
      }}>
      <div className="pa-top">
        <img src="/vnpt-ai.svg" alt="VNPT AI" />
        <strong>{title}</strong>
        <button className="pa-language" disabled={pending || dictating || Boolean(live)} lang={vi ? 'en' : 'vi'}
          aria-label={vi ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
          onClick={() => setLanguage(vi ? 'en' : 'vi')}><Globe />{vi ? 'EN' : 'VI'}</button>
        <button onClick={close} aria-label={t('Đóng trợ lý', 'Close assistant')}><X /></button>
      </div>
      {live === 'qwen' && qwenAvailable ? <QwenLive close={endLive} /> : live ? (
        <ChatLive name={title} receipt={last} reply={last?.text} replyLanguage={last?.language}
          limit={promptLimit} onSpeechLanguage={setVoiceLanguage} close={() => setLive(false)}
          send={text => {
            // Live turns stay local. The ordinary text draft belongs to the composer.
            const next = postMessage({ ...chats, language: voiceLanguage }, text, undefined, bank, agentView())
            save(updateDraft(next, draft))
          }} />
      ) : <>
      {confirming ? (
        <div className="pa-tools">
          <strong role="alert">{t('Xóa cuộc trò chuyện này?', 'Delete this chat?')}</strong>
          <button ref={cancel} onClick={() => { confirm(false); input.current?.focus() }}>{t('Hủy', 'Cancel')}</button>
          <button className="pa-confirm" onClick={() => switchChat(deleteChat(chats))}>
            {t('Xóa', 'Delete')}
          </button>
        </div>
      ) : (
        <div className="pa-tools" inert={pending || dictating}>
          <label>
            <History />
            <select className="pa-history" aria-label={history} title={history}
              value={chat.id} onChange={event => switchChat({ ...chats, selected: Number(event.target.value) })}>
              {chats.history.map(item => (
                <option key={item.id} value={item.id}>
                  {chats.history.length > 1 && item.id + ' · '}
                  {(item.turns[0]?.prompt || item.draft || (chats.history.length === 1 ? history : blank)).slice(0, 55)}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <button className="pa-delete" aria-label={remove} title={remove} disabled={!chat.turns.length && !draft}
            onClick={() => confirm(true)}><Trash2 /></button>
          <button className="pa-new" aria-label={blank} title={blank} onClick={() => switchChat(newChat(chats))}>
            <Plus /><span>{blank}</span>
          </button>
        </div>
      )}
      <div className="pa-log" ref={log} role="log" aria-label={title} tabIndex={0}>
        {enterpriseEnabled && <EvidenceLookup vi={vi}/>}
        {!last && (
          <div className="pa-welcome">
            <h2>{t('Mình có thể giúp gì?', 'How can I help?')}</h2>
            <p>{t('Cuộc trò chuyện này không thay đổi agent hay nội dung trong Query.',
              'This chat stays separate from Query and your agents.')}</p>
            <div className="pa-start" inert={confirming || pending || dictating}>
              {(bank ? duties(bank).length ? duties(bank).map(key=>({ icon:ListChecks, label:briefs[key], prompt:briefs[key] })) : employeeStarters : starters).map(({ icon: Icon, label, prompt }) => (
                <button key={label[1]} title={t(...prompt)} onClick={() => send(t(...prompt))}>
                  <Icon /><span>{t(...label)}</span><ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.turns.map(({ prompt, reply }, index) => (
          <div className="pa-turn" key={index}>
            <p>{prompt}</p>
            <div lang={reply.language}>
              <img src="/vnpt-ai.svg#symbol" alt="VNPT AI" />
              <ChatReply text={reply.text}/>
            </div>
          </div>
        ))}
      </div>
      <form className="pa-composer" onSubmit={event => { event.preventDefault(); send(draft) }}>
        {available && <label className="pa-classifier">
          <input type="checkbox" disabled={pending} checked={classify} onChange={e => optIn(e.target.checked)} />
          {t('Cho phép SmartBot xác định nội dung bạn muốn hỏi', 'Share each new question with SmartBot for intent classification')}
        </label>}
        {!!last && !last.waiting && !draft && (
          <div className="pa-follow">
            {(last.text.startsWith('### ') ?
              [t('Các bước', 'Show steps'), t('Sơ đồ', 'Diagram'), t('Công thức', 'Formula')] :
              [t('Ngắn hơn', 'Shorter'), t('Danh sách', 'Checklist'), t('Soạn email', 'Draft an email')]).map(text =>
              <button type="button" key={text} disabled={confirming || pending || dictating} onClick={() => send(text)}>{text}</button>)}
          </div>
        )}
        {!privateWorkspace && !confirming && (
          <div className="pa-voice" ref={voiceBar}>
            <LiveButton start={() => { setCaption(''); setVoiceLanguage(language); setLive('demo') }} disabled={pending || dictating} />
            {qwenAvailable && <button type="button" className="pa-dictate" disabled={pending || dictating}
              onClick={() => setLive('qwen')}>Qwen Live</button>}
            {speech.input && <button type="button" className="pa-dictate" aria-pressed={dictating}
              disabled={pending} onClick={dictate}>
              {dictating ? <MicOff /> : <Mic />}
              {dictating ? t('Dừng đọc', 'Cancel dictation') : t('Đọc tin nhắn', 'Dictate')}
            </button>}
            <span role="status">{caption || (dictating ? t('Đang nghe…', 'Listening…') : speech.input
              ? t('Bạn có thể sửa trước khi gửi. Trình duyệt có thể xử lý giọng nói trực tuyến.',
                  'Review dictation before sending. Your browser may process speech online.')
              : t('Bạn có thể gõ trong Chat Live.', 'Typing is available in Chat Live.'))}</span>
          </div>
        )}
        <div className="pa-field">
          <textarea className="pa-input" ref={input} rows={1} maxLength={promptLimit} readOnly={confirming || pending || dictating}
            aria-label={t('Nhắn trợ lý cá nhân', 'Message personal assistant')}
            placeholder={t('Nhắn trợ lý cá nhân…', 'Message your assistant…')}
            value={draft} onChange={event => save(updateDraft(chats, event.target.value))}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                if (!confirming) send(draft)
              }
            }} />
          <button className="pa-send" type="submit" disabled={!draft.trim() || confirming || pending || dictating}
            aria-label={t('Gửi tin nhắn', 'Send message')}><ArrowUp /></button>
        </div>
        <small role="status">
          {pending ? t('Đang phân tích câu hỏi…', 'Classifying intent…') : temporary
            ? t('Trình duyệt không thể lưu nội dung. Nếu tải lại trang, bạn sẽ mất cuộc trò chuyện này.', 'Storage unavailable. Reloading this page will clear unsaved chats.')
            : classify ? t('SmartBot chỉ phân loại ý định · Dữ liệu mẫu', 'SmartBot classifies intent only · Sample data')
            : bank ? 'ACB · ' + bank.profile[0].asOf + ' · ' + t('Tra cứu trên máy', 'On-device lookup')
            : t('Demo trên trình duyệt · Chỉ dùng dữ liệu mẫu', 'On-device demo · Use sample data only')}
        </small>
      </form>
      </>}
    </dialog>
  )
}
