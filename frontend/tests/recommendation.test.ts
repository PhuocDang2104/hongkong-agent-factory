import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../src/features/studio/mirror/analysis'

const request = vi.fn()
vi.mock('../src/features/studio/recorder/flow', () => ({ request }))
vi.mock('../src/features/studio/employee', () => ({ scoped: (key: string) => key + ':an', employeeSession: () => 'an' }))
vi.mock('../src/features/studio/recorder/learn/browserBridge', () => ({
  browserInventory: async () => ({ browser: 'unknown', device: { protocol: 0, recordings: [] } }) }))
vi.mock('../src/features/studio/assistant/recipeLibrary', () => ({ planningRecipes: () => ({}) }))

const item = (n: number, more: Partial<Suggestion> = {}): Suggestion => ({
  evidence: ['P' + n], decision: 'create', action: 'extract', title: 'Task ' + n, reason: 'Repeated.', human: 'Check it.',
  prompt: 'Build table ' + n, ...more,
})
const analysis = (...suggestions: Suggestion[]) => ({ source: 'ai' as const, model: 'model', suggestions })

describe('Factory check of Mirror suggestions', () => {
  // Answers are remembered per module, so each case starts from a fresh one.
  beforeEach(() => { vi.resetModules(); request.mockReset() })
  const load = () => import('../src/features/studio/assistant/recommendation')
  const signal = new AbortController().signal

  it('shows ready work and work with open questions, and hides what Factory refused', async () => {
    const { checkOffers } = await load()
    request.mockResolvedValueOnce({ supported: true })
      .mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
      .mockResolvedValueOnce({ supported: false, ask: false, reason: 'unsafe' })
      .mockResolvedValueOnce({ supported: false })
    const shown: string[][] = []
    const wait = item(5, { decision: 'wait', action: 'wait', prompt: '' })
    const checked = await checkOffers(analysis(item(1), item(2), item(3), item(4), wait), 'en', signal,
      items => shown.push(items.map(i => i.title)))
    expect(checked.suggestions.map(i => [i.title, i.ask])).toEqual([['Task 1', false], ['Task 2', true], ['Task 5', undefined]])
    expect(shown).toEqual([['Task 1'], ['Task 1', 'Task 2']])
    expect(request).toHaveBeenCalledTimes(4)
  })
  it('does not ask Factory twice when the suggestion moves to the inbox, and keeps the open question', async () => {
    const { checkOffers } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
    const first = await checkOffers(analysis(item(1)), 'en', signal)
    const second = await checkOffers(first, 'en', signal)
    expect(second.suggestions[0].ask).toBe(true)
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('asks again after a refusal and never offers an open question as a verified library example', async () => {
    const { checkPrompt } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: false, reason: 'unsupported' })
      .mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
    expect(await checkPrompt('Build', 'Text', 'en', signal)).toBe(false)
    expect(await checkPrompt('Build', 'Text', 'en', signal)).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
  })
})
