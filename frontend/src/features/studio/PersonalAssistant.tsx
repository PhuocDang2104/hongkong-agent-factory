import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { privateWorkspace, enterpriseEnabled } from './deployment'
import { EvidenceLookup } from './EnterpriseDetails'
import { smartbotIntent } from './smartbotIntent'
import {
  ArrowUp, ArrowUpRight, CalendarClock, ChevronDown, History, ListChecks,
  Mail, PanelsTopLeft, SquarePen, Trash2, X,
} from 'lucide-react'
import {
  deleteChat, emptyChats, newChat, personalChatKey, postMessage, promptLimit,
  restoreChats, updateDraft, type PersonalChats,
} from './personalChat'
import './personal-assistant.css'

const starters = [
  [CalendarClock, 'Lập kế hoạch 30 phút để tập thuyết trình', 'Plan a 30-minute pitch rehearsal'],
  [ListChecks, 'Danh sách việc cần làm: thử mic, mở slide, quay demo', 'Checklist: test the mic, open slides, record a demo'],
  [Mail, 'Soạn email: Mời cả nhóm chạy thử lúc 9 giờ', 'Draft an email: Join our rehearsal at 9 am'],
  [PanelsTopLeft, 'Làm sao để tạo agent trong Factory?', 'How do I build an agent in the factory?'],
] as const

// When browser storage is blocked, reopening the dialog still works in this tab.
let temporary: PersonalChats | undefined
function load() {
  if (temporary) return temporary
  let language: PersonalChats['language'] = 'en'
  try {
    const selected = new URLSearchParams(location.search).get('lang') ?? sessionStorage.getItem('atoms.language')
    language = selected === 'vi' ? 'vi' : 'en'
    return { ...restoreChats(localStorage.getItem(personalChatKey), language), language }
  }
  catch { return temporary = emptyChats(language) }
}

