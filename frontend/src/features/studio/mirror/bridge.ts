import manifest from '../../../../mirror/chrome/manifest.json'

// Derived from the public key in the manifest, so it is the same on every computer.
export const extensionId = 'fgnbaomkdnpnegbgfhponmahkmgcdpjh'
export const latest = manifest.version
export const files = {
  chrome: '/mirror/ATOMS-Mirror-Chrome.zip',
  windows: '/mirror/ATOMS-Mirror-Windows.cmd',
  mac: '/mirror/mac.sh',
}

export type Pattern = { steps: string[]; count: number; cases: number; fields?: string[] }
export type Report = {
  schema: 'atoms.mirror/1'; started: number; ended: number | null; steps: number; tabs: number; errors: number
  sites: Record<string, number>; apps: Record<string, number>
  patterns: Pattern[]; switches: { between: string[]; count: number }[]
  // Available from 1.1.0 for local display only, oldest first.
  recent?: string[]
}
// Kept by the extension and handed over for one sequence at a time, most used first.
export type Place = { link: string; name: string; sheet: string }
export type Step = { action: string; service: string; place?: Place; spot: string }
export type Context = {
  source: Place[]; target: Place[]
  // Which column or field went where, and one full pass over the work.
  moves: { from: string; to: string; count: number }[]; routine: Step[]
}
export type Status = {
  version: string; state: 'idle' | 'running' | 'paused' | 'stopped'
  started?: number; until?: number; ended?: number; steps: number; last?: number | null
  reason?: 'person' | 'time' | 'full' | 'restart' | 'update'
  module: 'unknown' | 'ready' | 'missing' | 'failed'; connected: boolean; report?: Report | null
  context?: Context | null
}
type Op = 'status' | 'start' | 'pause' | 'resume' | 'stop' | 'clear' | 'module' | 'report' | 'context'
type Runtime = {
  lastError?: unknown
  sendMessage: (id: string, message: object, reply: (answer?: Status & { failed?: boolean }) => void) => void
}

// Chrome adds this function to the page only while an extension that names this site is installed.
export function ask(op: Op, options: { hours?: number; language?: string; steps?: string[]; started?: number } = {}): Promise<Status | null> {
  const runtime = (window as { chrome?: { runtime?: Runtime } }).chrome?.runtime
  if (!runtime?.sendMessage) return Promise.resolve(null)
  return new Promise(resolve => {
    // A message can get lost while Chrome is still starting a new extension. A status answer is immediate, so ask again soon.
    const timer = window.setTimeout(() => resolve(null), op === 'status' || op === 'context' ? 4000 : 15000)
    const done = (answer: Status | null) => { window.clearTimeout(timer); resolve(answer) }
    try {
      runtime.sendMessage(extensionId, { op, ...options }, answer => {
        void runtime.lastError
        done(answer && !answer.failed ? answer : null)
      })
    } catch { done(null) }
  })
}

export function outdated(version: string, site = latest) {
  const [a, b] = [version, site].map(v => v.split('.').map(Number))
  const i = b.findIndex((n, at) => n !== (a[at] ?? 0))
  return i >= 0 && b[i] > (a[i] ?? 0)
}
