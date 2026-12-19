import { expect, it } from 'vitest'
import { hitTest } from '../src/features/office/renderers/pixel/hitTest'
it('selects by CSS pixels after pan and zoom', () => {
  const cells = [
    [9, 5],
    [30, 5],
    [9, 15],
    [30, 15],
  ]
  expect(hitTest(960 + 32, 480 - 4, 2, 32, -4, cells)).toBe(3)
  expect(hitTest(640, 320, 2, 32, -4, cells)).toBe(-1)
  expect(hitTest(144 + 41, 80, 1, 0, 0, cells)).toBe(-1)
})
