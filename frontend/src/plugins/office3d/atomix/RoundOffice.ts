import * as T from 'three'
import { Kit, frame, tau } from './Kit'
import { drawWordmark, glassLine, radius, storey } from './TowerProfile'

const silver = 0xd4e1ea
const blue = 0x005697
const light = 0x87e8ff

// Each chord shares endpoints with the next one. The local +z axis faces the centre.
export function arc(
  m: Kit, r: number, start: number, sweep: number, count: number,
  place: (width: number, index: number, angle: number) => void,
) {
  const step = sweep / count
  const distance = r * Math.cos(step / 2)
  const width = 2 * r * Math.sin(step / 2)
  for (let i = 0; i < count; i++) {
    const a = start + (i + 0.5) * step
    m.at(-distance * Math.sin(a), 0, -distance * Math.cos(a), a, () => place(width, i, a))
  }
}

// The open side of the section gets a low, transparent balustrade instead of full-height windows.
export function officePlate(m: Kit, glazing?: T.Material) {
  const slab = new T.Mesh(
    new T.CylinderGeometry(radius + 0.08, radius + 0.08, -glassLine, 128),
    new T.MeshStandardMaterial({ color: 0xe7ebef, roughness: 0.35, metalness: 0.31 }),
  )
  slab.position.y = glassLine / 2 - 0.012
  slab.castShadow = true
  const floor = new T.Mesh(new T.CircleGeometry(radius + 0.075, 128), m.library.art.material('stone', 16))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  m.group.add(slab, floor)
  if (glazing) {
    // Match the exact shader and window grid on the visible storey below Agents.
    const window = new T.CylinderGeometry(radius, radius, storey, 192, 1, true)
    window.translate(0, glassLine - storey / 2, 0)
    const wall = new T.Mesh(window, glazing)
    wall.castShadow = wall.receiveShadow = true
    m.group.add(wall)
  }
  arc(m, radius - 0.2, 0, tau, 96, (width, i, angle) => {
    const fullHeight = Math.cos(angle) > 0
    const h = fullHeight ? storey - 0.12 : 0.84
    m.add('pane', 0, h / 2, 0, width, h, 0.044, fullHeight ? 0x91ccef : 0xa5dcf0)
    m.add('metal', width / 2, h / 2, 0, i % 4 === 0 ? 0.152 : 0.065, h, 0.128, silver)
    m.box(0, h, 0, width + 0.01, 0.086, 0.137, frame)
    m.box(0, 0.079, 0, width + 0.01, 0.158, 0.133, blue)
    if (fullHeight) {
      m.box(0, 0.96, 0, width, 0.034, 0.069, 0x8ba6ba)
      m.add('glow', 0, h - 0.04, 0.065, width, 0.018, 0.038, 0xfff4d4)
    }
    m.add('glow', 0, -0.17, -0.314, width + 0.023, 0.048, 0.036, light)
    m.add('metal', 0, -0.43, -0.314, width + 0.023, 0.09, 0.032, blue)
    // When switching up to Agents this storey bridges the gap to the lowered shaft.
    if (glazing) {
      const bottom = glassLine - storey
      m.box(0, bottom + 0.91, -0.32, width + 0.04, 1.82, 0.52, 0xe9edf1)
      m.add('metal', 0, bottom + 1.77, -0.58, width + 0.04, 0.09, 0.034, silver)
    }
  })
  arc(m, radius - 0.95, 0, tau, 96, (width) => {
    m.box(0, 0.005, 0, width + 0.004, 0.011, 0.11, blue)
    m.add('metal', 0, 0.005, -0.18, width + 0.016, 0.011, 0.048, silver)
  })
}

// Circular carpet islands use one draw for all desks and keep the baked ambient map in world space.
export function carpets(m: Kit, islands: { x: number; z: number; color: number }[], r: number) {
  const surface = new T.CircleGeometry(r, 64)
  surface.rotateX(-Math.PI / 2)
  const rugs = new T.InstancedMesh(surface, m.library.art.material('wool', r), islands.length)
  islands.forEach(({ x, z, color }, i) => {
    rugs.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.009, z))
    rugs.setColorAt(i, new T.Color(color))
  })
  rugs.receiveShadow = true
  m.group.add(rugs)
}

export function featureWall(m: Kit, title: string) {
  arc(m, radius - 0.78, -0.41, 0.82, 12, (width) => {
    m.box(0, 2, 0, width + 0.03, 4, 0.15, 0x123854)
    for (let j = -2; j <= 2; j++) m.add('oak', j * width / 5, 2, 0.13, 0.135, 4, 0.134, 0xdca775)
    m.add('glow', 0, 3.89, 0.21, width + 0.01, 0.036, 0.043, 0xfff0cc)
  })
  const z = -radius + 1.42
  m.soft(0, 2.4, z, 5.53, 3.1, 0.346, frame)
  m.panel(title, 0, 2.4, z + 0.182, 5.3, 2.98, (g) => {
    g.fillStyle = '#f0faff'
    g.fillRect(0, 0, 512, 288)
    drawWordmark(g, 256, 117, 382)
    g.fillStyle = '#064876'
    g.font = 'bold 33px Arial, sans-serif'
    g.textAlign = 'center'
    g.fillText(title, 256, 221, 456)
  })
}

export function pendant(m: Kit, x: number, z: number, width: number) {
  m.box(x, 4.1, z, width + 0.43, 0.057, 0.069, frame)
  for (const k of [-1, 1]) m.post(x + 0.36 * width * k, 3.89, z, 0.021, 0.43, frame)
  m.soft(x, 3.67, z, width, 0.122, 0.165, 0x304459)
  m.add('glow', x, 3.598, z, width - 0.05, 0.041, 0.152, 0xfff1bc)
}
