import * as T from 'three'
import { dock, lineX, lineZ, yardZ } from './TourStations'

// Each stop frames a complete model. Span is the width in metres at the
// subject, measured with clearance for the full range of manual rotation.
const stops = [
  { x: lineX, y: 2.16, z: lineZ - 1.28, yaw: 25, pitch: 25, span: 22.5 },
  { x: 0, y: 1.04, z: 5.64, yaw: 22, pitch: 29, span: 19.4 },
  { x: dock - 4, y: 2.45, z: yardZ + 5.5, yaw: 30, pitch: 25, span: 46.5 },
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
        const desired = T.MathUtils.clamp(gap * 7, -.84, .84)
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

export function flight(camera: T.PerspectiveCamera) {
  return (progress: number, orbit: number, w: number, h: number) => {
    const p = T.MathUtils.clamp(progress, 0, 2)
    const i = Math.min(1, Math.floor(p))
    const a = stops[i], b = stops[i+1]
    const t = T.MathUtils.smoothstep(p, i, i+1)
    const mix = (key: keyof typeof a) => T.MathUtils.lerp(a[key], b[key], t)
    // Pull back on the crossing so the incoming model enters before the
    // previous one leaves. Both the lift and turn settle at each stop.
    const crossing = Math.sin(Math.PI * t)
    const yaw = T.MathUtils.degToRad(mix('yaw') + orbit * 10 * (1 - crossing))
    const pitch = T.MathUtils.degToRad(mix('pitch') + 6 * crossing)
    const spacing = Math.hypot(b.x - a.x, b.z - a.z)
    // Leave extra clearance as the nearest corner swings towards the lens.
    const turnMargin = .1 * Math.abs(orbit) * (1 - crossing)
    const span = mix('span') * (1 + turnMargin) + spacing * .94 * crossing
    const distance = span * 1.95
    camera.aspect = w / h
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance * Math.min(1.4, camera.aspect))))
    // Centre the combined silhouette during a crossing between unequal models.
    const offset = (b.span - a.span) * .24 * crossing
    camera.position.set(mix('x') + offset * Math.cos(yaw), mix('y'), mix('z') - offset * Math.sin(yaw))
    camera.rotation.set(-pitch, yaw, 0, 'YXZ')
    camera.translateZ(distance)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
