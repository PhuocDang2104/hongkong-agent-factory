import type { Snapshot, Agent, Case } from '@/shared/api/client'
import { ids } from './renderers/OfficeRenderer'
export function projectRun(s: Snapshot, agents: Agent[]) {
  const rows = Array.from(new Map(s.cases.map((c) => [c.case_ref, c])).values()).sort((a, b) =>
    a.case_ref.localeCompare(b.case_ref),
  )
  const waiting = rows.filter((c) => c.state === 'WAITING_APPROVAL')
  const queues: Record<string, Case[]> = {
    'desk.cam': rows,
    'desk.muc': rows.filter((c) => c.checklist_id),
    'desk.bong': rows.filter((c) => c.approval_id),
    'desk.com': waiting,
  }
  const desks = ids.map((id, i) => {
    const agent = agents.find((a) => 'desk.' + a.id === id)
    const count =
      i < 2 ? rows.filter((c) => c.desk_id === id && c.state === 'RECEIVED').length : queues[id].length
    return {
      id,
      label: agent?.name ?? id,
      state: i === 3 && count ? 'pending' : i === 2 && count ? 'drafts' : count ? 'working' : 'ready',
      count,
    }
  })
  return { rows, waiting, queues, desks, events: s.events }
}
export type Projection = ReturnType<typeof projectRun>
