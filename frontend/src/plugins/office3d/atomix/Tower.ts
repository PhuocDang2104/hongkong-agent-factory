import * as T from 'three'
import { Kit, Library } from './Kit'
import { curtain } from './Curtain'
import { blockZ, streets } from './Street'
import { grade, halfSpan, side } from './TowerProfile'
import { studioTower } from './StudioTower'

export { grade }
const blockWidth = 52
const factoryBlock = -2
export const factoryX = blockWidth * factoryBlock
const nickel = 0xbbc3c6
export const footprint = { width: side, depth: side }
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
  if (style === 2 || style === 4) {
    for (let row = 0; row < 2; row++) {
      for (let column = -3; column <= 3; column++) {
        const xx = x + column * w * 0.126,
          zz = z - d * (0.145 + row * 0.186)
        m.box(xx, y + 0.58, zz, w * 0.125, 0.104, d * 0.173, 0xa5b3ba, 0, 0.145)
        m.box(xx, y + 0.642, zz, w * 0.119, 0.034, d * 0.165, 0x244363, 0, 0.145)
        m.box(xx, y + 0.671, zz, 0.037, 0.029, d * 0.165, 0x94aebe, 0, 0.145)
      }
    }
    return
  }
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

// Setbacks keep the skyline legible from above and break up the view through
// the office windows. Block indices, not random numbers, determine each plot.
function district(library: Library, skins: T.Material[], tour: boolean) {
  const city = new T.Group()
  const neighbours: { model: T.Group; x: number; z: number; r: number; h: number; details: T.Group }[] = []
  function site(x: number, z: number, w: number, d: number, height: number, style: number, near: boolean, plot: number) {
    const m = new Kit(library),
      h = height + grade
    const trim = [0x78868e, 0xcbbda9, 0xc9c3b8, 0x33434f, 0x2b3943, 0xdfdacf, 0x506674][style]
    const cap = new Kit(library)
    const tiered = height > 25 && (plot % 4 === 0 || plot % 7 === 2)
    const attached = near && height < 33 && plot % 2 === 1
    if (attached) {
      // Narrow shop houses share party walls but have independent rooflines.
      const bay = w / 4
      for (let i = 0; i < 4; i++) {
        const xx = x + (i - 1.5) * bay
        const levels = Math.max(2, Math.floor(height / 4) - ((i + plot) % 3))
        const top = grade + levels * 4
        slab(m, xx, grade + levels * 2, z, bay - 0.09, levels * 4, d, skins[[1, 5, 3, 2][i]])
        cap.box(xx, top, z, bay + 0.03, 0.36, d + 1.7, trim)
        cap.box(xx + 0.41, top + 1.22, z + d * 0.16, bay * 0.67, 2.31, d * 0.36, 0xa3a79d)
        for (const sign of [-1, 1]) {
          const zz = z + sign * (d / 2 + 0.59)
          for (let j = 1; j < levels; j++) {
            const y = grade + 4 * j
            cap.box(xx, y, zz, bay - 0.02, 0.22, 1.36, 0xe4d8c9)
            cap.box(xx, y + 0.48, zz + sign * 0.61, bay - 0.04, 0.81, 0.115, i % 2 ? 0x7a8d92 : 0xcbaf84)
          }
          cap.box(xx, grade + 3.38, zz, bay - 0.17, 0.18, 1.79, i % 2 ? 0x335c61 : 0xaf7352, 0, sign * 0.16)
        }
      }
    } else if (tiered) {
      const shoulder = height * 0.59,
        side = plot % 3 === 0 ? -1 : 1
      const xx = x + side * w * 0.134,
        zz = z - d * 0.09
      slab(m, x, grade + shoulder / 2, z, w, shoulder, d, skins[style])
      slab(m, xx, grade + (height + shoulder) / 2, zz, w * 0.68, height - shoulder, d * 0.74, skins[style])
      m.box(x, grade + shoulder, z, w + 0.49, 0.47, d + 0.51, trim)
      m.box(xx, h, zz, w * 0.68 + 0.49, 0.6, d * 0.74 + 0.47, trim)
      if (near) {
        roof(cap, xx, h, zz, w * 0.68, d * 0.74, style)
        const deckX = x - side * w * 0.36
        cap.box(deckX, grade + shoulder + 0.36, z, w * 0.223, 0.31, d * 0.92, 0x65855e)
        for (let j = -1; j <= 1; j++) {
          const o = library.terraces.at(
            'canopy',
            deckX,
            grade + shoulder + 0.51,
            z + j * d * 0.29,
            1.08,
            plot + j,
          )
          o.userData.roof = cap.group
        }
        for (let j = -3; j <= 3; j++) {
          cap.box(
            xx + j * w * 0.095,
            grade + (height + shoulder) * 0.5,
            zz + d * 0.37,
            0.29,
            height - shoulder,
            0.69,
            0xb8c6ca,
          )
        }
      }
    } else {
      slab(m, x, grade + height / 2, z, w, height, d, skins[style])
    }
    if (!tiered && !attached && near) roof(cap, x, h, z, w, d, style)
    if (!near && !tiered) {
      m.box(x, h + 0.175, z, w + 0.36, 0.52, d + 0.38, 0x92979c)
      if (plot % 3) m.box(x + w * 0.147, h + 1.59, z - d * 0.11, w * 0.535, 2.94, d * 0.527, trim)
    }
    if (near) {
      const front = z > 0 ? -1 : 1
      cap.box(x, grade+.133, z, w+3.19, .258, d+3.54, 0xaaa9a5)
      for (const k of [-1, 1]) {
        const xx = x + k*w*.335, zz = z + front*(d/2 + 2.8)
        cap.box(xx, grade+.165, zz, 5.83, .338, 1.99, 0xb9b1a7)
        cap.box(xx, grade+.337, zz, 5.53, .1, 1.75, 0x547251)
        const tree = library.terraces.at('canopy',xx,grade+.33,zz,1.35+((plot+k)%4)*.227,plot+k)
        tree.userData.roof=cap.group
      }
    }
    if (near && !tiered && !attached) {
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
    const model = m.build(attached ? 'Shop houses' : tiered ? 'Terraced tower' : 'Office block')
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
      const plot = k + Math.abs(j * i) * 3
      let h = 11 + ((plot * 31) % 71)
      if (near) h = 15 + ((plot * 17) % 42)
      if (j === -1 && Math.abs(i) < 2) h = [32, 49, 25][i + 1]
      if (i === 1 && j === 0) h = 44
      if (i === -1 && j === 0) h = tour ? 43 : 52
      if (j === 1 && Math.abs(i) < 2) h = [28, 11, 37][i + 1]
      if (tour && j >= 1 && j <= 3 && i >= factoryBlock && i <= 1)
        h = Math.min(h, j === 1 ? 24 : j === 2 ? 35 : 52)
      const x = i * blockWidth + ((k % 5) - 2) * 1.21,
        z = blockZ(j) + ((k % 3) - 1) * 1.16
      const style = i === 1 && j === -1 ? 6 : j === -1 && i === 0 ? 3 : 1 + ((k * 19 + Math.abs(i)) % 6)
      site(x, z, 21 + (plot % 12), 15 + ((plot * 7) % 9), h, style, near, plot)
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
          across > o.r + halfSpan - (interior ? 0.4 : 2.4) ||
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
  const { lower, upper, base, gallery } = studioTower(library, curtain(library.art, sunset, 0, true), tour)
  const { city, clearSight } = district(library, skins, tour)
  const block = streets(library, grade)
  const districtRoot = new T.Group()
  const gardens = new T.Group()
  library.terraces.addTo(gardens)
  districtRoot.add(gardens)
  districtRoot.add(city, lower, gallery, upper, base, block.root)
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
    // The elevated camera looks slightly down towards the haze. Keep the
    // skyline and the horizon in the same colour space in both render paths.
    vec2 skyUv=vec2(vMapUv.x, min(.999,vMapUv.y+.086*(1.-smoothstep(.04,.95,altitude))));
    vec3 cloud=texture2D(map,skyUv).rgb;
    vec3 haze=mix(vec3(.366,.54,.70),vec3(.0065,.0203,.0545),twilight);
    float high=smoothstep(-.235,.04,altitude);
    diffuseColor.rgb=mix(haze,diffuseColor.rgb*cloud*vec3(.83,1.06,1.32),high);
   `,
      )
  }
  dome.rotation.y = -1.61
  dome.renderOrder = -1
  districtRoot.add(dome)
  return {
    upper,
    lower,
    gallery,
    sunset,
    district: districtRoot,
    dome,
    clearSight,
    move: (time: number, camera: T.Camera, interior: boolean, aerial: boolean) => {
      // Don't leave disconnected canopies in street shots when a foreground block is culled.
      gardens.visible = camera.position.y > grade + 15
      if (gardens.visible) library.terraces.tick(camera, interior)
      block.foliage.tick(camera, interior)
      block.illuminate(sunset.value)
      block.moving.visible = !interior && !aerial
      block.traffic.visible = !interior && aerial
      if (block.moving.visible) block.animate(time, camera)
      block.root.visible = true
      dome.position.copy(camera.position)
    },
  }
}
