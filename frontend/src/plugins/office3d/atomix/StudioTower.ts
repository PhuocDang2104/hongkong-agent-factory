import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, Library, canvasMap, tau } from './Kit'
import {
  crown, drawWordmark, glassLine, grade, lanternRadius, lobbyRadius,
  podium, radialOffset, radius, storey, windowArc,
} from './TowerProfile'

const pearl = 0xf0f0eb, alloy = 0xbdccd4, navy = 0x103e65
const ribs = 96
const pi = Math.PI
const shoulder = podium + 2 * storey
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
  const enamel = new T.MeshStandardMaterial({ color: 0xe5e9e9, metalness: .28, roughness: .31 })
  enamel.name='Pearl aluminium rainscreen'
  // Each panel returns behind its neighbour. A little variation in the
  // brushed finish helps separate sheets at the distance of the overview.
  enamel.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 panelPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panelPoint=position;')
    shader.fragmentShader = 'varying vec3 panelPoint;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `
      #include <color_fragment>
      float sheet=atan(panelPoint.x,panelPoint.z)*15.278875;
      float panel=fract(floor(sheet)*.382+floor((panelPoint.y+.55)/4.25)*.237);
      float seam=abs(fract(sheet+.5)-.5);
      float gap=1.-smoothstep(0.,.014+min(fwidth(sheet)*.43,.135),seam);
      diffuseColor.rgb*=(.94+panel*.058)*(1.-gap*.135);`)
  }
  const joint = new T.MeshStandardMaterial({ color: 0xadbabf, roughness: .48 })
  const trim = new T.MeshStandardMaterial({ color: alloy, metalness: .63, roughness: .24 })
  const channel = new T.MeshStandardMaterial({ color: 0x10334a, metalness: .52, roughness: .23 })
  const light = new T.MeshBasicMaterial({ color: 0xc3ebff })
  trim.name = 'Brushed aluminium flashing'
  channel.name = 'Recessed shadow joint'
  return { enamel, trim, channel, light, joint }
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
    arc(paint.trim, r + 0.024, top - 0.112, top, start, end)
    arc(paint.channel, r + 0.018, bottom, bottom + 0.091, start, end)
    // Vertical joints between the pearl aluminium panels.
    for (let i = Math.ceil(start * ribs / tau); i * tau / ribs < end; i++) {
      const a = i * tau / ribs
      m.box(r * Math.sin(a), bottom + height / 2, r * Math.cos(a), .024, height - .08, .026, 0xd3d8d7, a)
    }
    const courses = Math.round(height / 1.24)
    for (let i = 1; i < courses; i++) {
      const y = bottom + i * height / courses
      arc(paint.joint, r + .013, y - .01, y + .01, start, end)
    }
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
  return { m, arc, rim, band, build }
}
type Shell = ReturnType<typeof shell>

// Use the browser's Vietnamese glyphs for both the faces and their extruded edges.
// All edges share one mesh, including the counters inside letters and the accents.
function raisedSign({ m, arc }: Shell, radius: number, y: number, roof = false) {
  const text = roof ? 'ATOMS' : 'HONG KONG   •   NO-CODE AGENT STUDIO'
  const width = roof ? 21.2 : 30.2, height = roof ? 5.32 : 1.66, relief = roof ? .19 : .155
  const w = roof ? 1152 : 2048, h = roof ? 290 : 112
  const vertices: number[] = [], indices: number[] = []
  function edge(x: number, row: number, dx: number, dy: number) {
    const k = vertices.length / 3
    for (const step of [0, 1]) {
      const a = ((x + dx * step) / w - .5) * width / radius
      const top = y + (.5 - (row + dy * step) / h) * height
      for (const r of [radius, radius + relief - .004]) {
        vertices.push(Math.sin(a) * r, top, Math.cos(a) * r)
      }
    }
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const map = canvasMap(w, h, g => {
    if (roof) {
      drawWordmark(g, w / 2, h / 2, w - 22, '#ffffff')
    } else {
      g.font = '700 96px Arial, sans-serif'
      const metrics = g.measureText(text)
      const ascent = metrics.actualBoundingBoxAscent
      g.translate(7, 4)
      g.scale((w - 14) / metrics.width, (h - 8) / (ascent + metrics.actualBoundingBoxDescent))
      g.fillStyle = '#ffffff'
      g.fillText(text, 0, ascent)
    }
    const pixels = g.getImageData(0, 0, w, h).data
    for (let row = 1; row < h; row++) {
      for (let x = 1; x < w; x++) {
        const i = (row * w + x) * 4 + 3
        const filled = pixels[i] >= 128
        if (filled !== (pixels[i - 4] >= 128)) edge(x, row, 0, 1)
        if (filled !== (pixels[i - w * 4] >= 128)) edge(x, row, 1, 0)
      }
    }
  })
  const border = new T.BufferGeometry()
  border.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  border.setIndex(indices)
  const sides = new T.Mesh(border, new T.MeshBasicMaterial({ color: 0x002e50, side: T.DoubleSide }))
  sides.name = text
  sides.castShadow = true
  m.group.add(sides)
  const faces = new T.MeshStandardMaterial({
    map,
    alphaTest: 0.36,
    color: 0x004e91,
    roughness: 0.47,
    metalness: 0.32,
    emissive: roof ? 0x003a73 : 0x002c51,
  })
  faces.name = roof ? 'ATOMS roof lettering' : 'ATOMS entrance lettering'
  const half = width / (2 * radius)
  arc(faces, radius + relief, y - height / 2, y + height / 2, -half, half)
}

function flags(m: Kit, r: number, base: number) {
  const map = canvasMap(384, 256, g => {
    g.fillStyle = '#da251d'
    g.fillRect(0, 0, 384, 256)
    g.fillStyle = '#ffff00'
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = i * pi / 5 - pi / 2
      const len = i % 2 ? 29.34 : 76.8
      g.lineTo(192 + Math.cos(a) * len, 128 + Math.sin(a) * len)
    }
    g.fill()
  })
  const cloth = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: .95 })
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.wind = m.library.art.wind
    shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float wave = 8.6 * uv.x + 1.1 * uv.y - 2.8 * wind + .56 * modelMatrix[3].x;
      transformed.y -= uv.x * (.27 + .07 * sin(wave * .5));
      transformed.z += uv.x * (.125 * sin(wave) + .032 * sin(2.12 * wave));`,
    )
  }
  const fabric = new T.PlaneGeometry(1.44, .96, 20, 5)
  fabric.translate(.72, -.48, 0)
  for (let i = -2; i <= 2; i++) {
    const a = i * .158 - .026
    const x = r * Math.sin(a), z = r * Math.cos(a)
    m.post(x, base + 1.3, z, .061, 2.6, alloy)
    m.post(x, base + .09, z, .145, .18, navy)
    m.orb(x, base + 2.6, z, .117, .144, .117, 0xf1be51)
    const flag = new T.Mesh(fabric, cloth)
    flag.position.set(x, base + 2.49, z)
    flag.rotation.y = a * .48 - .14
    m.group.add(flag)
  }
}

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
  const { m, arc, rim, band } = s
  const top = crown + 16.9, inner = lanternRadius
  const lip = (a: number) => crown + .43 + 11.9 * Math.pow(1 - Math.max(0, Math.cos(a + .07)), 1.18)
    - 1.55 * Math.sin(a)
  const crest = (a: number) => lip(a) + 2.92
  arc(glass, radius, crown - .22, lip)
  arc(paint.enamel, radius + .19, lip, crest)
  rim(paint.enamel, inner - .02, radius + .19, crest)
  arc(paint.trim, radius + .23, a => crest(a) - .14, crest)
  arc(paint.channel, radius + 0.226, lip, a => lip(a) + 0.28)
  arc(
    paint.light,
    radius + 0.237,
    a => lip(a) + 0.08,
    a => lip(a) + 0.173,
  )
  // Standing seams and a small kerb follow the sweep of the white crown.
  arc(paint.trim, inner + 0.27, crest, a => crest(a) + 0.23)
  rim(paint.trim, inner, inner + 0.27, a => crest(a) + 0.23)
  for (let i = 0; i < ribs; i++) {
    const a = i * tau / ribs, h = lip(a) - crown
    m.at(0, 0, 0, a, () => {
      m.box(0, crown + h / 2, radius, .072, h, .12, navy)
      m.box(0, lip(a) + 1.45, radius + .2, .029, 2.9, .036, alloy)
      if (i % 3 === 0) {
        m.box(0, crest(a) + 0.057, radius - 0.13, 0.12, 0.12, 0.33, 0x405466)
        m.box(0, crest(a) + 0.023, (radius + inner) / 2 + 0.18, 0.029, 0.052, 4.41, 0xadbbc0)
      }
    })
  }
  arc(glass, inner, crown, top - 1.6)
  band(inner + .23, top - 2.2, 5.47)
  rim(paint.trim, 0, inner + .24, top + 3.25)
  band(inner + .79, top + 3.26, .36, -1.34, 1.34, 1.4)
  raisedSign(s, inner + 0.25, top + 0.43, true)
  for (const a of [-2.6, -1.88, 1.9, 2.63]) {
    m.at(0, 0, 0, a, () => {
      m.box(0, top + 3.78, inner - 3.24, 3.34, 1.09, 1.751, 0x7d909a)
      for (let i = 0; i < 6; i++) m.box(0, top + 3.44 + 0.143 * i, inner - 2.36, 3.25, 0.048, 0.12, 0xbcced6)
    })
  }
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

