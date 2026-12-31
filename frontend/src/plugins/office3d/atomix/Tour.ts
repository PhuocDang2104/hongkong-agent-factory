import { radialOffset } from './TowerProfile'

// Times use visible seconds, independent of frame rate and asset loading.
export const entranceHold = 2
export const revealDuration = 3.8
// Login skips the long street pause and gives the inward leg time to settle.
export const arrivalReveal = 1.95
export const agentsFlight = 2.3
export const streetYaw = -31
export const overviewRise = 0.71
const orbitSpeed = 3.25
export const entranceRange = (42 + radialOffset) / 85

const smooth = (x: number) => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

// Leave the street-level entrance untouched. As the roof comes into view the
// wide camera needs a little headroom. Portrait already has a wider vertical FOV.
export function orbitRadius(rise: number, range: number, aspect: number) {
  const aerial = smooth(rise)
  const margin = 0.167 * smooth((rise - 0.18) / (overviewRise - 0.18)) * smooth((aspect - 0.6) / 0.6)
  return Math.max(34, (85 + (154 - 85) * aerial) * range * (1 + margin))
}

export function entranceShot(seconds: number) {
  const u = Math.max(0, Math.min(1, (seconds - entranceHold) / revealDuration))
  const blend = u * u * u * (10 + u * (6 * u - 15))
  return {
    stage: seconds < entranceHold ? 'entrance' : u < 1 ? 'reveal' : 'orbit',
    range: entranceRange + (1 - entranceRange) * blend,
    yaw: streetYaw * blend,
    close: 1 - blend,
  } as const
}

// Start slowly after the reveal or an interaction, then continue at constant angular speed.
export function orbitAngle(seconds: number) {
  const t = Math.max(0, seconds)
  return orbitSpeed * (t < 1 ? t * t * 0.5 : t - 0.5)
}
