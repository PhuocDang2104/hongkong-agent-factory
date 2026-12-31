import * as T from 'three'
import { seats } from './Seating'
import { Instances, pedestrian } from './Assets'
import { Kit, Library, frame, cream, ink, walnut, canvasMap } from './Kit'
import { drawWordmark, radialOffset } from './TowerProfile'

// Keep the neighbouring rows and their sidewalks on the same grid as the
// crossings. The only extra space is the plaza around the central block.
const plazaSetback = 7 + radialOffset
export function blockZ(row: number) {
  return 44 * row + Math.sign(row) * plazaSetback
}

function avenue(column: number) {
  return 52 * column + 26 + (column === 0 ? radialOffset : column === -1 ? -radialOffset : 0)
}

function crossStreet(row: number) {
  return 44 * row + 22 + (row < 0 ? -plazaSetback : plazaSetback)
}

function ground(m: Kit, id: 'road' | 'paving', x: number, y: number, z: number, w: number, d: number) {
  const size = id === 'road' ? 7.14 : 3.41
  const mat = m.library.art.material(id, w / size, d / size)
  mat.color.set(id === 'road' ? 0xe0e4eb : 0xc7c6c1)
  mat.normalScale.setScalar(id === 'road' ? 0.27 : 0.39)
  const plane = new T.Mesh(new T.PlaneGeometry(w, d), mat)
  plane.rotation.x = -Math.PI / 2
  plane.position.set(x, y, z)
  plane.receiveShadow = true
  m.group.add(plane)
}

function pedestrianRealm(m: Kit, grade: number) {
  const g = grade + 0.172
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const x = s * (21.28 + radialOffset),
        z = i * 6.85
      m.post(x, g + 0.37, z, 0.141, 0.77, ink)
      m.post(x, g + 0.69, z, 0.145, 0.047, 0xe0e4dc)
      m.post(x, g + 0.049, z, 0.189, 0.094, frame)
    }
    for (const x of [-11.35, 11.35]) {
      const z = s * (19.94 + radialOffset)
      m.shade(x, z, 4.2, 2.68, g + 0.013)
      for (const t of [-1, 1]) {
        m.box(x + 1.18 * t, g + 0.253, z, 0.069, 0.51, 0.737, frame)
        m.box(x + 1.18 * t, g + 0.659, z - s * 0.352, 0.069, 0.73, 0.073, frame)
      }
      for (let i = 0; i < 5; i++) {
        m.add('oak', x, g + 0.521, z + (i - 2) * 0.153, 2.983, 0.078, 0.138, walnut)
        m.add('oak', x, g + 0.674 + i * 0.094, z - s * 0.366, 2.983, 0.08, 0.089, walnut)
      }
    }
    for (let i = -2; i <= 2; i++) {
      const x = (20.95 + radialOffset) * s,
        z = i * 10.54
      m.post(x, g + 3.42, z, 0.126, 6.84, 0x434746)
      m.post(x, g + 0.586, z, 0.209, 1.19, 0x3d4347)
      m.box(x + 0.817 * s, g + 6.801, z, 1.73, 0.122, 0.149, 0x333738)
      m.soft(x + 1.877 * s, g + 6.886, z, 1.227, 0.178, 0.512, 0x363d44)
      m.add('glow', x + 1.862 * s, g + 6.804, z, 1.04, 0.034, 0.386, 0xffe8b2)
      if (i % 2 === 0) {
        m.box(x - s * 0.287, g + 4.194, z, 0.623, 0.102, 0.101, 0x5a646a)
        m.soft(x - s * 0.559, g + 4.328, z, 0.241, 0.271, 0.573, 0xd9dad9, 0.22)
        m.orb(x - s * 0.559, g + 4.283, z + 0.251, 0.152, 0.162, 0.166, frame)
      }
    }
    // Lamp housings, pedestrian signals, handrails and crossing signs.
    for (const x of [-16.276, 16.276]) {
      const z = s * (22.16 + radialOffset)
      m.post(x, g + 1.965, z, 0.152, 3.93, 0x575e61)
      m.box(x, g + 3.382, z, 0.519, 1.278, 0.326, frame)
      for (let i = 0; i < 3; i++) {
        m.post(x, g + 3.8 - i * 0.412, z + 0.183, 0.305, 0.094, 0x3c4950, Math.PI / 2)
        m.add('glow', x, g + 3.8 - i * 0.412, z + 0.237, 0.243, 0.243, 0.041, i === 2 ? 0x40ed87 : 0x171d20)
        m.box(x, g + 3.972 - i * 0.412, z + 0.298, 0.412, 0.038, 0.386, frame)
      }
      m.panel('crossing', x, g + 2.194, z + 0.091, 0.81, 0.574, (ctx) => {
        ctx.fillStyle = '#145586'
        ctx.fillRect(0, 0, 512, 288)
        ctx.scale(1, .794)
        drawWordmark(ctx, 256, 181, 436, '#fff')
      })
    }
    for (let j = 0; j < 2; j++) {
      const x = s * (4.1 + j * 4.12)
      for (let i = 0; i < 21; i++) m.post(x - 2 + 0.2 * i, g + 0.514, 22.6 + radialOffset, 0.028, 0.981, 0x69767b)
      for (const y of [0.2, 1.011]) m.line([x - 2.02, g + y, 22.6 + radialOffset], [x + 2.02, g + y, 22.6 + radialOffset], 0.051, 0x616e73)
    }
  }
  for (let i = -7; i <= 7; i += 2) {
    const x = i * 2.19,
      z = 23.861 + radialOffset
    m.post(x, grade + 0.034, z, 0.722, 0.032, 0x303030)
    m.post(x, grade + 0.054, z, 0.648, 0.019, 0x626263)
    for (let j = -3; j <= 3; j++) m.box(x + j * 0.066, grade + 0.071, z, 0.021, 0.012, 0.417, frame, 0.05)
  }
}

