import * as T from 'three'
import { Kit, Library, ink } from './Kit'
import { curtain } from './Curtain'
import { streets } from './Street'

export const grade = -82
const blockWidth = 52
const factoryBlock = -2
export const factoryX = blockWidth * factoryBlock
const nickel = 0xbbc3c6
const glassLine = -0.55
export const footprint = { width: 36.8, depth: 24.63 }
function identity(m: Kit, x: number, y: number, z: number, w: number, h: number, title: string) {
  m.box(x, y, z, w, h, 0.16, 0x101923)
  m.panel('city-' + title, x, y, z + 0.084, w, h, (g) => {
    g.fillStyle = '#121922'
    g.fillRect(0, 0, 512, 288)
    g.fillStyle = '#f6f8f9'
    g.font = 'bold 147px sans-serif'
    g.textAlign = 'center'
    g.fillText(title, 256, 202, 452)
  })
}

function slab(m: Kit, x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) {
  const wall = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
  wall.position.set(x, y, z)
  wall.castShadow = wall.receiveShadow = true
  wall.name = 'Unitised glass façade'
  m.group.add(wall)
}
function transfer(library: Library, glass: T.Material) {
  const m = new Kit(library)
  // Recessed glazed lobby below the flared structural transfer zone.
  slab(m, 0, -78.24, 0, 19.2, 7.48, 13.308, glass)
  for (let i = 0; i < 24; i++) {
    const w = 19.47 + (i * 17.29) / 23,
      d = 13.44 + (i * 10.99) / 23,
      y = -74.76 + i * 0.537
    m.box(0, y, 0, w, 0.559, d, 0x535455)
    m.add('metal', 0, y + 0.191, 0, w + 0.462, 0.128, d + 0.43, nickel)
  }
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      m.line([i * 9.42, -74.79, s * 6.896], [i * 18.335, -62.23, s * 12.69], 0.581, 0xd4d1cb)
      m.line([s * 9.931, -74.79, i * 6.67], [s * 18.791, -62.23, i * 12.39], 0.567, 0xd4d1cd)
    }
    m.add('metal', 0, -62.327, s * 12.335, 37.08, 0.613, 0.489, 0x182430)
    m.add('metal', s * 18.43, -62.327, 0, 0.482, 0.617, 24.438, 0x182430)
    for (let i = -5; i <= 5; i++) m.post(i * 1.875, -78.1, s * 6.739, 0.16, 7.9, nickel)
    m.add('stone', s * 9.613, -78.111, 0, 0.52, 7.82, 13.89, 0xccc8c1)
    m.post(7.41 * s, -78.65, 10.13, 0.27, 5.766, nickel)
  }
  identity(m, 0, -57.883, 12.634, 10.992, 2.079, 'A T O M I X')
  m.add('metal', 0, -76.281, 8.4, 17.8, 0.433, 6.18, 0x212933)
  m.add('metal', 0, -76.532, 8.4, 17.872, 0.092, 6.25, nickel)
  for (let i = -7; i < 8; i++) m.add('glow', i * 1.04, -76.6, 10.832, 0.083, 0.038, 0.073, 0xfff3c2)
  identity(m, 0, -77.622, 7.668, 9.5, 1.428, 'A T O M I X')
  for (let i = 0; i < 6; i++)
    m.add(
      'stone',
      0,
      grade + 0.118 + 0.132 * i,
      10.114 - i * 0.444,
      15.768 - 0.246 * i,
      0.145,
      6.663 - 0.803 * i,
      0xccc9c2,
    )
  return m.build('Transfer structure and lobby')
}

