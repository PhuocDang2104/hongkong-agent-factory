import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../src/features/studio/mirror/analysis'

const request = vi.fn()
const inventory = vi.fn(async () => ({ browser: 'unknown', device: { protocol: 0, recordings: [] } }))
const recipes = vi.fn(() => ({}))
const session=vi.fn(()=>'demo')
vi.mock('../src/features/studio/recorder/flow', async importOriginal => ({
  ...await importOriginal<typeof import('../src/features/studio/recorder/flow')>(), recorderSession:session, request,
}))
vi.mock('../src/features/studio/employee', () => ({ scoped: (key: string) => key + ':an', employeeSession: () => 'an' }))
vi.mock('../src/features/studio/recorder/learn/browserBridge', () => ({
  browserInventory: inventory }))
vi.mock('../src/features/studio/assistant/recipeLibrary', () => ({ planningRecipes: recipes }))

const item = (n: number, more: Partial<Suggestion> = {}): Suggestion => ({
  evidence: ['P' + n], decision: 'create', action: 'extract', title: 'Task ' + n, reason: 'Repeated.', human: 'Check it.',
  prompt: 'Build table ' + n, ...more,
})
const analysis = (...suggestions: Suggestion[]) => ({ source: 'ai' as const, model: 'model', suggestions })

describe('Factory check of Mirror suggestions', () => {
  // Answers are remembered per module, so each case starts from a fresh one.
  beforeEach(() => { vi.resetModules(); request.mockReset(); inventory.mockClear(); recipes.mockClear();session.mockReturnValue('demo') })
  const load = () => import('../src/features/studio/assistant/recommendation')
  const signal = new AbortController().signal

  it('checks built-in previews without inventory and checks a live review separately', async () => {
    const { checkOffers } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: true, reason: 'continuous' })
      .mockResolvedValueOnce({ supported: false, ask: false, reason: 'unsafe' })
    const source = analysis(item(1))
    const preview = await checkOffers(source, 'en', signal, undefined, 'example')
    expect(preview.suggestions[0]).toMatchObject({ ask: true, continuous: true })
    expect(request).toHaveBeenCalledWith('learn/recommendation', expect.objectContaining({
      brief: 'Build table 1', description: 'Task 1 Repeated. Check it.', language: 'en', input_reports: true,
    }))
    expect(inventory).not.toHaveBeenCalled()
    expect(recipes).not.toHaveBeenCalled()
    const live = await checkOffers(source, 'en', signal)
    expect(live.suggestions).toEqual([])
    expect(inventory).toHaveBeenCalledTimes(1)
    expect(recipes).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(2)
  })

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
    const { verifyExample } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: false, reason: 'unsupported' })
      .mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
    expect(await verifyExample('Build', 'Text', 'en', signal)).toBe('refused')
    expect(await verifyExample('Build', 'Text', 'en', signal)).toBe('ask')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('bypasses an open question once per manual retry and replaces it with a ready plan', async () => {
    const { verifyExample } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
      .mockResolvedValueOnce({ supported: true })
    const check = (fresh=false) => verifyExample('Build', 'Text', 'en', signal, {fresh})
    expect(await check()).toBe('ask')
    expect(await check()).toBe('ask')
    expect(request).toHaveBeenCalledTimes(1)
    expect(await check(true)).toBe('ready')
    expect(await check()).toBe('ready')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('rechecks an unresolved built-in example without sending local inventory or recipes', async () => {
    const { verifyExample } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
      .mockResolvedValueOnce({ supported: true })
    const check = () => verifyExample('Build', 'Text', 'en', signal, {context:'example'})
    expect(await check()).toBe('ask')
    expect(await check()).toBe('ready')
    expect(request).toHaveBeenCalledTimes(2)
    expect(inventory).not.toHaveBeenCalled()
    expect(recipes).not.toHaveBeenCalled()
  })

  it('never caches unverified examples and never revives an old answer after an outage', async () => {
    const { verifyExample } = await load()
    request.mockResolvedValueOnce({ supported: false, ask: true, reason: 'unverified' })
      .mockResolvedValueOnce({ supported: false, ask: true, reason: 'details' })
      .mockRejectedValueOnce(Error('PROVIDER_UNAVAILABLE'))
      .mockResolvedValueOnce({ supported: true })
    const check = (fresh=false) => verifyExample('Build', 'Text', 'en', signal, {fresh})
    expect(await check()).toBe('unverified')
    expect(await check()).toBe('ask')
    await expect(check(true)).rejects.toThrow('PROVIDER_UNAVAILABLE')
    expect(await check()).toBe('ready')
    expect(request).toHaveBeenCalledTimes(4)
  })

  it('shares an in-flight check when the first view leaves and serializes other checks', async () => {
    const {verifyExample}=await load()
    const control=new AbortController()
    let finish!:(data:{supported:boolean})=>void
    request.mockReturnValueOnce(new Promise(resolve=>{finish=resolve})).mockResolvedValue({supported:true})
    const first=verifyExample('Build','Text','en',control.signal)
    await vi.waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
    control.abort()
    session.mockClear()
    const second=verifyExample('Build','Text','en',signal)
    const other=verifyExample('Other','Text','en',signal)
    const leaving=new AbortController()
    const abandoned=verifyExample('Abandoned','Text','en',leaving.signal)
    const failed=expect(first).rejects.toThrow('cancelled')
    const skipped=expect(abandoned).rejects.toThrow('cancelled')
    // All three have resolved the session before and after hashing the request.
    await vi.waitFor(()=>expect(session.mock.calls.length).toBeGreaterThanOrEqual(6))
    leaving.abort()
    expect(request).toHaveBeenCalledTimes(1)
    finish({supported:true})
    await Promise.all([failed,skipped])
    await expect(second).resolves.toBe('ready')
    await expect(other).resolves.toBe('ready')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('shares Retry-After across checks but never across Recorder sessions',async()=>{
    const {verifyExample}=await load()
    const {RateLimit}=await import('../src/features/studio/recorder/flow')
    const clock=vi.spyOn(Date,'now').mockReturnValue(1000)
    try{
      const limit=new RateLimit('5')
      request.mockRejectedValueOnce(limit).mockResolvedValue({supported:true})
      await expect(verifyExample('One','Text','en',signal)).rejects.toBe(limit)
      await expect(verifyExample('Two','Text','en',signal,{fresh:true})).rejects.toBe(limit)
      expect(request).toHaveBeenCalledTimes(1)
      session.mockReturnValue('another')
      await expect(verifyExample('Two','Text','en',signal)).resolves.toBe('ready')
      session.mockReturnValue('demo')
      clock.mockReturnValue(6000)
      await expect(verifyExample('Two','Text','en',signal,{fresh:true})).resolves.toBe('ready')
      expect(request).toHaveBeenCalledTimes(3)
    }finally{clock.mockRestore()}
  })
})
