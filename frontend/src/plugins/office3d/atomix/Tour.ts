// Times use visible seconds, independent of frame rate and asset loading.
export const entranceHold = 2
export const revealDuration = 3.8
export const streetYaw = -12
const orbitSpeed = 3.25
export const entranceRange = 42 / 85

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