function shaft(library: Library, mat: T.Material, upper: boolean, cutaway = false) {
  const m = new Kit(library)
  const opening = upper && cutaway
  const count = upper && !opening ? 18 : 17,
    h = 3.63 * count,
    y = glassLine + (opening ? 3.63 : 0) + ((upper ? 1 : -1) * h) / 2
  if (opening) {
    // A single real storey is reserved for the walk-through office.
    for (const side of [-1, 1]) slab(m, side * 12.88, glassLine + 1.815, 0, 11.04, 3.63, footprint.depth, mat)
  }
  slab(m, 0, y, 0, footprint.width, h, footprint.depth, mat)
  for (const s of [-1, 1]) {
    // Anodised fins are geometry. Window recesses and interiors are resolved by the shared curtain shader.
    for (let i = -15; i <= 15; i++) {
      const x = (i * footprint.width) / 30
      m.add('metal', x, y, s * 12.399, 0.086, h, 0.223, 0xd2d6d7)
      m.box(x, y, s * 12.516, 0.039, h, 0.013, 0xe1e2de)
    }
    for (let i = -10; i <= 10; i++)
      m.add('metal', s * 18.473, y, (i * footprint.depth) / 20, 0.211, h, 0.085, 0xc5ced3)
    for (let i = 0; i < count; i++) {
      const a = y - h / 2 + (i + 0.072) * 3.63
      m.add('metal', 0, a, s * 12.342, 36.876, 0.088, 0.072, 0x889092)
      m.add('metal', s * 18.422, a, 0, 0.085, 0.088, 24.622, 0x737b7e)
    }
    for (const x of [-7.359, 7.359]) {
      m.box(x, y, s * 12.445, 0.664, h, 0.312, 0x10171c)
      m.add('metal', x - 0.35, y, s * 12.544, 0.083, h, 0.236, 0x424c52)
    }
    m.box(s * 18.522, y, 1.23, 0.35, h, 0.683, 0x131b21)
  }
  if (upper) {
    const top = y + h / 2
    m.add('stone', 0, top + 0.18, 0, 37.13, 0.358, 24.978, 0x9fa3a4)
    roof(m, 0, top + 0.38, 0, 36.9, 24.64, 2)
    for (const s of [-1, 1]) {
      m.line([s * 17.2, top, 10.83], [s * 17.2, top + 4.91, 10.83], 0.079, ink)
      m.add('glow', s * 17.2, top + 4.91, 10.83, 0.106, 0.147, 0.106, 0xff4421)
    }
  }
  return m.build(upper ? 'Crown and levels above 23' : 'Main tower • below level 23')
}

function roof(m: Kit, x: number, y: number, z: number, w: number, d: number, style: number) {
  const b = style % 2 ? 1 : -1
  m.add('stone', x, y, z, w + 0.165, 0.32, d + 0.165, 0x9f9d98)
  for (const sign of [-1, 1]) {
    m.box(x, y + 0.312, z + sign * (d / 2 - 0.1), w, 0.48, 0.188, 0xbbbcb8)
    m.box(x + sign * (w / 2 - 0.1), y + 0.312, z, 0.184, 0.48, d, 0xbbbcb8)
  }
  m.add('stone', x - w * 0.191, y + 1.575, z - d * 0.192 * b, w * 0.46, 2.977, d * 0.4, 0xb4b1ac)
  for (let level = 0; level < 7; level++)
    m.box(x - w * 0.191, y + 0.52 + level * 0.324, z - d * 0.192 * b, w * 0.47, 0.183, d * 0.408, 0x5a636b)
  if (style === 1 || style === 3 || style === 5) {
    // Rear roof terraces have a planted edge and a louvred service screen.
    m.box(x, y + 0.234, z + d * 0.211, w * 0.896, 0.104, d * 0.365, 0x526045)
    for (let i = 0; i < 12; i++) {
      const px = x + (i - 5.5) * w * 0.071
      m.add('oak', px, y + 0.334, z + d * 0.217, w * 0.065, 0.095, d * 0.234, 0xc6b5a3)
    }
    m.add('stone', x, y + 0.533, z + d * 0.382, w * 0.872, 0.583, 1.73, 0x938d83)
    m.box(x, y + 0.852, z + d * 0.382, w * 0.835, 0.109, 1.54, 0x24301e)
    for (let i = 0; i < 7; i++) {
      const tree = m.library.terraces.at(
        'canopy',
        x + (i - 3) * w * 0.115,
        y + 0.887,
        z + d * 0.38,
        0.635 + 0.096 * (i % 3),
        i * 1.763,
      )
      tree.userData.roof = m.group
    }
    return
  }
  const count = Math.max(2, Math.floor(w / (style === 6 ? 9 : 6)))
  for (let i = 0; i < count; i++) {
    const px = x + (i - (count - 1) * 0.5) * 2.93,
      pz = z + d * 0.235 * b
    m.add('metal', px, y + 0.884, pz, 2.694, 1.42, 3.62, 0x9ba4ad)
    for (const sign of [-1, 1]) {
      m.post(px, y + 1.643, pz + sign * 0.819, 1.432, 0.151, 0x273843)
      m.post(px, y + 1.743, pz + sign * 0.819, 0.312, 0.135, nickel)
      for (let j = 0; j < 3; j++)
        m.box(px, y + 1.723, pz + sign * 0.819, 0.048, 0.022, 1.4, 0x647680, j * 1.047)
    }
  }
  for (let i = 0; i < 3; i++)
    m.post(x + w * 0.345 - i * 0.314, y + 0.46, z, 0.126, d * 0.848, 0x797e84, Math.PI / 2)
}