// Keep the distant vehicles clear of intersections and zebra crossings. One
// instance buffer per finish is enough for the entire aerial view.
function avenueTraffic(lib: Library, grade: number) {
  const m = new Kit(lib)
  const paint = [0xcbd2d1, 0x34485c, 0xb0ada5, 0x74342c, 0xe1e4e5, 0x2a383e]
  for (let row = -2; row <= 2; row++) {
    const z = blockZ(row)
    for (let column = -2; column <= 2; column++) {
      const id = (row + 2) * 5 + column + 2
      for (let k = 0; k < 4; k++) {
        const along = k < 2
        const side = k % 2 ? 1 : -1
        const seed = id * 17 + 7 * k
        const offset = ((seed * 7) % 19) - 9
        const x = column * 52
        const lane = (seed % 3 ? 1.5 : 4.27) * side
        const px = along ? avenue(column) + side * 2.47 : x + offset
        const pz = along ? z + offset : crossStreet(row) + lane
        const yaw = along ? (side > 0 ? Math.PI : 0) : (side * Math.PI) / 2
        const tone = paint[seed % paint.length]
        m.at(px, grade + (along ? 0.015 : 0.029), pz, yaw, () => {
          m.box(0, 0.53, 0, 1.815, 0.77, 4.326, tone)
          m.box(0, 1.124, -0.19, 1.649, 0.464, 2.69, 0x223547)
          m.box(0, 1.376, -0.24, 1.613, 0.083, 1.943, tone)
          for (const s of [-1, 1]) {
            m.add('glow', 0.62 * s, 0.666, 2.173, 0.44, 0.122, 0.039, 0xfff1d1)
            m.add('glow', 0.62 * s, 0.714, -2.173, 0.46, 0.126, 0.039, 0xb63421)
            for (const end of [-1, 1]) m.box(0.804 * s, 0.22, 1.342 * end, 0.236, 0.44, 0.599, 0x232426)
          }
          m.shade(0, 0, 3.34, 5.61, 0.005)
        })
      }
    }
  }
  return m.build('Avenue traffic', false)
}

