import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { move, onward, stepBack, type Stop } from '../src/features/studio/mirror/steps'

const none = { extension: false, module: false }, web = { extension: true, module: false }, both = { extension: true, module: true }

describe('Moving on by itself', () => {
  it('leaves the first step once the extension answers', () => {
    expect(onward('extension', none, web)).toBe('module')
    expect(onward('intro', none, both)).toBe('start')
    expect(onward('extension', none, none)).toBeUndefined()
  })
  it('leaves the module step once the module answers, also when its question is still open', () => {
    expect(onward('install', web, both)).toBe('start')
    expect(onward('module', web, both)).toBe('start')
  })
  it('stays where someone went back to look at a finished step', () => {
    expect(onward('extension', web, web)).toBeUndefined()
    expect(onward('module', both, both)).toBeUndefined()
    expect(onward('extension', web, both)).toBeUndefined()
    expect(onward('start', none, web)).toBeUndefined()
  })
})

describe('Going back', () => {
  let entries: (Record<string, unknown> | null)[], left: number
  const at = () => (entries.at(-1)?.guide as { at: Stop } | undefined)?.at
  beforeEach(() => {
    entries = [null]
    left = 0
    vi.stubGlobal('history', {
      get state() { return entries.at(-1) },
      pushState: (state: Record<string, unknown>) => void entries.push(state),
      replaceState: (state: Record<string, unknown>) => void (entries[entries.length - 1] = state),
      back: () => { if (entries.length > 1) entries.pop(); else left++ },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('returns through the same choices without leaving the page', () => {
    for (const stop of ['extension', 'module', 'install', 'start'] as const) move('intro', stop)
    for (const stop of ['install', 'module', 'extension', undefined]) {
      stepBack('intro', at()!)
      expect(at()).toBe(stop)
    }
    // The first screen has nothing before it.
    expect(stepBack('intro', 'intro')).toBeUndefined()
    expect([entries.length, left]).toEqual([1, 0])
  })
  it('works on steps that were skipped because everything was already installed', () => {
    move('extension', 'start', true)
    expect(stepBack('extension', 'start')).toBe('module')
    expect(stepBack('extension', 'module')).toBe('extension')
    expect(stepBack('extension', 'extension')).toBe('intro')
    expect([entries.length, left]).toEqual([1, 0])
  })
  it('goes to the question after an installation replaced its instructions', () => {
    move('extension', 'module')
    move('extension', 'install')
    move('extension', 'start', true)
    stepBack('extension', 'start')
    expect(at()).toBe('module')
  })
  it('shows an earlier step when the extension was removed on a later one', () => {
    for (const stop of ['module', 'start'] as const) move('extension', stop)
    expect(stepBack('extension', 'extension')).toBe('intro')
  })
  it('keeps what other parts of the page stored in the history', () => {
    entries = [{ other: 1 }]
    move('intro', 'extension')
    expect(entries.at(-1)).toEqual({ other: 1, guide: { at: 'extension', from: 'intro' } })
  })
})
