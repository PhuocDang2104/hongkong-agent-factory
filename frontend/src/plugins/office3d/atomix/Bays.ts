// Physical desk slots are reused across bays. Keep UI colors and scene anchors identical.
// The center desks fill first so small teams stay in the camera's focal area.
const colors = [0x315ee8, 0x008b80, 0x8855cd, 0xc46627, 0x407ca8, 0xc84775, 0x257d9c,
  0x426592, 0x338157, 0xb46c25, 0x6063c3, 0xb44f45, 0x0a7790, 0x8158ac, 0x267457]
// The two outer banks follow the curve of the glazing. Mirror them about the centre aisle.
const outer = [[-1.5, 10.75], [4, 10.16], [-7, 9.45], [9.32, 7.47], [-11.94, 7.12]]
export const slots = [
  ...[-2.57, 3, -8.15, 8.57, -13.73].map(x => [x, 0]),
  ...outer.map(([x, z]) => [x, -z]),
  ...outer,
].map(([x, z], i) => ({ x, z: z + 0.37, color: colors[i] }))
export const baySize = slots.length
export const racks = [
  { id: 'database', title: 'Company DB', x: 14.3, z: -4.25 },
  { id: 'runtime', title: 'Runtime', x: 14.3, z: 4.25 },
] as const
export type RackId = (typeof racks)[number]['id']

// Keep position separate from identity, schedules and workflow data.
type Assigned = { id: string; index: number }
export type Layout = Record<string, number>
export function arrange<T extends Assigned>(desks: T[], saved: Layout) {
  const taken = new Set<number>()
  const seats = new Map<string, number>()
  const capacity = Math.ceil(desks.length / baySize) * baySize
  for (const { id } of desks) {
    const preferred = saved[id]
    if (Number.isInteger(preferred) && preferred >= 0 && preferred < capacity && !taken.has(preferred)) {
      seats.set(id, preferred)
      taken.add(preferred)
    }
  }
  let next = 0
  return desks.map(desk => {
    while (taken.has(next)) next++
    return { ...desk, index: seats.get(desk.id) ?? next++ }
  }).sort((a, b) => a.index - b.index)
}

export function relocate(desks: Assigned[], id: string, to: number): Layout {
  const from = desks.find(d => d.id === id)
  if (!from || !Number.isInteger(to) || to < 0 || to >= Math.ceil(desks.length / baySize) * baySize)
    throw Error('That desk is unavailable.')
  return Object.fromEntries(desks.map(d => [d.id, d.id === id ? to : d.index === to ? from.index : d.index]))
}
