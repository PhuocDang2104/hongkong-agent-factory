import { useCallback, useEffect, useMemo, useState } from 'react'
import { employeeSession, scoped } from '../employee'
import { useLanguage } from '../language'
import { canAutomate } from '../mirror/analysis'
import { sampleReview, withSampleContext } from '../mirror/sampleActivity'
import type { MirrorState } from '../mirror/useMirror'
import { preference, savePreference } from '../preference'
import {checkOffers} from './recommendation'
import type {Analysis} from '../mirror/analysis'

export type PipNotice = {
  at: number
  unread: boolean
  count: number
  summary: string
  markRead: () => void
}

export function useSuggestionInbox({ review, sample }: MirrorState, enabled: boolean, viewing: boolean) {
  const { vi,language,t } = useLanguage()
  const [attempt, retry] = useState(0)
  const current = useMemo(() => {
    if (!enabled) return
    if (!sample) return review
    return review ? { ...review, analysis: withSampleContext(review.analysis, vi) } : sampleReview(vi)
  }, [enabled, review, sample, vi])
  const account = employeeSession()
  const [verified,show]=useState<{source:Analysis;account:typeof account;checked:Analysis;pending?:boolean;failed?:boolean}>()
  useEffect(()=>{
    if(!enabled||!viewing||!current)return
    const abort=new AbortController()
    const source=current.analysis
    void checkOffers(source,language,abort.signal,items=>{
      if(!abort.signal.aborted)show({source,account,checked:{...source,suggestions:items},pending:true})
    },sample&&!review&&language==='en'?'example':'live').then(checked=>{
      if(!abort.signal.aborted)show({source,account,checked})
    })
      .catch(()=>{if(!abort.signal.aborted)show({source,account,checked:{...source,suggestions:[]},failed:true})})
    return ()=>abort.abort()
  },[current,enabled,viewing,language,attempt,account,sample,review])
  const gate=verified?.account===account && verified?.source===current?.analysis?verified:undefined
  const tasks=gate?.checked.suggestions.filter(canAutomate)??[]
  const incoming=gate&&!gate.pending?tasks:current?.analysis.suggestions.filter(canAutomate)??[]

  // Only the demo's language-independent task IDs and arrival time persist.
  // A reviewed session stays in this tab, including its read state.
  const key = scoped('pip.suggestions.v1')
  const batch = incoming.map(item => item.evidence.join('-')).sort().join('.')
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

  const notice: PipNotice | undefined = incoming.length ? {
    at, count: incoming.length, unread: unread && !viewing, markRead,
    summary: gate&&!gate.pending?tasks.map(item => item.title).join(' · '):
      t('Xem các việc lặp lại để kiểm tra khả năng tự động hóa.', 'Review repeated tasks with Factory.'),
  } : undefined
  return { notice, feed: { review: current, tasks, sample, example: !review,
    checking: !!(current&&(!gate||gate.pending)),
    retry: gate?.failed ? () => { show(undefined);retry(n=>n+1) } : undefined,
  } }
}
