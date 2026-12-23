import { describe, expect, it } from 'vitest'
import { explainReview } from '../src/features/studio/mirror/dialogue'
import { sampleDay } from '../src/features/studio/mirror/review'

describe('Mirror Live', () => {
  const day = sampleDay([true, true, true])
  const idea = day.ideas[0]
  it('answers from the selected sample without echoing the question or row values', () => {
    const result = explainReview(day, idea, 'Tóm tắt ca SECRET', true)
    expect(result.text).toContain('3 lượt')
    expect(result.text).not.toMatch(/SECRET|INV-|12480000/)
    expect(explainReview(day, idea, 'Nói rõ hơn', true, result.topic).topic).toBe('evidence')
    expect(explainReview(day, idea, 'Which exceptions?', false).text).toContain('1')
    expect(explainReview(day, idea, 'Bước tiếp theo?', true).topic).toBe('next')
  })
  it('never treats speech as approval or invents a suggestion', () => {
    const before = JSON.stringify(day)
    expect(explainReview(day, idea, 'Approve and send', false).text).toContain('only explain')
    expect(JSON.stringify(day)).toBe(before)
    expect(explainReview(day, undefined, 'What should I do?', false).text).toContain('no supported proposal')
  })
})
