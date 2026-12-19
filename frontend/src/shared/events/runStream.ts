import { api, expired, protect, type Snapshot } from '../api/client'
import type { RunEvent } from '../generated/events'
const types: RunEvent['kind'][] = [
  'case.received',
  'check.started',
  'handoff.created',
  'approval.requested',
  'case.changed',
  'action.blocked',
  'task.created',
  'receipt.created',
  'case.skipped',
]
export function sequence(cursor: number, next: number) {
  return next <= cursor ? 'duplicate' : next === cursor + 1 ? 'apply' : 'gap'
}
export function watch(id: string, accept: (s: Snapshot) => void, connected: (v: boolean) => void) {
  let source: EventSource | undefined,
    stopped = false,
    cursor = 0,
    timer = 0,
    loading = false,
    dirty = false
  const ctrl = new AbortController()
  function offline() {
    source?.close()
    source = undefined
    if (stopped) return
    protect(true)
    connected(false)
    clearTimeout(timer)
    timer = window.setTimeout(open, 1100)
  }
  async function refresh() {
    if (loading) {
      dirty = true
      return
    }
    loading = true
    try {
      do {
        dirty = false
        const data = await api<Snapshot>('/runs/' + id, undefined, 'GET', undefined, ctrl.signal)
        if (stopped || !source) return
        if (data.last_seq >= cursor) accept(data)
      } while (dirty && !stopped)
    } catch {
      offline()
    } finally {
      loading = false
    }
  }
  async function open() {
    if (stopped) return
    try {
      const snap = await api<Snapshot>('/runs/' + id, undefined, 'GET', undefined, ctrl.signal)
      if (stopped) return
      accept(snap)
      cursor = snap.last_seq
      source?.close()
      const stream = new EventSource('/api/v1/runs/' + id + '/events?after=' + cursor)
      source = stream
      stream.onopen = () => {
        if (source === stream) {
          connected(true)
          protect(false)
        }
      }
      stream.onerror = offline
      stream.addEventListener('snapshot.required', offline)
      stream.addEventListener('access.revoked', () => {
        offline()
        expired()
      })
      types.forEach((kind) =>
        stream.addEventListener(kind, (e) => {
          if (stream !== source) return
          const event = JSON.parse((e as MessageEvent).data) as RunEvent
          const state = sequence(cursor, event.seq)
          if (state === 'duplicate') return
          if (state === 'gap' || event.run_id !== id) {
            offline()
            return
          }
          cursor = event.seq
          if (kind === 'case.changed' || kind === 'action.blocked')
            window.dispatchEvent(new CustomEvent('invalidate', { detail: event.case_ref }))
          void refresh()
        }),
      )
    } catch {
      offline()
    }
  }
  window.addEventListener('offline', offline)
  protect(true)
  connected(false)
  void open()
  return () => {
    stopped = true
    window.removeEventListener('offline', offline)
    source?.close()
    ctrl.abort()
    clearTimeout(timer)
    protect(false)
  }
}
