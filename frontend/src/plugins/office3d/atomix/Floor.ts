import * as T from 'three'
import { Instances, robot } from './Assets'
import { Kit, Library, canvasMap, frame, cream, ink, oak, tau } from './Kit'
import { board, desk, meeting, plant, screen, servers, shelf, table } from './Furniture'
import { arc, carpets, featureWall, officePlate, pendant } from './RoundOffice'
import { drawMark } from './TowerProfile'
import { officeWalk } from './Walk'
import { seats } from './Seating'

// Room centres double as the camera targets and projected label anchors in Studio.
export const rooms: Record<string, [number, number, number]> = {
  product: [0, -11.95, 16.64],
  architecture: [-10.35, -5.99, 16.5],
  engineering: [-10.35, 5.99, 17.8],
  quality: [10.35, -5.99, 17.25],
  operations: [10.35, 5.99, 17.8],
}

function partition(m: Kit, room: string, start: number, sweep: number) {
  const [x, z] = rooms[room]
  m.at(x, 0, z, 0, () => {
    const count = Math.ceil(sweep / 16)
    arc(m, 5.52, start * tau / 360, sweep * tau / 360, count, (w, i) => {
      m.add('pane', 0, 1.56, 0, w - 0.02, 3.12, 0.048, 0x8dc5db)
      m.box(0, 1.18, 0, w, 0.066, 0.058, 0xe5f3fa)
      m.box(0, 1.3, 0, w, 0.024, 0.058, 0x028bc7)
      m.add('metal', 0, 3.14, 0, w + 0.027, 0.091, 0.118, 0x577088)
      m.box(0, 0.053, 0, w + 0.027, 0.11, 0.124, frame)
      m.post(w / 2, 1.56, 0, i ? 0.045 : 0.098, 3.12, frame)
      if (i === count - 1) m.post(-w / 2, 1.56, 0, 0.098, 3.12, frame)
    })
  })
}

function atrium(m: Kit) {
  // Polished stone medallion, surrounded by two curved upholstered conversation benches.
  const map = canvasMap(768, 768, (g) => {
    g.fillStyle = '#f0f6fa'
    g.fillRect(0, 0, 768, 768)
    drawMark(g, 384, 384, 550)
    for (const r of [344, 378]) {
      g.beginPath()
      g.arc(384, 384, r, 0, tau)
      g.strokeStyle = r === 344 ? '#77bada' : '#00599f'
      g.lineWidth = r === 344 ? 4 : 16
      g.stroke()
    }
  })
  const medallion = new T.Mesh(
    new T.CircleGeometry(3.58, 96),
    new T.MeshStandardMaterial({ map, roughness: 0.245, metalness: 0.18 }),
  )
  medallion.rotation.x = -Math.PI / 2
  medallion.position.y = 0.011
  medallion.receiveShadow = true
  m.group.add(medallion)
  for (const sign of [-1, 1]) {
    arc(m, 4.58, sign * Math.PI / 2 - 0.33, 0.66, 5, (w) => {
      m.add('oak', 0, 0.22, 0, w, 0.39, 0.83, oak)
      m.soft(0, 0.49, 0, w, 0.21, 0.97, 0x1779ad)
      m.soft(0, 0.71, -0.45, w + 0.05, 0.72, 0.18, 0x105786)
      m.add('glow', 0, 0.17, 0.42, w - 0.04, 0.027, 0.028, 0xffebc3)
    })
    for (const dz of [-1, 1]) plant(m, sign * 4.11, 2.19 * dz, 0.87)
  }
}

function lounge(m: Kit) {
  for (const side of [-1, 1]) {
    for (const dx of [-0.99, 0.99]) {
      m.prop(
        'armchair',
        0.373 + dx,
        0.03,
        5.12 + side * 1.86,
        1.45,
        (side > 0 ? Math.PI : 0) + side * dx * 0.16,
      )
      m.shade(0.373 + dx, 5.12 + side * 1.86, 2.08, 1.846, 0.03)
    }
  }
  m.at(0, 0, 1.02, 0, () => {
    m.shade(0.381, 4.098, 2.977, 2.22)
    m.post(0.38, 0.239, 4.1, 0.671, 0.443, ink)
    m.post(0.38, 0.507, 4.1, 1.91, 0.095, oak)
    plant(m, 0.811, 4.01, 0.346, 0.556)
    m.box(-0.013, 0.611, 4, 0.533, 0.099, 0.69, 0xed714d, 0.31)
  })
  m.at(0, 0, 1.99, 0, () => {
    // Espresso counter and storage.
    m.soft(0.381, 0.629, 8.553, 5.581, 1.217, 0.87, 0xe9e8db)
    m.add('oak', 0.381, 1.283, 8.553, 5.67, 0.114, 0.96, oak)
    for (let i = -2; i <= 2; i++) {
      m.box(0.381 + i * 1.076, 0.619, 8.099, 1.032, 1.084, 0.047, 0xe1ddd1)
      m.box(0.381 + i * 1.076, 0.981, 8.064, 0.24, 0.035, 0.036, ink)
    }
    m.soft(-1.361, 1.862, 8.524, 0.863, 1.055, 0.68, ink)
    m.box(-1.361, 1.776, 8.179, 0.647, 0.598, 0.025, 0x8e9193)
    m.post(-1.361, 1.631, 8.17, 0.248, 0.237, cream)
    m.post(-1.361, 2.465, 8.524, 0.366, 0.228, 0x715042)
    for (let j = 0; j < 4; j++) m.post(0.35 + j * 0.32, 1.47, 8.346, 0.234, 0.245, cream)
    plant(m, 2.227, 8.421, 0.541, 1.337, 0xcf785d)
  })
}