// The floor transition reveals one extra storey. Build it from exactly the
// same panels and service spines as the main shaft, including the rear piers.
export function towerSection(
  library: Library, glass: T.Material, section: 'lower' | 'upper' | 'bridge', tour = false, paint = finishes(),
) {
  const s = shell(library, paint)
  const { arc, m, band } = s
  const upper = section === 'upper'
  const low = upper ? glassLine : section === 'bridge' ? glassLine - storey : shoulder
  const high = upper ? crown : glassLine
  const cut = tour && upper
  const start = cut ? glassLine + storey : low
  arc(glass, radius, start, high)
  if (cut) arc(glass, radius, low, start, windowArc, tau - windowArc)
  // Split the ribbons into two arcs with a recessed blue service spine on either side.
  const left = -1.38, right = .43
  const halfSpine = Math.atan2(.795, radius + .38)
  for (let y = low; y < high; y += storey) {
    if (cut && y === low) {
      band(radius + .38, y, 1.82, left + halfSpine, -windowArc)
      band(radius + .38, y, .41, -windowArc, right - halfSpine)
    } else band(radius + .38, y, 1.82, left + halfSpine, right - halfSpine)
    band(radius + .38, y, 1.82, right + halfSpine, tau + left - halfSpine)
  }
  for (const a of [left, right]) {
    m.at(0, 0, 0, a, () => {
      for (const d of [-1, 1]) {
        m.box(d * .795, (low + high) / 2, radius + .12, .161, high - low, .65, navy)
        m.box(d * .8, (low + high) / 2, radius + .466, .108, high - low, .064, alloy)
      }
      for (let y = low; y < high; y += storey) {
        m.box(0, y + 0.916, radius + 0.163, 1.43, 1.795, 0.17, 0x144165)
        m.add('alloy', 0, y + 0.887, radius + 0.254, 1.39, 0.048, 0.042, alloy)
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
  if (section === 'bridge') return s.build('ATOMS • exposed office storey')
  return s.build(upper ? 'ATOMS • swept crown and communications mast' : 'ATOMS • circular office tower')
}

function podiumLevels(s: Shell, paint: Finish, glass: T.Material) {
  const { m, band, rim, arc } = s
  const terrace = radius + 2.76, upper = radius + 1.04, setback = radius - .79
  const sill = grade + 8.11, fascia = grade + 10.9, ledge = grade + 15.15
  // The front steps out in two stages. Clad returns close each edge of a recessed window slot.
  function returnWall(angle: number, inner: number, outer: number, lo: number, hi: number) {
    m.at(0, 0, 0, angle, () => {
      m.box(0, (lo + hi) / 2, (inner + outer) / 2, .133, hi - lo, outer - inner, pearl)
      m.box(0, (lo + hi) / 2, outer - .08, .15, hi - lo, .12, 0xd3d8da)
    })
  }
  arc(glass, setback, sill, shoulder)
  band(radius + .25, sill, .74)
  band(radius + .25, fascia, ledge - fascia, 1.1, tau - 1.1, 1.14)
  band(terrace, sill, .47, -1.1, 1.1, 3.72)
  band(terrace, fascia, ledge - fascia, -1.1, 1.1, 3.72)
  rim(paint.enamel, setback, terrace, ledge + .03, -1.1, 1.1)
  // A single continuous ribbon of blue glass separates the lettering from the entrance roof.
  arc(glass, terrace - 1.2, sill + .47, fascia, -.79, .79)
  raisedSign(s, terrace + 0.018, (fascia + ledge) / 2)
  for (const d of [-1, 1]) {
    const start = d > 0 ? .771 : -1.1
    // Dark granite reveals below the cream cladding keep the side returns grounded.
    band(terrace, grade + .18, fascia - grade - .18, start, start + .329, 5.2)
    arc(paint.channel, terrace + .04, grade + .18, grade + .76, start, start + .329)
    returnWall(d * .771, lobbyRadius + .02, terrace, grade + .18, fascia)
    returnWall(d * 1.1, lobbyRadius + .02, terrace, grade + .18, ledge)
    m.at(0, 0, 0, d * .771, () => {
      for (let i = 0; i < 5; i++) {
        const z = lobbyRadius + .64 + 1.26 * i
        m.add('stone', -d * .071, grade + .48, z, .053, .61, 1.249, 0x677883)
        for (let j = 0; j < 6; j++) {
          m.box(-d * .08, grade + 1.4 + 1.22 * j, z, .039, 1.204, 1.239, 0xd7dcdd)
        }
      }
    })
    // Pairs of cylindrical columns carry the outer wall above the intermediate glazing.
    for (const a of [.225, .61]) {
      m.at(0, 0, 0, d * a, () => {
        m.post(0, (sill + fascia) / 2, terrace - .62, .56, fascia - sill, pearl)
      })
    }
  }
  // The two upper slots sit behind a shallower curved parapet and full-height end piers.
  band(upper, ledge, .98, -1.06, 1.06, 1.93)
  band(upper, ledge + 3.71, 1.17, -1.06, 1.06, 1.93)
  band(upper, ledge + 7.6, 1.09, -1.06, 1.06, 1.93)
  for (const d of [-1, 1]) {
    const start = d > 0 ? .873 : -1.06
    band(upper + .036, ledge, 8.69, start, start + .187, 1.96)
    returnWall(d * .873, setback, upper, ledge, ledge + 8.69)
    returnWall(d * 1.06, setback, upper, ledge, ledge + 8.69)
    for (const a of [.219, .654]) {
      m.at(0, 0, 0, a * d, () => {
        m.post(0, ledge + 4.35, upper - .6, .65, 8.7, pearl)
      })
    }
  }
  for (let i = 0; i < 3; i++) band(radius + .25, ledge + i * 3.8, 1.15, 1.06, tau - 1.06, 1.14)
  // Transition back to the cylindrical curtain wall without a seam through the next window.
  rim(paint.trim, setback, radius, shoulder)
  for (let i = -15; i <= 15; i++) {
    m.at(0, 0, 0, i * tau / ribs, () => {
      m.box(0, ledge + 5.53, setback + .044, .04, 10.99, .092, navy)
    })
  }
}

function portico(s: Shell, paint: Finish) {
  const { m, arc, rim } = s
  const top = grade + 7.73, outer = radius + 3.64, inner = outer - 7.54
  // Thin projecting fan canopy with a coved underside, dark shadow line and warm downlights.
  rim(paint.enamel, inner, outer, top, -.515, .515)
  rim(paint.channel, outer, inner, top - 0.34, -0.515, 0.515)
  arc(paint.trim, outer, top - .34, top, -.515, .515)
  arc(paint.channel, outer + .012, top - .16, top - .087, -.515, .515)
  arc(paint.light, outer + .015, top - .31, top - .267, -.515, .515)
  for (let i = -7; i <= 7; i++) {
    m.at(0, 0, 0, i * .066, () => {
      m.box(0, top - .354, inner + 3.65, .022, .032, 7.31, alloy)
      for (const z of [inner + 2.27, outer - .66]) {
        m.post(0, top - .369, z, .29, .06, navy)
        m.add('glow', 0, top - .406, z, .181, .024, .18, 0xffe7b5)
      }
    })
  }
  // Timber soffit strips terminate at the curved canopy, leaving a gap
  // for the two rows of recessed lights and the central service channel.
  for (let i = -36; i <= 36; i++) {
    const a = i * 0.01375
    m.at(0, 0, 0, a, () => {
      for (const [z, length] of [
        [inner + 1.07, 1.86],
        [inner + 4.575, 3.925],
      ]) {
        m.add('oak', 0, top - 0.367, z, z * 0.0113, 0.047, length, i % 3 ? 0xffead0 : 0xe6c099)
      }
    })
  }
  for (const r of [inner + 2.54, outer - .95]) {
    rim(paint.light, r + 0.073, r, top - 0.404, -0.504, 0.504)
  }
  for (const d of [-1, 1]) {
    m.at(0, 0, 0, d * .515, () => m.box(0, top - .17, (inner + outer) / 2, .084, .34, 7.54, alloy))
    for (const a of [Math.asin(5.65 / (radius + .13)), .506, .69]) {
      m.at(0, 0, 0, d * a, () => {
        const r = a === .69 ? radius - .9 : radius + .13
        const cap = a === .69 ? grade + 8.11 : top - .34
        m.post(0, (cap + grade) / 2, r, 0.79, cap - grade, 0xc2cbce)
        m.shade(0, r, 2.4, 2.4, grade + .182)
        m.post(0, grade + 0.53, r, 0.94, 0.71, 0x475b66)
        m.post(0, grade + 0.913, r, 0.922, 0.062, 0xb4a486)
        m.post(0, cap - .094, r, .91, .19, pearl)
        for (const y of [1.54, 3.04, 4.54, 6.04]) m.post(0, grade + y, r, .798, .022, alloy)
      })
    }
  }
  flags(m, outer - .36, top)
}

function entrance(library: Library, paint: Finish, glass: T.Material) {
  const s = shell(library, paint)
  const { m, band, rim, arc } = s
  const gallery = grade + 4.85, soffit = grade + 8.11
  // Retain the four-metre clear opening and the original door leaves.
  const doorArc = Math.asin(2 / lobbyRadius)
  arc(glass, lobbyRadius, grade + .17, gallery, doorArc, tau - doorArc)
  arc(glass, lobbyRadius + .4, gallery, soffit)
  rim(paint.enamel, radius + .25, 0, soffit)
  band(lobbyRadius + 2.18, gallery - .28, .48, -pi, pi, 2.31)
  for (const d of [-1, 1]) {
    for (const a of [doorArc, .25, .365]) {
      m.at(0, 0, 0, d * a, () => {
        m.post(0, grade + 2.73, lobbyRadius + .04, .126, 3.83, alloy)
      })
    }
    for (let i = 0; i < 6; i++) {
      const a = d * (.516 + i * .47)
      m.at(0, 0, 0, a, () => {
        m.post(0, grade + 4.14, lobbyRadius + 1.33, .69, 7.96, pearl)
        m.post(0, grade + .54, lobbyRadius + 1.33, .92, .76, navy)
        m.post(0, soffit - .13, lobbyRadius + 1.33, .91, .25, pearl)
      })
    }
  }
  m.at(0, 0, radialOffset, 0, () => reception(m))
  podiumLevels(s, paint, glass)
  portico(s, paint)
  return s.build('ATOMS • entrance and public podium')
}

// Translate the entire entrance as a unit so handrails, stair treads,
// reception furniture and branding retain their original dimensions.
function reception(m: Kit) {
  m.add('stone', 0, grade + .53, 11.57, 11.46, .61, 6.12, 0xe4e1d8)
  m.box(0, grade + 3, 8.9, 11.5, 5.9, .26, 0xb1d7ee)
  m.box(0, grade + 3.1, 9.1, 6.25, 5.8, .16, navy)
  // The front desk is behind the path of the automatic doors.
  m.add('stone', 0, grade + 1.423, 10.87, 4.78, 1.16, 1.11, 0xe1e4db)
  m.add('oak', 0, grade + 2.039, 10.88, 4.94, 0.088, 1.216, 0xffe2bd)
  m.add('glow', 0, grade + 1.904, 11.435, 4.74, 0.04, 0.039, 0xffde9e)
  for (const side of [-1, 1]) {
    m.add('alloy', side * 2.066, grade + 2.72, 14.754, 0.096, 3.823, 0.172, alloy)
    for (let j = 0; j < 8; j++) {
      m.add('oak', side * (3.24 + j * 0.258), grade + 2.977, 9.165, 0.164, 4.23, 0.198, 0xffddba)
    }
    m.add('stone', side * 4.449, grade + 1.173, 13.42, 1.342, 0.694, 0.933, 0x575c57)
  }
  m.add('alloy', 0, grade + 4.572, 14.815, 4.32, 0.183, 0.331, navy)
  m.add('glow', 0, grade + 4.474, 14.866, 4.14, 0.045, 0.159, 0xffe5b9)
  m.panel('atoms-reception', 0, grade + 3.43, 9.2, 4.4, 2.475, g => {
    g.fillStyle = '#103e65'
    g.fillRect(0, 0, 512, 288)
    drawWordmark(g, 256, 144, 426, '#ffffff')
  })
  for (let i = 0; i <= 5; i++) {
    m.add(
      'stone',
      0,
      grade + 0.11 + i * 0.132,
      16.85 - i * 0.435,
      11.89 - i * 0.18,
      0.136,
      5.05 - 0.87 * i,
      0xdddeda,
    )
    m.add('alloy', 0, grade + 0.166 + i * 0.132, 19.376 - i * 0.87, 11.89 - i * 0.18, 0.033, 0.042, 0x7a8388)
  }
  for (const side of [-1, 1]) {
    const x = side * 4.91
    for (const i of [0, 2, 4]) m.post(x, grade + 0.652 + i * 0.132, 19.012 - i * 0.87, 0.057, 0.946, alloy)
    m.line([x, grade + 1.074, 19.35], [x, grade + 1.702, 15.16], 0.075, alloy)
  }
}

export function studioTower(library: Library, glass: T.Material, tour: boolean) {
  const paint = finishes()
  return {
    lower: towerSection(library, glass, 'lower', false, paint),
    upper: towerSection(library, glass, 'upper', tour, paint),
    base: entrance(library, paint, glass),
  }
}
