import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Pause, X } from 'lucide-react'
import { nextTime, type Settings } from './operations'
import { allDays, dayNames, nextTrackerTime, sameDays, scheduleZone, validDays, weekdays } from './scheduleDays'
import './agent-schedule.css'

export type Timing = Pick<Settings, 'frequency' | 'clock' | 'scheduleDays'>

const patterns = { daily: allDays, weekdays, weekends: [6, 7] }

function pattern(days: number[]) {
  return Object.entries(patterns).find(([, group]) => sameDays(days, group))?.[0] ?? 'custom'
}

export function Repeat({ timing, change, disabled, tracker, label = 'Repeat' }: {
  timing: Timing; change: (next: Timing) => void; disabled?: boolean
  tracker?: 'active' | 'preset'; label?: string
}) {
  const { frequency, clock, scheduleDays: days = allDays } = timing
  const pick = (scheduleDays: number[]) => change({ frequency: 'daily', clock, scheduleDays })
  function toggle(day: number) {
    pick(days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort((a, b) => a - b))
  }
  function select(key: string) {
    if (key === 'off' || key === 'hourly' || key === 'five') return change({ frequency: key, clock })
    if (key === 'custom') return pick(pattern(days) === 'custom' ? days : [])
    pick(patterns[key as keyof typeof patterns])
  }
  return <>
    <label className="schedule-repeat">{label}
      <span>
        <select aria-label={label} disabled={disabled} value={frequency === 'daily' ? pattern(days) : frequency}
          onChange={event => select(event.target.value)}>
          {tracker !== 'preset' && <option value="off">Manual only</option>}
          {!tracker && <option value="five">Every 5 minutes</option>}
          {!tracker && <option value="hourly">Hourly</option>}
          <option value="daily">Every day</option>
          <option value="weekdays">Weekdays</option>
          <option value="weekends">Weekends</option>
          <option value="custom">Custom days</option>
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </label>
    {frequency === 'daily' && <div className="run-days" role="group" aria-label="Run on">
      <div className="run-week">
        {allDays.map(day => <button key={day} type="button" disabled={disabled} aria-label={dayNames[day - 1]}
          aria-pressed={days.includes(day)} onClick={() => toggle(day)}>
          {dayNames[day - 1].slice(0, 3)}
        </button>)}
      </div>
      {!days.length && <p role="status">Choose at least one day.</p>}
    </div>}
  </>
}

type Props = {
  anchor: HTMLButtonElement
  name: string
  initial: Timing
  tracker?: { last: number; preset: boolean; waiting: boolean }
  disabled?: boolean
  stale: boolean
  manualOnly?: boolean
  reason?: string
  error?: string
  close: () => void
  save: (next: Timing) => Promise<boolean>
}

function NextRun({ timing, tracker }: { timing: Timing; tracker?: Props['tracker'] }) {
  const now = Date.now()
  const next = tracker ? nextTrackerTime(timing.scheduleDays ?? allDays, timing.clock, tracker.last, now)
    : nextTime(timing, now)
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: scheduleZone, weekday: 'short', month: 'short', day: 'numeric',
  })
  return <div className="schedule-preview" aria-live="polite">
    Next run<strong>{next <= now ? 'Due now' : date.format(next) + ' · ' + timing.clock + ' HKT'}</strong>
  </div>
}

