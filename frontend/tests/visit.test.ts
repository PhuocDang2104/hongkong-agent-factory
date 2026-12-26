import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { factoryEntry, finishWelcome } from '../src/features/studio/mirror/visit'

const browser = (agent: string, storage: object) => {
  vi.stubGlobal('navigator', { userAgent: agent })
  vi.stubGlobal('localStorage', storage)
}
const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

describe('Where Factory opens', () => {
  let saved: Map<string, string>
  beforeEach(() => {
    saved = new Map()
    browser(chrome, { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts with the guide until it is skipped or finished', () => {
    expect(factoryEntry(false)).toBe('/?view=mirror-setup&welcome=1')
    expect(factoryEntry(true)).toBe('/?view=mirror-setup&welcome=1&lang=vi')
    finishWelcome()
    expect(factoryEntry(false)).toBe('/?view=agents&intro=1')
    expect(factoryEntry(true)).toBe('/?view=agents&intro=1&lang=vi')
  })
  it('never sends someone to a guide their browser cannot use or remember', () => {
    browser(chrome + ' Edg/143.0.0.0', { getItem: () => null })
    expect(factoryEntry(true)).toBe('/?view=agents&intro=1&lang=vi')
    browser(chrome, { getItem: () => { throw Error('blocked') } })
    expect(factoryEntry(true)).toBe('/?view=agents&intro=1&lang=vi')
  })
})