function district(library: Library, skins: T.Material[], tour: boolean) {
  const city = new T.Group()
  const neighbours: { model: T.Group; x: number; z: number; r: number; h: number; details: T.Group }[] = []
  function site(x: number, z: number, w: number, d: number, height: number, style: number, near = false) {
    const m = new Kit(library),
      h = height + grade
    slab(m, x, grade + height / 2, z, w, height, d, skins[style])
    const trim = [0x78868e, 0xcbbda9, 0xc9c3b8, 0x33434f, 0x2b3943, 0xdfdacf, 0x506674][style]
    const cap = new Kit(library)
    if (near) roof(cap, x, h, z, w, d, Math.abs(x) < 20 && z < 0 ? 3 : style % 2 && h > -1 ? 4 : style)
    else {
      m.box(x, h + 0.175, z, w + 0.36, 0.52, d + 0.38, 0x92979c)
      m.box(x + w * 0.147, h + 1.59, z - d * 0.11, w * 0.535, 2.94, d * 0.527, trim)
    }
    if (near) {
      const step = style === 1 || style === 5 ? 3 : 2
      const interval = 3.647 + style * 0.091
      for (const side of [-1, 1]) {
        for (let j = 0; j <= 10; j += step) {
          cap.box(
            x + (j / 10 - 0.5) * w,
            grade + height * 0.5,
            z + side * d * 0.5,
            0.281,
            height,
            0.436,
            trim,
          )
          cap.box(
            x + side * w * 0.5,
            grade + height * 0.5,
            z + (j / 10 - 0.5) * d,
            0.442,
            height,
            0.285,
            trim,
          )
        }
        if (style === 6) {
          for (let floor = 0; floor < height - 14; floor += 14) {
            for (const k of [-1, 1])
              cap.line(
                [x + k * w * 0.498, grade + floor, z + side * (d / 2 + 0.08)],
                [x - k * w * 0.498, grade + floor + 14, z + side * (d / 2 + 0.08)],
                0.513,
                0xc1c6cb,
              )
          }
        }
        for (let f = grade + 4; f < h; f += interval * (style === 1 ? 1 : 3)) {
          cap.box(x, f, z + (side * d) / 2, w + 0.17, 0.254, 0.758, trim)
          cap.box(x + (side * w) / 2, f, z, 0.736, 0.253, d + 0.139, trim)
        }
      }
      cap.add('stone', x, grade + 6.113, z, w + 1.818, 0.515, d + 1.844, 0xc4b9a9)
      for (let k = -2; k <= 2; k++)
        for (const side of [-1, 1]) {
          cap.post(x + k * w * 0.215, grade + 3, z + side * (d / 2 + 0.426), 0.324, 6, 0xbabbb5)
          cap.add(
            'glow',
            x + k * w * 0.215,
            grade + 5.837,
            z + side * (d / 2 + 0.477),
            0.822,
            0.041,
            0.147,
            0xffe7bb,
          )
        }
    }
    const model = m.build('Central streetscape')
    const details = cap.build('Brise soleil and rooftop equipment')
    model.add(details)
    city.add(model)
    neighbours.push({ x, z, h: h + 3.5, r: Math.hypot(w, d) / 2, model, details })
  }
  // Parallel blocks, staggered towers and cross streets, leaving a clear space at the plaza.
  for (let i = -5; i <= 5; i++)
    for (let j = -6; j <= 6; j++) {
      if (!i && !j) continue
      // One complete commercial block separates the factory from the office tower.
      if (tour && i === factoryBlock && j === 0) continue
      const k = (i + 5) * 23 + (j + 6) * 107
      const near = Math.abs(i) < 3 && Math.abs(j) < 3
      let h = 29 + ((k * 19) % 104)
      if (near) h = 38 + ((k * 27) % 63)
      if (j === -1 && Math.abs(i) < 2) h = [65, 74, 85][i + 1]
      if (i === 1 && j === 0) h = 75
      if (i === -1 && j === 0) h = tour ? 54 : 81
      if (j === 1 && Math.abs(i) < 2) h = [53, 43, 66][i + 1]
      if (tour && j >= 1 && j <= 3 && i >= factoryBlock && i <= 1)
        h = Math.min(h, j === 1 ? 24 : j === 2 ? 35 : 52)
      const x = i * blockWidth + ((k % 5) - 2) * 1.21,
        z = j * 44 + ((k % 3) - 1) * 1.16
      const style = i === 1 && j === -1 ? 6 : j === -1 && i === 0 ? 3 : 1 + ((k * 19 + Math.abs(i)) % 6)
      site(x, z, 24 + (k % 9), 15 + ((k * 7) % 9), h, style, near)
    }
  return {
    city,
    clearSight(eye: T.Vector3, interior: boolean) {
      const r = Math.max(0.01, Math.hypot(eye.x, eye.z))
      for (const o of neighbours) {
        const along = (o.x * eye.x + o.z * eye.z) / r
        const across = Math.abs(o.x * eye.z - o.z * eye.x) / r
        const y = interior ? -6 : -80
        const cutoff = y + (eye.y - y) * Math.min(1, Math.max(0, along - o.r) / r)
        o.model.visible =
          (interior && o.h < 4) ||
          along < 0 ||
          across > o.r + (interior ? 13 : 10) ||
          along > r + o.r ||
          o.h < cutoff
        o.details.visible = Math.hypot(o.x - eye.x, o.z - eye.z) < (interior ? 237 : 265)
      }
    },
  }
}

