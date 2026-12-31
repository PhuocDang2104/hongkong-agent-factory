import { afterEach, describe, expect, it, vi } from 'vitest'
import { cutout, finishTour, outline, place, tourPending, type Box } from '../src/features/studio/tour/place'

afterEach(() => vi.unstubAllGlobals())

describe('First arrival', () => {
  const store = () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  }
  it('starts the tour once, for people arriving in Factory', () => {
    store()
    expect(tourPending('?view=agents&intro=1&lang=vi')).toBe(true)
    expect(tourPending('?view=agents&lang=vi', 'assistant')).toBe(true)
    expect(tourPending('?view=pa', 'suggestions')).toBe(true)
    expect(tourPending('?view=canvas', 'run')).toBe(true)
    expect(tourPending('?view=recorder', 'assistant')).toBe(false)
    finishTour()
    expect(tourPending('?view=settings', 'assistant')).toBe(true)
    expect(tourPending('?view=settings')).toBe(false)
    expect(tourPending('?view=agents&intro=1&lang=vi')).toBe(false)
  })
  it('leaves direct links alone', () => {
    store()
    for (const link of ['', '?view=agents', '?view=agents&mode=2d', '?view=canvas&intro=1', '?view=pa&mode=suggestions', '?view=recorder']) {
      expect(tourPending(link)).toBe(false)
    }
  })
  it('stays away when the browser cannot remember that it was skipped', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })
    expect(tourPending('?view=agents&intro=1')).toBe(false)
    expect(finishTour).not.toThrow()
  })
})

describe('Card position', () => {
  const card = { width: 332, height: 210 }
  const overlap = (a: Box, b: Box) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
  // Measured on the live pages.
  const desktop = { rail: [10, 148, 68, 62], message: [391, 345, 746, 130], suggestions: [252, 89, 146, 29], run: [691, 837, 146, 46] }
  const phone = { rail: [73, 789, 68, 50], message: [13, 202, 364, 130], suggestions: [134, 74, 130, 29], run: [130, 700, 120, 46] }
  const small = { rail: [59, 635, 54, 50], message: [13, 202, 294, 130], suggestions: [134, 74, 130, 29], run: [100, 560, 120, 46] }
  it.each([
    ['desktop', desktop, { width: 1440, height: 900 }],
    ['phone', phone, { width: 390, height: 844 }],
    ['small phone', small, { width: 320, height: 690 }],
  ])('never covers the lit control or leaves the screen on a %s', (_, spots, view) => {
    const size = { ...card, width: Math.min(card.width, view.width - 24) }
    for (const [left, top, width, height] of Object.values(spots)) {
      const lit = outline({ left, top, width, height }, view)!
      const spot = { ...place(lit, size, view), ...size }
      expect(overlap(spot, lit)).toBe(false)
      expect(spot.left).toBeGreaterThanOrEqual(12)
      expect(spot.top).toBeGreaterThanOrEqual(12)
      expect(spot.left + spot.width).toBeLessThanOrEqual(view.width - 12)
      expect(spot.top + spot.height).toBeLessThanOrEqual(view.height - 12)
    }
  })
  it('stays on screen without a control, or when one fills the page', () => {
    const view = { width: 390, height: 600 }, size = { width: 332, height: 210 }
    expect(place(undefined, size, view)).toEqual({ left: 29, top: 195 })
    expect(place({ left: 2, top: 60, width: 386, height: 500 }, size, view)).toEqual({ left: 29, top: 12 })
    expect(place({ left: 2, top: 20, width: 386, height: 500 }, size, view)).toEqual({ left: 29, top: 378 })
  })
  it('keeps the lit area on screen and ignores a hidden control', () => {
    const view = { width: 390, height: 844 }
    expect(outline({ left: 0, top: 800, width: 390, height: 60 }, view)).toEqual({ left: 2, top: 794, width: 386, height: 48 })
    expect(outline({ left: 0, top: 0, width: 0, height: 0 }, view)).toBeUndefined()
    expect(outline({ left: 0, top: 900, width: 80, height: 40 }, view)).toBeUndefined()
  })
  it('cuts one hole in a full page shade', () => {
    expect(cutout({ width: 100, height: 80 }, { left: 10, top: 20, width: 40, height: 20 }))
      .toBe('path(evenodd, "M0 0H100V80H0Z M20 20h20a10 10 0 0 1 10 10v0a10 10 0 0 1 -10 10h-20a10 10 0 0 1 -10 -10v0a10 10 0 0 1 10 -10Z")')
    // The same commands without a hole, so the browser can animate between them.
    expect(cutout({ width: 100, height: 80 }).replace(/[-\d. ]+/g, '')).toBe('path(evenodd,"MHVHZMhavahavaZ")')
  })
})
