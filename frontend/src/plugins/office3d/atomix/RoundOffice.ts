import * as T from 'three'
import { plate } from './BakedOffice'
import { Kit } from './Kit'
import { arc } from './PlatePlan'
import { assetRadius, drawWordmark, glassLine, halfSpan, side } from './TowerProfile'

export { arc } from './PlatePlan'

// The open side of the section gets a low, transparent balustrade instead of full-height windows.
export function officePlate(m: Kit) {
  const slab = new T.Mesh(
    new T.BoxGeometry(side + 0.16, -glassLine, side + 0.16),
    new T.MeshStandardMaterial({ color: 0xe7ebef, roughness: 0.35, metalness: 0.31 }),
  )
  slab.position.y = glassLine / 2 - 0.012
  slab.castShadow = true
  // Honed, large-format stone. Break up the repeat with a fine, antialiased
  // grout joint and slight shade variation, in the same units on both decks.
  const stone = m.library.art.material('stone', 12 * (halfSpan / assetRadius))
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
  const floor = new T.Mesh(new T.PlaneGeometry(side + 0.15, side + 0.15), stone)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  m.group.add(slab, floor)
  for (const { shape, data } of plate) m.prefill(shape, data)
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
  arc(m, halfSpan - 0.78, -0.41, 0.82, 12, (width) => {
    m.box(0, 2, 0, width + 0.03, 4, 0.15, 0x1f3543)
    for (let j = -2; j <= 2; j++)
      m.add('oak', (j * width) / 5, 2, 0.13, 0.154, 3.81, 0.134, j % 2 ? 0xffe9d9 : 0xe1d6ca)
    m.add('alloy', 0, 0.128, 0.197, width + 0.014, 0.19, 0.053, 0xa88b65)
    m.add('glow', 0, 3.89, 0.21, width + 0.01, 0.036, 0.043, 0xffebbe)
  })
  const z = -halfSpan + 1.42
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
