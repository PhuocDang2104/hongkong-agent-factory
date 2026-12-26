import { useCallback, useEffect, useRef, useState } from 'react'
import type { Analysis } from './analysis'
import { ask, type Report, type Status } from './bridge'

export type Review = { report: Report; analysis: Analysis }

// Keep the analyzed snapshot in this Studio tab only. An extension refresh can reorder
// evidence while the user is reading it. Discard it if the underlying session goes away.
export function useMirror(page: string, language: string) {
  // Only the extension's explicit review link opts into a session. Normal Studio
  // visits use the built-in examples without requesting any activity.
  const [sample, setSample] = useState(() => page !== 'Mirror' || new URLSearchParams(location.search).get('sample') === '1')
  const [review, setReview] = useState<Review & { receivedAt: number }>()
  const [status, setStatus] = useState<Status | null>()
  const generation = useRef(0)
  // Only the first one counts. After that the server remembers what this sign-in has read, across reloads.
  // A multiple of nine keeps three analyses in a row on different voices when it wraps.
  const analyses = useRef<number>(undefined)
  const nextTurn = useCallback(() =>
    analyses.current = ((analyses.current ?? Math.floor(Math.random() * 99)) + 1) % 99, [])
  const active = !sample && (page === 'Mirror' || (page === 'Assistant' && !!review))
  const refresh = useCallback(async () => {
    const turn = ++generation.current
    const next = await ask('report')
    if (turn !== generation.current) return
    setStatus(next)
    setReview(previous => previous?.report.started === next?.report?.started ? previous : undefined)
  }, [])
  useEffect(() => { setReview(undefined) }, [language])
  useEffect(() => {
    if (!active) { setStatus(undefined); return }
    const reload = () => { if (!document.hidden) void refresh() }
    reload()
    const interval = window.setInterval(reload, 15000)
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reload)
    return () => {
      generation.current++
      window.clearInterval(interval)
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [refresh, active])
  function selectSample(value: boolean) {
    if (value === sample) return
    setReview(undefined)
    setSample(value)
  }
  return { sample, selectSample, review: sample || status?.report ? review : undefined, setReview, nextTurn, status, refresh }
}

export type MirrorState = ReturnType<typeof useMirror>
