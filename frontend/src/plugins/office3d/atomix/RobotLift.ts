import { Euler, MathUtils, Quaternion, Vector2, Vector3, type Camera, type Group } from 'three'

const { clamp, smoothstep } = MathUtils

export const reactions = ['startled', 'grumpy', 'teary', 'happy', 'dizzy'] as const
export type Reaction = typeof reactions[number]

// One pickup, from the first intentional drag until the robot settles into its chair.
export class RobotLift {
  readonly reaction: Reaction
  private target = new Vector2()
  private grip = new Vector2()
  private started: number
  private last: number
  private released?: number
  private lean = 0
  private effort = 0

  constructor(x: number, y: number, now: number, previous?: Reaction) {
    const choices = reactions.filter(face => face !== previous)
    this.reaction = choices[Math.floor(Math.random() * choices.length)]
    this.target.set(x, y)
    this.grip.copy(this.target)
    this.started = this.last = now
  }

  move(x: number, y: number) {
    this.target.set(x, y)
  }

  release(now: number) {
    this.released = now
  }

  sample(now: number, motion: boolean, width: number, height: number) {
    const dt = clamp((now - this.last) / 1000, 0, 0.1)
    this.last = now
    const age = Math.max(0, (now - this.started) / 1000)
    const drop = this.released === undefined ? 0 : Math.max(0, (now - this.released) / 1000)
    if (this.released !== undefined && (!motion || drop >= 0.36)) return

    // A short pull on the head leads the heavier body. Renew the kicks on changes of direction.
    const dx = this.target.x - this.grip.x
    const distance = this.target.distanceTo(this.grip)
    this.lean = MathUtils.damp(this.lean, clamp(-dx / 95, -0.48, 0.48), 15, dt)
    this.effort = Math.max(this.effort * Math.exp(-4 * dt), Math.min(1, distance / 30))
    this.grip.lerp(this.target, motion ? 1 - Math.exp(-35 * dt) : 1)
    const rise = motion ? 1 - (1 - clamp(age / 0.22, 0, 1)) ** 3 : 1
    const lift = rise * (1 - smoothstep(drop, 0.01, 0.27))
    // Alternate quick flurries with a breather even when the pointer stops.
    // The same rhythm eases the kicks down in speed as well as amplitude.
    const rhythm = 3.1 * age - 1
    const burst = smoothstep(Math.cos(rhythm), -0.65, 0.95)
    const kick = motion ? 0.25 + 0.75 * Math.max(this.effort, 1 - smoothstep(age, 0.4, 1), burst) : 0
    const phase = motion ? 15 * age + 0.85 * Math.sin(rhythm) : 0
    const roll = motion ? this.lean + 0.23 * kick * Math.sin(phase - 0.5) + 0.1 * Math.sin(5 * age) : 0
    const bob = motion ? 0.14 * Math.sin(Math.PI * clamp(age / 0.32, 0, 1)) + 0.038 * Math.sin(6 * age) : 0
    const land = Math.sin(Math.PI * smoothstep(drop, 0.24, 0.36))
    // Size the pose in screen pixels so a kick stays legible on the full-floor mobile view.
    const unit = clamp(Math.min(width, height * 1.2) * 0.066, 40, 76)
    const x = clamp(this.grip.x, 1.2 * unit, width - 1.2 * unit)
    const y = clamp(this.grip.y - (1.6 + bob) * unit - 24, 0.78 * unit, height - 1.7 * unit)
    return { x, y, unit, width, height, lift, kick, phase, roll, land, reaction: this.reaction }
  }
}

export type LiftPose = NonNullable<ReturnType<RobotLift['sample']>>

const grip = new Vector3()
const pivot = new Vector3()
const tilt = new Euler()
const facing = new Quaternion()

// Project a point just above the pointer onto a plane in front of the furniture.
// Pivot at the head so the feet trail the pointer even when the camera has been rotated.
const defaultGrip = { scale: 1, headY: 1.57 }
export function liftRobot(root: Group, pose: LiftPose, camera: Camera, model = defaultGrip) {
  const { x, y, unit, width, height, lift, roll, kick, phase, land } = pose
  const focal = height * camera.projectionMatrix.elements[5] / 2
  const seatDepth = -grip.copy(root.position).applyMatrix4(camera.matrixWorldInverse).z
  const pixels = unit * model.scale
  const depth = Math.min(seatDepth * 0.65, focal * root.scale.x / pixels)
  const scale = depth * pixels / focal
  const yaw = 0.14 * kick * Math.sin(phase * 0.55)
  facing.setFromEuler(tilt.set(0.18, yaw, roll, 'ZXY')).premultiply(camera.quaternion)
  grip.set((x - width / 2) * depth / focal, (height / 2 - y) * depth / focal, -depth)
    .applyMatrix4(camera.matrixWorld)
    .sub(pivot.set(0, model.headY, 0.04).multiplyScalar(scale).applyQuaternion(facing))
  root.position.lerp(grip, lift)
  root.quaternion.slerp(facing, lift)
  root.scale.setScalar(MathUtils.lerp(root.scale.x, scale, lift))
  root.scale.y *= 1 - 0.09 * land
}