// A single draw shades the pavement under all of the lamps. Reuse the
// exterior day/night blend to fade the pools without adding shadow lights.
function streetLights(m: Kit, grade: number) {
  const spots: T.Matrix4[] = []
  for (const side of [-1, 1]) {
    for (const block of [-1, 0, 1]) {
      const z = blockZ(block)
      for (const offset of [-11, 0, 11]) {
        const x = side * 83.48,
          pz = z + offset
        m.box(x, grade + 3.46, pz, 0.149, 6.92, 0.149, 0x384542)
        m.box(x - side * 0.94, grade + 6.87, pz, 2.06, 0.14, 0.15, 0x384542)
        m.add('glow', x - side * 1.81, grade + 6.78, pz, 0.813, 0.117, 0.513, 0xffedc1)
        spots.push(new T.Matrix4().makeTranslation(x - side * 2.71, grade + 0.059, pz))
      }
    }
    for (let i = -2; i <= 2; i++) {
      spots.push(new T.Matrix4().makeTranslation(side * (23.65 + radialOffset), grade + 0.059, 10.54 * i))
    }
  }
  const map = canvasMap(96, 96, g => {
    const pool = g.createRadialGradient(48, 48, 0, 48, 48, 48)
    pool.addColorStop(0, 'rgba(255,199,115,.41)')
    pool.addColorStop(0.5, 'rgba(255,189,106,.14)')
    pool.addColorStop(1, 'rgba(255,172,93,0)')
    g.fillStyle = pool
    g.fillRect(0, 0, 96, 96)
  })
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const pools = new T.InstancedMesh(new T.PlaneGeometry(11, 13).rotateX(-Math.PI / 2), material, spots.length)
  pools.name = 'Street light falloff'
  spots.forEach((matrix, i) => pools.setMatrixAt(i, matrix))
  m.group.add(pools)
  return (night: number) => {
    pools.visible = night > 0.01
    material.opacity = night * 0.46
  }
}

