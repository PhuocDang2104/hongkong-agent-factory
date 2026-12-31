import { halfSpan } from './TowerProfile'

// Physical desk slots are reused across bays. Keep UI colors and scene anchors identical.
// The center desks fill first so small teams stay in the camera's focal area.
const colors = [0x315ee8, 0x008b80, 0x8855cd, 0xc46627, 0x407ca8, 0xc84775, 0x257d9c,
  0x426592, 0x338157, 0xb46c25, 0x6063c3, 0xb44f45, 0x0a7790, 0x8158ac, 0x267457]
// Space the stations independently of the authored scale of chairs and fixtures.
export const planScale = 4.66 / 2.23
export const pitch = 5.85
export const rowPitch = 8.05
export const benchRows = [0, -1, 1].map(row => row * rowPitch - 0.15 * planScale)
export const rowEnd = 2 * pitch + 1.35 * planScale
export const deskScale = 2
export const carpetTop = 0.0145 * planScale
// Swivel the occupied chair towards the aisle so the short limbs are visible.
// The chair and the assistant share the same forward axis.
export const occupiedSeat = { x: -0.45 * deskScale, z: 0.836 * deskScale, yaw: 0.34 - Math.PI }
export const emptySeat = { x: 0.168 * deskScale, z: 0.742 * deskScale, yaw: 0.155 }
const seatForward = 0.048 * deskScale
export const assistantAt = {
  x: occupiedSeat.x - Math.sin(occupiedSeat.yaw) * seatForward,
  y: carpetTop + 0.53352 * deskScale,
  z: occupiedSeat.z - Math.cos(occupiedSeat.yaw) * seatForward,
  yaw: Math.PI + occupiedSeat.yaw,
  size: 0.832 * deskScale,
}
export const slots = benchRows.flatMap((z, row) =>
  [0, 1, -1, 2, -2].map((column, i) => ({ x: column * pitch, z, color: colors[5 * row + i] })),
)
export const baySize = slots.length

// Offset the mirrored rear bays together. The meeting table's origin in
// the GLB is still the floor centre, its chairs use the local room origin.
export const rearShift = { x: 4.2, z: -3.12 }
export const rearBay = { x: 3.754 * planScale + rearShift.x, z: -5.673 * planScale + rearShift.z }
export const racks = [
  { id: 'database', title: 'Company DB', x: halfSpan - 2.85, z: 0.3, yaw: -1.25, size: 1.61 },
  { id: 'runtime', title: 'Runtime', ...rearBay, yaw: -18 * Math.PI / 180, size: planScale },
] as const
export type RackId = (typeof racks)[number]['id']

// There is a finite budget for point lights. Every staffed desk also has its
// own emissive strip. Prioritise the desk being inspected, then active desks.
export function taskLightSlots(occupants: string, selected: string, active: string) {
  const order = new Set<number>()
  if (selected.startsWith('desk-')) order.add(Number(selected.slice(5)))
  if (active) active.split(',').forEach(i => order.add(Number(i)))
  slots.forEach((_, i) => order.add(i))
  return [...order].filter(i => occupants[i] === '1' && slots[i]).map(i => slots[i])
}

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
