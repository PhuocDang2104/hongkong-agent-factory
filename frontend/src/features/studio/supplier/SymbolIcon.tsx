import { MessagesSquare, GitMerge, ListFilter, MailOpen, ScanText, Send, ShieldCheck, BadgeCheck, Clock3, ArrowDownWideNarrow, ArrowDownAZ, CopyCheck, ListOrdered } from 'lucide-react'
import type { NodeId } from './types'

export function SymbolIcon({ id }: { id: NodeId }) {
  if (id === 'sheet' || id === 'suppliers') return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#0f9d58" d="M9 1h16l10 10v25a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z"/>
      <path fill="#87d3ad" d="M25 1v8q0 2 2 2h8Z"/>
      <path fill="#087740" d="M26 11h9v9Z"/>
      <path stroke="#fff" strokeWidth="1.7" fill="none" d="M13 17h15v13H13zM19 17v13M13 21.3h15M13 25.7h15"/>
    </svg>
  )
  if (id === 'gmail') return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#4285f4" d="M1 11h8v24H4a3 3 0 0 1-3-3Z"/>
      <path fill="#34a853" d="M31 11h8v21a3 3 0 0 1-3 3h-5Z"/>
      <path fill="#ea4335" d="M9 7l11 8.3L31 7v10L20 25.3 9 17Z"/>
      <path fill="#c5221f" d="M1 11V9c0-4 4-5 6.6-3.1L9 7v10Z"/>
      <path fill="#fbbc04" d="M39 11V9c0-4-4-5-6.6-3.1L31 7v10Z"/>
    </svg>
  )
  if (id === 'ariba') return (
    <svg viewBox="0 0 50 40" aria-hidden="true">
      <path fill="#0578ca" d="M0 7h50L25 33H0Z"/>
      <text x="2" y="24" fill="white" fontFamily="Arial, sans-serif" letterSpacing="-1" fontSize="16" fontWeight="900">SAP</text>
    </svg>
  )
  const Icon = {
    risk: ShieldCheck, summary: MessagesSquare, mail: MailOpen, extract: ScanText,
    join: GitMerge, filter: ListFilter, active:BadgeCheck, waiting:Clock3, oldest:ArrowDownWideNarrow, byName:ArrowDownAZ, dedupe:CopyCheck, top3:ListOrdered, send: Send,
  }[id]
  return <Icon aria-hidden="true" strokeWidth={1.85}/>
}
