import * as T from 'three'
import { Kit, tau } from './Kit'
import { assetRadius, drawWordmark, glassLine, radius, storey } from './TowerProfile'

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
export function officePlate(m: Kit) {
  const slab = new T.Mesh(
    new T.CylinderGeometry(radius + 0.08, radius + 0.08, -glassLine, 128),
    new T.MeshStandardMaterial({ color: 0xe7ebef, roughness: 0.35, metalness: 0.31 }),
  )
  slab.position.y = glassLine / 2 - 0.012
  slab.castShadow = true
  // Honed, large-format stone. Break up the repeat with a fine, antialiased
  // grout joint and slight shade variation, in the same units on both decks.
  const stone = m.library.art.material('stone', 12 * (radius / assetRadius))
  stone.color.setHex(0xe7e9eb)
  stone.normalScale.setScalar(0.22)
  const finish = stone.onBeforeCompile
  stone.customProgramCacheKey = () => 'office-limestone'
  stone.onBeforeCompile = (shader, renderer) => {
    finish.call(stone, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 tile = vMapUv * 2.5;
      vec2 footprint = max(fwidth(tile),vec2(.0001));
      vec2 edge = .5 - abs(fract(tile) - .5);
      float seam = min(edge.x/footprint.x,edge.y/footprint.y);
      float tint = fract(dot(floor(tile), vec2(.618,.433)));
      diffuseColor.rgb *= (.937 + tint*.072) * (.86 + .14*smoothstep(0.,.78,seam));`)
  }
  const floor = new T.Mesh(new T.CircleGeometry(radius + 0.075, 128), stone)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  m.group.add(slab, floor)
  arc(m, radius - 0.2, 0, tau, 96, (width, i, angle) => {
    const fullHeight = Math.cos(angle) > 0
    const h = fullHeight ? storey - 0.12 : 0.84
    m.add('pane', 0, h / 2, 0, width, h, 0.044, fullHeight ? 0x91ccef : 0xa5dcf0)
    m.add('alloy', width / 2, h / 2, 0, i % 4 === 0 ? 0.135 : 0.056, h, 0.118, fullHeight ? 0x627580 : silver)
    m.add('alloy', 0, h, 0, width + 0.01, 0.075, 0.137, 0x455965)
    m.box(0, 0.079, 0, width + 0.01, 0.158, 0.133, blue)
    if (fullHeight) {
      m.box(0, 0.96, 0, width, 0.034, 0.069, 0x8ba6ba)
      m.add('glow', 0, h - 0.04, 0.065, width, 0.018, 0.038, 0xfff4d4)
      if (i % 4 === 0) m.add('alloy', width / 2, h / 2, 0.09, 0.04, h, 0.075, 0xc6d0d4)
    } else {
      m.add('oak', 0, h + 0.047, 0, width + 0.01, 0.046, 0.15, 0xe4d3b6)
    }
    m.add('glow', 0, -0.17, -0.314, width + 0.023, 0.048, 0.036, light)
    m.add('metal', 0, -0.43, -0.314, width + 0.023, 0.09, 0.032, blue)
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
  const piping = new T.InstancedMesh(
    new T.RingGeometry(r - 0.09, r - 0.055, 80).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x9c907c, roughness: 0.84 }),
    islands.length,
  )
  islands.forEach(({ x, z }, i) => piping.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.012, z)))
  m.group.add(piping)
}

export function featureWall(m: Kit, title: string) {
  arc(m, radius - 0.78, -0.41, 0.82, 12, (width) => {
    m.box(0, 2, 0, width + 0.03, 4, 0.15, 0x1f3543)
    for (let j = -2; j <= 2; j++)
      m.add('oak', (j * width) / 5, 2, 0.13, 0.154, 3.81, 0.134, j % 2 ? 0xffe9d9 : 0xe1d6ca)
    m.add('alloy', 0, 0.128, 0.197, width + 0.014, 0.19, 0.053, 0xa88b65)
    m.add('glow', 0, 3.89, 0.21, width + 0.01, 0.036, 0.043, 0xffebbe)
  })
  const z = -radius + 1.42
  m.soft(0, 2.4, z, 5.57, 3.16, 0.346, 0x6b675d)
  m.add('alloy', 0, 2.4, z + 0.17, 5.4, 3.06, 0.018, 0xe5d8ba)
  m.panel(title, 0, 2.4, z + 0.207, 5.3, 2.98, g => {
    g.fillStyle = '#f0faff'
    g.fillRect(0, 0, 512, 288)
    drawWordmark(g, 256, 117, 382)
    g.fillStyle = '#064876'
    g.font = 'bold 33px Arial, sans-serif'
    g.textAlign = 'center'
    g.fillText(title, 256, 221, 456)
  })
}