export function PersonalAssistant({ close }: { close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [chats, setChats] = useState(load)
  const [confirming, confirm] = useState(false)
  const [available, enable] = useState(false)
  const [classify, optIn] = useState(false)
  const [pending, wait] = useState(false)
  const request = useRef<AbortController | null>(null)
  const chat = chats.history.find(item => item.id === chats.selected)!
  const { draft } = chat
  const vi = chats.language === 'vi'
  const t = (vn: string, en: string) => vi ? vn : en
  const title = t('Trợ lý cá nhân', 'Personal assistant')
  const blank = t('Trò chuyện mới', 'New chat')
  const remove = t('Xóa cuộc trò chuyện', 'Delete chat')
  const last = chat.turns.at(-1)?.reply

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
    if (log.current) log.current.scrollTop = chat.turns.length ? log.current.scrollHeight : 0
  }, [chat.id, chat.turns])
  useLayoutEffect(() => {
    if (confirming) cancel.current?.focus()
  }, [confirming])

  function save(next: PersonalChats) {
    try {
      if (next.language !== chats.language) sessionStorage.setItem('atoms.language', next.language)
      localStorage.setItem(personalChatKey, JSON.stringify(next))
      temporary = undefined
    } catch { temporary = next }
    setChats(next)
  }
  function switchChat(next: PersonalChats) {
    optIn(false)
    save(next)
    confirm(false)
    input.current?.focus()
  }
  async function send(text: string) {
    if (request.current || !text.trim() || text.length > promptLimit) return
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
    const next = postMessage(chats, text, intent)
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
        event.preventDefault()
        if (confirming) { confirm(false); input.current?.focus() }
        else close()
      }}>
      <div className="pa-top">
        <img src="/vnpt-ai.svg" alt="VNPT AI" />
        <strong>{title}</strong>
        <button className="pa-language" disabled={pending} lang={vi ? 'en' : 'vi'}
          aria-label={vi ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
          onClick={() => save({ ...chats, language: vi ? 'en' : 'vi' })}>{vi ? 'EN' : 'VI'}</button>
        <button onClick={close} aria-label={t('Đóng trợ lý', 'Close assistant')}><X /></button>
      </div>
      {confirming ? (
        <div className="pa-tools">
          <strong role="alert">{t('Xóa cuộc trò chuyện này?', 'Delete this chat?')}</strong>
          <button ref={cancel} onClick={() => { confirm(false); input.current?.focus() }}>{t('Hủy', 'Cancel')}</button>
          <button className="pa-confirm" onClick={() => switchChat(deleteChat(chats))}>
            {t('Xóa', 'Delete')}
          </button>
        </div>
      ) : (
        <div className="pa-tools" inert={pending}>
          <button className="pa-new" aria-label={blank} title={blank} onClick={() => switchChat(newChat(chats))}>
            <SquarePen /><span>{blank}</span>
          </button>
          <label>
            <History />
            <select className="pa-history" aria-label={t('Lịch sử trò chuyện', 'Chat history')}
              value={chat.id} onChange={event => switchChat({ ...chats, selected: Number(event.target.value) })}>
              {chats.history.map(item => (
                <option key={item.id} value={item.id}>{item.id} · {(item.turns[0]?.prompt || item.draft || blank).slice(0, 55)}</option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <button className="pa-delete" aria-label={remove} title={remove} disabled={!chat.turns.length && !draft}
            onClick={() => confirm(true)}><Trash2 /></button>
        </div>
      )}
      <div className="pa-log" ref={log} role="log" aria-label={title} tabIndex={0}>
        {enterpriseEnabled && <EvidenceLookup vi={vi}/>}
        {!last && (
          <div className="pa-welcome">
            <img src="/vnpt-ai.svg#symbol" alt="" />
            <h2>{t('Hôm nay bạn cần gì?', 'How can I help?')}</h2>
            <p>{t('Trò chuyện riêng tại đây. Nội dung không chuyển sang Query.',
              'Your personal chats stay separate from Query and your agents.')}</p>
            <div className="pa-start" inert={confirming || pending}>
              {starters.map(([Icon, vn, en]) => (
                <button key={en} onClick={() => send(t(vn, en))}>
                  <Icon /><span>{t(vn, en)}</span><ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.turns.map(({ prompt, reply }, index) => (
          <div className="pa-turn" key={index}>
            <p>{prompt}</p>
            <div>
              <img src="/vnpt-ai.svg#symbol" alt="VNPT AI" />
              <p lang={reply.language}>{reply.text}</p>
            </div>
          </div>
        ))}
      </div>
      <form className="pa-composer" onSubmit={event => { event.preventDefault(); send(draft) }}>
        {available && <label className="pa-classifier">
          <input type="checkbox" disabled={pending} checked={classify} onChange={e => optIn(e.target.checked)} />
          {t('Cho phép SmartBot phân loại ý định của câu hỏi mới', 'Share each new question with SmartBot for intent classification')}
        </label>}
        {!!last && !last.waiting && !draft && (
          <div className="pa-follow">
            {[t('Ngắn hơn', 'Shorter'), t('Danh sách', 'Checklist'), t('Soạn email', 'Draft an email')].map(text =>
              <button type="button" key={text} disabled={confirming || pending} onClick={() => send(text)}>{text}</button>)}
          </div>
        )}
        <div className="pa-field">
          <textarea className="pa-input" ref={input} rows={2} maxLength={promptLimit} readOnly={confirming || pending}
            aria-label={t('Nhắn trợ lý cá nhân', 'Message personal assistant')}
            placeholder={t('Nhắn trợ lý cá nhân…', 'Message your assistant…')}
            value={draft} onChange={event => save(updateDraft(chats, event.target.value))}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                if (!confirming) send(draft)
              }
            }} />
          <button className="pa-send" type="submit" disabled={!draft.trim() || confirming || pending}
            aria-label={t('Gửi tin nhắn', 'Send message')}><ArrowUp /></button>
        </div>
        <small role="status">
          {pending ? t('Đang phân loại ý định…', 'Classifying intent…') : temporary
            ? t('Bộ nhớ trình duyệt bị chặn. Tải lại trang sẽ mất trò chuyện.', 'Storage unavailable. Reloading this page will clear unsaved chats.')
            : classify ? t('SmartBot chỉ phân loại ý định · Dữ liệu mẫu', 'SmartBot classifies intent only · Sample data')
            : t('Demo trên trình duyệt · Chỉ dùng dữ liệu mẫu', 'On-device demo · Use sample data only')}
        </small>
      </form>
    </dialog>
  )
}
