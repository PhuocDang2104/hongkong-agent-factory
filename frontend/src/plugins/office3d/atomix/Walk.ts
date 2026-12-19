import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import type { robot } from './Assets'

// Waypoints follow clear aisles between desks, glazing, meeting chairs and shelving.
// The first point of each path is the agent's actual chair, supplied by Floor.
const aisles: Record<string, [number, number][]> = {
  ava: [
    [-1.93, -7.67],
    [-0.31, -7.66],
    [-0.15, -6.89],
    [-0.15, -1.4],
    [-0.59, -0.59],
    [-4.18, -0.59],
  ],
  iris: [
    [3.64, -7.7],
    [4.25, -8.09],
    [4.22, -9.51],
    [3.61, -9.91],
    [0.67, -9.91],
  ],
  atlas: [
    [-9.4, -7.97],
    [-8.56, -7.77],
    [-8.4, -5.41],
    [-8.72, -3.6],
    [-9.42, -2.57],
  ],
  owen: [
    [-14.36, -7.95],
    [-15.21, -8.18],
    [-16.64, -8.14],
    [-16.94, -6.35],
  ],
  mia: [
    [-6.27, 1.67],
    [-5.49, 1.3],
    [-5.53, -0.1],
    [-6.05, -0.4],
    [-9.68, -0.4],
  ],
  kai: [
    [-14.91, 7.18],
    [-15.81, 6.83],
    [-16.03, 5.51],
    [-16.02, 2.4],
    [-15.72, 0.46],
  ],
  nova: [
    [-8.11, 7.21],
    [-9.77, 7.13],
    [-10.1, 6.22],
    [-10.19, 5],
    [-11.17, 4.68],
    [-13.19, 4.68],
  ],
  theo: [
    [7.46, -7.44],
    [6.27, -7.31],
    [6.27, -5.16],
    [6.55, -3.75],
    [8.56, -3.36],
    [8.79, -1.15],
    [10.14, -0.65],
  ],
  zara: [
    [14.85, -7.47],
    [15.69, -7.84],
    [15.72, -9.66],
    [14.71, -10.44],
  ],
  jude: [
    [7.61, 4.44],
    [5.85, 4.68],
    [5.58, 6.83],
    [5.02, 7.64],
    [3.04, 7.83],
    [2.41, 9.23],
  ],
}
const ease = MathUtils.smootherstep
type Agent = ReturnType<typeof robot>

export function officeWalk(person: Agent, id: string, index: number) {
  const home = person.root.position.clone()
  const path = new CatmullRomCurve3([home, ...aisles[id].map(([x, z]) => new Vector3(x, 0, z))])
  const length = path.getLength()
  const speed = 1.04 + (index % 4) * 0.065
  const journey = length / speed + 0.48
  const rest = 1.85 + (index % 3) * 0.45
  const duration = journey * 2 + rest
  const cycle = duration + 28 + (index % 3)
  let time = (index * 7.2 + 3.8) % cycle
  let first = true
  const tangent = new Vector3()
  return (dt: number, seconds: number, typing: boolean, motion: boolean) => {
    if (!motion || (first && typing)) time = duration + 1
    first = false
    if (motion) {
      // Finish an excursion before taking a new assignment. Never snap a person back to a chair.
      time += dt * (typing && time < duration ? 1.24 : 1)
      if (time >= cycle) time = typing ? cycle - 0.5 : time % cycle
    }
    const moving = motion && time < duration
    const position = person.root.position
    if (!moving) {
      position.copy(home)
      person.root.rotation.y = 0
      person.pose(index * 11.3 + seconds * 1.718, typing)
      return false
    }
    const elapsed = Math.min(time, duration - time, journey)
    const stand = ease(elapsed, 0, 0.93)
    const stride = ease(elapsed, 0.22, 1.05) * (1 - ease(elapsed, journey - 0.43, journey))
    const distance = MathUtils.clamp((elapsed - 0.1 - 0.22 * (1 - stride)) * speed, 0, length)
    const progress = distance / length
    path.getPointAt(progress, position)
    path.getTangentAt(progress, tangent)
    const turn = ease(time, journey + 0.16, journey + rest - 0.16)
    let heading = Math.atan2(tangent.x, tangent.z) + Math.PI * turn
    if (elapsed < 1.26) {
      heading = Math.atan2(Math.sin(heading), Math.cos(heading)) * ease(elapsed, 0.08, 1.26)
    }
    person.root.rotation.y = heading
    const travel = time < journey ? distance : 2 * length - distance
    person.pose(travel * 4.85 + index, false, stand, stride)
    return true
  }
}
