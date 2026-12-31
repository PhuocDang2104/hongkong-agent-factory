import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, Library, tau } from './Kit'
import {
  glassLine, podium, radius, storey,
} from './TowerProfile'

const alloy = 0xbdccd4, navy = 0x103e65
const ribs = 96
const pi = Math.PI
const shoulder = podium + 2 * storey
type Height = number | ((a: number) => number)
const at = (height: Height, a: number) => typeof height === 'number' ? height : height(a)

// The round glass bridge is exposed only in the cutaway.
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
export function towerSection(
  library: Library, glass: T.Material, section: 'lower' | 'bridge',
) {
  const s = shell(library, finishes())
  const { arc, m, band } = s
  const low = section === 'bridge' ? glassLine - storey : shoulder
  const high = glassLine
  arc(glass, radius, low, high)
  // Split the ribbons into two arcs with a recessed blue service spine on either side.
  const left = -1.38, right = .43
  const halfSpine = Math.atan2(.795, radius + .38)
  for (let y = low; y < high; y += storey) {
    band(radius + .38, y, 1.82, left + halfSpine, right - halfSpine)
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
  return s.build('ATOMS • exposed office storey')
}

// Split the asset on the physical display floor so the existing camera can enter
// the office. The guided tour needs an open slot for the cutaway on both legs.
export function studioTower(library: Library, glass: T.Material, tour: boolean) {
  const building = library.art.models.get('hennessy')!
  const upper = new T.Group(), lower = new T.Group(), base = new T.Group()
  for (const part of building.children) {
    const layer = part.clone()
    layer.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      if (obj.material.name === 'Vision') obj.material = glass
      obj.castShadow = obj.material.name !== 'Lobby'
      obj.receiveShadow = true
    })
    if (part.name === 'Gallery' && tour) continue
    if (part.name === 'Crown' || part.name === 'Gallery') upper.add(layer)
    else if (part.name === 'Shaft') lower.add(layer)
    else base.add(layer)
  }
  return { upper, lower, base }
}
