import { readFileSync } from 'node:fs'
import { Box3, DataTexture, Group, InstancedMesh, Matrix4, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { agentMeshes, compactGrip, softAssistant } from '../src/plugins/office3d/atomix/AgentModels'
import { liftRobot, RobotLift } from '../src/plugins/office3d/atomix/RobotLift'
import { Assets, Instances } from '../src/plugins/office3d/atomix/Assets'
import {
  assistantAt, carpetTop, deskScale, emptySeat, occupiedSeat, pitch, planScale, rowEnd, rowPitch,
} from '../src/plugins/office3d/atomix/Bays'

async function model() {
  const buffer = readFileSync('src/plugins/office3d/atomix/AgentOffice.glb')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(Uint8Array.from(buffer).buffer, '')
  return agentMeshes(scene)
}

describe('Agents workstation', () => {
  it('reuses static instance buffers until seating, projection or camera changes', async () => {
    const art = new Assets(await model(), new Map(), new DataTexture(), { value: 0 })
    const furniture = new Instances(art)
    const seat = furniture.use('Seat', new Group())
    const group = new Group()
    furniture.addTo(group)
    const mesh = group.children[0] as InstancedMesh
    const camera = new PerspectiveCamera(45, 1, 0.01, 50)
    camera.position.z = 5
    camera.updateMatrixWorld()
    const tick = (layout: string) => {
      furniture.tick(camera, layout)
      return mesh.instanceMatrix.version
    }
    const initial = tick('occupied')
    expect(mesh.count).toBe(1)
    expect(tick('occupied')).toBe(initial)
    seat.visible = false
    expect(tick('empty')).toBe(initial + 1)
    expect(mesh.count).toBe(0)
    seat.visible = true
    expect(tick('occupied')).toBe(initial + 2)
    camera.aspect = 2
    camera.updateProjectionMatrix()
    expect(tick('occupied')).toBe(initial + 3)
    camera.position.x = 100
    camera.updateMatrixWorld()
    expect(tick('occupied')).toBe(initial + 4)
    expect(mesh.count).toBe(0)
    art.dispose()
  })

  it('keeps the seated assistant on the cushion at both levels of detail', async () => {
    const meshes = await model()
    for (const key of ['Bench', 'Seat']) {
      const close = meshes.get(key)!
      const distant = meshes.get(key + 'Far')!
      expect(distant.geometry.index!.count).toBeLessThan(close.geometry.index!.count / 2)
      const detailed = new Box3().setFromObject(close)
      const simplified = new Box3().setFromObject(distant)
      expect(Math.abs(detailed.min.y)).toBeLessThan(0.002)
      expect(detailed.max.distanceTo(simplified.max)).toBeLessThan(0.05)
      expect(detailed.min.distanceTo(simplified.min)).toBeLessThan(0.05)
    }
    const root = new Vector3(assistantAt.x, assistantAt.y - carpetTop, assistantAt.z)
    const offset = root.sub(new Vector3(occupiedSeat.x, 0, occupiedSeat.z))
      .applyAxisAngle(new Vector3(0, 1, 0), -occupiedSeat.yaw).divideScalar(deskScale)
    expect(offset.x).toBeCloseTo(0)
    expect(assistantAt.yaw - occupiedSeat.yaw).toBeCloseTo(Math.PI)
    for (const key of ['Seat', 'SeatFar']) {
      const cushion = meshes.get(key)!
      for (const x of [-0.098, 0.098]) {
        const down = new Raycaster(new Vector3(x, 0.62, offset.z), new Vector3(0, -1, 0))
        const top = down.intersectObject(cushion)[0].point.y
        expect(offset.y - top).toBeGreaterThanOrEqual(-0.00002)
        expect(offset.y - top).toBeLessThan(0.0001)
      }
    }
    expect(assistantAt.size / deskScale).toBeCloseTo(0.832)
    for (const name of ['Body', 'BootL', 'BootR', 'Wave', 'Arm']) expect(meshes.has(name)).toBe(true)
    for (const name of ['Lap', 'HandL', 'HandR']) expect(meshes.has(name)).toBe(false)
  })

  it('keeps a clear aisle between actual desks, chair backs and neighbouring rows', async () => {
    const meshes = await model()
    const bounds = (key: string) => new Box3().setFromObject(meshes.get(key)!)
    const rug = bounds('BankRug')
    const planter = bounds('BankEnd')
    expect(rug.max.y * planScale).toBeCloseTo(carpetTop, 4)
    expect(rowPitch - (rug.max.z - rug.min.z) * planScale).toBeGreaterThan(3.3)
    for (const lod of ['', 'Far']) {
      const table = bounds('Bench' + lod)
      expect(pitch - (table.max.x - table.min.x) * deskScale).toBeGreaterThan(1.65)
      const endGap = rowEnd - 2 * pitch - table.max.x * deskScale
      expect(endGap - Math.max(-planter.min.x, planter.max.x) * planScale).toBeGreaterThan(0.25)
      for (const seat of [occupiedSeat, emptySeat]) {
        const chair = bounds('Seat' + lod).applyMatrix4(new Matrix4().makeRotationY(seat.yaw))
        const back = seat.z + chair.max.z * deskScale
        expect(rowPitch + table.min.z * deskScale - back).toBeGreaterThan(4.4)
      }
    }
  })

  it('keeps the meeting table and racks open with no suspended glazing', async () => {
    const meshes = await model()
    for (const key of ['Review', 'Cabin', 'Lounge', 'BankRug', 'BankEnd', 'Sign', 'Reception']) {
      expect(meshes.get(key)?.isMesh).toBe(true)
    }
    expect([...meshes.keys()].filter(name => name.endsWith('Glass'))).toEqual([])
    expect(new Box3().setFromObject(meshes.get('Review')!).max.y).toBeLessThan(1.25)
    expect(new Box3().setFromObject(meshes.get('Cabin')!).max.y).toBeLessThan(2.08)
  })

  it('keeps the drink inside an open ceramic mug with space below its rim', async () => {
    const meshes = await model()
    const mug = meshes.get('Mug')!
    const liquid = meshes.get('Drink')!
    const outer = new Box3().setFromObject(mug)
    const fill = new Box3().setFromObject(liquid)
    expect(outer.max.y - fill.max.y).toBeGreaterThan(0.012)
    expect(fill.min.y - outer.min.y).toBeGreaterThan(0.02)
    // A solid cap would obscure the surface when viewed through the mouth.
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10
      const origin = new Vector3(0.688 + Math.cos(a) * 0.031, 1, -0.054 + Math.sin(a) * 0.031)
      const ray = new Raycaster(origin, new Vector3(0, -1, 0))
      const surface = ray.intersectObject(liquid)[0].point.y
      expect(surface).toBeGreaterThan(fill.max.y - 0.002)
      expect(ray.intersectObject(mug)[0].point.y).toBeLessThan(surface - 0.05)
    }
    // Check the actual inner wall at every sampled liquid height.
    const pos = liquid.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const center = new Vector3(0.688, pos.getY(i), -0.054)
      const delta = new Vector3().fromBufferAttribute(pos, i).sub(center)
      if (delta.length() < 0.001) continue
      const wall = new Raycaster(center, delta.clone().normalize()).intersectObject(mug)[0]
      expect(wall.distance - delta.length()).toBeGreaterThan(0.0003)
    }
  })

  it('gently bobs the compact robot while the feet and body stay on the seat', async () => {
    const art = new Assets(await model(), new Map(), new DataTexture(), { value: 0 })
    const crew = new Instances(art, true)
    const { root, pose } = softAssistant(crew, 0x315ee8, 0)
    root.position.set(assistantAt.x, assistantAt.y - carpetTop, assistantAt.z).divideScalar(deskScale)
    root.rotation.y = assistantAt.yaw
    root.scale.setScalar(assistantAt.size / deskScale)
    const group = new Group()
    const camera = new PerspectiveCamera(45, 1, 0.01, 50)
    camera.position.set(0, 1, 5)
    camera.updateMatrixWorld()
    crew.addTo(group)
    const parts = new Map((group.children as InstancedMesh[]).map(part => [part.name.replace('Agents / ', ''), part]))
    const matrix = (name: string) => {
      const m = new Matrix4()
      parts.get(name)!.getMatrixAt(0, m)
      return m
    }
    const bounds = (name: string) => parts.get(name)!.geometry.boundingBox!.clone().applyMatrix4(matrix(name))
    const cushion = root.position.y
    for (const active of [false, true]) {
      pose(true, active, 0)
      crew.tick(camera)
      const feet = [matrix('BootL'), matrix('BootR')]
      const rest = matrix('Head')
      const heights: number[] = []
      for (let i = 1; i <= 126; i++) {
        pose(true, active, i / 30)
        crew.tick(camera)
        expect([matrix('BootL'), matrix('BootR')]).toEqual(feet)
        for (const name of ['BootL', 'BootR']) expect(bounds(name).min.y).toBeCloseTo(cushion, 5)
        expect(bounds('Body').min.y).toBeCloseTo(cushion, 5)
        // Both hands stay on the chair side of the front edge of the desk.
        for (const name of ['Arm', 'Wave']) expect(bounds(name).min.z).toBeGreaterThan(0.433)
        const head = matrix('Head')
        expect(head.getMaxScaleOnAxis()).toBeCloseTo(assistantAt.size / deskScale)
        heights.push(head.elements[13])
      }
      const travel = Math.max(...heights) - Math.min(...heights)
      expect(travel).toBeGreaterThan(0.016)
      expect(travel).toBeLessThan(0.035)
      pose(true, active, 0)
      crew.tick(camera)
      expect(matrix('Head')).toEqual(rest)
    }
  })

  it('kicks opposite feet and alternates the hands without moving the held pointer', async () => {
    const meshes = await model()
    const art = new Assets(meshes, new Map(), new DataTexture(), { value: 0 })
    const crew = new Instances(art, true)
    const bot = softAssistant(crew, 0x315ee8, 0)
    const group = new Group()
    const camera = new PerspectiveCamera(45, 1, 0.01, 50)
    camera.position.z = 5
    camera.updateMatrixWorld()
    crew.addTo(group)
    const held = new RobotLift(320, 400, 0).sample(300, true, 1000, 700)!
    function height(name: string, point: Vector3, phase: number) {
      bot.pose(true, false, 0, { ...held, phase })
      crew.tick(camera)
      const mesh = group.getObjectByName('Agents / ' + name) as InstancedMesh
      const matrix = new Matrix4()
      mesh.getMatrixAt(0, matrix)
      return point.clone().applyMatrix4(matrix).y
    }
    const swing = (name: string, point: Vector3) =>
      height(name, point, Math.PI / 2) - height(name, point, -Math.PI / 2)
    for (const [name, sign] of [['BootL', -1], ['BootR', 1]] as const) {
      const geometry = meshes.get(name)!.geometry
      const positions = geometry.getAttribute('position')
      expect(geometry.index!.count).toBeGreaterThan(0)
      expect(geometry.index!.array.every(i => sign * positions.getX(i) > 0)).toBe(true)
      expect(sign * swing(name, new Vector3(sign * 0.1, 0.06, 0.15))).toBeLessThan(-0.15)
    }
    expect(swing('Wave', new Vector3(-0.30, 0.40, 0.09))).toBeLessThan(-0.1)
    expect(swing('Arm', new Vector3(0.19, 0.14, 0.14))).toBeGreaterThan(0.1)
    art.dispose()
  })

  it('keeps the compact head above the pointer and resets the limbs after a drop', async () => {
    const art = new Assets(await model(), new Map(), new DataTexture(), { value: 0 })
    const bot = softAssistant(new Instances(art, true), 0x315ee8, 0)
    const camera = new PerspectiveCamera(22, 1000 / 700, 0.5, 640)
    camera.position.set(42, 40, -32)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    bot.root.position.set(assistantAt.x, assistantAt.y, assistantAt.z)
    bot.root.rotation.y = assistantAt.yaw
    bot.root.scale.setScalar(assistantAt.size)
    const joints = () => {
      const values: number[] = []
      for (const child of bot.root.children) child.traverse(joint => {
        values.push(...joint.position.toArray(), ...joint.quaternion.toArray(), ...joint.scale.toArray())
      })
      return values
    }
    bot.pose(true, false, 0)
    const still = joints()
    const carry = new RobotLift(320, 400, 0)
    const held = carry.sample(300, true, 1000, 700)!
    bot.pose(true, false, 0, held)
    expect(joints()).not.toEqual(still)
    liftRobot(bot.root, held, camera, compactGrip)
    const projected = bot.root.localToWorld(new Vector3(0, compactGrip.headY, 0.04)).project(camera)
    expect((1 + projected.x) * 500).toBeCloseTo(held.x)
    expect((1 - projected.y) * 350).toBeCloseTo(held.y)
    carry.release(400)
    bot.pose(true, false, 0, carry.sample(800, true, 1000, 700))
    expect(joints()).toEqual(still)
    art.dispose()
  })

  it('replaces only the lifted face and restores the normal eyes and smile on landing', async () => {
    const art = new Assets(await model(), new Map(), new DataTexture(), { value: 0 })
    const crew = new Instances(art, true)
    const bot = softAssistant(crew, 0x315ee8, 0)
    const other = softAssistant(crew, 0x008b80, 1)
    const camera = new PerspectiveCamera(45, 1, 0.01, 50)
    camera.position.z = 5
    camera.updateMatrixWorld()
    const group = new Group()
    crew.addTo(group)
    other.pose(true, false, 0)
    const carry = new RobotLift(320, 400, 0)
    for (const [ms, lifted] of [[0, false], [300, true], [560, false]] as const) {
      if (ms === 560) carry.release(300)
      const head = bot.pose(true, false, 0, carry.sample(ms, true, 1000, 700))
      expect(!!head).toBe(lifted)
      crew.tick(camera)
      for (const name of ['EyesL', 'EyesR', 'Face']) {
        const mesh = group.getObjectByName('Agents / ' + name) as InstancedMesh
        expect(mesh.count).toBe(lifted ? 1 : 2)
      }
    }
    art.dispose()
  })

  it('renders one complete animated robot per occupant and hides every part when a desk is vacated', async () => {
    const art = new Assets(await model(), new Map(), new DataTexture(), { value: 0 })
    const crew = new Instances(art, true)
    const first = softAssistant(crew, 0x315ee8, 0)
    const next = softAssistant(crew, 0x008b80, 1)
    next.root.position.x = 1
    const group = new Group()
    const camera = new PerspectiveCamera(45, 1, 0.01, 50)
    camera.position.set(0, 0.42, 5)
    camera.updateMatrixWorld()
    crew.addTo(group)
    const parts = group.children as InstancedMesh[]
    expect(parts.length).toBeGreaterThan(8)
    const pose = (a: boolean, b: boolean, time: number) => {
      first.pose(a, true, time)
      next.pose(b, false, time)
      crew.tick(camera)
      for (const mesh of parts) expect(mesh.count).toBe(Number(a) + Number(b))
      return parts.map(mesh => [...mesh.instanceMatrix.array.slice(0, 16)])
    }
    const still = pose(true, false, 0)
    expect(pose(true, false, 1.5)).not.toEqual(still)
    expect(pose(true, false, 0)).toEqual(still)
    pose(true, true, 0)
    const occupied = parts.map(mesh => [...mesh.instanceMatrix.array.slice(16, 32)])
    expect(pose(false, true, 0)).toEqual(occupied)
    pose(false, false, 0)
  })
})
