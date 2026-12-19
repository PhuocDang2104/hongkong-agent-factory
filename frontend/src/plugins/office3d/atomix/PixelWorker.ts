import { Group } from 'three'
import { cream, face, ink, pupil, type Mascot, type Voxel } from './Mascots'

type Draw = (parent: Group, ...voxel: Voxel) => void
function pivot(parent: Group, x: number, y: number, z: number) {
  const group = new Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

// The tour and the office use the same articulated worker. The office batches
// pixels into one instanced mesh and the tour merges them by joint.
export function pixelWorker(draw: Draw, mascot: Mascot, style = 0) {
  const { animal, jacket, fur, shade } = mascot
  const bird = animal === 'Penguin' || animal === 'Owl'
  const root = new Group()
  const body = pivot(root, 0, 0, 0)
  body.scale.setScalar(0.049)
  const trunk = pivot(body, 0, 0, 0)
  const head = pivot(trunk, 0, 13.4, 0.7)
  for (const block of face(mascot)) draw(head, ...block)
  draw(trunk, 0, 2.8, 0, 9, 8, 7, jacket)
  draw(trunk, 0, 2.8, 3.52, 4, 8, 0.3, cream)
  draw(trunk, 0, 3.6, 3.86, 1.4, 5.2, 0.6, ink)
  draw(trunk, 0, 5.8, 3.85, 2.2, 1.2, 0.7, ink)
  draw(trunk, 0, -1, 0, 9.1, 1.3, 7.1, ink)
  draw(trunk, 2.82, 2.92, 3.74, 2.6, 2.34, 0.64, 0xf6fbff)
  draw(trunk, 2.82, 3.7, 4.1, 2.1, 0.6, 0.22, 0x3bdacb)
  draw(trunk, 2.82, 2.67, 4.1, 1.44, 0.42, 0.22, ink)
  const tail = pivot(body, 0, 0, -3.3)
  if (!bird) {
    const length = animal === 'Fox' ? 4 : 3
    for (let n = 0; n < 5; n++)
      draw(tail, -n * 1.65, 0.65 * n, -n * 1.32, length, length, length,
        n === 4 ? cream : n % 2 && animal !== 'Fox' ? shade : fur)
  }
  const limbs = [-1, 1].map(s => {
    const eye = pivot(head, s * 3.45, 0.78, animal === 'Owl' ? 6.24 : 5.94)
    for (const block of pupil) draw(eye, ...block)
    const arm = pivot(trunk, s * 5.8, 5.2, 0)
    const sleeve = pivot(arm, 0, -5.5, 0)
    draw(arm, 0, -1.75, 0, 3.35, 6.1, 4.65, jacket)
    draw(arm, 0, -4.58, 0, 3.4, 1.12, 4.66, ink)
    draw(sleeve, 0, -1.7, 0, 3.4, 4.95, 3.85, fur)
    draw(sleeve, 0, -4.85, 0, 3.48, 2.3, 4.1, cream)
    draw(sleeve, -s * 1.6, -4.3, 0.84, 1.4, 1.5, 1.92, cream)
    const thigh = pivot(body, s * 2.35, 0, 0)
    const calf = pivot(thigh, 0, -8.95, 0)
    draw(thigh, 0, -4.12, 0, 4.1, 8.8, 4.6, 0x253456)
    draw(calf, 0, -3, 0, 4, 8.35, 4.32, ink)
    draw(calf, 0, -7.4, 1, 4.3, 3.4, 6, bird ? 0xffb538 : jacket)
    draw(calf, 0, -9.1, 1, 4.4, 1, 6.1, cream)
    return { eye, arm, sleeve, thigh, calf, s }
  })
  function pose(phase: number, typing: boolean, stand = 0, stride = stand) {
    const sit = 1 - stand
    const swing = Math.sin(phase)
    body.position.y = sit * 0.642 + stand * 0.916 + 0.019 * Math.cos(phase * 2) * stride
    trunk.rotation.x = (typing ? 0.11 : 0.044) * sit + 0.18 * Math.sin(Math.PI * stand)
    trunk.rotation.y = -0.065 * swing * stride
    head.rotation.y = 0.16 * Math.sin(phase * 0.42)
    head.rotation.x = (typing ? 0.055 : -0.047) + 0.031 * swing
    head.rotation.z = 0.035 * Math.cos(phase * 0.3)
    tail.scale.setScalar(stand > 0.55 ? 1 : 0)
    tail.rotation.y = 0.24 * swing
    const blink = Math.max(0, Math.cos(phase * 0.24 + style + 0.8)) ** 180
    for (const { eye, arm, sleeve, thigh, calf, s } of limbs) {
      eye.scale.y = 1 - 0.91 * blink
      const step = swing * s
      thigh.rotation.x = -1.36 * sit - 0.36 * step * stride
      calf.rotation.x = 1.21 * sit + 0.065 * stand + 0.54 * Math.max(0, -step) ** 2 * stride
      arm.rotation.x = -0.82 * sit + 0.3 * step * stride
      sleeve.rotation.x = -(typing ? 0.94 + 0.06 * Math.cos(phase * 5 + s) : 0.89) * sit - 0.26 * stand
      sleeve.rotation.y = s * 0.25 * sit
      sleeve.rotation.z = -s * 0.15 * sit
    }
  }
  pose(0, false)
  return { root, head, pose, limbs, tail }
}
