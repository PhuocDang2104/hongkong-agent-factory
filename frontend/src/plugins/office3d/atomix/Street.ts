import * as T from 'three'
import { seats } from './Seating'
import { Instances, pedestrian } from './Assets'
import { Kit, Library, frame, cream, ink, walnut } from './Kit'
import { drawWordmark } from './TowerProfile'

function ground(m: Kit, id: 'road' | 'paving', x: number, y: number, z: number, w: number, d: number) {
  const size = id === 'road' ? 7.14 : 3.41
  const mat = m.library.art.material(id, w / size, d / size)
  mat.color.set(id === 'road' ? 0xf2f4fa : 0xd8d4c9)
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
      const x = s * 21.28,
        z = i * 6.85
      m.post(x, g + 0.37, z, 0.141, 0.77, ink)
      m.post(x, g + 0.69, z, 0.145, 0.047, 0xe0e4dc)
      m.post(x, g + 0.049, z, 0.189, 0.094, frame)
    }
    for (const x of [-11.35, 11.35]) {
      const z = s * 21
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
      const x = 20.95 * s,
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
      const z = s * 22.16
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
      for (let i = 0; i < 21; i++) m.post(x - 2 + 0.2 * i, g + 0.514, 22.6, 0.028, 0.981, 0x69767b)
      for (const y of [0.2, 1.011]) m.line([x - 2.02, g + y, 22.6], [x + 2.02, g + y, 22.6], 0.051, 0x616e73)
    }
  }
  for (let i = -7; i <= 7; i += 2) {
    const x = i * 2.19,
      z = 23.861
    m.post(x, grade + 0.034, z, 0.722, 0.032, 0x303030)
    m.post(x, grade + 0.054, z, 0.648, 0.019, 0x626263)
    for (let j = -3; j <= 3; j++) m.box(x + j * 0.066, grade + 0.071, z, 0.021, 0.012, 0.417, frame, 0.05)
  }
}

