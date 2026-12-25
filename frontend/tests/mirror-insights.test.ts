import { describe, expect, it } from 'vitest'
import { canAutomate, sampleReport, summary } from '../src/features/studio/mirror/analysis'
import { field } from '../src/features/studio/mirror/labels'
import { suggestionMessage } from '../src/features/studio/mirror/message'
import { sampleReview, withSampleContext } from '../src/features/studio/mirror/sampleActivity'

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
  it('provides a spoken example per suggestion and drafts only for supported transfers', () => {
    for (const vi of [true, false]) {
      const { analysis, report } = sampleReview(vi)
      expect(analysis.suggestions.map(item => item.evidence)).toEqual([['P1'], ['P2']])
      const [chat, invoice] = analysis.suggestions
      for (const item of analysis.suggestions) {
        expect(canAutomate(item)).toBe(true)
        const message = suggestionMessage(item, report, vi, true)
        expect([...message, item.reason, item.human, item.prompt].join(' ')).not.toMatch(/→|Mirror|Phần bạn làm|\bpaste\b|dán|before saving|trước khi lưu/i)
      }
      expect(chat.reason).toContain('Lan')
      expect(chat.human).toContain('Lan')
      expect(chat.prompt).toContain(vi ? 'Theo dõi tin nhắn mới' : 'Monitor new messages')
      expect(invoice.reason).toContain('An Phát')
      expect(invoice.prompt).toContain(vi ? 'tránh nhập trùng' : 'skip duplicates')
      expect(invoice.prompt).toContain('Theo_doi_thanh_toan.xlsx')
    }
  })
  it('limits mock file paths and cell mappings to the sample, outside the analysis request', () => {
    const item = { ...extract, evidence: ['P2'] }
    const analysis = { source: 'rules' as const, model: null, suggestions: [item] }
    const prompt = withSampleContext(analysis, true).suggestions[0].prompt
    const [activity] = suggestionMessage(item, sampleReport, true, true)
    for (const text of [activity, prompt]) {
      expect(text).toContain('sheet “Đầu vào” trong Hoa_don_thang_12.xlsx')
      expect(text).toContain('sheet “Chờ duyệt” trong Theo_doi_thanh_toan.xlsx')
    }
    expect(prompt).toContain('giữ số tiền ở cột D')
    expect(item.prompt).toBe(extract.prompt)
    expect(suggestionMessage(item, sampleReport, true).join(' ')).not.toContain('.xlsx')
    expect(JSON.stringify(summary(sampleReport, 'vi'))).not.toContain('.xlsx')
  })
  it('uses the referenced pattern, counts and fields instead of the recommendation order', () => {
    const invoice = { ...extract, evidence: ['P2'] }
    const chat = { ...extract, evidence: ['P1'] }
    const [activity, offer] = suggestionMessage(invoice, sampleReport, false)
    expect(activity).toContain('5 times across 4 identified cases')
    expect(offer).toContain('supplier, amount, and due date')
    const [noticed, message] = suggestionMessage(chat, sampleReport, true)
    expect(noticed).toContain('sang bảng tính rồi lưu lại 9 lần')
    expect(message).toContain('trạng thái và người phụ trách')
    const other = { ...sampleReport, patterns: [{...sampleReport.patterns[0], count: 13}] }
    expect(suggestionMessage(chat, other, true)[0]).toContain('13 lần')
  })
  it('distinguishes a register from extraction, and a conditional offer from a deferred task', () => {
    const register = { ...extract, action: 'tracker' as const, evidence: ['P2'] }
    expect(suggestionMessage(register, sampleReport, false)[1]).toContain('searchable register')
    const conditional = { ...extract, evidence: ['S1'] }
    const [observation, offer] = suggestionMessage(conditional, sampleReport, false)
    expect(observation).toContain('Excel and Zalo 12 times')
    expect(observation).not.toMatch(/copied|pasted/)
    expect(offer).toMatch(/^If /)
    const deferred = { ...conditional, decision: 'wait' as const, prompt: '' }
    expect(suggestionMessage(deferred, sampleReport, false)[1]).toContain('switches alone')
  })
})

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
