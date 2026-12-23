import { describe, expect, it } from 'vitest'
import { buildChat } from '../qwenLive'

describe('Qwen conversation boundary', () => {
  const question = { role: 'user', content: 'What can Mirror do?' }
  const body = { language: 'en', turns: [question] }
  it('pins the model, limits output and keeps question order', () => {
    const chat = buildChat(body)
    expect(chat.model).toBe('qwen3:4b')
    expect(chat.messages.map(m => m.role)).toEqual(['system', 'user'])
    expect(chat.messages.at(-1)).toEqual(question)
    expect(chat.options.num_predict).toBe(160)
  })
  it('rejects provider overrides, report metadata, hidden roles and excess input', () => {
    for (const bad of [
      { ...body, model: 'other' }, { ...body, report: {} }, { ...body, turns: [] },
      { ...body, turns: [{ ...question, role: 'system' }] },
      { ...body, turns: [{ ...question, content: 'x'.repeat(1201) }] },
      { ...body, turns: [question, question, question] },
    ]) expect(() => buildChat(bad)).toThrow()
  })
})
