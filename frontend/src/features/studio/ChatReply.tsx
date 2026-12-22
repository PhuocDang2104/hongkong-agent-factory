import { lazy, memo, Suspense } from 'react'
import './chat-reply.css'

const Formatted = lazy(() => import('./FormattedReply'))

// Only assistant text goes through Markdown. Ordinary messages stay cheap and literal.
export const ChatReply = memo(function ChatReply({ text }: {text: string}) {
  const plain = <p className="reply-plain">{text}</p>
  const rich = /(^|\n)\s*(?:#{1,5} |[-*+] |\d+[.)] |> |~~~)|\*\*|__|`|\$[^$]|\|.*\||\\[[(]|<[/]?[a-z]\w*[\s>]|!?\[[^\]]+\]\(/i.test(text)
  return <article className="chat-reply">
    {rich && text.length <= 24000
      ? <Suspense fallback={plain}><Formatted text={text}/></Suspense> : plain}
  </article>
})

// Keep the first line in view even if the last answer is taller than the chat.
export function showTurn(log: HTMLElement | null, selector: string) {
  if (!log) return
  const item = Array.from(log.querySelectorAll<HTMLElement>(selector)).at(-1)
  if (!item) { log.scrollTop = 0; return }
  const top = item.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop
  log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, Math.max(0, top - 12))
}
