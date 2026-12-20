import { describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera } from 'three'
import { flight, tourProgress } from '../src/plugins/office3d/atomix/TourCamera'
import { factoryX, grade } from '../src/plugins/office3d/atomix/Tower'
import { lineX, lineZ, dock } from '../src/plugins/office3d/atomix/TourStations'
import {
  entranceShot,
  entranceHold,
  revealDuration,
  orbitAngle,
  streetYaw,
} from '../src/plugins/office3d/atomix/Tour'
import { officeWalk } from '../src/plugins/office3d/atomix/Walk'
import { seats } from '../src/plugins/office3d/atomix/Seating'
import { racks, slots } from '../src/plugins/office3d/atomix/Bays'
import { rooms } from '../src/plugins/office3d/atomix/Floor'
import { radius } from '../src/plugins/office3d/atomix/TowerProfile'

describe('Landing tour', () => {
  it('brakes without overshooting, even after a long frame or a direction change', () => {
    for (const fps of [30, 60, 120]) {
      const motion = tourProgress()
      const dt = 1 / fps
      for (let i = 0; i < fps; i++) motion.advance(2, dt, false)
      const before = motion.position
      expect(before).toBeGreaterThan(.4)
      expect(motion.advance(2, 1, false) - before).toBeLessThan(.025)
      const turn = motion.advance(0, dt, false)
      expect(turn).toBeGreaterThan(before)
      for (let i = 0; i < fps * 3; i++) motion.advance(0, dt, false)
      expect(motion.position).toBe(0)
      for (let i = 0; i < fps * 3; i++) expect(motion.advance(1, dt, false)).toBeLessThanOrEqual(1)
      expect(motion.position).toBe(1)
      expect(motion.advance(2, dt, true)).toBe(2)
    }
  })

  it('keeps the camera level and avoids abrupt turns along the route', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera, false)
    move(0, 0, 1440, 900)
    const previous = camera.quaternion.clone()
    let peakTurn = 0
    for (let frame = 1; frame <= 480; frame++) {
      move(frame / 240, 0, 1440, 900)
      peakTurn = Math.max(peakTurn, camera.quaternion.angleTo(previous))
      expect(camera.rotation.z).toBe(0)
      previous.copy(camera.quaternion)
    }
    expect(peakTurn).toBeLessThan(Math.PI / 180)
  })

  it('starts inside the west plant, clears the shutter and returns outside the shipping bays', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera, false)
    expect(factoryX).toBe(-104)
    for (const orbit of [-0.96, 0, 0.89]) {
      move(0, orbit, 1440, 900)
      expect(camera.position.z).toBeGreaterThan(lineZ)
      expect(camera.position.z).toBeLessThan(4)
      let crossed = false
      for (let frame = 1; frame <= 120; frame++) {
        move(frame / 600, orbit, 1440, 900)
        const { x, y, z } = camera.position
        if (z < 3.6 || z > 4.55) continue
        expect(Math.abs(x - lineX)).toBeLessThan(5)
        expect(y - grade).toBeLessThan(4.3)
        crossed = true
      }
      expect(crossed).toBe(true)
      move(1, orbit, 1440, 900)
      expect(Math.abs(camera.position.x)).toBeLessThan(7)
      expect(camera.position.z).toBeLessThan(12.35)
      move(2, orbit, 1440, 900)
      expect(Math.abs(camera.position.x - dock)).toBeLessThan(20)
      expect(camera.position.z).toBeGreaterThan(16)
      expect(camera.position.y - grade).toBeGreaterThan(7)
    }
  })
})

describe('Building tour', () => {
  it('holds the entrance for two seconds, then pulls back to the original street view', () => {
    expect(entranceHold).toBe(2)
    expect(entranceShot(0)).toEqual(entranceShot(1.999))
    expect(entranceShot(0).yaw).toBeCloseTo(0)
    const half = entranceShot(entranceHold + revealDuration / 2)
    expect(half.stage).toBe('reveal')
    expect(half.range).toBeGreaterThan(entranceShot(0).range)
    expect(half.range).toBeLessThan(1)
    expect(entranceShot(entranceHold + revealDuration)).toMatchObject({
      stage: 'orbit',
      range: 1,
      yaw: streetYaw,
    })
    expect(orbitAngle(0)).toBe(0)
    expect(orbitAngle(120)).toBeGreaterThan(360)
  })
  it('fits all departments, cabinets, desks and their shelves inside the circular glazing', () => {
    const glass = radius - 0.2
    for (const [x, z] of Object.values(rooms)) expect(Math.hypot(x, z) + 5.52).toBeLessThan(glass)
    for (const { x, z, room } of seats) {
      const [cx, cz] = rooms[room]
      expect(Math.hypot(x - cx, z - cz)).toBeLessThan(5.42)
    }
    for (const { x, z } of racks) {
      expect(Math.hypot(Math.abs(x) + 2.32, Math.abs(z) + 1.22)).toBeLessThan(glass)
    }
    for (const [i, { x, z }] of slots.entries()) {
      expect(Math.hypot(Math.abs(x) + 2.41, Math.abs(z - 2.44) + 0.27)).toBeLessThan(glass)
      expect(Math.hypot(x, z - 0.37) + 2.66).toBeLessThan(glass)
      for (const other of slots.slice(i + 1)) {
        expect(Math.hypot(x - other.x, z - other.z)).toBeGreaterThan(2 * 2.66)
      }
    }
  })
  it('keeps each agent on the floor, returns to its own chair and respects reduced motion', () => {
    for (const [i, s] of seats.entries()) {
      const root = new Group()
      root.position.set(s.x, 0, s.z - (s.room === 'architecture' ? 1.33 : 0.937))
      const start = root.position.clone()
      const walk = officeWalk({ root, head: new Group(), pose: () => {} }, s.id, i)
      const last = root.position.clone()
      let distance = 0
      let atDesk = false
      for (let frame = 0; frame < 1300; frame++) {
        const moving = walk(0.05, frame * 0.05, false, true)
        if (!moving) atDesk = true
        if (frame > 0) expect(root.position.distanceTo(last)).toBeLessThan(0.2)
        last.copy(root.position)
        distance = Math.max(distance, root.position.distanceTo(start))
        expect(Math.hypot(root.position.x, root.position.z) + 0.44).toBeLessThan(radius - 0.2)
      }
      expect(distance).toBeGreaterThan(2)
      expect(atDesk).toBe(true)
      expect(walk(0.05, 0, false, false)).toBe(false)
      expect(start.distanceTo(root.position)).toBe(0)
    }
  })
})