export function ScheduleEditor({ anchor, name, initial, tracker, disabled, stale, manualOnly, reason, error, save, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [frequency, setFrequency] = useState(initial.frequency)
  const [clock, setClock] = useState(initial.clock)
  const [days, setDays] = useState(initial.scheduleDays ?? allDays)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const calendar = frequency === 'daily'
  const changed = frequency !== initial.frequency || (calendar && (clock !== initial.clock || !sameDays(days, initial.scheduleDays)))
  const valid = !calendar || (validDays(days) && /^([01]\d|2[0-3]):[0-5]\d$/.test(clock))
  const blocked = !changed || !valid || disabled || saving || !!reason || stale || (manualOnly && frequency !== 'off')
  const timing: Timing = calendar ? { frequency, clock, scheduleDays: days } : { frequency, clock: initial.clock }

  useLayoutEffect(() => {
    const box = ref.current!
    box.showModal()
    function place() {
      const rect = anchor.getBoundingClientRect()
      const x = Math.max(12, Math.min(rect.left - 12, innerWidth - box.offsetWidth - 12))
      const below = rect.bottom + 10
      const above = rect.top - box.offsetHeight - 10
      const bottom = innerHeight - box.offsetHeight - 12
      box.style.left = x + 'px'
      box.style.top = Math.max(12, below <= bottom ? below : above >= 12 ? above : bottom) + 'px'
    }
    place()
    // Keep the controls under the pointer when switching to a shorter form.
    const observer = new ResizeObserver(() => {
      if (box.getBoundingClientRect().bottom > innerHeight - 11) place()
    })
    observer.observe(box)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      box.close()
      anchor.focus({ preventScroll: true })
    }
  }, [anchor])

  async function submit(pause = false) {
    if (pause ? disabled || stale || saving || !!reason : blocked) return
    setSaving(true)
    try {
      if (await save(pause ? { frequency: 'off', clock: initial.clock } : timing)) return close()
    } catch {
      // The store can reject an offline or superseded tracker command.
    }
    setSaving(false)
    setFailed(true)
  }

  const notice = stale && !saving ? 'Settings changed. Reopen the schedule to see the latest version.' : reason
  return createPortal(<dialog className={'schedule-editor' + (tracker ? ' sd-schedule' : '')} ref={ref}
    aria-label={'Schedule for ' + name} onKeyDown={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); if (!saving) close() }}
    onClick={event => { if (event.target === event.currentTarget && !saving) close() }}>
    <form onSubmit={event => { event.preventDefault(); void submit() }}>
      <div className="schedule-heading">
        <h2>Run schedule</h2>
        <button type="button" onClick={close} aria-label="Close schedule" disabled={saving}><X /></button>
      </div>
      {notice ? <p role="status">{notice}</p> : <>
        {manualOnly ? <p>Pause the current schedule to switch to manual runs.</p> : <>
          <Repeat timing={{ frequency, clock, scheduleDays: days }} disabled={saving}
            tracker={tracker && (tracker.preset ? 'preset' : 'active')}
            change={next => { setFrequency(next.frequency); if (next.scheduleDays) setDays(next.scheduleDays) }} />
          {calendar && <>
            <label className="schedule-time"><span>Run at<small>Hong Kong (UTC+8)</small></span>
              <input type="time" aria-label="Run at, Hong Kong (UTC+8)" id="schedule-at" required value={clock} step={60} disabled={saving}
                onChange={event => setClock(event.target.value)} />
            </label>
            {valid && !tracker?.preset && !tracker?.waiting && <NextRun timing={timing} tracker={tracker} />}
          </>}
          {frequency === 'off' ? <p>Runs only when you click Run.</p>
          : !tracker ? <p>Keep this tab open to run on schedule.</p>
          : tracker.preset ? <p>Save these days and time, then preview and approve the workflow to enable scheduling.</p>
          : tracker.waiting ? <p>Runs resume after you finish the current review.</p>
          : <p>Each run still needs your approval.</p>}
        </>}
        {failed && <p role="alert">{error || 'Could not confirm the schedule. Check your connection and reopen it.'}</p>}
        <div className="schedule-actions">
          {!changed && initial.frequency !== 'off' && !tracker?.preset &&
            <button type="button" className="schedule-pause" aria-label="Pause schedule" disabled={disabled || saving}
              onClick={() => void submit(true)}><Pause />Pause</button>}
          <button type="button" disabled={saving} onClick={close}>Cancel</button>
          {!manualOnly && <button type="submit" disabled={blocked}>{saving ? 'Saving…' : tracker?.preset ? 'Save preset' : 'Save'}</button>}
        </div>
      </>}
    </form>
  </dialog>, anchor.closest('.studio') ?? document.body)
}
