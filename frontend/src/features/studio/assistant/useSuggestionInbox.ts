import { useCallback, useEffect, useMemo, useState } from 'react'
import { scoped } from '../employee'
import { useLanguage } from '../language'
import { canAutomate } from '../mirror/analysis'
import { sampleReview } from '../mirror/sampleActivity'
import type { MirrorState } from '../mirror/useMirror'
import { preference, savePreference } from '../preference'

export type PipNotice = {
  at: number
  unread: boolean
  count: number
  summary: string
  markRead: () => void
}

export function useSuggestionInbox({ review, sample }: MirrorState, enabled: boolean, viewing: boolean) {
  const { vi } = useLanguage()
  const current = useMemo(() => enabled ? review ?? (sample ? sampleReview(vi) : undefined) : undefined,
    [enabled, review, sample, vi])
  const tasks = current?.analysis.suggestions.filter(canAutomate) ?? []

  // Only the demo's language-independent task IDs and arrival time persist.
  // A reviewed session stays in this tab, including its read state.
  const key = scoped('pip.suggestions.v1')
  const batch = tasks.map(item => item.evidence.join('-')).sort().join('.')
  const [arrival] = useState(() => Date.now())
  const [saved, setSaved] = useState(() => preference(key))
  const [seenReview, setSeenReview] = useState<number>()
  const [savedBatch, savedAt, read] = saved?.split(':') ?? []
  const at = review?.receivedAt ?? (savedBatch === batch ? Number(savedAt) || arrival : arrival)
  const unread = review ? seenReview !== review.receivedAt : savedBatch !== batch || read !== 'read'
  const markRead = useCallback(() => {
    if (review) {
      setSeenReview(review.receivedAt)
    } else if (batch) {
      const value = `${batch}:${at}:read`
      setSaved(value)
      savePreference(key, value)
    }
  }, [review, batch, at, key])

  useEffect(() => {
    if (!batch) return
    if (viewing && unread) markRead()
    else if (!review && savedBatch !== batch) {
      const value = `${batch}:${at}:unread`
      setSaved(value)
      savePreference(key, value)
    }
  }, [batch, viewing, unread, markRead, review, savedBatch, at, key])

  const notice: PipNotice | undefined = tasks.length ? {
    at, count: tasks.length, unread: unread && !viewing, markRead,
    summary: tasks.map(item => item.title).join(' · '),
  } : undefined
  return { notice, feed: { review: current, tasks, sample, example: !review } }
}
