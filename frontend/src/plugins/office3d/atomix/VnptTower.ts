import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, Library, canvasMap, tau } from './Kit'
import { crown, drawWordmark, glassLine, grade, podium, radius, storey, windowArc } from './TowerProfile'

const pearl = 0xe9edf1, alloy = 0xb4c4ce, navy = 0x103e65
const ribs = 96
const pi = Math.PI
type Height = number | ((a: number) => number)
const at = (height: Height, a: number) => typeof height === 'number' ? height : height(a)

// Sample the same polar section for the glazing, its returns and the sloping crown.
// Positive Z is the lobby. The front seam is kept away from the wordmark.
function surface(r0: number, r1: number, lo: Height, hi: Height, from: number, to: number) {
  const parts = Math.max(4, Math.ceil((to - from) * 192 / tau))
  const vertices = [], uv = [], indices = []
  for (let i = 0; i <= parts; i++) {
    const t = i / parts, a = T.MathUtils.lerp(from, to, t)
    const s = Math.sin(a), c = Math.cos(a)
    vertices.push(r0 * s, at(lo, a), r0 * c, r1 * s, at(hi, a), r1 * c)
    uv.push(t, 0, t, 1)
    const k = i * 2
    if (i < parts) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function finishes() {
  const enamel = new T.MeshStandardMaterial({ color: pearl, metalness: .19, roughness: .34 })
  const trim = new T.MeshStandardMaterial({ color: alloy, metalness: .63, roughness: .24 })
  const channel = new T.MeshStandardMaterial({ color: 0x10334a, metalness: .52, roughness: .23 })
  const light = new T.MeshBasicMaterial({ color: 0xbdeaff })
  return { enamel, trim, channel, light }
}
type Finish = ReturnType<typeof finishes>

// Each independent section is batched by finish so adding a storey adds no draw calls.
function shell(library: Library, paint: Finish) {
  const m = new Kit(library)
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  function add(mat: T.Material, g: T.BufferGeometry) {
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(g)
  }
  function arc(mat: T.Material, r: number, lo: Height, hi: Height, start = -pi, end = pi) {
    add(mat, surface(r, r, lo, hi, start, end))
  }
  function rim(mat: T.Material, inner: number, outer: number, y: Height, start = -pi, end = pi) {
    add(mat, surface(outer, inner, y, y, start, end))
  }
  function band(r: number, bottom: number, height: number, start = -pi, end = pi, depth = .52) {
    const top = bottom + height
    arc(paint.enamel, r, bottom, top, start, end)
    rim(paint.trim, r - depth, r, top, start, end)
    rim(paint.channel, r, r - depth, bottom, start, end)
    arc(paint.trim, r + .018, top - .09, top, start, end)
    arc(paint.channel, r + .01, bottom, bottom + .075, start, end)
    // Vertical joints between the pearl aluminium panels.
    for (let i = Math.ceil(start * ribs / tau); i * tau / ribs < end; i++) {
      const a = i * tau / ribs
      m.box(r * Math.sin(a), bottom + height / 2, r * Math.cos(a), .023, height - .08, .026, alloy, a)
    }
  }
  function sign(r: number, y: number, w: number, h: number, title?: string) {
    const ratio = w / h
    const map = canvasMap(2048, Math.round(2048 / ratio), g => {
      const mid = g.canvas.height / 2
      g.shadowColor = 'rgba(7,34,55,.4)'
      g.shadowBlur = 7
      g.shadowOffsetY = 5
      if (title) {
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = '#005693'
        g.font = 'bold ' + Math.round(mid * 1.28) + 'px Arial, sans-serif'
        g.fillText(title, 1024, mid, 2030)
      } else drawWordmark(g, 1024, mid, Math.min(2016, g.canvas.height * 3.92), '#0059a7')
    })
    const material = new T.MeshBasicMaterial({ map, alphaTest: .27, toneMapped: false })
    arc(material, r, y - h / 2, y + h / 2, -w / (2 * r), w / (2 * r))
  }
  function build(name: string) {
    for (const [mat, parts] of batches) {
      const geo = mergeGeometries(parts)
      parts.forEach(p => p.dispose())
      const mesh = new T.Mesh(geo, mat)
      mesh.castShadow = !(mat instanceof T.MeshBasicMaterial)
      mesh.receiveShadow = true
      m.group.add(mesh)
    }
    return m.build(name)
  }
  return { m, arc, rim, band, sign, build }
}
type Shell = ReturnType<typeof shell>

function antenna(m: Kit, y: number) {
  const z = -6.7
  m.post(0, y + .5, z, 2.8, 1, alloy)
  for (let side = 0; side < 3; side++) {
    const a = tau * side / 3
    const point = (h: number, angle: number) => {
      const r = .95 - h * .048
      return [Math.sin(angle) * r, y + h, z + Math.cos(angle) * r]
    }
    m.line(point(0, a), point(12, a), .115, alloy)
    for (let i = 1; i <= 12; i++) {
      const b = a + tau / 3
      m.line(point(i - 1, a), point(i, b), .063, alloy)
      if (i % 2 === 0) m.line(point(i, a), point(i, b), .07, navy)
    }
  }
  m.post(0, y + 13, z, .19, 5.6, alloy)
  m.add('glow', 0, y + 15.84, z, .26, .34, .26, 0xff4228)
}

// The outer cylinder falls away in front, exposing a second, inset glazed drum.
// The sloping white reveal has a real soffit and an inner edge visible from above.
function lantern(s: Shell, glass: T.Material, paint: Finish) {
  const { m, arc, rim, band, sign } = s
  const top = crown + 16.9, inner = 13.57
  const lip = (a: number) => crown + .43 + 11.9 * Math.pow(1 - Math.max(0, Math.cos(a + .07)), 1.18)
    - 1.55 * Math.sin(a)
  const crest = (a: number) => lip(a) + 2.92
  arc(glass, radius, crown - .22, lip)
  arc(paint.enamel, radius + .19, lip, crest)
  rim(paint.enamel, inner - .02, radius + .19, crest)
  arc(paint.trim, radius + .23, a => crest(a) - .14, crest)
  arc(paint.light, radius + .21, lip, a => lip(a) + .07)
  for (let i = 0; i < ribs; i++) {
    const a = i * tau / ribs, h = lip(a) - crown
    m.at(0, 0, 0, a, () => {
      m.box(0, crown + h / 2, radius, .072, h, .12, navy)
      m.box(0, lip(a) + 1.45, radius + .2, .029, 2.9, .036, alloy)
      if (i % 3 === 0) m.box(0, crest(a) + .057, radius - .13, .12, .12, .33, 0x405466)
    })
  }
  arc(glass, inner, crown, top - 1.6)
  band(inner + .23, top - 2.2, 5.47)
  rim(paint.trim, 0, inner + .24, top + 3.25)
  band(inner + .79, top + 3.26, .36, -1.34, 1.34, 1.4)
  sign(inner + .32, top + .43, 21.2, 5.32)
  arc(paint.light, inner + .28, top - 2.14, top - 2.04, -1.33, 1.33)
  for (let i = -6; i <= 6; i++) {
    m.at(0, 0, 0, i * .214, () => {
      m.post(0, top + 3.21, inner + .42, .108, 1.46, alloy)
      m.add('glow', 0, top + 3.02, inner + .57, .23, .112, .32, 0xd6f6ff)
    })
  }
  for (const d of [-1, 1]) {
    m.box(d * 8.8, top + .64, -7.5, 13.68, 11.18, 2.7, pearl, d * .12)
    for (let k = -4; k <= 4; k++) {
      const offset = k * 1.45
      m.box(d * 8.8 + offset, top + .66, -6.13 - d * offset * .12, .045, 11.13, .039, alloy)
    }
    m.box(d * 8.8, top + 6.3, -7.5, 13.94, .21, 2.98, alloy, d * .12)
    m.box(d * 8.8, top + 6, -6.15, 13.58, .121, .22, navy, d * .12)
  }
  antenna(m, top + 3.24)
}

function shaft(library: Library, paint: Finish, glass: T.Material, upper: boolean, tour: boolean) {
  const s = shell(library, paint)
  const { arc, m, band } = s
  const low = upper ? glassLine : podium, high = upper ? crown : glassLine
  const cut = tour && upper
  const start = cut ? glassLine + storey : low
  arc(glass, radius, start, high)
  if (cut) arc(glass, radius, low, start, windowArc, tau - windowArc)
  // Split the ribbons into two arcs with a recessed blue service spine on either side.
  const left = -1.38, right = .43
  for (let y = low; y < high; y += storey) {
    if (cut && y === low) {
      band(radius + .38, y, 1.82, left + .043, -windowArc)
      band(radius + .38, y, .41, -windowArc, right - .043)
    } else band(radius + .38, y, 1.82, left + .043, right - .043)
    band(radius + .38, y, 1.82, right + .043, tau + left - .043)
  }
  for (const a of [left, right]) {
    m.at(0, 0, 0, a, () => {
      for (const d of [-1, 1]) {
        m.box(d * .795, (low + high) / 2, radius + .12, .161, high - low, .65, navy)
        m.box(d * .8, (low + high) / 2, radius + .466, .108, high - low, .064, alloy)
      }
    })
  }
  for (const d of [-1, 1]) {
    m.at(0, 0, 0, d * 2.3, () => {
      const end = upper ? crown + 15.4 : high
      m.box(0, (low + end) / 2, radius - .57, 4.1, end - low, 2.38, pearl)
      m.box(-d * 2.14, (low + end) / 2, radius - .35, .22, end - low, 1.94, navy)
    })
  }
  if (upper) lantern(s, glass, paint)
  return s.build(upper ? 'VNPT • swept crown and communications mast' : 'VNPT • circular office tower')
}

function entrance(library: Library, paint: Finish, glass: T.Material) {
  const { m, band, rim, arc, sign, build } = shell(library, paint)
  const eaves = grade + 6.09
  // The glazed lobby is recessed under the round podium with a clear opening for sliding doors.
  arc(glass, 14.8, grade + .17, eaves, .38, tau - .38)
  arc(glass, 14.8, grade + 4.58, eaves, -.38, .38)
  for (const d of [-1, 1]) {
    m.box(d * 3.71, grade + 2.73, 14.08, 3.46, 3.8, .18, navy, d * .16)
    m.add('pane', d * 3.71, grade + 2.73, 14.22, 3.48, 3.75, .14, 0x73d9ff, 0, d * .16)
    m.post(d * 1.982, grade + 2.73, 14.52, .14, 3.8, alloy)
    for (let i = 0; i < 7; i++) {
      const a = d * (.36 + i * .434)
      m.at(0, 0, 0, a, () => {
        m.post(0, grade + 3.11, 16.13, .69, 5.91, alloy)
        m.post(0, grade + .54, 16.13, .92, .76, navy)
        m.post(0, grade + 5.96, 16.13, .91, .25, pearl)
      })
    }
    m.post(d * 6.24, grade + 3.3, 18.1, .32, 5.8, alloy)
    m.add('stone', d * 5.91, grade + .85, 17.02, 1.55, 1.35, 4.41, pearl)
    for (let i = 0; i < 7; i++) m.orb(d * 5.9, grade + 1.64, 15.31 + i * .54, 1.34, .96, 1.15, 0x367348)
  }
  m.add('stone', 0, grade + .53, 11.57, 11.46, .61, 6.12, 0xe4e1d8)
  m.box(0, grade + 3, 8.9, 11.5, 5.9, .26, 0xb1d7ee)
  m.box(0, grade + 3.1, 9.1, 6.25, 5.8, .16, navy)
  m.panel('vnpt-reception', 0, grade + 3.43, 9.2, 4.4, 2.475, g => {
    g.fillStyle = '#103e65'
    g.fillRect(0, 0, 512, 288)
    drawWordmark(g, 256, 144, 426, '#ffffff')
  })
  for (let i = 0; i <= 5; i++)
    m.add('stone', 0, grade + .11 + i * .132, 16.85 - i * .435, 11.89 - i * .18, .136, 5.05 - .87 * i, 0xdddeda)
  arc(glass, radius - .42, eaves, podium)
  rim(paint.trim, radius + .67, 0, eaves)
  band(radius + .67, eaves, 2.62, -pi, pi, 1.25)
  band(radius + .32, eaves + 5.07, 1.94, -pi, pi, .99)
  band(radius + .43, podium - 2.06, 2.07, -pi, pi, 1.22)
  sign(radius + .75, eaves + 1.36, 29.33, 1.87, 'TẬP ĐOÀN BƯU CHÍNH VIỄN THÔNG VIỆT NAM')
  // Fan-shaped entrance canopy, polished edge, recessed downlights and front badge.
  rim(paint.enamel, 13.35, 20.19, grade + 5.69, -.414, .414)
  rim(paint.enamel, 20.19, 13.35, grade + 5.26, -.414, .414)
  arc(paint.trim, 20.19, grade + 5.26, grade + 5.69, -.414, .414)
  arc(paint.light, 20.21, grade + 5.32, grade + 5.41, -.41, .41)
  for (let j = -6; j <= 6; j++) m.at(0, 0, 0, j * .058, () =>
    m.add('glow', 0, grade + 5.23, 19.29, .229, .046, .36, 0xffecc5))
  band(14.98, grade + 4.54, 1.35, -.38, .38)
  sign(15.08, grade + 5.17, 5.29, 1.31)
  return build('VNPT • entrance and public podium')
}

export function vnptTower(library: Library, glass: T.Material, tour: boolean) {
  const paint = finishes()
  return {
    lower: shaft(library, paint, glass, false, false),
    upper: shaft(library, paint, glass, true, tour),
    base: entrance(library, paint, glass),
  }
}