function studios(m: Kit, rails: Kit) {
  // Product and the adjacent meeting and testing rooms open onto the central aisle.
  featureWall(m, 'AGENTIC FACTORY')
  partition(m, 'product', 37, 106)
  partition(m, 'product', -143, 106)
  partition(m, 'architecture', 116, 54)
  partition(m, 'architecture', 202, 34)
  partition(m, 'quality', 137, 42)
  partition(m, 'quality', 201, 41)
  for (const side of [-1, 1]) {
    plant(m, side * 3.8, -16.53, 1.34)
    m.at(side * 14.46, 0, -8.35, -side * Math.PI / 3, () => {
      shelf(m, 0, 0, 0, 5.3)
      m.box(0, 1.79, -0.52, 5.81, 3.58, 0.144, 0xe4ecf1)
      board(m, 0, -0.39, 0, 4.36)
      plant(m, side * 3.47, 0, 1.25)
    })
    m.at(side * 9.55, 0, -13.41, -side * 0.62, () => {
      shelf(m, 0, 0, 0, 4.52)
      screen(m, 0, 0, 1.12, 3.48, side < 0 ? 2 : 3)
    })
    pendant(rails, side * 2.62, -10.72, 3.26)
    pendant(rails, 10.35 + side * 2.56, -5.63, 3.26)
  }
  const [mx, mz] = rooms.architecture
  meeting(m, mx, mz)
  rails.at(mx, 0, mz, 0, () => {
    arc(rails, 2.03, 0, tau, 36, (w, i) => {
      rails.box(0, 3.57, 0, w + 0.017, 0.117, 0.153, frame)
      rails.add('glow', 0, 3.497, 0, w + 0.016, 0.044, 0.14, 0xfff4c7)
      if (i % 12 === 0) rails.post(0, 3.86, 0, 0.024, 0.57, frame)
    })
  })
}

function labs(m: Kit, rails: Kit) {
  // The fourth engineering desk is a shared station. Keep the cross-aisle clear for the crew.
  desk(m, -12.84, 3.78, 0)
  for (const x of [-12.84, -7.69]) {
    pendant(rails, x, 3.78, 3.3)
    pendant(rails, x, 8.46, 3.3)
  }
  shelf(m, -8.51, 14.07, 2.6, 5.52)
  shelf(m, -12.92, 10.41, 2.25, 4.45)
  partition(m, 'operations', -73, 88)
  servers(m, 12.95, 4.12, 0)
  table(m, 8.1, 3.12, 4.62, 1.11)
  screen(m, 8.1, 3.12, 0.906, 3.64, 4)
  pendant(rails, 10.35, 5.1, 4.31)
  shelf(m, 12.48, 9.62, -2.24, 4.73)
  m.at(13.51, 0, 7.01, 0, () => {
    m.soft(0, 0.61, 0, 1.366, 1.15, 1.082, 0xf5f3ea)
    m.box(0, 1.12, 0, 1.303, 0.201, 1.091, ink)
    m.soft(0, 1.318, 0, 1.274, 0.202, 0.953, cream)
    m.box(0, 1.51, -0.1, 0.883, 0.272, 0.694, ink)
    m.box(0, 1.659, -0.1, 0.704, 0.043, 0.562, cream)
  })
  for (const side of [-1, 1]) {
    plant(m, 16.72 * side, 0, 1.29)
    plant(m, 5.08 * side, 15.47, 1.42)
    plant(m, 8.04 * side, 11.87, 1.16)
  }
}

export function workspace(library: Library) {
  const m = new Kit(library)
  const rails = new Kit(library)
  officePlate(m)
  const colors: Record<string, number> = {
    product: 0xcadfed, architecture: 0xe3e1d3, quality: 0xb9d5e4,
    engineering: 0xbacfe6, operations: 0xc1d8e8,
  }
  carpets(m, [
    ...Object.entries(rooms).map(([id, [x, z]]) => ({ x, z, color: colors[id] })),
    { x: 0, z: 11.95, color: 0xf6e2c8 },
  ], 5.42)
  atrium(m)
  studios(m, rails)
  labs(m, rails)
  m.at(-0.38, 0, 6.14, 0, () => lounge(m))
  for (const [j, s] of seats.entries()) {
    if (s.room !== 'architecture') desk(m, s.x, s.z, [1, 2, 0, 0, 1, 0, 2, 3, 2, 2][j])
  }
  const crew = new Instances(library.art, true)
  const people = seats.map((s) => {
    const agent = robot(crew, s.shirt, s.style, true, s.id)
    agent.root.scale.setScalar(1.024)
    agent.root.position.set(s.x, 0, s.z - (s.room === 'architecture' ? 1.33 : 0.937))
    return agent
  })
  const lighting = rails.build('Lighting rails')
  m.group.add(lighting)
  const floor = m.build('Agentic Factory')
  library.props.addTo(floor)
  crew.addTo(floor)
  const walks = people.map((agent, i) => {
    const contact = new Kit(library)
    contact.shade(0, 0, 1.1, 1.24, 0.022)
    const shadow = contact.build('Walking contact', false)
    floor.add(shadow)
    const step = officeWalk(agent, seats[i].id, i)
    return (dt: number, seconds: number, active: boolean, motion: boolean) => {
      const walking = step(dt, seconds, active, motion)
      shadow.visible = walking
      if (walking) shadow.position.copy(agent.root.position)
      return walking
    }
  })
  return { floor, people, lighting, crew, walks }
}
