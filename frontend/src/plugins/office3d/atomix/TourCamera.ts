import * as T from 'three'
import { dock, lineX, lineZ, road, yardZ } from './TourStations'

// Each stop frames a complete model. Span is the width in metres at the
// subject, measured with clearance for the full range of manual rotation.
const stops = [
  { x: lineX, y: road + 2.16, z: lineZ - 1.28, yaw: 25, pitch: 25, span: 22.5 },
  { x: 0, y: 1.04, z: 5.64, yaw: 22, pitch: 29, span: 19.4 },
  { x: dock - 4, y: road + 2.45, z: yardZ + 5.5, yaw: 30, pitch: 25, span: 46.5 },
]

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
        const desired = T.MathUtils.clamp(gap * 7, -.56, .56)
        speed += (desired - speed) * (1 - Math.exp(-20 * dt))
        const delta = T.MathUtils.clamp(speed * dt, -.024, .024)
        if (delta * gap > 0 && Math.abs(delta) >= Math.abs(gap)) {
          position = target
          speed = 0
        } else position = T.MathUtils.clamp(position + delta, 0, 2)
      }
      return position
    },
  }
}

// Each leg shares the tower as its high point. The outbound flight sees the
// skyline from the opposite bank of buildings, even when scrolling backwards.
export function flight(camera: T.PerspectiveCamera) {
  return (progress: number, orbit: number, w: number, h: number) => {
    const p = T.MathUtils.clamp(progress, 0, 2)
    const stop = Math.round(p)
    const model = stops[stop]
    const u = Math.abs(p - stop)
    const east = p > 1
    const side = east ? 1 : -1
    const lift = T.MathUtils.smoothstep(u, 0, .47)
    const city = T.MathUtils.smoothstep(u, .022, .18)
    const mix = (from: number, to: number) => T.MathUtils.lerp(from, to, lift)
    const yaw = T.MathUtils.degToRad(mix(model.yaw + orbit * 10, side * (east ? 32 : 25) + orbit * 6))
    const pitch = T.MathUtils.degToRad(mix(model.pitch, east ? 32 : 23) + 8 * Math.sin(Math.PI * lift))
    const span = mix(model.span * (1 + .1 * Math.abs(orbit)), east ? 208 : 191)
    const distance = span * mix(1.95, 1.03)
    camera.aspect = w / h
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance * Math.min(1.4, camera.aspect))))
    // Rise over the low foreground blocks before tracking across the avenue.
    const track = T.MathUtils.smoothstep(u, .08, .47)
    camera.position.set(T.MathUtils.lerp(model.x, side * 9, track), mix(model.y, -21), mix(model.z, 0))
    camera.rotation.set(-pitch, yaw, 0, 'YXZ')
    camera.translateZ(distance)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const cutaway = 1 - T.MathUtils.smoothstep(Math.abs(p - 1), .09, .28)
    return { city, cutaway }
  }
}
