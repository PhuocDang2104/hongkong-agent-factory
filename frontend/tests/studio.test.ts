import { describe, expect, it } from 'vitest'
import { snapshot, type Studio } from '../src/features/studio/model'

const studio: Studio = {
  schema_version: 1,
  started: 0,
  now: 1,
  duration: 240,
  project: 'Search',
  rooms: [{ id: 'management', name: 'Management Office', responsibility: 'Coordinate delivery' }],
  agents: [{ id: 'ava', room: 'management', name: 'Ava', role: 'Project Manager' }],
  tasks: [
    {
      id: 'at-109',
      title: 'Review',
      artifact: 'Decision',
      detail: 'Sample',
      agent: 'ava',
      start: 15,
      end: 25,
    },
  ],
}

describe('The office uses one project timeline', () => {
  it('switches statuses at the same instant as the activity log', () => {
    expect(snapshot(studio, 14).agents[0].state).toBe('Queued')
    expect(snapshot(studio, 15).active[0].name).toBe('Ava')
    expect(snapshot(studio, 15).events.map((e) => e.verb)).toEqual(['started'])
    expect(snapshot(studio, 25).events.map((e) => e.verb)).toEqual(['completed', 'started'])
    expect(snapshot(studio, 25).agents[0].state).toBe('Done')
  })
  it('releases an artifact only after completion and resets at the next cycle', () => {
    expect(snapshot(studio, 24.99).complete).toHaveLength(0)
    expect(snapshot(studio, 25).complete[0].artifact).toBe('Decision')
    expect(snapshot(studio, 240).complete).toHaveLength(0)
    expect(snapshot(studio, 240).events).toHaveLength(0)
  })
})
