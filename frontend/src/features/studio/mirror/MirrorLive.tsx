import { useLayoutEffect, useRef, useState } from 'react'
import { LanguageProvider } from '../language'
import { ChatLive } from '../ChatLive'
import { explainReview, type ReviewAnswer } from './dialogue'
import type { Day, Idea } from './review'

export function MirrorLive({ day, idea, vi, close }: {
  day: Day; idea?: Idea; vi: boolean; close: () => void
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const [answer, setAnswer] = useState<ReviewAnswer>()
  const [locale, setLocale] = useState<'vi' | 'en'>(vi ? 'vi' : 'en')
  useLayoutEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className="mirror-call" ref={panel} aria-label="Mirror Live"
      onCancel={event => { event.preventDefault(); close() }}>
      <LanguageProvider>
        <ChatLive name={vi ? 'Mirror · Hỏi về ca, ngoại lệ hoặc bước tiếp theo' : 'Mirror · Ask about the shift, exceptions or next steps'}
          receipt={answer} reply={answer?.text} limit={700} close={close}
          onSpeechLanguage={setLocale}
          send={question => setAnswer(explainReview(day, idea, question, locale === 'vi', answer?.topic))} />
      </LanguageProvider>
    </dialog>
  )
}
