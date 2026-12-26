import { describe, expect, it } from 'vitest'
import { canAutomate, sampleReport, summary } from '../src/features/studio/mirror/analysis'
import { field } from '../src/features/studio/mirror/labels'
import { sampleMessage } from '../src/features/studio/mirror/message'
import { sampleReview, withSampleContext } from '../src/features/studio/mirror/sampleActivity'
import { messageLimit } from '../src/features/studio/conversation'

describe('Proactive Assistant messages', () => {
  const extract = { decision: 'create', action: 'extract', title: 'Table', reason: 'Repeated transfer',
    human: 'Check the rows.', prompt: 'Build a table.' } as const
  it('excludes deferred or blank drafts before displaying automation buttons', () => {
    const item = { ...extract, evidence: ['P1'] }
    expect(canAutomate(item)).toBe(true)
    expect(canAutomate({ ...item, decision: 'wait' })).toBe(false)
    expect(canAutomate({ ...item, action: 'wait' })).toBe(false)
    expect(canAutomate({ ...item, prompt: '   ' })).toBe(false)
  })
  it('matches the verified input mode in each sample, prompt, example and offer', () => {
    for (const vi of [true, false]) for (const mode of ['register', 'text'] as const) {
      const { analysis, report } = sampleReview(vi, mode)
      expect(analysis.suggestions.map(item => item.evidence)).toEqual([['P1'], ['P2']])
      const [chat, invoice] = analysis.suggestions
      for (const item of analysis.suggestions) {
        expect(canAutomate(item)).toBe(true)
        const message = sampleMessage(item, report, vi)!
        expect(item.prompt.length).toBeLessThan(messageLimit)
        expect([...message, item.reason, item.human, item.prompt].join(' ')).not.toMatch(
          /https:|theo dõi nhóm|tự lưu|monitor new|automatically|skip duplicates|ghi đè/i)
        for (const text of [message[1], item.prompt]) {
          if (mode === 'text') expect(text).toMatch(/dán|paste/i)
          else {
            expect(text).toMatch(/nhập tay|manually enter/i)
            expect(text).toContain('CSV')
            expect(text).not.toMatch(/dán|paste/i)
          }
        }
      }
      expect(chat.reason).toContain('Lan')
      expect(chat.human).toContain('Lan')
      expect(chat.prompt).toContain(vi ? 'Người phụ trách' : 'Owner')
      expect(invoice.reason).toContain('An Phát')
      expect(invoice.prompt).toContain('Theo_doi_thanh_toan.xlsx')
    }
  })
  it('limits mock file paths and cell mappings to the sample, outside the analysis request', () => {
    const item = { ...extract, evidence: ['P2'] }
    const analysis = { source: 'rules' as const, model: null, suggestions: [item] }
    const prompt = withSampleContext(analysis, true, 'text').suggestions[0].prompt
    const [activity] = sampleMessage(item, sampleReport, true)!
    for (const text of [activity, prompt]) {
      expect(text).toContain('sheet “Đầu vào” trong Hoa_don_thang_12.xlsx')
      expect(text).toContain('sheet “Chờ duyệt” trong Theo_doi_thanh_toan.xlsx')
    }
    expect(prompt).toContain('Số tiền')
    expect(item.prompt).toBe(extract.prompt)
    expect(JSON.stringify(summary(sampleReport, 'vi'))).not.toContain('.xlsx')
  })
  it('counts from the analyzed session and leaves everything else to the server', () => {
    const chat = { ...extract, evidence: ['P1'] }
    const other = { ...sampleReport, patterns: [{...sampleReport.patterns[0], count: 13}] }
    expect(sampleMessage(chat, other, true)![0]).toContain('13 lần')
    expect(sampleMessage({ ...chat, evidence: ['S1'] }, sampleReport, true)).toBeUndefined()
    expect(sampleMessage({ ...chat, action: 'tracker' }, sampleReport, true)).toBeUndefined()
    expect(sampleMessage({ ...chat, evidence: ['P9'] }, sampleReport, true)).toBeUndefined()
  })
})

describe('Mirror analysis boundary', () => {
  it('projects only coded aggregates, even when the extension adds private properties', () => {
    const report = { ...sampleReport, started: 1234567, ended: 9876543, source: 'private',
      recent: ['private'], patterns: sampleReport.patterns.map(p => ({ ...p, tag: 'private', at: 1234567 })),
      switches: sampleReport.switches.map(s => ({ ...s, url: 'private' })) }
    const data = summary(report, 'vi')
    expect(Object.keys(data).sort()).toEqual(['apps','errors','lang','patterns','reviewed','sites','steps','switches','tabs','turn'])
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
