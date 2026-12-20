import { describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { flight, tourProgress } from '../src/plugins/office3d/atomix/TourCamera'
import { lineX, lineZ, dock, yardZ, road } from '../src/plugins/office3d/atomix/TourStations'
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

  it('passes the tower on each flight and opens the office only on approach', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera)
    for (const p of [.5, 1.5]) {
      expect(move(p, 0, 840, 600)).toEqual({city: 1, cutaway: 0})
      expect(camera.position.y).toBeGreaterThan(40)
      expect(Math.sign(camera.position.x)).toBe(Math.sign(p - 1))
      for (const y of [-82, 33]) {
        const screen = new Vector3(0, y, 0).project(camera)
        expect(Math.abs(screen.x)).toBeLessThan(.3)
        expect(Math.abs(screen.y)).toBeLessThan(.95)
      }
    }
    expect(move(1, 0, 840, 600)).toEqual({city: 0, cutaway: 1})
  })

  it('keeps the camera level and avoids abrupt turns along the route', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera)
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

  it('keeps the platforms and skylines in frame at both ends of the orbit', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera)
    const corners = (x: number, y: number, z: number, w: number, d: number) =>
      [-1, 1].flatMap(i => [-1, 1].map(j => new Vector3(x + i*w/2, y, z + j*d/2)))
    const stops = [
      [...corners(lineX, road-.83, lineZ-1.28, 17, 10.6), ...corners(lineX, road+6.4, lineZ-5.43, 15.6, .66)],
      [[-.83, 7.37], [4.38, 6.78]].flatMap(([y, radius]) => Array.from({ length: 64 }, (_, k) =>
        new Vector3(radius*Math.cos(k*Math.PI/32), y, 5.64 + radius*Math.sin(k*Math.PI/32)))),
      [...corners(dock-4, road-.83, yardZ+5.5, 30, 29), ...corners(dock-4, road+7.25, yardZ-1.45, 23.6, 11.62)],
    ]
    for (const orbit of [-.96, 0, .89]) {
      for (const [chapter, points] of stops.entries()) {
        move(chapter, orbit, 840, 600)
        for (const point of points) {
          const { x, y, z } = point.clone().project(camera)
          expect(Math.max(Math.abs(x), Math.abs(y)), 'chapter ' + chapter).toBeLessThan(.972)
          expect(Math.abs(z)).toBeLessThan(1)
        }
      }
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
