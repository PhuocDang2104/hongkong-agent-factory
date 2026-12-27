import { useCallback, useEffect, useState } from 'react'

// The stops of the guide, in order. The person chooses the way through them and can always go back.
const stops = ['intro', 'extension', 'module', 'install', 'start'] as const
export type Stop = typeof stops[number]
export type Installed = { extension: boolean; module: boolean }
const before: Partial<Record<Stop, Stop>> = { extension: 'intro', module: 'extension', install: 'module', start: 'module' }

// The page moves on by itself only at the moment something gets installed.
// Someone who went back to look at a finished step is left alone.
export function onward(at: Stop, had: Installed, has: Installed): Stop | undefined {
  if (has.extension && !had.extension && (at === 'intro' || at === 'extension')) return has.module ? 'start' : 'module'
  if (has.module && !had.module && (at === 'module' || at === 'install')) return 'start'
}

// Each stop is an entry in the browser history, so its Back button goes one step back instead of leaving the page.
type Entry = { at: Stop; from?: Stop }
const read = () => (history.state as { guide?: Entry } | null)?.guide
export function move(first: Stop, at: Stop, replace = false) {
  const now = read()
  const guide: Entry = { at, from: replace ? now?.from : now?.at ?? first }
  history[replace ? 'replaceState' : 'pushState']({ ...history.state, guide }, '')
}
// Returns where the page is now, or nothing when the browser will announce it.
export function stepBack(first: Stop, shown: Stop): Stop | undefined {
  const from = read()?.from
  if (from && stops.indexOf(from) < stops.indexOf(shown)) return void history.back()
  const to = before[shown]
  if (to) move(first, to, true)
  return to
}

export function useSteps(first: Stop) {
  const [at, show] = useState<Stop>(() => read()?.at ?? first)
  useEffect(() => {
    const changed = () => show(read()?.at ?? first)
    window.addEventListener('popstate', changed)
    return () => window.removeEventListener('popstate', changed)
  }, [first])
  const go = useCallback((to: Stop, replace = false) => { move(first, to, replace); show(to) }, [first])
  const back = useCallback((shown: Stop) => { const to = stepBack(first, shown); if (to) show(to) }, [first])
  const here = useCallback(() => read()?.at ?? first, [first])
  return { at, go, back, here }
}
