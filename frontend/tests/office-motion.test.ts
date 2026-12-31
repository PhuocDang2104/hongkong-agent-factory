import { describe, expect, it } from 'vitest'
import { CylinderGeometry, DataTexture, Group, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { disposeScene, Kit, Library } from '../src/plugins/office3d/atomix/Kit'
import { officePlate } from '../src/plugins/office3d/atomix/RoundOffice'
import { towerSection } from '../src/plugins/office3d/atomix/StudioTower'
import { Assets, Instances, robot } from '../src/plugins/office3d/atomix/Assets'
import { flight, tourProgress } from '../src/plugins/office3d/atomix/TourCamera'
import { factoryX, grade } from '../src/plugins/office3d/atomix/Tower'
import { lineX, lineZ, dock } from '../src/plugins/office3d/atomix/TourStations'
import {
  entranceShot,
  entranceHold,
  revealDuration,
  orbitAngle,
  orbitRadius,
  overviewRise,
  entranceRange,
  streetYaw,
} from '../src/plugins/office3d/atomix/Tour'
import { officeWalk } from '../src/plugins/office3d/atomix/Walk'
import { seats } from '../src/plugins/office3d/atomix/Seating'
import {
  assistantAt, benchRows, carpetTop, deskScale, pitch,
  racks, rowEnd, rowPitch, slots, taskLightSlots,
} from '../src/plugins/office3d/atomix/Bays'
import { placeDeskLabel, placeLabel, type LabelBox } from '../src/plugins/office3d/atomix/Labels'
import { rooms } from '../src/plugins/office3d/atomix/Floor'
import { crown, glassLine, lobbyRadius, radialOffset, radius, storey, windowArc } from '../src/plugins/office3d/atomix/TowerProfile'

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

  it('enters and leaves the wider tower through the clear centre of the curved window', () => {
    const camera = new PerspectiveCamera()
    const move = flight(camera, false)
    for (const orbit of [-0.96, 0, 0.89]) {
      let crosses = 0
      let inside = false
      for (let frame = 0; frame <= 1200; frame++) {
        move(frame / 600, orbit, 1440, 900)
        const { x, y, z } = camera.position
        const nowInside = Math.hypot(x, z) < radius
        if (nowInside === inside) continue
        crosses++
        inside = nowInside
        expect(Math.abs(Math.atan2(x, z))).toBeLessThan(windowArc / 7)
        expect(y).toBeGreaterThan(0.5)
        expect(y).toBeLessThan(storey + glassLine - 0.5)
      }
      expect(crosses).toBe(2)
    }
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
  it('keeps both the antenna beacon and entrance in the overview throughout an orbit', () => {
    for (const [w, h] of [
      [1337, 752],
      [374, 725],
      [304, 571],
    ]) {
      const aspect = w / h
      const r = orbitRadius(overviewRise, 1, aspect)
      expect(orbitRadius(0, entranceRange, aspect) - lobbyRadius).toBeCloseTo(27.2, 5)
      const aerial = MathUtils.smoothstep(overviewRise, 0, 1)
      const camera = new PerspectiveCamera(
        MathUtils.lerp(72, 46, aerial) + (w < 680 ? 7 : 0),
        aspect,
        0.552,
        640,
      )
      for (let i = 0; i < 360; i += 15) {
        const a = MathUtils.degToRad(i)
        camera.position.set(r * Math.sin(a), MathUtils.lerp(-79.31, 105, overviewRise), r * Math.cos(a))
        camera.lookAt(0, MathUtils.lerp(-42, -11, overviewRise), 0)
        camera.updateMatrixWorld()
        const tip = new Vector3(0, crown + 16.9 + 3.24 + 15.84 + 0.17, -6.7).project(camera)
        const base = new Vector3(0, grade, 19.38 + radialOffset).project(camera)
        expect(((1 - tip.y) * h) / 2).toBeGreaterThan(12)
        expect(base.y).toBeGreaterThan(-1)
      }
    }
  })

  it('keeps three banks of five with the original slot IDs, centred on the occupied desks', () => {
    expect(slots).toHaveLength(15)
    expect(slots[13].x).toBe(2 * pitch)
    expect(slots.slice(0, 3).map(slot => slot.x)).toEqual([0, pitch, -pitch])
    expect(new Set(slots.map(slot => slot.z))).toEqual(new Set(benchRows))
    expect(benchRows[0] - benchRows[1]).toBeCloseTo(rowPitch)
    expect(benchRows[2] - benchRows[0]).toBeCloseTo(rowPitch)
    for (const z of benchRows) {
      const bank = slots.filter(slot => slot.z === z).sort((a, b) => a.x - b.x)
      expect(bank).toHaveLength(5)
      for (let i = 1; i < bank.length; i++) {
        expect(bank[i].x - bank[i - 1].x).toBeCloseTo(pitch)
        expect(bank[i].x - bank[i - 1].x).toBeGreaterThan(2.04 * deskScale)
      }
    }
    expect(assistantAt.y - carpetTop).toBeCloseTo(0.53352 * deskScale)
    expect(assistantAt.y + 0.841 * assistantAt.size).toBeLessThan(3.13)
  })

  it('keeps both hands just above the keys throughout the typing cycle', () => {
    const art = new Assets(new Map(), new Map(), new DataTexture(), { value: 0 })
    const agent = robot(new Instances(art), slots[0].color, 0, true)
    agent.root.position.z = -0.937
    agent.root.scale.setScalar(1.09)
    const palms = ['Palm L', 'Palm R'].map(name => agent.root.getObjectByName(name)!)
    const centre = new Vector3()
    for (let frame = 0; frame < 60; frame++) {
      agent.pose((frame * Math.PI) / 90, frame > 0)
      for (const hand of palms) {
        hand.getWorldPosition(centre)
        // The keyboard is 83 × 27 cm. Its highest key is 97.35 cm above the floor.
        expect(Math.abs(centre.x)).toBeLessThan(0.415)
        expect(Math.abs(centre.z + 0.302)).toBeLessThan(0.135)
        expect(centre.y - 0.085 * 1.09).toBeGreaterThan(0.9735)
        expect(centre.y).toBeLessThan(1.1)
      }
    }
  })

  it('uses task lights only at occupied seats, including a moved or focused desk', () => {
    expect(taskLightSlots('00000', 'desk-1', '')).toEqual([])
    expect(taskLightSlots('11100', '', '')).toEqual(slots.slice(0, 3))
    expect(taskLightSlots('00101', 'desk-0', '1,4')).toEqual([slots[4], slots[2]])
    expect(taskLightSlots('1'.repeat(15), 'desk-14', '8,12,14').slice(0, 5)).toEqual([
      slots[14],
      slots[8],
      slots[12],
      slots[0],
      slots[1],
    ])
  })

  it('moves a row of desk labels together across the edge without jumping up or down', () => {
    const row = (pan: number) => {
      const placed: LabelBox[] = []
      for (const [x, y, w] of [[150, 90, 116], [278, 103, 176], [22, 77, 144]])
        placed.push(placeDeskLabel({ x: x + pan, y, w, h: 32 }, placed))
      return placed
    }
    const start = row(0)
    expect(start[1].x - start[0].x).toBeGreaterThanOrEqual(146)
    expect(start[0].x - start[2].x).toBeGreaterThanOrEqual(130)
    for (const pan of [-240, -64, 0.5, 20, 115]) {
      row(pan).forEach((label, i) => {
        expect(label.x).toBeCloseTo(start[i].x + pan)
        expect(label.y).toBeCloseTo(start[i].y)
        expect(label.w).toBe(start[i].w)
      })
    }
  })

  it('keeps a name continuous as projected desks move just inside the spacing threshold', () => {
    const first = { x: 100, y: 75, w: 148, h: 32 }
    const near = (x: number) => placeDeskLabel({ ...first, x, y: 87 }, [first])
    const a = near(252.1), b = near(251.9)
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.25)
  })

  it('fits a vacant seat shortcut beside the cabinets at 320 px and hides off-screen anchors', () => {
    const placed: LabelBox[] = []
    for (const [x, y] of [
      [132, 260],
      [173, 254],
      [91, 267],
      [248, 218],
      [264, 265],
      [213, 247],
    ]) {
      const label = placeLabel({ x, y, w: 32, h: 32 }, placed, 304, 571)
      expect(label).toBeDefined()
      for (const other of placed)
        expect(Math.max(Math.abs(other.x - label!.x), Math.abs(other.y - label!.y))).toBeGreaterThanOrEqual(35)
      placed.push(label!)
    }
    expect(placeLabel({ x: -12, y: 233, w: 32, h: 32 }, placed, 304, 571)).toBeUndefined()
  })

  it('seats both slabs on the same straight curtain wall with only a narrow edge trim', () => {
    const tex = new DataTexture()
    const assets = new Assets(new Map(), new Map([['stone', tex], ['stone-n', tex]]), tex, { value: 0 })
    const kit = new Kit(new Library(assets))
    officePlate(kit)
    const slab = kit.group.children.find((o): o is Mesh<CylinderGeometry> =>
      o instanceof Mesh && o.geometry instanceof CylinderGeometry)!
    expect(slab.geometry.parameters.radiusTop).toBeCloseTo(radius + 0.08)
    expect(slab.geometry.parameters.radiusBottom).toBeCloseTo(radius + 0.08)
    const glazing = new MeshBasicMaterial()
    for (const section of ['lower', 'bridge'] as const) {
      const group = towerSection(kit.library, glazing, section)
      const wall = group.children.find((o): o is Mesh => o instanceof Mesh && o.material === glazing)!
      const vertices = wall.geometry.getAttribute('position')
      let maxDeviation = 0
      for (let i = 0; i < vertices.count; i++) {
        const r = Math.hypot(vertices.getX(i), vertices.getZ(i))
        maxDeviation = Math.max(maxDeviation, Math.abs(r - radius))
      }
      expect(maxDeviation).toBeLessThan(0.00001)
      wall.geometry.computeBoundingBox()
      const bounds = wall.geometry.boundingBox!
      expect(bounds.max.y).toBeCloseTo(glassLine)
      if (section === 'bridge') expect(bounds.min.y).toBeCloseTo(glassLine - storey)
      kit.group.add(group)
    }
    disposeScene(kit.group)
    tex.dispose()
  })

  it('keeps the production departments inside the tower glazing', () => {
    const glass = radius - 0.2
    for (const [x, z] of Object.values(rooms)) expect(Math.hypot(x, z) + 5.52).toBeLessThan(glass)
    for (const { x, z, room } of seats) {
      const [cx, cz] = rooms[room]
      expect(Math.hypot(x - cx, z - cz)).toBeLessThan(5.42)
    }
  })

  it('fits the three wider rows and open server banks inside the same tower glazing', () => {
    const glass = radius - 0.2
    for (const z of benchRows) expect(Math.hypot(rowEnd + 0.42, Math.abs(z) + 1.9)).toBeLessThan(glass)
    for (const { x, z } of slots) {
      expect(Math.hypot(Math.abs(x) + 2.1, Math.abs(z) + 2.3)).toBeLessThan(glass)
    }
    for (const rack of racks) {
      const corners = [-1.56, 1.56].flatMap(u => [-1.1, 1.15].map(w =>
        new Vector3(u, 0, w).multiplyScalar(rack.size)
          .applyAxisAngle(new Vector3(0, 1, 0), rack.yaw).add(new Vector3(rack.x, 0, rack.z)),
      ))
      for (const corner of corners) expect(corner.length()).toBeLessThan(glass)
      const west = Math.min(...corners.map(p => p.x))
      const south = Math.max(...corners.map(p => p.z))
      for (const { x, z } of slots) expect(Math.max(west - (x + 2.1), z - 1 - south)).toBeGreaterThan(1)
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
