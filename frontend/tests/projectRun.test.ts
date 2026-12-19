import { expect, it } from 'vitest'
import { sequence } from '../src/shared/events/runStream'
import { projectRun } from '../src/features/office/projectRun'
import type { Snapshot } from '../src/shared/api/client'
it('never counts an exception as another case', () => {
  const s = {
    cases: [
      { case_ref: 'test', state: 'WAITING_APPROVAL' },
      { case_ref: 'test', state: 'review_task' },
    ],
    events: [],
  } as unknown as Snapshot
  expect(projectRun(s, []).rows).toHaveLength(1)
  expect(projectRun(s, []).waiting).toHaveLength(0)
})
it('handles gaps, duplicate and replay', () => {
  expect(sequence(7, 7)).toBe('duplicate')
  expect(sequence(7, 9)).toBe('gap')
  expect(sequence(7, 8)).toBe('apply')
})
