import * as T from 'three'
import { Kit, Library } from './Kit'
import { curtain } from './Curtain'
import { streets } from './Street'
import { grade, radius } from './TowerProfile'
import { vnptTower } from './VnptTower'

export { grade }
const blockWidth = 52
const factoryBlock = -2
export const factoryX = blockWidth * factoryBlock
const nickel = 0xbbc3c6
export const footprint = { width: 2 * radius, depth: 2 * radius }
function slab(m: Kit, x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) {
  const wall = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
  wall.position.set(x, y, z)
  wall.castShadow = wall.receiveShadow = true
  wall.name = 'Unitised glass façade'
  m.group.add(wall)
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
      if (tour && Math.abs(i) === Math.abs(factoryBlock) && j === 0) continue
      const k = (i + 5) * 23 + (j + 6) * 107
      const near = Math.abs(i) < 3 && Math.abs(j) < 3
      let h = 16 + ((k * 19) % 59)
      if (near) h = 20 + ((k * 27) % 39)
      if (j === -1 && Math.abs(i) < 2) h = [45, 54, 49][i + 1]
      if (i === 1 && j === 0) h = 54
      if (i === -1 && j === 0) h = tour ? 45 : 57
      if (j === 1 && Math.abs(i) < 2) h = [33, 11, 38][i + 1]
      if (tour && j >= 1 && j <= 3 && Math.abs(i) <= 3)
        h = Math.min(h, j === 1 ? 13 : j === 2 ? 30 : 48)
      const x = i * blockWidth + ((k % 5) - 2) * 1.21,
        z = j * 44 + Math.sign(j) * 7 + ((k % 3) - 1) * 1.16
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
          across > o.r + (interior ? 18 : 16) ||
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
  const { lower, upper, base } = vnptTower(library, skins[0], false)
  const { city, clearSight } = district(library, skins, tour)
  const block = streets(library, grade)
  const districtRoot = new T.Group()
  const gardens = new T.Group()
  library.terraces.addTo(gardens)
  districtRoot.add(gardens)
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
    float high=smoothstep(-.21,.22,altitude);
    haze*=mix(1.,.77,smoothstep(-.27,.05,altitude)*(1.-twilight));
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
    glazing: skins[0],
    sunset,
    district: districtRoot,
    dome,
    clearSight,
    move: (time: number, camera: T.Camera, interior: boolean, aerial: boolean) => {
      // Don't leave disconnected canopies in street shots when a foreground block is culled.
      gardens.visible = camera.position.y > grade + 15
      if (gardens.visible) library.terraces.tick(camera)
      block.foliage.tick(camera)
      block.moving.visible = !interior && !aerial
      if (block.moving.visible) block.animate(time, camera)
      block.root.visible = true
      dome.position.copy(camera.position)
    },
  }
}
