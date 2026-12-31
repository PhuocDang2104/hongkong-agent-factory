import { useState, useSyncExternalStore } from 'react'
import { ScheduleButton, trackerTime } from '../AgentSchedule'
import { ScheduleEditor, type Timing } from '../ScheduleEditor'
import { account, equal } from '../shared'
import { defaults, type Config, type Tracker } from './types'

const empty: Tracker = {revision:0,phase:'idle',config:defaults,scheduled:false,runId:'',at:0,provider:'',rows:[],drafts:[]}
const subscribe = (notify: () => void) => account!.subscribe(notify)
const pad = (n: number) => String(n).padStart(2, '0')

export function useTrackerState() {
  const store = account!
  const synced = useSyncExternalStore(subscribe, () => store.read<Tracker>('tracker') ?? empty)
  const config = useSyncExternalStore(subscribe, () => store.read<Config>('supplierConfig') ?? defaults)
  const status = useSyncExternalStore(subscribe, () => store.status)
  const [local, setLocal] = useState(empty)
  const state = synced.revision >= local.revision ? synced : local
  const locked = equal({ ...defaults, ...config }, { ...defaults, ...state.config })
  const pending = ['checkpoint', 'review', 'drafts'].includes(state.phase)
  return { state, setLocal, config, status, locked, pending }
}

export function TrackerCardSchedule() {
  const tracker = useTrackerState()
  return <TrackerSchedule tracker={tracker} />
}

export function TrackerSchedule({ tracker, canvas, disabled }: {
  tracker: ReturnType<typeof useTrackerState>; canvas?: boolean; disabled?: boolean
}) {
  const { state, setLocal, status, config, locked, pending } = tracker
  const [draft, open] = useState<{ anchor: HTMLButtonElement; config: Config; revision: number }>()
  const busy = status === 'saving' || disabled
  const approved = locked && (pending || state.phase === 'complete')
  const preset = !approved && !state.scheduled
  const name = 'Supplier Status Tracker'
  const initial: Timing = preset
    ? { frequency: 'daily', clock: pad(config.hour) + ':' + pad(config.minute ?? 0), scheduleDays: config.scheduleDays }
    : { frequency: state.scheduled ? 'daily' : 'off', clock: trackerTime(state), scheduleDays: state.scheduleDays }

  async function save({ frequency, clock, scheduleDays }: Timing) {
    if (!draft || busy || status !== 'saved') return false
    if (preset) {
      if (pending) return false
      const [hour, minute] = clock.split(':').map(Number)
      return account!.write({ supplierConfig: { ...draft.config, hour, minute, scheduleDays } })
    }
    if (frequency === 'off') setLocal(await account!.tracker({ action: 'pause' }, draft.revision))
    else if (approved) setLocal(await account!.tracker({ action: 'schedule', time: clock, scheduleDays }, draft.revision))
    else return false
    return true
  }

  return <>
    <ScheduleButton value={state} name={name} disabled={busy} trackerCanvas={canvas}
      open={anchor => open({ anchor, config, revision: state.revision })} />
    {draft && <ScheduleEditor anchor={draft.anchor} name={name} initial={initial} disabled={busy}
      tracker={{ last: state.at, preset, waiting: pending }} manualOnly={state.scheduled && !approved}
      reason={preset && pending ? 'Finish the current review before changing this preset.' : undefined}
      stale={draft.revision !== state.revision || !equal(draft.config, config)}
      save={save} close={() => open(undefined)} />}
  </>
}
