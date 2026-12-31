import { describe, expect, it, vi } from 'vitest'
import { query } from '../src/features/studio/composer'
import { evaluate, requireApproval, promptChange } from '../src/features/studio/pipeline'
import { loadWorkspace, starter, type Session } from '../src/features/studio/factory'
import { AccountStore } from '../src/features/studio/shared'
import {
  configure, desksFor, execute, initialRecord, nextTime, summarizeRecords, decideReview, defaultWorkflow, deferMissedRun, scheduleDue,
} from '../src/features/studio/operations'

function built(id: string, request: string, started: number): Session {
  return {
    id, messages: [],
    versions: [{
      request, started, spec: query(request).draft!,
      checkpoints: Array.from({ length: 10 }, (_, i) => started + i),
    }],
  }
}

const news = built('source', 'Build an industry news agent for robotics', 5)
const summary = built('brief', 'Create an agent to summarize by topic', 15)
const desks = desksFor([summary, starter, news])
const config = initialRecord(desks[1]).settings
const second = initialRecord(desks[2]).settings

describe('Agent schedules', () => {
  // June 15, 2026 is a Monday. Expectations are independent of the browser time zone.
  const at = (day: number, hour = 9, minute = 0) => Date.UTC(2026, 5, day, hour - 8, minute)
  const weekly = { ...config, frequency: 'daily' as const, scheduleDays: [1, 3] }

  it('uses ISO weekdays, including Sunday, and rolls over to the next week at the exact slot', () => {
    expect(nextTime(weekly, at(15, 8, 59))).toBe(at(15))
    expect(nextTime(weekly, at(15))).toBe(at(17))
    expect(nextTime(weekly, at(17))).toBe(at(22))
    const sunday = { ...weekly, clock: '00:00', scheduleDays: [7] }
    expect(nextTime(sunday, at(20, 23, 59))).toBe(at(21, 0))
    expect(nextTime(sunday, at(21, 0))).toBe(at(28, 0))
    expect(nextTime({ ...weekly, frequency: 'hourly' }, at(16))).toBe(at(16, 10))
  })

  it('keeps UTC+8 over weekends with browser clock changes', () => {
    expect(nextTime(weekly, Date.UTC(2026, 2, 6, 12))).toBe(Date.UTC(2026, 2, 9, 1))
    expect(nextTime(weekly, Date.UTC(2026, 9, 30, 12))).toBe(Date.UTC(2026, 10, 2, 1))
  })

  it('aligns a saved 09:15 ICT deadline to 09:15 HKT without moving a disabled or interval schedule', () => {
    const old = {
      ...initialRecord(desks[1]), edit: 3, settings: { ...weekly, clock: '09:15' },
      due: Date.parse('2026-06-15T09:15:00+07:00'),
    }
    const hk = Date.parse('2026-06-15T09:15:00+08:00')
    const legacy = { source: old }
    expect(scheduleDue(old)).toBe(hk)
    expect(scheduleDue({ ...old, due: hk })).toBe(hk)
    for (const zone of ['-12:00', '-10:00', '+14:00']) {
      expect(scheduleDue({ ...old, due: Date.parse('2026-06-15T09:15:00' + zone) })).toBe(hk)
    }
    expect(scheduleDue({ ...old, due: 0 })).toBe(0)
    expect(scheduleDue({ ...old, settings: { ...old.settings, frequency: 'five' } })).toBe(old.due)
    expect(configure(desks, legacy, news.id, 3, old.settings, hk - 1).source.due).toBe(hk)
    expect(execute(desks, legacy, news.id, hk - 1, true)).toBe(legacy)
    const run = execute(desks, legacy, news.id, hk, true)
    expect(run.source.history).toHaveLength(1)
    expect(run.source.due).toBe(at(17, 9, 15))
    expect(execute(desks, run, news.id, old.due, true)).toBe(run)
  })

  it('uses the Hong Kong date for legacy midnight crossings and catch-up', () => {
    const old = {
      ...initialRecord(desks[1]), settings: { ...weekly, clock: '23:30' },
      due: Date.parse('2026-06-15T23:30:00+07:00'),
    }
    expect(scheduleDue(old)).toBe(at(15, 23, 30))
    const deferred = execute(desks, { source: old }, news.id, at(16, 0, 5), true)
    expect(deferred.source.due).toBe(at(17, 23, 30))
    expect(deferred.source.history).toHaveLength(0)
    const daily = { ...old, settings: { ...old.settings, scheduleDays: undefined } }
    const caughtUp = execute(desks, { source: daily }, news.id, at(16, 0, 5), true)
    expect(caughtUp.source.history).toHaveLength(1)
    expect(caughtUp.source.due).toBe(at(16, 23, 30))
  })

  it('recalculates only the affected deadline when the selected days change', () => {
    const linked = configure(desks, {}, news.id, 0, { ...weekly, next: summary.id }, at(15, 8))
    const changed = { ...linked.source.settings, scheduleDays: [3] }
    const updated = configure(desks, linked, news.id, 1, changed, at(15, 8))
    expect(updated.source).toEqual({ ...linked.source, edit: 2, due: at(17), settings: changed })
    expect(() => configure(desks, updated, news.id, 1, weekly, at(15, 8))).toThrow(/another tab/)
    for (const scheduleDays of [[], [0], [8], [1.5], [2, 2], [7, 1]]) {
      expect(() => configure(desks, {}, news.id, 0, { ...weekly, scheduleDays }, at(15))).toThrow(/settings/)
    }
  })

  it('skips missed days without a run or handoff and never catches up before the selected time', () => {
    const missed = configure(desks, {}, news.id, 0, { ...weekly, next: summary.id }, at(15, 8))
    for (const resumedAt of [at(16, 12), at(17, 8, 59)]) {
      const deferred = execute(desks, missed, news.id, resumedAt, true)
      expect(deferred).toEqual({ source: { ...missed.source, due: at(17) } })
      expect(deferMissedRun(deferred, news.id, resumedAt)).toBe(deferred)
      expect(execute(desks, deferred, news.id, resumedAt, true)).toBe(deferred)
    }
    const resumed = execute(desks, missed, news.id, at(17, 10), true)
    expect(resumed.source.history).toHaveLength(1)
    expect(resumed.brief.history).toHaveLength(1)
    expect(resumed.source.due).toBe(at(22))
    expect(execute(desks, resumed, news.id, at(17, 11), true)).toBe(resumed)
    expect(execute(desks, missed, news.id, at(16)).source.history[0].trigger).toBe('Manual')
  })

  it('keeps the daily catch-up for legacy and explicit seven-day schedules', () => {
    for (const scheduleDays of [undefined, [1, 2, 3, 4, 5, 6, 7]]) {
      const daily = configure(desks, {}, news.id, 0, { ...weekly, scheduleDays }, at(15, 8))
      const resumed = execute(desks, daily, news.id, at(16, 7), true)
      expect(resumed.source.history).toHaveLength(1)
      expect(resumed.source.due).toBe(at(16))
    }
  })

  it('prevents a stale run or duplicate offline save overwriting a pending schedule while other desks sync', async () => {
    const store = new AccountStore('sample')
    let version = 0
    const request = vi.fn(async () => Response.json({ version: ++version })).mockRejectedValueOnce(Error('offline'))
    vi.stubGlobal('fetch', request)
    try {
      const initial = { settings: config, due: 0, seen: [], edit: 0 }
      const saved = { 'desk:source': { ...initial, edit: 1, settings: weekly, due: at(15) } }
      const first = store.write(saved)
      const stale = store.write({ 'desk:source': initial })
      expect(await first).toBe(false)
      expect(await stale).toBe(false)
      expect(await store.write(saved)).toBe(false)
      expect(store.registry().source).toBeUndefined()
      expect(store.hasPendingDesk(news.id)).toBe(true)
      expect(await store.write({ 'desk:brief': { ...initial, settings: second } })).toBe(true)
      expect(store.hasPendingDesk(news.id)).toBe(false)
      expect(store.registry().source.settings).toEqual(weekly)
      expect(request).toHaveBeenCalledTimes(3)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('Agent and worker desks', () => {
  it('pauses at each human decision, survives serialization and never reuses a decision',()=>{
    const desk=desks[1]
    const state=initialRecord(desk)
    const first=requireApproval(defaultWorkflow(desk,state),'operation')
    const graph=requireApproval(first,'unique')
    const held=evaluate(graph,['Test input'])
    expect(held.lines).toEqual([])
    expect(held.values.unique).toBeUndefined()
    const configured=configure(desks,{},desk.id,0,{...config,next:summary.id,frequency:'five'},10)
    configured[desk.id].workflow=graph
    const registry=JSON.parse(JSON.stringify(execute(desks,configured,desk.id,300010,true)))
    const review=registry[desk.id].pendingReview
    expect(review.rows).toHaveLength(2)
    expect(registry[desk.id].history[0]).toMatchObject({status:'REVIEW',lines:[],next:''})
    expect(registry[summary.id]).toBeUndefined()
    expect(()=>execute(desks,registry,desk.id,300011)).toThrow(/approval/)
    const denied=decideReview(desks,registry,desk.id,review.id,false,300012)
    expect(denied.records[desk.id].history[0].status).toBe('REJECTED')
    expect(denied.records[summary.id]).toBeUndefined()
    const hold=decideReview(desks,registry,desk.id,review.id,true,300013).records
    const second=hold[desk.id].pendingReview!
    expect(second.id).not.toEqual(review.id)
    expect(hold[summary.id]).toBeUndefined()
    expect(()=>decideReview(desks,hold,desk.id,review.id,true,300014)).toThrow(/current/)
    const final=decideReview(desks,hold,desk.id,second.id,true,300015)
    expect(final.records[desk.id].pendingReview).toBeUndefined()
    expect(final.records[summary.id].history).toHaveLength(1)
    expect(()=>decideReview(desks,final.records,desk.id,second.id,true,300016)).toThrow(/current/)
  })

  it('supports an approval request after a named step and blocks changed review content',()=>{
    const desk=desks[1]
    const state=initialRecord(desk)
    const [workflow]=promptChange(defaultWorkflow(desk,state),'Add HITL after unique')
    const registry=execute(desks,{[desk.id]:{...state,workflow}},desk.id,20)
    const review=registry[desk.id].pendingReview!
    expect(review.graph.edges).toContainEqual(expect.objectContaining({source:'unique',target:review.node}))
    review.rows=['Changed']
    expect(()=>decideReview(desks,registry,desk.id,review.id,true,22)).toThrow(/changed/)
  })
  it('reserves one stable seat per session and falls back to the last successful version', () => {
    expect(desks.map((d) => d.id)).toEqual([starter.id, 'source', 'brief'])
    const pending = { ...news.versions[0], started: 35, checkpoints: [] }
    const both = desksFor([{ ...news, versions: [...news.versions, pending] }, starter, summary])
    expect(both).toHaveLength(3)
    expect(both[1]).toMatchObject({ index: 1, version: 1, title: 'Industry news digest' })
    const draft = desksFor([{ ...news, versions: [pending] }])
    expect(() => execute(draft, {}, 'source', 10)).toThrow(/Each agent needs a finished version/)
  })

  it('keeps legacy tools recoverable and preserves newly assigned desks with the same name', () => {
    const stored = {
      sessions: [news, built('purchase', 'Build a purchase tracker', 4), built('inventory', 'Build inventory', 8), { ...news, id: 'restored', deskSince: 17 }],
    }
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(stored) })
    try {
      const sessions = loadWorkspace().sessions
      expect(sessions).toHaveLength(4)
      expect(sessions.map((s) => s.deskSince)).toEqual([undefined, undefined, 8, 17])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('runs Industry Radar as a single agent with the same graph for scheduled and manual work', () => {
    const [radar] = desksFor([starter])
    expect(radar).toMatchObject({ title: 'Industry Radar', index: 0, version: 1 })
    const manual = execute(desks, {}, radar.id, 9)
    const result = manual[radar.id].history[0]
    expect(result.lines).toHaveLength(5)
    const scheduled = configure(desks, manual, radar.id, 0, { ...manual[radar.id].settings, frequency: 'five' }, 10)
    const next = execute(desks, scheduled, radar.id, 300010, true)
    expect(next[radar.id].history[0]).toMatchObject({ trigger: 'Scheduled', lines: result.lines })
  })

  it('calls the next agent with only previously unseen matches, including an empty result', () => {
    const records = configure(desks, {}, news.id, 0, { ...config, next: summary.id }, 100)
    const first = execute(desks, records, news.id, 110)
    expect(first.source.history[0].lines).toHaveLength(2)
    expect(first.brief.history[0].trigger).toBe('From Industry news digest')
    expect(first.brief.history[0].lines[0]).toContain('Robotics | 2')
    const again = execute(desks, first, news.id, 120)
    expect(again.brief.history[0].lines).toEqual([])
    expect(again.source.history).toHaveLength(2)
    expect(first.source.history).toHaveLength(1)
  })

  it('does not commit cyclic handoffs or stale edits', () => {
    const linked = configure(desks, {}, news.id, 0, { ...config, next: summary.id }, 100)
    expect(() => configure(desks, linked, summary.id, 0, { ...second, next: news.id }, 110)).toThrow(/loop/)
    expect(() => configure(desks, linked, news.id, 0, config, 120)).toThrow(/another tab/)
    expect(linked.brief).toBeUndefined()
  })

  it('validates incoming chains when their tail is extended', () => {
    const many = desksFor(Array.from({ length: 9 }, (_, i) => built('d' + i, 'Build a news agent', i + 10)))
    let tree: ReturnType<typeof configure> = {}
    for (let i = 0; i < 7; i++) {
      tree = configure(many, tree, 'd' + i, 0, { ...config, next: 'd' + (i + 1) }, 0)
    }
    expect(() => configure(many, tree, 'd7', 0, { ...config, next: 'd8' }, 0)).toThrow(/eight/)
  })

  it('consumes each deadline once, coalesces missed runs and honors manual mode', () => {
    const records = configure(desks, {}, news.id, 0, { ...config, frequency: 'five' }, 1000)
    expect(records.source.due).toBe(301000)
    expect(execute(desks, records, news.id, 300999, true)).toBe(records)
    const resumed = execute(desks, records, news.id, 900000, true)
    expect(resumed.source.history).toHaveLength(1)
    expect(resumed.source.due).toBe(1200000)
    expect(execute(desks, resumed, news.id, 900001, true)).toBe(resumed)
    const disabled = configure(desks, resumed, news.id, 1, config, 900002)
    expect(disabled.source.due).toBe(0)
    expect(execute(desks, disabled, news.id, 1200000, true)).toBe(disabled)
  })

  it('schedules daily at Hong Kong wall time and reports the selected tool schema', () => {
    const today = Date.parse('2026-06-15T09:00:00+08:00')
    expect(nextTime({ ...config, frequency: 'daily' }, today)).toBe(Date.parse('2026-06-16T09:00:00+08:00'))
    const [purchase] = desksFor([built('purchase', 'Build a purchase tracker', 4)])
    const output = summarizeRecords(purchase, [
      ['Item A', 'Sample', 'A', '54', '', 'Open'],
      ['Item B', 'Sample', 'B', '46', '', 'Done'],
    ])
    expect(output.lines).toContain('Amount | Total 100')
    expect(output.lines).toContain('Done | 1')
  })
})
