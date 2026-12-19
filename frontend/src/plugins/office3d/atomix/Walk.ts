import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import type { robot } from './Assets'

// Waypoints follow clear aisles between desks, glazing, meeting chairs and shelving.
// The first point of each path is the agent's actual chair, supplied by Floor.
const aisles: Record<string, [number, number][]> = {
  ava: [
    [-1.49, -11.81],
    [0.14, -11.64],
    [0.19, -10.04],
    [0.19, -6.43],
    [-1.18, -4.72],
  ],
  iris: [
    [3.63, -11.72],
    [4.18, -12.42],
    [3.45, -13.96],
    [2.35, -14.52],
    [0.94, -14.43],
  ],
  atlas: [
    [-8.01, -7.43],
    [-7.33, -7.29],
    [-6.99, -6.39],
    [-7.05, -4.36],
    [-8.62, -3.1],
    [-9.5, -2.44],
  ],
  owen: [
    [-12.93, -7.31],
    [-13.64, -6.78],
    [-13.72, -5.22],
    [-14.62, -4.93],
  ],
  mia: [
    [-6.71, 2.83],
    [-5.78, 2.41],
    [-5.72, 1.2],
    [-7.22, 0.25],
    [-9.84, 0.15],
  ],
  kai: [
    [-13.92, 7.39],
    [-14.7, 6.97],
    [-14.86, 5.36],
    [-15.59, 4.36],
    [-15.61, 2.69],
  ],
  nova: [
    [-8.74, 7.28],
    [-9.72, 6.56],
    [-10.59, 5.82],
    [-12.1, 5.84],
    [-13.11, 5.8],
  ],
  theo: [
    [6.82, -6.74],
    [5.69, -6.54],
    [5.54, -5.27],
    [5.8, -3.65],
    [7.52, -3.04],
    [8.87, -1.47],
  ],
  zara: [
    [12.98, -7.41],
    [12.53, -8.22],
    [11.58, -8.92],
    [10.3, -9.48],
  ],
  jude: [
    [7.04, 6.45],
    [5.71, 6.74],
    [5.37, 7.65],
    [4.37, 8.61],
    [3.74, 9.32],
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