export function streets(lib: Library, grade: number) {
  const m = new Kit(lib)
  const g = grade + 0.172
  m.box(0, grade - 0.29, 0, 920, 0.365, 920, 0x666c72)
  // Roads follow the same axes and block pitch as the towers.
  ground(m, 'paving', 0, grade - 0.079, 0, 574, 577)
  for (let i = -5; i <= 4; i++) {
    const x = avenue(i), z = crossStreet(i)
    ground(m, 'road', x, grade + 0.014, 0, 10, 452)
    ground(m, 'road', 0, grade + 0.028, z, 546, 12)
    for (let j = -4; j <= 4; j++) {
      for (let k = -1; k <= 1; k++) {
        m.box(x, grade + 0.021, blockZ(j) + 10 * k, 0.096, 0.009, 6.47, 0xd3cec0)
        m.box(j * 52 + 13 * k, grade + 0.038, z, 7.31, 0.008, 0.108, 0xbeb9ac)
      }
    }
  }
  m.add('stone', 0, grade + 0.042, 0, 42.437 + 2 * radialOffset, 0.202, 46.166 + 2 * radialOffset, 0xe6ded3)
  ground(m, 'paving', 0, g, 0, 42.39 + 2 * radialOffset, 46.118 + 2 * radialOffset)
  const kerbX = 2.484 + 2 * radialOffset / 17
  const kerbZ = 2.67 + 2 * radialOffset / 17
  for (const s of [-1, 1]) {
    for (let j = -8; j <= 8; j++) {
      m.add('stone', j * kerbX, grade + 0.091, s * (23.061 + radialOffset), kerbX - .017, 0.192, 0.254, 0xe6e0d7)
      m.add('stone', (21.137 + radialOffset) * s, grade + 0.091, j * kerbZ, 0.227, 0.19, kerbZ - .02, 0xe6e0d7)
      for (const dz of [26.06, 31.98]) m.box(j * 5.19, grade + 0.042, s * (dz + radialOffset), 2.48, 0.01, 0.101, 0xe7e2d4)
    }
    for (const offset of [23.46, 23.682, 34.71, 34.46])
      m.box(0, grade + 0.044, s * (offset + radialOffset), 41.91 + 2 * radialOffset, 0.009, 0.103, 0xffc65e)
    for (let j = 0; j < 13; j++) {
      for (const k of [-1, 1])
        m.box(14.124 * s, grade + 0.063, k * (23.66 + radialOffset + j * 0.876), 3.998, 0.014, 0.396, 0xe8cb8d)
    }
    for (let j = -5; j <= 5; j++) {
      m.box(j * 3.94, grade + 0.074, s * (22.483 + radialOffset), 0.351, 0.032, 0.893, 0x646868)
      for (let k = -3; k <= 3; k++)
        m.box(j * 3.94, grade + 0.091, s * (22.483 + radialOffset) + k * 0.107, 0.339, 0.018, 0.041, frame)
    }
  }
  pedestrianRealm(m, grade)
  // The aerial camera is up to 271 m from the far pavement. Keep the same trees
  // as the street view there, with the smaller canopy mesh for the longer sight line.
  const foliage = new Instances(lib.art, false, 281)
  for (const side of [-1, 1]) {
    // Plant the two sides of the stairs without obstructing the automatic doors.
    const planter = 7.21 * side, stairBed = 16.92 + radialOffset
    m.add('stone', planter, g + .34, stairBed, 1.83, .68, 4.73, 0xd6d6ce)
    m.box(planter, g + .669, stairBed, 1.86, .032, 4.77, 0x7f9395)
    m.box(planter, g + .69, stairBed, 1.56, .027, 4.45, 0x47382b)
    m.shade(planter, stairBed, 3.76, 6.92, g + .01)
    for (let j = -2; j <= 2; j++) {
      foliage.at(
        'shrub',
        planter + side * 0.14,
        g + 0.71,
        stairBed + j * 0.9,
        3.37 + 0.33 * Math.cos(j),
        Math.PI / 2 + 0.144 * Math.sin(j),
      )
      foliage.at(
        'shrub',
        planter - side * 0.48,
        g + 0.71,
        stairBed + j * 0.88,
        2.54,
        -Math.PI / 2 + 0.1 * Math.cos(j),
      )
    }
    // Low hedging follows the forecourt between the column bases and the seating.
    const bed = side * 10.4, hedgeZ = 18.78 + radialOffset
    m.add('stone', bed, g + .23, hedgeZ, 4.3, .46, 1.16, 0xbac4c2)
    m.box(bed, g + .47, hedgeZ, 4.08, .04, .96, 0x514837)
    m.shade(bed, hedgeZ, 6.3, 2.9, g + .018)
    for (let j = 0; j < 13; j++) {
      const x = bed + (j - 6) * .31
      const tone = [0x537837, 0x497030, 0x638442][j % 3]
      m.add('leaf', x, g + 0.67, hedgeZ, 0.64, 0.53 + 0.08 * Math.sin(j), 0.76, tone)
      if (j % 2 === 0) foliage.at('shrub', x, g + 0.52, hedgeZ + .02, 3.35, 0.136 * Math.cos(j * 2.23))
    }
    const tree = side * 15.48, treeZ = 17.98 + radialOffset
    m.add('stone', tree, g + .22, treeZ, 5.57, .44, 2.76, 0xcecec7)
    m.box(tree, g + .457, treeZ, 5.26, .041, 2.49, 0x47382b)
    foliage.at('tree', tree, g + .47, treeZ - .15, side < 0 ? 1.93 : 1.58, side * 1.36)
    for (let j = -2; j <= 2; j++) foliage.at('shrub', tree + j, g + 0.47, treeZ + .66, 2.93, 0.21 * Math.sin(j))
    m.shade(tree, treeZ, 6.8, 4.81, g + .019)
    // Accented planting at the corners of the surrounding blocks softens the aerial silhouette.
    for (const direction of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const x = side * (avenue(0) + 6.1 + (i % 2) * .28)
        const z = blockZ(direction) - direction + i * 4.55
        foliage.at('canopy', x, grade, z, 1.18 + (i % 3) * .09, i * 1.37)
        m.shade(x, z, 5.51, 5.34, grade + .06)
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = side * (radialOffset + (i === 4 ? 19.92 : 19.52)),
        z = i * 6.57 - 16.4
      m.add('stone', x, g + 0.246, z, 1.914, 0.465, 3.741, 0x999692)
      m.box(x, g + 0.487, z, 1.757, 0.023, 3.407, 0x4e4235)
      if (i !== 4) foliage.at('tree', x, g + 0.482, z, 1.288 + (i % 3) * 0.135, i * 2.1 + side)
      for (let k = -1; k <= 1; k++)
        foliage.at(
          'shrub',
          x - side * 0.446,
          g + 0.495,
          z + k * 0.83,
          2.432,
          Math.PI / 2 + 0.17 * Math.sin(i + k),
        )
      m.shade(x, z, 4.227, 5.226, g + 0.018)
    }
    for (let j = -3; j <= 3; j++) {
      // Leave the sight line from the opposite pavement clear during the entrance shot.
      if (side > 0 && Math.abs(j) < 2) continue
      // Face the trees toward the avenue, outside the neighbouring façades.
      const x = j * 5.61 + (side > 0 && j > 0 ? 14 : 0)
      const z = side > 0 ? crossStreet(0) + 8.1 : crossStreet(-1) - 7.1
      const size = side > 0 ? 1.32 : 1.03
      foliage.at('tree', x, grade, z, size + (j % 2) * 0.13, j * 1.712)
      m.shade(x, z, 6.321, 5.794, grade + 0.037)
    }
  }
  const illuminate = streetLights(m, grade)
  const root = m.build('Plaza • granite, streets and trees')
  const traffic = avenueTraffic(lib, grade)
  root.add(traffic)
  foliage.addTo(root)
  const moving = new T.Group()
  root.add(moving)
  const cast = new Instances(lib.art, true, 110)
  const contacts = new T.Group()
  moving.add(contacts)
  const vehicles = [0x3e5569, 0x384c62, 0xb6bdc4, 0xe6dfd2, 0x551821, 0x162126].map((paint, i) => {
    const pose = cast.at('coupe', 0, 0, 0, 0.914, 0, { paint })
    const shadows = new Kit(lib)
    shadows.shade(0, 0, 3.533, 6.288, 0.023)
    shadows.shade(0, 0, 2.922, 5.431, 0.024)
    const shadow = shadows.build('Tyre occlusion', false)
    contacts.add(shadow)
    return { pose, shadow, i }
  })
  const people = Array.from({ length: seats.length + 2 }, (_, i) => {
    const seat = seats[i % seats.length]
    const person = pedestrian(cast, { cotton: seat.shirt, skin: seat.skin, hair: seat.hair }, seat.style)
    const shadows = new Kit(lib)
    shadows.shade(0, 0, 1.016, 1.423, 0.01)
    const shadow = shadows.build('Foot contact', false)
    contacts.add(shadow)
    return { person, shadow, i }
  })
  const doors = [-1, 1].map((s) => {
    const b = new Kit(lib)
    b.add('pane', 0, 1.891, 0, 1.94, 3.758, 0.098, 0x659da7)
    b.box(-s * 0.937, 1.889, 0, 0.073, 3.741, 0.17, nickel)
    b.post(-s * 0.741, 1.521, 0.129, 0.037, 1.038, cream)
    const slide = b.build('Automatic glazed door', false)
    moving.add(slide)
    return slide
  })
  cast.addTo(moving)
  return {
    root,
    moving,
    traffic,
    illuminate,
    foliage,
    animate(t: number, camera: T.Camera) {
      let approach = 0
      for (const { i, person, shadow } of people) {
        if (i < seats.length) {
          // Two opposing streams with semicircular turns at the ends of the pavement.
          const half = 15.2,
            radius = 0.53,
            straight = 2 * half,
            turn = Math.PI * radius
          const stride = t * 1.21 + 0.29 * Math.sin(0.58 * t + i)
          const halfLap = straight + turn
          const arc = (stride + 3.44 + (i * 2 * halfLap) / seats.length) % (2 * halfLap)
          const d = arc % halfLap,
            sign = arc < halfLap ? 1 : -1
          const a = Math.max(0, d - straight) / radius
          const x = sign * (d < straight ? d - half : half + radius * Math.sin(a))
          person.root.position.set(x, g, 21.36 + radialOffset - sign * radius * Math.cos(a))
          person.root.rotation.y = sign * Math.PI * 0.5 - a
          person.pose(stride * 4.85 + i)
        } else {
          const a = t * 0.33 + 3.14 * i
          const z = 16.994 + 4.06 * Math.cos(a)
          person.root.position.set(
            (i === seats.length ? 1 : -1) * 0.773,
            grade + 0.191 + .14 * (1 - T.MathUtils.smoothstep(z + radialOffset, 18.2, 19.2)),
            z + radialOffset,
          )
          person.root.rotation.y = Math.PI * 0.5 * (1 + Math.tanh(8 * Math.sin(a)))
          person.pose(
            -18.68 * Math.cos(a) * Math.sign(Math.sin(a)),
            Math.min(1, Math.abs(Math.sin(a)) * 3),
          )
          approach = Math.max(approach, T.MathUtils.smoothstep(17.86 - z, 0.14, 2.61))
        }
        shadow.position.copy(person.root.position)
      }
      doors.forEach((d, i) =>
        d.position.set((i === 0 ? -1 : 1) * (0.966 + approach * 1.654), grade + 0.34, 16.28),
      )
      for (const { pose, shadow, i } of vehicles) {
        const lane = i % 3,
          dir = lane === 0 ? -1 : 1
        const u = t * (5.1 + lane * 1.71) + Math.sin(t * 0.629 + lane) * 2.17
        const x = dir * (((u + 66 + [23, -17.8, 5.14, 70, 45, 77][i]) % 132) - 66)
        pose.position.set(x, grade + 0.068, [33.227, 27.455, 24.904][lane] + radialOffset)
        pose.rotation.y = (dir * Math.PI) / 2
        shadow.position.copy(pose.position)
        shadow.rotation.copy(pose.rotation)
      }
      cast.tick(camera)
    },
  }
}
const nickel = 0xaab0b5
