import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Clock3 } from 'lucide-react'
import type { Desk, RecordState, Settings } from './operations'
import type { Operations } from './useOperations'
import { needsInput } from './inputReport'
import { registerOf } from './manualRegister'
import { RegisterLink } from './RegisterControls'
import { dayLabel } from './scheduleDays'
import { ScheduleEditor, type Timing } from './ScheduleEditor'
import type { Tracker } from './supplier/types'

type Schedule = Timing | Pick<Tracker, 'scheduled' | 'scheduleTime' | 'scheduleDays' | 'config'>

export function trackerTime(value: Pick<Tracker, 'scheduleTime' | 'config'>) {
  // Older server schedules only stored an hour.
  return value.scheduleTime ?? String(value.config.hour).padStart(2, '0') + ':00'
}

export function scheduleLabel(value: Schedule) {
  if ('scheduled' in value && !value.scheduled) return 'Manual'
  if ('frequency' in value && value.frequency !== 'daily') {
    return { off: 'Manual', five: 'Every 5 min', hourly: 'Hourly' }[value.frequency]
  }
  const time = 'clock' in value ? value.clock : trackerTime(value)
  return dayLabel(value.scheduleDays) + ' at ' + time + ' HKT'
}

export function ScheduleButton({ value, name, disabled, open, trackerCanvas }: {
  value: Schedule; name: string; disabled?: boolean; open: (button: HTMLButtonElement) => void; trackerCanvas?: boolean
}) {
  const label = scheduleLabel(value)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!trackerCanvas) return
    const show = () => button.current?.click()
    window.addEventListener('atoms:supplier-schedule', show)
    return () => window.removeEventListener('atoms:supplier-schedule', show)
  }, [trackerCanvas])
  const manual = 'scheduled' in value ? !value.scheduled : value.frequency === 'off'
  return <button ref={button} type="button" className="agent-schedule" data-manual={manual}
    aria-label={`Edit schedule for ${name}, ${label}`} aria-haspopup="dialog" title="Edit schedule"
    disabled={disabled} onClick={event => open(event.currentTarget)}>
    <Clock3 aria-hidden="true" />{label}<ChevronDown aria-hidden="true" />
  </button>
}

export function AgentSchedule({ desk, record, ops, disabled, onSaved }: {
  desk: Desk; record: RecordState; ops: Operations; disabled?: boolean; onSaved?: (edit: number) => void
}) {
  const [draft, open] = useState<{ anchor: HTMLButtonElement; record: RecordState }>()
  if (registerOf(desk.session.versions[desk.version-1]?.factory?.graph)) return <RegisterLink desk={desk}/>
  const busy = !ops.ready || !desk.version || !!ops.working || disabled
  const manual = needsInput(desk.session.skills) || needsInput(record.workflow?.nodes.map(node => node.data.skill)) ||
    desk.session.versions[desk.version - 1]?.factory?.table
  const reason = record.pendingReview ? 'Finish the current review before changing the schedule.'
    : manual && record.settings.frequency === 'off' ? 'This agent needs fresh input. Start it manually on Canvas.' : ''

  async function save(timing: Timing) {
    if (!draft) return false
    const { settings, edit } = draft.record
    const next: Settings = { ...settings, ...timing }
    const ok = await ops.save(desk.id, edit, next)
    if (ok) onSaved?.(edit + 1)
    return ok
  }

  return <>
    <ScheduleButton value={record.settings} name={desk.title} open={anchor => open({ anchor, record })} disabled={busy} />
    {draft && <ScheduleEditor anchor={draft.anchor} name={desk.title} initial={draft.record.settings}
      disabled={busy} stale={draft.record.edit !== record.edit} reason={reason} manualOnly={!!manual}
      save={save} error={ops.problem} close={() => open(undefined)} />}
  </>
}
