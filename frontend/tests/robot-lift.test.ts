import { describe, expect, it } from 'vitest'
import { DataTexture, PerspectiveCamera, Vector3 } from 'three'
import { Assets, Instances, robot } from '../src/plugins/office3d/atomix/Assets'
import { RobotLift, liftRobot, reactions } from '../src/plugins/office3d/atomix/RobotLift'

describe('3D desk pickup', () => {
  it('chooses a new face once per pickup and holds it through movement and release', () => {
    for (const previous of reactions) {
      const carry = new RobotLift(420, 380, 0, previous)
      const face = carry.sample(300, true, 1200, 720)!.reaction
      expect(reactions).toContain(face)
      expect(face).not.toBe(previous)
      carry.move(660, 450)
      expect(carry.sample(2100, true, 1200, 720)?.reaction).toBe(face)
      carry.release(2200)
      expect(carry.sample(2260, true, 1200, 720)?.reaction).toBe(face)
    }
  })

  it('starts another burst of kicks while the pointer stays still', () => {
    const carry = new RobotLift(420, 380, 0)
    const frame = (ms: number) => carry.sample(ms, true, 1200, 720)!
    const rest = frame(1400)
    const burst = frame(2350)
    expect(rest.kick).toBeLessThan(0.3)
    expect(burst.kick).toBeGreaterThan(0.9)
    expect(burst.x).toBe(rest.x)
    expect(burst.phase).toBeGreaterThan(rest.phase)
  })

  it('kicks at pickup, calms down, leans into a drag and lands', () => {
    const carry = new RobotLift(420, 380, 0)
    const frame = (ms: number) => carry.sample(ms, true, 1200, 720)
    expect(frame(0)?.lift).toBe(0)
    expect(frame(300)).toMatchObject({ lift: 1, kick: 1 })
    expect(frame(1600)!.kick).toBeLessThan(0.3)
    carry.move(620, 380)
    const moving = frame(1650)!
    expect(moving.kick).toBe(1)
    expect(moving.roll).toBeLessThan(0)
    expect(moving.x).toBeGreaterThan(420)
    expect(moving.x).toBeLessThan(620)
    carry.release(1700)
    expect(frame(1820)!.lift).toBeLessThan(1)
    expect(frame(2000)!.land).toBeGreaterThan(0)
    expect(frame(2100)).toBeUndefined()
  })

  it('keeps the head above the pointer on a rotated camera and resets every joint', () => {
    const art = new Assets(new Map(), new Map(), new DataTexture(), { value: 0 })
    const bot = robot(new Instances(art, true), 0x315ee8, 1, true)
    const joints = () => {
      const angles: number[] = []
      bot.root.traverse(part => angles.push(...part.quaternion.toArray(), ...part.scale.toArray()))
      return angles
    }
    bot.pose(0.5, false)
    const seated = joints()
    const carry = new RobotLift(320, 400, 0)
    const pose = carry.sample(300, true, 1000, 700)!
    bot.pose(0.5, false, pose.lift, 0, pose)
    expect(joints()).not.toEqual(seated)
    const camera = new PerspectiveCamera(22, 1000 / 700, 0.5, 640)
    camera.position.set(42, 40, -32)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    liftRobot(bot.root, pose, camera)
    const head = bot.head.getWorldPosition(new Vector3()).project(camera)
    expect(Math.abs((1 + head.x) * 500 - 320)).toBeLessThan(4)
    expect((1 - head.y) * 350).toBeLessThan(350)
    bot.root.quaternion.identity()
    bot.root.scale.setScalar(1)
    bot.pose(0.5, false)
    expect(joints()).toEqual(seated)
    art.dispose()
  })

  it('follows touch without wobble or a landing animation in reduced motion', () => {
    const carry = new RobotLift(100, 350, 0)
    carry.move(210, 415)
    const held = carry.sample(10, false, 374, 725)
    expect(held).toMatchObject({ x: 210, lift: 1, kick: 0, roll: 0 })
    expect(carry.sample(800, false, 374, 725)).toEqual(held)
    carry.release(900)
    expect(carry.sample(900, false, 374, 725)).toBeUndefined()
  })
})