export function surroundings(library: Library, tour = false) {
  const sunset = { value: 0 }
  const skins = Array.from({ length: 7 }, (_, i) => curtain(library.art, sunset, i))
  const lower = shaft(library, skins[0], false)
  const upper = shaft(library, skins[0], true, tour)
  const base = transfer(library, skins[0])
  const { city, clearSight } = district(library, skins, tour)
  const block = streets(library, grade)
  const districtRoot = new T.Group()
  library.terraces.addTo(districtRoot)
  districtRoot.add(city, lower, upper, base, block.root)
  const dome = new T.Mesh(
    new T.SphereGeometry(570, 48, 32),
    new T.MeshBasicMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      map: library.art.maps.get('sky'),
      toneMapped: false,
    }),
  )
  dome.material.onBeforeCompile = (shader) => {
    shader.uniforms.twilight = sunset
    shader.vertexShader =
      'varying float altitude;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\naltitude=normalize(position).y;',
      )
    shader.fragmentShader =
      'uniform float twilight;varying float altitude;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    vec3 haze=mix(vec3(.591,.711,.809),vec3(.007,.021,.069),twilight);
    float high=smoothstep(.001,.24,altitude);
    diffuseColor.rgb=mix(haze,diffuseColor.rgb*vec3(.99,1.06,1.13),high);
   `,
      )
  }
  dome.rotation.y = -1.61
  dome.renderOrder = -1
  districtRoot.add(dome)
  return {
    upper,
    lower,
    sunset,
    district: districtRoot,
    dome,
    clearSight,
    move: (time: number, camera: T.Camera, interior: boolean, aerial: boolean) => {
      library.terraces.tick(camera)
      block.foliage.tick(camera)
      block.moving.visible = !interior && !aerial
      if (block.moving.visible) block.animate(time, camera)
      block.root.visible = true
      dome.position.copy(camera.position)
    },
  }
}
