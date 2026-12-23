import { useLayoutEffect, useRef, useState } from 'react'
import { ChatLive } from './ChatLive'
import { useLanguage } from './language'

type Turn = { role: 'assistant' | 'user'; content: string }

export function QwenLive({ close }: { close: () => void }) {
  const { language, t } = useLanguage()
  const [locale, select] = useState(language)
  const [answer, show] = useState<{ text: string }>()
  const context = useRef<Turn[]>([])
  const current = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    function cancel() {
      current.current?.abort()
      current.current = null
    }
    const suspend = () => {
      cancel()
      close()
    }
    const hide = () => { if (document.hidden) suspend() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('studio:suspend-audio', suspend)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('studio:suspend-audio', suspend)
    }
  }, [close])
  async function ask(text: string) {
    if (current.current) return
    const controller = new AbortController()
    current.current = controller
    const turns: Turn[] = [...context.current, { role: 'user', content: text }]
    try {
      const response = await fetch('/api/atoms/live', {
        method: 'POST', mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: locale, turns }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(48000)]),
      })
      if (!response.ok) throw Error()
      const { reply } = await response.json()
      if (typeof reply !== 'string' || !reply.trim() || reply.length > 1200) throw Error()
      if (current.current !== controller) return
      context.current = [...turns.slice(-5), { role: 'assistant', content: reply }]
      show({ text: reply })
    } catch {
      if (current.current === controller)
        show({ text: t('Qwen chưa phản hồi. Hãy thử lại hoặc quay về trợ lý mẫu.',
          'Qwen did not respond. Retry or return to the demo assistant.') })
    } finally {
      if (current.current === controller) current.current = null
    }
  }
  return <ChatLive name={t('Qwen · Chỉ gửi lời thoại của cuộc gọi này tới máy chủ dự án',
    'Qwen · Only text from this call goes to the project server')}
    plain receipt={answer} reply={answer?.text} limit={1200}
    onSpeechLanguage={select} send={ask} close={close} />
}
