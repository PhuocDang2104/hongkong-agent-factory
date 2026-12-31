import * as T from 'three'
import { factoryX, grade } from './Tower'
import { halfSpan } from './TowerProfile'
import { dock, lineX, lineZ } from './TourStations'

// Positions in metres, then heading, downward tilt and vertical field of view in degrees.
// Steer the lens directly so a close focus point can't whip the view around a corner.
type Shot = [number, number, number, number, number, number]
const office: Shot = [1.12, 1.99, 10.84, 13.42, 14.46, 41]
const windowApproach: Shot = [.25, 1.63, halfSpan + 1.25, 1, 6, 43]
const build: Shot[] = [
  [lineX + 3.6, grade + 3.26, lineZ + 5.1, 37.76, 12.42, 42],
  [lineX + 2.84, -78.82, 2, 18, 7, 43],
  [lineX + 2, -78.72, 13, 7, 5, 45],
  [lineX + 6, -69, 29, 5, 19, 49],
  [factoryX + 14, -24, 68, 4, 35, 54],
  [-62, 45, 134, 0, 34, 56],
  [-29, 22, 98, -13, 15, 54],
  [-9, 6, 49, -12, 6, 49],
  [-1.45, 2.05, halfSpan + 5.6, -6, 3, 46],
  windowApproach,
  office,
]
const dispatch: Shot[] = [
  office,
  windowApproach,
  [-1.45, 2.05, halfSpan + 5.6, -4, 4, 46],
  [-12, 6, 47, -5, 10, 50],
  [-38, 10, 79, 5, 26, 52],
  [-68, -5, 86, 19, 39, 52],
  [-81, -43, 49, 28, 40, 48],
  [dock + 12.6, -63, 30, 38, 31, 42],
  [dock + 11.68, -69.61, 25.26, 43.93, 24.56, 39],
]

// A uniform cubic B-spline shares velocity and acceleration across control points.
// Repeating the end poses also brings both to zero at every chapter stop.
function sample(path: Shot[], u: number, result: Shot) {
  const last = path.length - 1
  const time = u * (path.length + 1) - 1
  const i = Math.floor(time)
  const t = time - i, v = 1 - t
  const a = path[Math.max(0, i - 1)], b = path[T.MathUtils.clamp(i, 0, last)]
  const c = path[Math.min(last, i + 1)], d = path[Math.min(last, i + 2)]
  const wa = v ** 3, wb = 4 - 6*t*t + 3*t**3, wc = 4 - 6*v*v + 3*v**3, wd = t ** 3
  for (let k = 0; k < result.length; k++)
    result[k] = (wa*a[k] + wb*b[k] + wc*c[k] + wd*d[k]) / 6
}

// Filter the scroll target before moving the camera. Bound both speed and the
// distance travelled on a late frame, and brake smoothly when the user reverses.
export function tourProgress() {
  let position = 0, speed = 0
  return {
    get position() { return position },
    advance(target: number, elapsed: number, paused: boolean) {
      const gap = target - position
      const dt = Math.min(elapsed, .05)
      if (paused || Math.abs(gap) < .0005) {
        speed = 0
        position = target
      } else {
        const desired = T.MathUtils.clamp(gap * 5, -.49, .49)
        speed += (desired - speed) * (1 - Math.exp(-20 * dt))
        const delta = speed * dt
        if (delta * gap > 0 && Math.abs(delta) >= Math.abs(gap)) {
          position = target
          speed = 0
        } else position = T.MathUtils.clamp(position + delta, 0, 2)
      }
      return position
    },
  }
}

export function flight(camera: T.PerspectiveCamera, login: boolean) {
  const pose: Shot = [0, 0, 0, 0, 0, 0]
  return (progress: number, orbit: number, w: number, h: number) => {
    const p = T.MathUtils.clamp(progress, 0, 2)
    if (p < 1) sample(build, p, pose)
    else sample(dispatch, p - 1, pose)
    const [x, y, z, yaw, pitch, fov] = pose
    const heading = T.MathUtils.degToRad(yaw)
    // A manual orbit fades before the doorway. Idle movement belongs to the workers.
    const stop = Math.round(p)
    const free = 1 - T.MathUtils.smoothstep(Math.abs(p - stop), 0, .18)
    // Widen each stop slightly and return to the original lens before flying across the city.
    camera.zoom = 1 - .10 * free
    const turn = heading + orbit * free * (stop === 2 ? .12 : .49)
    const radius = stop === 0 ? 6.45 : stop === 1 ? 4.27 : 21.45
    camera.position.set(x + radius * (Math.sin(turn) - Math.sin(heading)), y,
      z + radius * (Math.cos(turn) - Math.cos(heading)))
    camera.rotation.set(-T.MathUtils.degToRad(pitch), turn, 0, 'YXZ')
    const mobile = w < 780
    camera.fov = Math.min(80,2*Math.atan(Math.tan(fov*Math.PI/360) *
      Math.max(1,(mobile ? 1.04 : 1.44) * h/w))*180/Math.PI)
    const center = mobile ? .50 : login ? .45 : .685
    camera.setViewOffset(w,h,(.5-center)*w,0,w,h)
    camera.updateMatrixWorld()
  }
}
