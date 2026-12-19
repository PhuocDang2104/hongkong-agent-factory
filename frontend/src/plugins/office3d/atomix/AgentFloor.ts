import * as T from 'three'
import { Instances, robot, type Assets } from './Assets'
import { racks, slots } from './Bays'
import { panes, pendant } from './Floor'
import { desk, plant, screen, servers, shelf } from './Furniture'
import { Kit, Library, frame, cream, ink, oak } from './Kit'

export const rise = 4.25

export function agentFloor(art: Assets) {
  const library = new Library(art)
  const m = new Kit(library)
  const rails = new Kit(library)
  const crew = new Instances(art, true)
  // One extra storey beneath the cut. Keep the desktop coordinate system at y = 0.
  m.box(0, -2.35, 0, 36.63, 4.2, 24.46, 0x244560)
  for (const side of [-1, 1]) {
    for (let i = -10; i <= 10; i++) {
      m.add('metal', 1.83 * i, -2.38, side * 12.27, 0.091, 4.14, 0.15, 0xbacbd5)
    }
    for (let i = -7; i <= 7; i++) {
      m.add('metal', side * 18.34, -2.38, 1.745 * i, 0.15, 4.14, 0.091, 0xbacbd5)
    }
    m.add('pane', 0, -2.28, side * 12.25, 36.59, 3.65, 0.035, 0x78a9ce)
    m.add('pane', side * 18.33, -2.28, 0, 0.035, 3.65, 24.46, 0x78a9ce)
  }
  m.add('metal', 0, -0.27, 0, 37.11, 0.47, 24.91, 0x60738a)
  m.add('stone', 0, -0.037, 0, 36.93, 0.074, 24.77, 0xe1e6e6)
  m.add('glow', 0, -0.18, 12.47, 36.86, 0.044, 0.036, 0x94eaff)
  panes(m, 0, -12.12, 0, 36.3, 4.14, 20, true)
  panes(m, 18.1, 0, -Math.PI / 2, 24.23, 4.14, 14, true)
  for (const sign of [-1, 1]) {
    m.add('pane', sign * 18.1, 0.42, 0, 0.05, 0.84, 24.15, 0x8ac6de)
    m.box(sign * 18.1, 0.87, 0, 0.09, 0.06, 24.15, frame)
    for (let i = -6; i <= 6; i++) m.post(sign * 18.1, 0.42, i * 2, 0.071, 0.84, frame)
  }
  panes(m, 0, 12.08, 0, 36.25, 0.73, 18, true)

  // Slatted back wall and recessed signage, flanked by display panels.
  m.box(0, 2, -11.72, 23.8, 4, 0.38, 0x183249)
  for (let i = -56; i <= 56; i++) {
    m.add('oak', i * 0.21, 2, -11.46, 0.11, 4, 0.18, 0xdca46d)
  }
  m.soft(0, 2.26, -11.22, 7.72, 2.72, 0.39, ink)
  m.panel('operations', 0, 2.26, -11, 7.54, 2.57, (g) => {
    g.fillStyle = '#0b2136'
    g.fillRect(0, 0, 512, 288)
    g.textAlign = 'center'
    g.fillStyle = '#69e3d0'
    g.font = 'bold 24px sans-serif'
    g.fillText('A T O M I X', 256, 75)
    g.fillStyle = '#f1fbff'
    g.font = 'bold 52px sans-serif'
    g.fillText('Agents', 256, 159, 460)
    g.fillStyle = '#79dcec'
    for (let i = 0; i < 6; i++) g.fillRect(158 + i * 34, 211, 26, 6)
  })
  for (const sign of [-1, 1]) {
    const x = 8.26 * sign
    shelf(m, x, -10.88, 0, 6.8)
    screen(m, x, -10.97, 1.07, 4.21, sign === 1 ? 3 : 2)
    plant(m, sign * 4.34, -10.45, 1.46)
  }

  // A continuous workstation grid with a separate glazed services aisle to the east.
  m.box(-2.85, 0.006, 0, 29.42, 0.012, 18.54, 0xb3c6d5)
  m.box(15, 0.012, -0.75, 5.47, 0.024, 18.6, 0x465a70)
  for (const { x, z, id } of racks) {
    const accent = id === 'database' ? 0x44ead3 : 0x68afff
    panes(m, 12.16, z + 0.85, Math.PI / 2, 7.2, 3.1, 4)
    m.box(x, 0.075, z, 4.64, 0.14, 2.44, 0x203751)
    m.add('glow', x, 0.09, z + 1.23, 4.59, 0.046, 0.034, accent)
    servers(m, x, z, 0)
    for (const side of [-1, 1]) {
      m.add('metal', x + side * 1.71, 1.37, z, 0.14, 2.74, 1.2, 0x203247)
      m.add('glow', x + side * 1.71, 1.42, z + 0.61, 0.035, 2.42, 0.03, accent)
      m.box(x + side * 1.97, 0.06, z + 0.67, 0.055, 0.05, 6.9, 0x90a7c4)
    }
    m.soft(x, 2.68, z, 3.66, 0.2, 1.3, 0x283d55)
    m.add('glow', x, 2.65, z + 0.65, 3.18, 0.04, 0.026, accent)
    for (let j = 0; j < 12; j++) {
      m.box(x, 2.788, z - 0.48 + j * 0.085, 2.7, 0.018, 0.036, ink)
      m.box(x, 0.034, z + 1.82 + j * 0.098, 3.31, 0.018, 0.048, 0x1c2b3f)
    }
  }
  for (const x of [-15.2, -8.6, 0, 8.6, 15.2]) {
    m.soft(x, 0.37, 10.34, 4.82, 0.74, 1.03, 0xf5f0df)
    m.add('oak', x, 0.756, 10.34, 4.62, 0.061, 0.93, oak)
    for (const dx of [-1.68, -0.59, 0.59, 1.68]) plant(m, x + dx, 10.34, 0.64, 0.79)
  }

  const robots = slots.map(({ x, z, color }, i) => {
    const textile = [0xc0d9fc, 0xc7e3f8, 0xc4d6f4][Math.floor(i / 5)]
    m.add('wool', x, 0.017, z - 0.28, 5.77, 0.014, 5.99, textile)
    m.box(x, 0.027, z + 2.56, 5.44, 0.012, 0.035, 0xf1faff)
    for (const sign of [-1, 1]) {
      m.box(x + sign * 2.69, 0.028, z + 2.21, 0.047, 0.014, 0.69, color)
      m.box(x + sign * 2.35, 0.031, z + 2.55, 0.73, 0.015, 0.052, color)
    }
    desk(m, x, z, i % 4)
    m.soft(x, 0.68, z + 0.723, 3.05, 0.31, 0.064, ink)
    m.add('glow', x, 0.68, z + 0.759, 2.87, 0.039, 0.022, color)
    m.soft(x, 0.54, z - 2.72, 4.75, 1.08, 0.48, cream)
    m.add('metal', x, 1.11, z - 2.72, 4.82, 0.094, 0.54, 0xbed1e6)
    plant(m, x - 1.92, z - 2.72, 0.51, 1.16)
    // Felt partitions and a small reference shelf behind each workstation.
    m.soft(x, 1.36, z - 2.81, 2.69, 0.41, 0.09, textile)
    m.add('metal', x, 1.57, z - 2.81, 2.73, 0.026, 0.093, frame)
    for (let j = 0; j < 5; j++) {
      const height = 0.31 + ((j + i) % 3) * 0.062
      const spine = x + 1.48 + j * 0.135
      m.box(spine, 1.16 + height / 2, z - 2.7, 0.125, height, 0.29, j % 2 ? color : ink)
      m.box(spine, 1.24, z - 2.55, 0.09, 0.038, 0.018, cream)
    }
    rails.box(x, 4.1, z, 5.12, 0.078, 0.082, frame)
    pendant(rails, x, z, 3.56, 3.69)
    const agent = robot(crew, color, i % 3, true)
    agent.root.position.set(x, 0, z - 0.937)
    agent.root.scale.setScalar(1.09)
    return agent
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
  let previous = ''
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
  function update(camera: T.Camera, seconds: number, occupied: string, active: number[], links: string) {
    if (links !== previous) connect(links)
    routes.forEach(({ cable, curve, pulse }, i) => {
      pulse.visible = cable.visible && active.includes(i)
      if (pulse.visible) curve.getPoint((seconds * 0.64) % 1, pulse.position)
    })
    robots.forEach((agent, i) => {
      const visible = occupied[i] === '1'
      if (visible !== agent.root.visible) agent.root.traverse((part) => { part.visible = visible })
      if (visible) agent.pose(seconds * 1.8 + 1 + i * 2.71, active.includes(i))
    })
    crew.tick(camera)
    library.props.tick(camera)
  }
  return { group, lighting, update }
}
