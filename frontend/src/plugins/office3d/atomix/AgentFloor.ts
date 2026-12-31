import * as T from 'three'
import { Instances, type Assets } from './Assets'
import {
  assistantAt, benchRows, carpetTop, deskScale, emptySeat,
  occupiedSeat, planScale, racks, rearBay, rearShift, rowEnd, slots,
} from './Bays'
import { compactGrip, softAssistant } from './AgentModels'
import { liftRobot, type LiftPose } from './RobotLift'
import { robotFace } from './RobotFace'
import { deskIndicators } from './AgentScreens'
import { officePlate } from './RoundOffice'
import { Kit, Library } from './Kit'
import { halfSpan, radialOffset } from './TowerProfile'

export { storey as rise } from './TowerProfile'

function placement(x = 0, y = 0, z = 0, scale = 1, yaw = 0) {
  const object = new T.Object3D()
  object.position.set(x, y, z)
  object.rotation.y = yaw
  object.scale.setScalar(scale)
  return object
}

function fitOut(m: Kit, furniture: Instances) {
  const place = (name: string, target = placement()) =>
    furniture.use(name, target, {}, !name.endsWith('Lit'))
  place('Lounge', placement(0, 0, radialOffset))
  for (const name of ['Oakwall', 'Sign', 'Reception']) place(name, placement(0, 0, -radialOffset))
  place('Review', placement(-rearShift.x, 0, rearShift.z))

  // A nameplate on the table and a fascia on each rack replace the suspended signs.
  function plaque(text: string, y: number, z: number, w: number, h: number) {
    m.box(0, y, z, w, h, 0.13, 0x11375b)
    m.panel('office-' + text, 0, y, z + 0.067, w, h, g => {
      g.fillStyle = '#11375b'
      g.fillRect(0, 0, 512, 288)
      g.fillStyle = '#ecf6ff'
      g.font = 'bold 65px Arial, sans-serif'
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      g.save()
      g.translate(256, 144)
      g.scale(1, (288 / 512) * (w / h))
      g.fillText(text, 0, 2)
      g.restore()
    })
  }
  // The meeting table and four chairs occupy an open platform.
  const room = placement(-rearBay.x, 0, rearBay.z, planScale, Math.PI * 32 / 180)
  room.scale.y = 1.57
  m.at(room.position.x, 0, room.position.z, room.rotation.y, () =>
    plaque('REVIEW', 1.42, 0.016, 1.69, 0.36))
  for (const dx of [-0.413, 0.413]) {
    for (const dz of [-0.639, 0.639]) {
      const chair = placement(dx, 0.078, dz, 0.817, dz < 0 ? Math.PI : 0)
      room.add(chair)
      place('SeatFar', chair)
    }
  }
  for (const { x, z, size, yaw, id } of racks) {
    const bank = placement(x, 0, z, size, yaw)
    bank.scale.y = 1.57
    for (const name of ['Cabin', 'CabinLit']) place(name, bank)
    m.at(x, 0, z, yaw, () => {
      m.shade(0, 0, 3.64 * size, 2.41 * size, 0.014)
      plaque(id === 'runtime' ? 'RUNTIME' : 'DATA', 3.47, 0.113 * size, 1.56 * size, 0.42)
    })
  }
  for (const z of benchRows) {
    // Only lengthen the woven runner. Keep the planters at the ends so
    // all four gaps between adjacent desks stay clear.
    const rug = placement(0, 0, z, planScale)
    rug.scale.x = rowEnd / 5.812
    place('BankRug', rug)
    for (const side of [-1, 1])
      place('BankEnd', placement(side * rowEnd, 0, z + 0.209 * planScale, planScale, side > 0 ? Math.PI : 0))
  }
  for (const side of [-1, 1]) {
    for (const z of [-1, 0, 1]) {
      const x = side * (halfSpan - 2.44)
      const depth = z * 8.2
      if (side > 0 && z === 0) continue
      const size = z === 0 ? 3.53 : 2.87
      place('Planter', placement(x, -0.004 * size, depth, size, side * (z + 1) * 1.13))
      m.shade(x, depth, size * 0.62, size * 0.62)
    }
    // Window seats and paired pots give the new corners a use without
    // changing the desk positions or the agent hit targets.
    place('Planter', placement(side * 18.17, 0, -17.65, 3.3, side * 1.2))
    place('Planter', placement(side * 18.1, 0, 16.74, 3.68, side * 0.68))
    m.shade(side * 18.1, 16.74, 2.35, 2.35)
    m.shade(side * 18.17, -17.65, 2.24, 2.24)
    m.at(side * 14.32, 0, 16.8, 0, () => {
      m.shade(0, 0, 5.3, 1.7)
      for (const leg of [-1.72, 1.72]) m.box(leg, 0.28, 0, 0.15, 0.56, 1.01, 0x223e57)
      m.add('oak', 0, 0.59, 0, 4.7, 0.16, 1.18, 0xe4d3b6)
      for (const seat of [-1, 0, 1]) m.soft(seat * 1.41, 0.77, 0, 1.37, 0.22, 1.14, 0x709bbe)
    })
    m.shade(side * 7.53, 12.09 + radialOffset, 6.34, 3.86, 0.054)
    m.shade(side * 5.60, 12.51 + radialOffset, 2.24, 2.24, 0.054)
  }
  m.shade(0, -12.56 - radialOffset, 9.22, 2.76)
}