export function streets(lib: Library, grade: number) {
  const m = new Kit(lib)
  const g = grade + 0.172
  m.box(0, grade - 0.192, 0, 920, 0.365, 920, 0x666c72)
  // Roads follow the same axes and block pitch as the towers.
  ground(m, 'paving', 0, grade, 0, 574, 577)
  for (let i = -5; i <= 4; i++) {
    const x = 52 * i + 26,
      z = 44 * i + 22 + (i < 0 ? -7 : 7)
    ground(m, 'road', x, grade + 0.014, 0, 10, 452)
    ground(m, 'road', 0, grade + 0.028, z, 546, 12)
    for (let j = -4; j <= 4; j++) {
      for (let k = -1; k <= 1; k++) {
        m.box(x, grade + 0.021, j * 44 + Math.sign(j) * 7 + 10 * k, 0.096, 0.009, 6.47, 0xd3cec0)
        m.box(j * 52 + 13 * k, grade + 0.038, z, 7.31, 0.008, 0.108, 0xbeb9ac)
      }
    }
  }
  m.add('stone', 0, grade + 0.072, 0, 42.437, 0.181, 46.166, 0xe6ded3)
  ground(m, 'paving', 0, g, 0, 42.39, 46.118)
  for (const s of [-1, 1]) {
    for (let j = -8; j <= 8; j++) {
      m.add('stone', j * 2.484, grade + 0.091, s * 23.061, 2.467, 0.192, 0.254, 0xe6e0d7)
      m.add('stone', 21.137 * s, grade + 0.091, j * 2.67, 0.227, 0.19, 2.65, 0xe6e0d7)
      for (const dz of [26.06, 31.98]) m.box(j * 5.19, grade + 0.042, s * dz, 2.48, 0.01, 0.101, 0xe7e2d4)
    }
    for (const offset of [23.46, 23.682, 34.71, 34.46])
      m.box(0, grade + 0.044, s * offset, 41.91, 0.009, 0.103, 0xffc65e)
    for (let j = 0; j < 13; j++) {
      for (const k of [-1, 1])
        m.box(14.124 * s, grade + 0.063, k * (23.66 + j * 0.876), 3.998, 0.014, 0.396, 0xe8cb8d)
    }
    for (let j = -5; j <= 5; j++) {
      m.box(j * 3.94, grade + 0.074, s * 22.483, 0.351, 0.032, 0.893, 0x646868)
      for (let k = -3; k <= 3; k++)
        m.box(j * 3.94, grade + 0.091, s * 22.483 + k * 0.107, 0.339, 0.018, 0.041, frame)
    }
  }
  pedestrianRealm(m, grade)
  // The aerial camera is up to 271 m from the far pavement. Keep the same trees
  // as the street view there, with the smaller canopy mesh for the longer sight line.
  const foliage = new Instances(lib.art, false, 281)
  for (const side of [-1, 1]) {
    // Plant the two sides of the stairs without obstructing the automatic doors.
    const planter = 6.63 * side
    m.add('stone', planter, g + .34, 16.92, 1.83, .68, 4.73, 0xd6d6ce)
    m.box(planter, g + .669, 16.92, 1.86, .032, 4.77, 0x7f9395)
    m.box(planter, g + .69, 16.92, 1.56, .027, 4.45, 0x47382b)
    m.shade(planter, 16.92, 3.76, 6.92, g + .01)
    for (let j = -2; j <= 2; j++) {
      foliage.at('shrub', planter + side * .14, g + .71, 16.92 + j * .9, 3.92 + .33 * Math.cos(j), j * 1.84)
      foliage.at('shrub', planter - side * .48, g + .71, 16.92 + j * .88, 2.54, j * 2.14)
    }
    // Low hedging follows the forecourt between the column bases and the seating.
    const bed = side * 10.42
    m.add('stone', bed, g + .23, 18.78, 5.32, .46, 1.16, 0xbac4c2)
    m.box(bed, g + .47, 18.78, 5.04, .04, .96, 0x514837)
    m.shade(bed, 18.78, 7.4, 2.9, g + .018)
    for (let j = 0; j < 15; j++) {
      const x = bed + (j - 7) * .346
      const tone = [0x537837, 0x497030, 0x638442][j % 3]
      m.add('leaf', x, g + .73, 18.78, .83, .73 + .08 * Math.sin(j), .97, tone)
      if (j % 2 === 0) foliage.at('shrub', x, g + .52, 18.8, 3.97, j * 2.23)
    }
    const tree = side * 14.29
    m.add('stone', tree, g + .22, 17.98, 5.57, .44, 2.76, 0xcecec7)
    m.box(tree, g + .457, 17.98, 5.26, .041, 2.49, 0x47382b)
    foliage.at('tree', tree, g + .47, 17.83, side < 0 ? 1.93 : 1.58, side * 1.36)
    for (let j = -2; j <= 2; j++) foliage.at('shrub', tree + j, g + .47, 18.64, 2.93, j)
    m.shade(tree, 17.98, 6.8, 4.81, g + .019)
    // Accented planting at the corners of the surrounding blocks softens the aerial silhouette.
    for (const direction of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const x = side * (33.6 + (i % 2) * .68)
        const z = direction * 50 + i * 4.55
        foliage.at('canopy', x, grade, z, 1.57 + (i % 3) * .17, i * 1.37)
        m.shade(x, z, 5.51, 5.34, grade + .06)
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = side * (i === 4 ? 19.92 : 19.52),
        z = i * 6.57 - 16.4
      m.add('stone', x, g + 0.246, z, 1.914, 0.465, 3.741, 0x999692)
      m.box(x, g + 0.487, z, 1.757, 0.023, 3.407, 0x4e4235)
      if (i !== 4) foliage.at('tree', x, g + 0.482, z, 1.288 + (i % 3) * 0.135, i * 2.1 + side)
      for (let k = -1; k <= 1; k++)
        foliage.at('shrub', x - side * 0.446, g + 0.495, z + k * 0.83, 2.432, i + k)
      m.shade(x, z, 4.227, 5.226, g + 0.018)
    }
    for (let j = -3; j <= 3; j++) {
      // Leave the sight line from the opposite pavement clear during the entrance shot.
      if (side > 0 && Math.abs(j) < 2) continue
      const x = j * 5.61,
        z = side > 0 ? 38.4 : -38.4
      foliage.at('tree', x, grade, z, 1.371 + (j % 2) * 0.23, j * 1.712)
      m.shade(x, z, 6.321, 5.794, grade + 0.037)
    }
  }
  const root = m.build('Plaza • granite, streets and trees')
  foliage.addTo(root)
  const moving = new T.Group()
  root.add(moving)
  const cast = new Instances(lib.art, true, 110)
  const contacts = new T.Group()
  moving.add(contacts)
  const vehicles = [0x3e5569, 0xb71819, 0x8296a4, 0xe6dfd2, 0x551821, 0x162126].map((paint, i) => {
    const pose = cast.at('coupe', 0, 0, 0, 0.974, 0, { paint })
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
          const stride = t * 1.21 + 0.33 * Math.sin(0.58 * t + i)
          const halfLap = straight + turn
          const arc = (stride + 1.9 + (i * 2 * halfLap) / seats.length) % (2 * halfLap)
          const d = arc % halfLap,
            sign = arc < halfLap ? 1 : -1
          const a = Math.max(0, d - straight) / radius
          const x = sign * (d < straight ? d - half : half + radius * Math.sin(a))
          person.root.position.set(x, g, 20.94 - sign * radius * Math.cos(a))
          person.root.rotation.y = sign * Math.PI * 0.5 - a
          person.pose(stride * 4.85 + i)
        } else {
          const a = t * 0.33 + 3.14 * i
          const z = 16.994 + 4.06 * Math.cos(a)
          person.root.position.set(
            (i === seats.length ? 1 : -1) * 0.773,
            grade + 0.191 + Math.max(0, Math.min(5, Math.floor((19.38 - z) / 0.87))) * 0.132,
            z,
          )
          person.root.rotation.y = Math.PI * 0.5 * (1 + Math.tanh(8 * Math.sin(a)))
          person.pose(
            -18.68 * Math.cos(a) * Math.sign(Math.sin(a)),
            Math.min(1, Math.abs(Math.sin(a)) * 3),
          )
          approach = Math.max(approach, T.MathUtils.smoothstep(17.48 - z, 0.14, 2.61))
        }
        shadow.position.copy(person.root.position)
      }
      doors.forEach((d, i) =>
        d.position.set((i === 0 ? -1 : 1) * (0.966 + approach * 1.654), grade + 0.842, 14.63),
      )
      for (const { pose, shadow, i } of vehicles) {
        const lane = i % 3,
          dir = lane === 0 ? -1 : 1
        const u = t * (5.1 + lane * 1.71) + Math.sin(t * 0.629 + lane) * 2.17
        const x = dir * (((u + 66 + [23, -9.4, 2.71, 70, 45, 77][i]) % 132) - 66)
        pose.position.set(x, grade + 0.068, [33.227, 27.455, 24.904][lane])
        pose.rotation.y = (dir * Math.PI) / 2
        shadow.position.copy(pose.position)
        shadow.rotation.copy(pose.rotation)
      }
      cast.tick(camera)
    },
  }
}
const nickel = 0xaab0b5
