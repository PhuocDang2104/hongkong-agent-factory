import fullShift from './fixtures/mirror-synthetic.json'
import { packageTool } from '../src/features/studio/factory'
import { describe, expect, it } from 'vitest'
import { brief, cases, requestFor, sampleDay, readDay, type Kind } from '../src/features/studio/mirror/review'
import { query, issue } from '../src/features/studio/composer'
const steps =
  'Chrome · Hóa đơn · Mở chi tiết → Chrome · Hóa đơn · Sao chép → Excel · Ô thay đổi → Chrome · Hóa đơn · Bấm lưu → Chrome · Hóa đơn · Trang báo đã lưu'
const report = {
  state: 'stopped',
  from: '08:00',
  to: '17:00',
  quiet: [],
  macChanges: 4,
  webMarks: 16,
  errors: 1,
  linked: [{ steps, n: 3 }],
  proposals: [
    {
      n: 3,
      agent: 'Đối chiếu hồ sơ giữa các ứng dụng',
      source: 'Theo mã hồ sơ trong ca',
      steps: steps.replace('Sao chép', 'Sao chép · Số tiền').replace('Ô thay đổi', 'Ô thay đổi · Số tiền'),
    },
  ],
}
describe('Mirror workday', () => {
  it('requires a stopped shift with bounded counts and times', () => {
    for (const x of [
      null,
      {},
      { ...report, state: 'running' },
      { ...report, macChanges: -1 },
      { ...report, webMarks: 2.3 },
      { ...report, from: '23:66' },
      { ...report, errors: Infinity },
    ])
      expect(() => readDay(x)).toThrow()
  })
  it('rejects isolated or contradictory evidence and excludes the failed save', () => {
    expect(sampleDay([true, false, false, true]).ideas).toEqual([])
    expect(sampleDay([true, true, true, true]).ideas[0].repeats).toBe(3)
    for (const x of [
      { linked: [] },
      { macChanges: 1 },
      { webMarks: 10 },
      { linked: [{ steps, n: 2 }] },
      { proposals: [] },
    ]) {
      expect(readDay({ ...report, ...x }).ideas).toEqual([])
    }
  })
  it('discards input strings and limits the portable proposal to reviewed fields', () => {
    const day = readDay({
      ...report,
      private: 'secret',
      proposals: [{ ...report.proposals[0], scope: 'external command', note: 'secret' }],
    })
    const design = brief(day, day.ideas[0], true)
    expect(design.template).toBe('invoices')
    expect(JSON.stringify({ day, design })).not.toMatch(/secret|external command|08:42|INV-314|Excel|Vela/)
    expect(design.permissions).toEqual({
      post: false,
      pay: false,
      readExternal: false,
      send: false,
      reviewRequired: true,
    })
  })
  it('fails closed on unknown proposals and stale approval', () => {
    const day = readDay(report)
    expect(readDay({ ...report, proposals: [{ n: 3, agent: '__proto__' }] }).ideas).toEqual([])
    expect(() => brief(day, day.ideas[0], false)).toThrow()
    expect(() => brief(day, { kind: 'invoices', repeats: 2 }, true)).toThrow()
  })
  it.each(Object.keys(cases) as Kind[])('produces a valid local draft for %s', (kind) => {
    const draft = query(requestFor(kind)).draft!
    expect(issue(draft)).toBe('')
    expect(draft.title).toBe(cases[kind][0])
    if (kind === 'invoices') {
      expect(draft.layout).toBe('Calculator')
      expect(draft.formula).toBe('Difference')
      expect(draft.fields.filter((f) => f.type === 'number')).toHaveLength(2)
    }
  })
  it('sends changed prompts through the normal safeguards', () => {
    expect(query(requestFor('invoices') + ' Send email').draft).toBeUndefined()
  })
})

it('takes the NOCA and Chrome synthetic report through to the Factory offline tool', () => {
  const day = readDay(fullShift)
  expect(day.ideas).toEqual([{ kind: 'invoices', repeats: 3 }])
  const output = brief(day, day.ideas[0], true)
  expect(output.exceptions).toBe(1)
  const html = packageTool(query(output.request).draft!, 'synthetic', 1)
  expect(html).toContain('Invoice reconciliation')
  expect(html).toContain('Difference')
  expect(html).not.toMatch(/INV-3141|12480000|Vela|Chrome ·/)
})
it('does not allow a truncated or re-ordered cross-app path to qualify', () => {
  for (const step of [steps.split(' → ')[0], steps.split(' → ').reverse().join(' → ')]) {
    expect(readDay({ ...report, linked: [{ steps: step, n: 3 }] }).ideas).toEqual([])
  }
})

it('checks stopped Zalo counts and never lets a free-text proposal create a desktop report', () => {
  const sample = {schema:'mirror.zalo-excel/1',state:'stopped',from:'10:00',to:'10:02',copies:3,rows:3,matches:3}
  for (const change of [{state:'active'},{rows:13},{copies:2},{matches:4},{matches:-1},{matches:2.1}])
    expect(()=>readDay({...sample,...change})).toThrow()
  expect(readDay({...sample,matches:1}).ideas).toHaveLength(0)
  const result = readDay({...sample,private:'chat-secret'})
  expect(result.ideas).toEqual([{kind:'zalo',repeats:3}])
  expect(readDay({...report,proposals:[{n:3,agent:cases.zalo[1]}]}).ideas).toHaveLength(0)
  expect(()=>brief(result,result.ideas[0],false)).toThrow()
  const output = brief(result,result.ideas[0],true)
  expect(JSON.stringify(output)).not.toContain('chat-secret')
  expect(query(output.request).draft?.title).toBe('Zalo to Excel intake')
})
