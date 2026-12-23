import { describe, expect, it, vi } from 'vitest'
import { query } from '../src/features/studio/composer'
import { evaluate, requireApproval, promptChange } from '../src/features/studio/pipeline'
import { loadWorkspace, starter, type Session } from '../src/features/studio/factory'
import {
  configure, desksFor, execute, initialRecord, nextTime, summarizeRecords, decideReview, defaultWorkflow,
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

  it('schedules daily at local wall time and reports the selected tool schema', () => {
    const today = new Date(2026, 5, 15, 9)
    expect(nextTime({ ...config, frequency: 'daily' }, today.getTime())).toBe(new Date(2026, 5, 16, 9).getTime())
    const [purchase] = desksFor([built('purchase', 'Build a purchase tracker', 4)])
    const output = summarizeRecords(purchase, [
      ['Item A', 'Sample', 'A', '54', '', 'Open'],
      ['Item B', 'Sample', 'B', '46', '', 'Done'],
    ])
    expect(output.lines).toContain('Amount | Total 100')
    expect(output.lines).toContain('Done | 1')
  })
})