export function agentFloor(art: Assets) {
  const m = new Kit(new Library(art))
  const furniture = new Instances(art)
  const crew = new Instances(art, true)
  officePlate(m)
  fitOut(m, furniture)

  const stations = slots.map(({ x, z, color }, index) => {
    const table = placement(x, carpetTop, z, deskScale)
    const chair = placement(x, carpetTop, z, deskScale)
    const near = [furniture.use('Bench', table), furniture.use('Seat', chair)]
    const far = [furniture.use('BenchFar', table.clone()), furniture.use('SeatFar', chair.clone())]
    furniture.use('BenchLit', table, {}, false)
    // Keep the hollow mug and the inset liquid at full detail at both distances.
    const cup = table.clone()
    furniture.use('Mug', cup)
    furniture.use('Drink', cup)

    m.shade(x, z, 5.49, 2.95, carpetTop + 0.007)
    for (const side of [-1, 1]) m.shade(x + side * 1.678, z, 0.59, 2.03, carpetTop + 0.009)
    const tint = new T.Color(color)
    const agent = softAssistant(crew, tint, index)
    function positionChair(staffed: boolean) {
      const pose = staffed ? occupiedSeat : emptySeat
      for (const seat of [near[1], far[1]]) {
        seat.position.set(x + pose.x, carpetTop, z + pose.z)
        seat.rotation.y = pose.yaw
        seat.updateMatrixWorld()
      }
    }
    return { near, far, agent, tint, positionChair }
  })
  const group = m.build('Agents')
  furniture.addTo(group)
  crew.addTo(group)
  const showFace = robotFace(group)
  const indicators = deskIndicators(group, m.library)
  const routes = slots.map(({ color }) => {
    const surface = new T.MeshBasicMaterial({ color, toneMapped: false })
    const cable = new T.Mesh(new T.BufferGeometry(), surface)
    const tip = new T.Mesh(new T.ConeGeometry(0.14, 0.42, 12), surface)
    const pulse = new T.Mesh(new T.SphereGeometry(0.105, 12, 8),
      new T.MeshBasicMaterial({ color: 0x5affed, toneMapped: false }))
    group.add(cable, tip, pulse)
    return { cable, tip, pulse, curve: new T.QuadraticBezierCurve3() }
  })
  // Match the 2D robot shell. All coloured parts share this mutable tint,
  // so changing seats doesn't require rebuilding the meshes.
  function setHues(hues: (number | undefined)[]) {
    hues.forEach((hue, i) => {
      if (hue === undefined) return
      const tint = stations[i].tint.setHSL(hue / 360, 0.91, 0.55, T.SRGBColorSpace)
      routes[i].cable.material.color.copy(tint)
    })
  }
  let seating: string | undefined
  let previous: string | undefined
  function connect(links: string) {
    const targets = links ? links.split(',').map(Number) : []
    routes.forEach(({ cable, tip, curve }, i) => {
      const goal = slots[targets[i]]
      cable.visible = tip.visible = !!goal
      if (!goal) return
      const from = slots[i]
      curve.v0.set(from.x + assistantAt.x, 2.09, from.z + assistantAt.z)
      curve.v2.set(goal.x + assistantAt.x, 2.09, goal.z + assistantAt.z)
      curve.v1.lerpVectors(curve.v0, curve.v2, 0.5)
      curve.v1.y = 5.36
      curve.updateArcLengths()
      cable.geometry.dispose()
      cable.geometry = new T.TubeGeometry(curve, 36, 0.035, 6, false)
      tip.position.copy(curve.getPoint(0.84))
      tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), curve.getTangent(0.84))
    })
    previous = links
  }
  function update(camera: T.Camera, seconds: number, occupied: string, active: number[], links: string,
    held?: LiftPose & { slot: number }) {
    if (links !== previous) connect(links)
    if (seating !== occupied) {
      stations.forEach(({ positionChair }, i) => positionChair(occupied[i] === '1'))
      seating = occupied
      indicators(occupied)
    }
    routes.forEach(({ cable, curve, pulse }, i) => {
      pulse.visible = cable.visible && active.includes(i)
      if (pulse.visible) curve.getPoint((seconds * 0.64) % 1, pulse.position)
    })
    let heldHead: T.Group | undefined
    stations.forEach(({ near, far, agent }, i) => {
      // The overview uses the same silhouettes without the individual keycaps
      // and chair mesh threads. The close shot restores them one desk at a time.
      const detail = near[0].position.distanceToSquared(camera.position) < 18 ** 2
      for (const item of near) item.visible = detail
      for (const item of far) item.visible = !detail
      const seated = occupied[i] === '1'
      const pickup = held?.slot === i ? held : undefined
      const head = agent.pose(seated, active.includes(i), seconds, pickup)
      if (head) heldHead = head
      if (!seated) return
      const { x, z } = slots[i]
      agent.root.position.set(x + assistantAt.x, assistantAt.y, z + assistantAt.z)
      agent.root.scale.setScalar(assistantAt.size)
      agent.root.rotation.set(0, assistantAt.yaw, 0)
      if (pickup) liftRobot(agent.root, pickup, camera, compactGrip)
    })
    crew.tick(camera)
    showFace(heldHead, held?.reaction)
    furniture.tick(camera, occupied)
  }
  return { group, update, setHues }
}
