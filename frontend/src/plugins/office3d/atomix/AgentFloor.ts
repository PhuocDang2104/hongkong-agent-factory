import * as T from 'three'
import { Instances, robot, type Assets } from './Assets'
import { racks, slots } from './Bays'
import { liftRobot, type LiftPose } from './RobotLift'
import { arc, carpets, featureWall, officePlate, pendant } from './RoundOffice'
import { desk, plant, screen, servers, shelf } from './Furniture'
import { Kit, Library, frame, cream, ink, oak } from './Kit'

export { storey as rise } from './TowerProfile'

export function agentFloor(art: Assets, glazing: T.Material) {
  const library = new Library(art)
  const m = new Kit(library)
  const rails = new Kit(library)
  const crew = new Instances(art, true)
  officePlate(m, glazing)
  featureWall(m, 'AGENTS')
  for (const sign of [-1, 1]) {
    m.at(8.95 * sign, 0, -13.96, -sign * 0.57, () => {
      shelf(m, 0, 0, 0, 5.25)
      screen(m, 0, 0, 1.12, 3.58, sign === 1 ? 3 : 2)
      plant(m, -sign * 3.38, 0, 1.58)
    })
    // Inlaid strips mark the clear paths between each crescent of desks.
    m.at(0, 0, 24.85 * sign, sign > 0 ? 0 : Math.PI, () => {
      arc(m, 30, -0.39, 0.78, 36, (w, i) => {
        m.box(0, 0.003, 0, w + 0.004, 0.008, 0.082, 0x638fb2)
        if (i % 2) m.add('glow', 0, 0.009, 0, 0.23, 0.005, 0.055, 0xa0edff)
      })
    })
  }
  arc(m, 16.98, Math.PI - 0.96, 1.92, 20, (width, i) => {
    m.soft(0, 0.36, 0, width, 0.72, 0.863, 0xf5f2ed)
    m.add('oak', 0, 0.745, 0, width, 0.082, 0.783, oak)
    if (i % 5 < 3) {
      plant(m, -0.38, 0, 0.62, 0.79)
      plant(m, 0.38, 0, 0.49, 0.79)
    } else m.soft(0, 0.822, 0, width - 0.026, 0.115, 0.74, 0x638fb2)
  })

  // Both service cabinets remain accessible on the east side of the floor.
  for (const { x, z, id } of racks) {
    const accent = id === 'database' ? 0x44ead3 : 0x68afff
    m.add('pane', 11.62, 1.42, z, 0.061, 2.84, 5.48, 0x71bce1)
    m.box(11.62, 2.86, z, 0.103, 0.069, 5.5, frame)
    for (const dz of [-2.74, 0, 2.74]) m.post(11.62, 1.42, z + dz, 0.089, 2.84, frame)
    m.box(x, 0.075, z, 4.64, 0.14, 2.44, 0x203751)
    m.add('glow', x, 0.09, z + 1.23, 4.59, 0.046, 0.034, accent)
    servers(m, x, z, 0)
    for (const side of [-1, 1]) {
      m.add('metal', x + side * 1.71, 1.37, z, 0.14, 2.74, 1.2, 0x203247)
      m.add('glow', x + side * 1.71, 1.42, z + 0.61, 0.035, 2.42, 0.03, accent)
      m.box(x + side * 1.97, 0.015, z + 0.67, 0.055, 0.03, 5.22, 0x90a7c4)
    }
    m.soft(x, 2.68, z, 3.66, 0.2, 1.3, 0x283d55)
    m.add('glow', x, 2.65, z + 0.65, 3.18, 0.04, 0.026, accent)
    for (let j = 0; j < 12; j++) {
      m.box(x, 2.788, z - 0.48 + j * 0.085, 2.7, 0.018, 0.036, ink)
      m.box(x, 0.011, z + 1.82 + j * 0.098, 3.31, 0.022, 0.048, 0x1c2b3f)
    }
  }

  const pods = slots.map(({ x, z }) => ({
    x, z: z - 0.37, color: 0xced9e8,
  }))
  carpets(m, pods, 2.66)
  const robots = slots.map(({ x, z, color }, i) => {
    const textile = pods[i].color
    desk(m, x, z, i % 4)
    m.soft(x, 0.68, z + 0.723, 3.05, 0.31, 0.064, ink)
    m.add('glow', x, 0.68, z + 0.759, 2.87, 0.039, 0.022, color)
    m.soft(x, 0.54, z - 2.44, 4.75, 1.08, 0.48, cream)
    m.add('metal', x, 1.11, z - 2.44, 4.82, 0.094, 0.54, 0xbed1e6)
    plant(m, x - 1.92, z - 2.44, 0.51, 1.16)
    // Felt partitions and a small reference shelf behind each workstation.
    m.soft(x, 1.36, z - 2.53, 2.69, 0.41, 0.09, textile)
    m.add('metal', x, 1.57, z - 2.53, 2.73, 0.026, 0.093, frame)
    for (let j = 0; j < 5; j++) {
      const height = 0.31 + ((j + i) % 3) * 0.062
      const spine = x + 1.48 + j * 0.135
      m.box(spine, 1.16 + height / 2, z - 2.42, 0.125, height, 0.29, j % 2 ? color : ink)
      m.box(spine, 1.24, z - 2.27, 0.09, 0.038, 0.018, cream)
    }
    pendant(rails, x, z, 3.56)
    return robot(crew, color, i % 3, true)
  })
  const lighting = rails.build('Suspended desk lights')
  const group = m.build('Agents')
  group.add(lighting)
  library.props.addTo(group)
  crew.addTo(group)
  const routes = slots.map(({ color }) => {
    const surface = new T.MeshBasicMaterial({ color, toneMapped: false })
    const cable = new T.Mesh(new T.BufferGeometry(), surface)
    const tip = new T.Mesh(new T.ConeGeometry(0.14, 0.42, 12), surface)
    const pulse = new T.Mesh(new T.SphereGeometry(0.105, 12, 8),
      new T.MeshBasicMaterial({ color: 0x5affed, toneMapped: false }))
    group.add(cable, tip, pulse)
    return { cable, tip, pulse, curve: new T.QuadraticBezierCurve3() }
  })
  let previous: string | undefined
  function connect(links: string) {
    const targets = links ? links.split(',').map(Number) : []
    routes.forEach(({ cable, tip, curve }, i) => {
      const goal = slots[targets[i]]
      cable.visible = tip.visible = !!goal
      if (!goal) return
      const from = slots[i]
      curve.v0.set(from.x, 1.2, from.z + 0.8)
      curve.v2.set(goal.x, 1.2, goal.z + 0.8)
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
    routes.forEach(({ cable, curve, pulse }, i) => {
      pulse.visible = cable.visible && active.includes(i)
      if (pulse.visible) curve.getPoint((seconds * 0.64) % 1, pulse.position)
    })
    robots.forEach((agent, i) => {
      const visible = occupied[i] === '1'
      if (visible !== agent.root.visible) agent.root.traverse((part) => { part.visible = visible })
      if (!visible) return
      const { x, z } = slots[i]
      agent.root.position.set(x, 0, z - 0.937)
      agent.root.scale.setScalar(1.09)
      agent.root.quaternion.identity()
      const pickup = held?.slot === i ? held : undefined
      agent.pose(seconds * 1.8 + 1 + i * 2.71, active.includes(i), pickup?.lift, 0, pickup)
      if (pickup) liftRobot(agent.root, pickup, camera)
    })
    crew.tick(camera)
    library.props.tick(camera)
  }
  return { group, lighting, update }
}
