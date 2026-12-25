import { describe, expect, it } from 'vitest'
import { sampleReport, summary } from '../src/features/studio/mirror/analysis'
import { field } from '../src/features/studio/mirror/labels'

describe('Mirror analysis boundary', () => {
  it('projects only coded aggregates, even when the extension adds private properties', () => {
    const report = { ...sampleReport, started: 1234567, ended: 9876543, source: 'private',
      recent: ['private'], patterns: sampleReport.patterns.map(p => ({ ...p, tag: 'private', at: 1234567 })),
      switches: sampleReport.switches.map(s => ({ ...s, url: 'private' })) }
    const data = summary(report, 'vi')
    expect(Object.keys(data).sort()).toEqual(['apps','errors','lang','patterns','reviewed','sites','steps','switches','tabs'])
    expect(data.patterns).toEqual(sampleReport.patterns)
    expect(data.switches).toEqual(sampleReport.switches)
    expect(JSON.stringify(data)).not.toMatch(/private|1234567|9876543/)
  })
  it('supports extension 1.0 and sessions with desktop switches only', () => {
    const pattern = { steps: ['mail.copy', 'sheet.paste'], count: 3, cases: 0 }
    expect(summary({...sampleReport, patterns: [pattern], recent: undefined}, 'en').patterns).toEqual([pattern])
    const desktop = {...sampleReport, patterns: [], sites: {}, steps: 0, tabs: 0, errors: 0, switches: sampleReport.switches.slice(0,1)}
    expect(summary(desktop, 'en').switches).toEqual(desktop.switches)
  })
  it('never puts unknown strings or non-numeric counts on the wire', () => {
    const pattern = sampleReport.patterns[0]
    for (const bad of [{sites:{'private':10}}, {apps:{excel:NaN}}, {tabs:'private'}, {steps:Infinity},
      {patterns:[{...pattern, fields:['private']}]}, {patterns:[{...pattern, steps:['mail.copy.private','sheet.paste']}]},
      {switches:[{between:['private','excel'],count:4}]}]) {
      expect(() => summary({...sampleReport, ...bad} as typeof sampleReport, 'vi')).toThrow()
    }
    expect(field('owner', true)).toBe('người phụ trách')
  })
})
