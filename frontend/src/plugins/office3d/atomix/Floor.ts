import { Instances, robot } from './Assets'
import { Kit, Library, frame, cream, ink, oak } from './Kit'
import { chair as chairSide, board, desk, meeting, plant, screen, servers, shelf, table } from './Furniture'
import { officeWalk } from './Walk'
import { seats } from './Seating'

export const rooms: Record<string, [number, number, number]> = {
  product: [0, -6.442, 16.64],
  architecture: [-11.7, -6.28, 16.5],
  engineering: [-10.37, 5, 20],
  quality: [11.6, -6.36, 17.25],
  operations: [10.72, 5.24, 19.5],
}

export function panes(
  m: Kit,
  x: number,
  z: number,
  yaw: number,
  w: number,
  height: number,
  n: number,
  exterior = false,
) {
  m.at(x, 0, z, yaw, () => {
    for (let i = 0; i <= n; i++) {
      const xx = w * (i / n - 0.5)
      m.box(xx, height / 2, 0, exterior ? 0.119 : 0.083, height, 0.105, frame)
      if (i < n) {
        m.add(
          'pane',
          xx + w / n / 2,
          height / 2,
          0,
          w / n - 0.075,
          height,
          0.034,
          exterior ? 0x87cce7 : 0x66a9c8,
        )
        if (!exterior) {
          m.box(xx + w / n / 2, 1.189, 0, w / n - 0.073, 0.035, 0.046, 0xdceaf4)
          m.box(xx + w / n / 2, 1.281, 0, w / n - 0.073, 0.018, 0.046, cream)
          m.box(xx + 0.152, 1.352, 0.109, 0.049, 0.635, 0.059, frame)
        }
      }
    }
    m.box(0, height, 0, w + 0.08, 0.109, 0.132, frame)
    m.box(0, 0.065, 0, w + 0.08, 0.128, 0.132, ink)
    if (exterior) m.box(0, 0.86, 0, w, 0.049, 0.087, 0x798e92)
  })
}
export function pendant(m: Kit, x: number, z: number, w: number, y = 3.93) {
  for (const k of [-1, 1]) m.post(x + 0.36 * w * k, (4.118 + y) / 2, z, 0.019, 4.118 - y, frame)
  m.soft(x, y, z, w, 0.128, 0.165, ink)
  m.add('glow', x, y - 0.076, z, w - 0.055, 0.053, 0.151, 0xfff1bc)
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

export function workspace(library: Library) {
  const m = new Kit(library)
  // The bottom of the cut shares both dimensions with the main curtain wall.
  m.add('metal', 0, -0.371, 0, 36.85, 0.574, 24.76, 0x454a51)
  m.add('metal', 0, -0.091, 0, 37.19, 0.142, 24.978, 0xd8dbdd)
  m.box(0, -0.17, 12.464, 36.964, 0.042, 0.024, 0xfeead1)
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 14; j++) {
      const c = [0xe6e4dc, 0xf0eee7, 0xe2e2e3, 0xeae9e1, 0xdedfdc][(i * 7 + j * 3 + i * j) % 5]
      m.add('stone', (i - 9.5) * 1.836, -0.023, (j - 6.5) * 1.764, 1.829, 0.046, 1.757, c)
    }
  for (const [x, z, w, d, c] of [
    [-11.93, -6.81, 11.98, 9.91, 0xe4e3df],
    [0, -6.81, 11.09, 9.91, 0xdad9d5],
    [11.84, -6.81, 11.96, 9.91, 0xabc4d6],
    [-10.49, 5.56, 13.31, 10.55, 0xb2c3d7],
    [0.36, 5.22, 5.56, 6.06, 0xf3e2c3],
    [10.7, 5.4, 13.23, 9.88, 0xaebfce],
  ]) {
    m.add('wool', x, 0.004, z, w, 0.012, d, c)
    for (const side of [-1, 1]) m.box(x, 0.011, z + side * (d / 2 - 0.04), w, 0.002, 0.036, 0x949692)
  }
  panes(m, 0, -12.16, 0, 36.376, 4.13, 20, true)
  panes(m, 18.112, 0, -Math.PI / 2, 24.31, 4.13, 14, true)
  // Cut-side fascia, façade returns and brushed steel handrail.
  for (const sign of [-1, 1]) {
    m.add('metal', 18.079 * sign, 1.98, -12.061, 0.36, 4.04, 0.39, 0x8795a3)
    for (let k = 0; k <= 10; k++) m.post(18 * sign, 0.431, -11.7 + k * 2.34, 0.068, 0.876, 0x798b9b)
    m.box(18 * sign, 0.845, 0, 0.104, 0.067, 23.53, 0x708193)
    m.add('pane', 18 * sign, 0.422, 0, 0.025, 0.823, 23.44, 0x9fbcd2)
  }
  m.box(0, 0.63, 12.018, 36.04, 0.054, 0.061, 0x838e95)
  m.add('pane', 0, 0.307, 12.018, 35.98, 0.612, 0.03, 0x9fbcd2)
  for (let k = -9; k <= 9; k++) m.post(k * 2, 0.315, 12.02, 0.046, 0.63, 0x858d93)
  for (const x of [-5.697, 5.697]) {
    m.box(x, 1.805, -9.49, 0.205, 3.61, 5.014, 0xf9f5f0)
    panes(m, x, -4.292, Math.PI / 2, 5.4, 3.47, 3)
  }
  for (const [x, w, n] of [
    [-14.354, 7.5, 4],
    [-6.96, 2.54, 1],
    [-3.61, 4.03, 2],
    [3.5, 4.23, 2],
    [6.653, 1.934, 1],
    [13.978, 8.169, 4],
  ]) {
    panes(m, x, -1.61, 0, w, 3.48, n)
  }
  m.box(-18.026, 1.817, -6.82, 0.182, 3.634, 10.52, 0xd0cabb)
  m.box(-11.88, 1.86, -11.976, 12.245, 3.72, 0.192, 0xfdfaf8)
  m.box(-1.51, 1.835, -11.932, 7.429, 3.67, 0.19, 0x675542)
  for (const x of [-17.19, -6.65, -1.518, 7.24, 13.52]) {
    const width = x === -1.518 ? 7.47 : 1.58
    for (let i = 0; i < width / 0.173; i++)
      m.add('oak', x - width / 2 + i * 0.173, 1.829, -11.786, 0.102, 3.658, 0.102, 0xdcb17f)
  }
  board(m, -13.643, -11.56, 0, 5.219)
  board(m, -17.817, -6.191, Math.PI / 2, 4.545)
  screen(m, -8.817, -11.392, 1.14, 3.13, 2)
  shelf(m, -11.71, -11.262, 0, 7.023)
  meeting(m, -11.879, -6.477)
  m.panel('identity', -1.62, 2.43, -11.657, 4.856, 1.46, (g) => {
    g.fillStyle = '#17334c'
    g.fillRect(0, 0, 512, 288)
    g.fillStyle = '#fff'
    g.font = 'bold 91px sans-serif'
    g.textAlign = 'center'
    g.fillText('ATOMIX', 256, 165, 435)
    g.fillStyle = '#7adbea'
    g.fillRect(179, 206, 154, 8)
  })
  shelf(m, -1.554, -11.24, 0, 5.362)
  shelf(m, 3.12, -11.21, 0, 3.666, true)
  shelf(m, 9.16, -11.22, 0, 4.66)
  screen(m, 9.16, -11.259, 1.141, 3.885, 3)
  board(m, 14.478, -11.54, 0, 4.513)
  for (const [j, s] of seats.entries()) {
    if (s.room !== 'architecture') desk(m, s.x, s.z, [1, 2, 0, 0, 1, 0, 2, 3, 2, 2][j])
  }
  desk(m, -11.28 * 1.24, 2.12 * 1.27, 0)
  const rails = new Kit(library)
  for (const z of [-6.59, -0.08]) {
    const back = z < 0
    const y = back ? 4.076 : 4.047
    rails.box(back ? 0 : -10.32, y, z, back ? 35.38 : 12.411, 0.097, 0.119, frame)
    const xs = back ? [-11.962, 0.03, 11.717] : [-13.52, -6.724]
    for (const x of xs) {
      if (back) pendant(rails, x, z, 4.94, 3.712)
      for (const k of [-1, 1]) {
        rails.post(x + k * 2.03, y - 0.116, z, 0.102, 0.207, frame)
        rails.post(x + k * 2.03, y - 0.229, z, 0.182, 0.292, ink, 0.307 * k)
        rails.post(x + k * 2.03, y - 0.37, z - 0.043 * k, 0.162, 0.019, 0xfff7be, 0.307 * k)
      }
    }
  }
  for (const x of [-17.037, -5.119, 5.119, 17.037]) {
    rails.post(x, 4.098, -8.819, 0.094, 6.514, ink, Math.PI / 2)
  }
  // Open engineering islands and glass operations lab.
  shelf(m, -17.35, 5.98, Math.PI / 2, 4.334)
  shelf(m, -3.983, 5.437, -Math.PI / 2, 4.128)
  panes(m, 3.814, 3.223, -Math.PI / 2, 5.497, 3.091, 3)
  panes(m, 3.814, 10.39, -Math.PI / 2, 3.21, 3.091, 2)
  panes(m, 13.33, 0.454, 0, 9.322, 3.091, 4)
  servers(m, 14.384, 2.14, 0)
  table(m, 8.716, 1.881, 5.31, 0.92)
  screen(m, 8.72, 1.81, 0.906, 4.21, 4)
  shelf(m, 8.307, 10.787, Math.PI, 5.65)
  shelf(m, 17.263, 6.014, -Math.PI / 2, 4.989, true)
  // Spare collaboration stations, acoustic screens and recessed task lights.
  for (const x of [-13.906, -7.24]) {
    table(m, x, 10.216, 3.617, 1.156)
    screen(m, x, 10.023, 0.904, 1.123, 0, Math.PI)
    chairSide(m, x, 9.326, 0)
  }
  for (const x of [-12.6, -6.8, 6.8, 12.6]) m.add('glow', x, 0.029, -0.616, 2.426, 0.014, 0.025, 0xffdba3)
  m.at(2.665, 0, 1.687, 0, () => {
    m.soft(11.095, 0.61, 6.625, 1.366, 1.15, 1.082, 0xf5f3ea)
    m.box(11.095, 1.12, 6.64, 1.303, 0.201, 1.091, ink)
    m.soft(11.095, 1.318, 6.685, 1.274, 0.202, 0.953, cream)
    m.box(11.09, 1.51, 6.55, 0.883, 0.272, 0.694, ink)
    m.box(11.09, 1.659, 6.55, 0.704, 0.043, 0.562, cream)
  })
  lounge(m)
  for (const [x, z, s] of [
    [-13.49, -7.81, 1.51],
    [-13.285, -2.235, 1.097],
    [-5.56, -2.15, 1.24],
    [-3.79, -7.897, 1.028],
    [3.353, -2.18, 1.32],
    [13.287, -7.81, 1.277],
    [13.331, -2.59, 1.6],
    [12.807, 8.071, 1.405],
    [4.131, 7.087, 0.941],
    [-13.337, 8.149, 1.11],
    [-3.342, 7.77, 1.29],
    [-8.418, 0.829, 0.891],
    [-1.915, 1.499, 1.017],
    [13.149, 3.088, 1.26],
  ]) {
    plant(m, x * 1.24, z * 1.28, s, 0, x > 0 ? 0xf6e0b9 : 0xf3f7f9)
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
