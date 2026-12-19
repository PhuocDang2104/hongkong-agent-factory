import * as T from 'three'

// Compact, illustrative Central waterfront. The occupied floor sits at y = 0.
// Repeated parts share geometry, vertex lighting and one draw per primitive.
class Model {
  private batches = new Map<string, { matrix: T.Matrix4; tint: number }[]>()
  private pose = new T.Object3D()
  private part(
    shape: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    zAngle = 0,
    yAngle = 0,
  ) {
    const obj = this.pose
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(0, yAngle, zAngle)
    obj.updateMatrix()
    if (!this.batches.has(shape)) this.batches.set(shape, [])
    this.batches.get(shape)!.push({ matrix: obj.matrix.clone(), tint })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, angle = 0, spin = 0) {
    this.part('box', x, y, z, w, h, d, c, angle, spin)
  }
  round(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    this.part('round', x, y, z, w, h, d, c)
  }
  crown(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    this.part('crown', x, y, z, w, h, d, c)
  }
  build(name: string) {
    const root = new T.Group()
    root.name = name
    for (const [key, parts] of this.batches) {
      const shape =
        key === 'box'
          ? new T.BoxGeometry()
          : key === 'round'
            ? new T.CylinderGeometry(0.5, 0.5, 1, 16)
            : new T.IcosahedronGeometry(0.5, 0)
      const mesh = new T.InstancedMesh(shape, new T.MeshLambertMaterial(), parts.length)
      parts.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(tint))
      })
      mesh.castShadow = true
      mesh.receiveShadow = true
      root.add(mesh)
    }
    return root
  }
}

const white = 0xf7fcff,
  ink = 0x193455,
  blue = 0x175cd8,
  aqua = 0x52cfe8,
  gold = 0xffb521

function sign(parent: T.Group, name: string, x: number, y: number, z: number, width: number) {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#1453cf'
  g.fillRect(0, 0, 768, 128)
  g.fillStyle = 'white'
  g.font = 'bold 78px sans-serif'
  g.textAlign = 'center'
  g.fillText(name, 384, 92, 690)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const panel = new T.Mesh(new T.PlaneGeometry(width, width / 6), new T.MeshBasicMaterial({ map }))
  panel.position.set(x, y, z)
  parent.add(panel)
}

function tram() {
  const m = new Model()
  m.box(0, 1.39, 0, 5, 2.66, 1.24, 0x07806e)
  for (const y of [0.96, 2.13]) {
    m.box(0, y, 0, 5.03, 0.67, 1.26, ink)
    for (let j = -4; j <= 4; j++) m.box(0.545 * j, y, 0, 0.07, 0.7, 1.28, white)
  }
  m.box(0, 1.55, 0, 5.08, 0.36, 1.28, 0xffe6ab)
  m.box(0, 2.8, 0, 5.15, 0.17, 1.38, white)
  m.box(0.42, 3.27, 0, 1.7, 0.085, 0.085, ink, -0.53)
  m.box(-2.53, 0.43, 0, 0.08, 0.21, 0.75, gold)
  return m.build('Central • double-deck tram')
}

function ferry() {
  const m = new Model()
  m.round(0, 0.24, 0, 9, 0.62, 3, 0x0b565f)
  m.box(0, 0.82, 0, 7.1, 0.9, 2.25, white)
  m.box(0, 0.89, 0, 7.14, 0.45, 2.28, 0x0d5061)
  m.box(0, 1.39, 0, 7.6, 0.13, 2.65, 0x11846f)
  m.box(0, 1.8, 0, 6.1, 0.75, 1.97, white)
  m.box(0, 1.85, 0, 6.15, 0.41, 2.01, 0x123c5c)
  for (let i = -5; i <= 5; i++) {
    m.box(0.52 * i, 1.8, 0, 0.075, 0.7, 2.04, white)
    m.box(0.61 * i, 0.82, 0, 0.07, 0.9, 2.32, white)
  }
  m.box(0, 2.24, 0, 6.8, 0.13, 2.5, 0x0b6958)
  m.round(0, 2.71, 0, 0.63, 0.88, 0.63, ink)
  m.round(0, 2.84, 0, 0.65, 0.15, 0.65, 0xf55d35)
  for (const side of [-1, 1]) {
    m.box(side * 2.7, 2.86, 0, 0.065, 2, 0.075, white)
    for (let j = 0; j < 4; j++)
      m.box(-4 - j * 0.85, 0, side * (1.25 + j * 0.22), 3.5 - j * 0.34, 0.03, 0.16, 0xf1feff, 0, side * 0.21)
  }
  return m.build('Cross-harbour ferry')
}

function taxi() {
  const m = new Model()
  m.box(0, 0.51, 0, 2.98, 0.54, 1.3, 0xed3436)
  m.box(0.05, 0.97, 0, 1.86, 0.45, 1.18, ink)
  m.box(0.05, 1.22, 0, 1.86, 0.1, 1.21, white)
  m.box(0, 1.37, 0, 0.48, 0.2, 0.53, white)
  m.box(0, 0.95, 0, 0.08, 0.51, 1.21, white)
  for (const x of [-0.93, 0.93]) m.round(x, 0.245, 0, 0.56, 0.38, 1.46, ink)
  m.box(1.5, 0.6, 0, 0.045, 0.13, 1.24, 0xfff6ac)
  return m.build('Hong Kong taxi')
}

function tree(m: Model, x: number, z: number, s: number) {
  m.round(x, 0.15, z, 1.86 * s, 0.35, 1.86 * s, 0xe7f1f5)
  m.round(x, 0.97 * s, z, 0.22 * s, 1.88 * s, 0.22 * s, 0x876a4a)
  m.crown(x, 2.1 * s, z, 2.4 * s, 2.52 * s, 2.13 * s, 0x15a27a)
  m.crown(x - 0.38 * s, 2.55 * s, z + 0.18 * s, 1.72 * s, 1.71 * s, 1.71 * s, 0x6ace6e)
  m.crown(x + 0.6 * s, 1.96 * s, z + 0.41 * s, 1.21 * s, 1.66 * s, 1.44 * s, 0x36985c)
}

function skyline(t: Model) {
  // The diagonal frame and twin spires mark Central's triangular glass tower.
  const x = -22,
    z = -8
  for (let i = 0; i < 4; i++) {
    const h = 23 + i * 8
    const px = x + (i % 2 === 0 ? -2.1 : 2.1),
      pz = z + (i < 2 ? 2.1 : -2.1)
    t.box(px, h / 2, pz, 4.22, h, 4.22, i % 2 === 0 ? 0x3975a1 : 0x205887)
    t.box(px, h, pz, 4.3, 0.22, 4.3, white)
    for (let k = 0; k < 4; k++) {
      const a = k * 1.02 - 1.5
      t.box(px + a, h / 2, pz + 2.12, 0.055, h, 0.03, 0x6595b8)
      t.box(px + 2.12, h / 2, pz + a, 0.03, h, 0.055, 0x6595b8)
    }
    t.box(px + 2.09, h / 2, pz + 2.09, 0.2, h, 0.2, white)
    t.box(px - 2.09, h / 2, pz + 2.09, 0.2, h, 0.2, white)
    for (let k = 0; k < Math.floor((h + 1) / 8); k++) {
      const angle = (k % 2 === 0 ? 1 : -1) * 1.086
      t.box(px, 4 + k * 8, pz + 2.2, 9, 0.21, 0.15, white, angle)
      t.box(px + 2.2, 4 + k * 8, pz, 9, 0.21, 0.15, white, angle, Math.PI / 2)
    }
  }
  for (const offset of [1, 2.6]) t.round(x + offset, 49, z - 2, 0.14, 7, 0.14, white)
  // Silver, recessed crown with narrow fins.
  const tx = 28,
    tz = -14
  t.round(tx, 22, tz, 9, 44, 8, 0x65a5c7)
  for (let j = 0; j < 32; j++) {
    const a = (j * Math.PI) / 16,
      h = 45.5 + 1.7 * Math.cos(a * 4)
    t.box(tx + Math.cos(a) * 4.45, h / 2, tz + Math.sin(a) * 3.97, 0.19, h, 0.19, 0xd4e9f2)
  }
  for (const y of [8, 17, 28, 39, 43]) t.round(tx, y, tz, 9.24, 0.36, 8.32, 0xcde3ea)
  for (let n = 0; n < 29; n++) {
    const px = n * 4.6 - 62,
      pz = -32 - (n % 3) * 6,
      h = 7 + ((n * 17) % 21)
    const paint = [0x85b2d8, 0xadcce3, 0x659bc1, 0xbdced8][n % 4]
    t.box(px, h / 2, pz, 4.2, h, 5, paint)
    t.box(px, h, pz, 4.36, 0.45, 5.18, white)
    t.box(px - 0.33, h + 0.52, pz, 2.3, 1, 3, paint)
    for (let f = 2; f < h - 1; f += 2) t.box(px, f, pz + 2.5, 3.8, 0.67, 0.1, 0x4d83ad)
  }
  for (let n = 0; n < 15; n++)
    t.crown(
      (n - 7) * 12,
      2,
      -61 - (n % 2) * 10,
      35,
      30 + ((n * 19) % 41),
      28,
      n % 2 === 0 ? 0x74bfb6 : 0x80b8c5,
    )
}

export function harbour(dusk: boolean) {
  const ground = -32
  const site = new T.Group()
  site.position.y = ground
  const t = new Model()
  const tower = new Model()
  const shade = dusk ? 0x274a75 : 0x2777ab
  tower.box(0, 15.8, 0, 15.86, 31.38, 11.64, shade)
  for (let floor = 0; floor < 10; floor++) {
    const h = 1.57 + 3.15 * floor
    const windows = [0x73c5e8, 0x3999cb, 0x4289bc, 0x235d96]
    for (let span = 0; span < 12; span++) {
      const i = (floor * 7 + span * 3) % 11
      const paint = dusk ? (i % 5 === 0 ? 0xffd281 : 0x214878) : windows[i % 4]
      tower.box((span - 5.5) * 1.31, h, 5.84, 1.26, 2.15, 0.11, paint)
      if (span < 9) tower.box(-7.94, h, (span - 4) * 1.27, 0.08, 2.1, 1.22, paint)
    }
    tower.box(0, h + 1.22, 0, 16.34, 0.21, 12.11, 0xe8f6fe)
    tower.box(0, h + 1.46, 0, 16.53, 0.24, 12.24, floor % 3 === 0 ? blue : 0xc4ddef)
    tower.box(0, h - 0.6, 5.92, 15.8, 0.11, 0.04, aqua)
  }
  for (const k of [-1, 1]) {
    for (let i = -6; i <= 6; i++) tower.box(i * 1.31, 15.75, 5.955 * k, 0.09, 31.5, 0.11, white)
    for (let i = -4; i <= 4; i++) tower.box(8.05 * k, 15.75, i * 1.32, 0.13, 31.5, 0.115, white)
    tower.box(7.94 * k, 15.75, 5.85, 0.57, 31.5, 0.63, white)
    tower.box(7.92 * k, 15.75, 6.18, 0.21, 31.5, 0.04, blue)
  }
  // Exposed paired masts and suspension trusses on the waterfront elevations.
  for (const side of [-1, 1]) {
    for (const x of [-7.65, 7.65]) {
      for (const delta of [-0.23, 0.23])
        tower.round(x + delta, 17.87, side * 6.22, 0.35, 27.25, 0.35, 0xe6f2ff)
      for (const y of [4.5, 9.3, 12.5, 18.8, 22, 28.3])
        tower.box(x, y, side * 6.22, 1.04, 0.42, 0.64, 0xbccfdf)
    }
    for (const y of [9.3, 18.8]) {
      tower.box(0, y, side * 6.27, 15.4, 0.32, 0.31, white)
      for (const direction of [-1, 1])
        tower.box(direction * 3.84, y + 1.58, side * 6.27, 8.36, 0.37, 0.34, white, direction * 0.39)
    }
  }
  tower.box(0, 31.53, 0, 16.72, 0.46, 12.28, white)
  tower.box(0, 31.1, 0, 16.66, 0.29, 12.24, blue)
  tower.box(0, 29.75, 6.12, 8.55, 1.72, 0.27, white)
  tower.box(0, 1.98, 0, 20, 3.9, 14.5, 0x1c527f)
  tower.box(0, 4.02, 0, 20.54, 0.34, 15, white)
  tower.box(0, 3.66, 0, 20.32, 0.46, 14.84, blue)
  for (let i = -5; i <= 5; i++) tower.box(1.94 * i, 1.78, 7.25, 0.23, 3.56, 0.4, white)
  tower.box(0, 3.3, 8.25, 6.7, 0.22, 2.84, white)
  for (let i = 0; i < 3; i++) tower.box(0, 0.1 + i * 0.19, 8.55 - i * 0.4, 6.3, 0.2, 2.88 - i * 0.8, 0xe1edfa)
  sign(site, 'ATOMIX', 0, 29.76, 6.27, 8.2)
  site.add(tower.build('Harbour House'))
  t.box(0, -1, -29, 205, 1.9, 100, 0xc9dce8)
  t.box(0, -0.6, 83, 220, 0.46, 124, dusk ? 0x237697 : 0x3fbfdf)
  for (let i = 0; i < 186; i++) {
    t.box(
      ((i * 137) % 134) - 67,
      -0.36,
      22 + ((i * 17) % 43),
      1 + (i % 5),
      0.025,
      0.09,
      i % 3 === 0 ? 0x83e8ef : 0x52cce6,
    )
  }
  t.box(0, -0.02, 20.8, 190, 0.21, 0.55, white)
  t.box(0, 0.005, 14.9, 190, 0.065, 7.4, 0x647996)
  for (const k of [-1, 1]) {
    t.box(0, 0.05, 14.9 + k * 3.42, 180, 0.026, 0.125, gold)
    t.box(0, 0.05, 13.07 + k * 0.44, 180, 0.03, 0.095, 0x354963)
    t.box(k * 15, 0, -10, 6, 0.055, 42, 0x687f9a)
    for (let j = -6; j <= 6; j++) t.box(k * 15, 0.052, -6 + j * 3, 0.11, 0.02, 1.45, white)
    for (let j = 0; j < 9; j++) t.box(k * 15 + j * 0.61 - 2.45, 0.055, 9, 0.32, 0.04, 2, white)
    for (let j = 0; j < 11; j++) t.box(k * 11, 0.055, 11.8 + j * 0.62, 2, 0.04, 0.32, white)
    for (let j = 0; j < 7; j++) tree(t, k * (5.3 + j * 4), 9.45, 1 + (j % 3) * 0.19)
    for (let j = 0; j < 5; j++) tree(t, k * 10.9, -8 + 3.4 * j, 1.14)
    for (let j = 0; j < 5; j++) {
      const x = k * (5 + j * 8)
      t.round(x, 1.85, 19.45, 0.13, 3.7, 0.13, ink)
      t.box(x, 3.7, 19.03, 0.14, 0.13, 1, ink)
      t.box(x, 3.62, 18.66, 0.41, 0.22, 0.78, 0xffe379)
    }
    t.box(24 * k, 0.04, 4, 11, 0.15, 8, 0x83c47c)
    for (let j = 0; j < 8; j++) tree(t, k * (20 + (j % 4) * 2.64), 2 + 4 * Math.floor(j / 4), 1.52)
  }
  for (let i = -20; i <= 20; i++) t.box(i * 3, 0.051, 14.91, 1.72, 0.016, 0.105, white)
  // Waterfront promenade, benches and a landing pier.
  t.box(8, 0.03, 24, 7, 0.48, 6, 0xe8cd97)
  for (const k of [-1, 1]) for (const z of [22, 24, 26]) t.round(8 + 3.25 * k, 0.18, z, 0.32, 0.98, 0.32, ink)
  // Lower podiums with glazed entrances, shop canopies and planted roofs.
  for (const side of [-1, 1]) {
    for (let block = 0; block < 3; block++) {
      const px = side * (38 + block * 10),
        pz = -5 + (block % 2) * 6,
        h = 6 + block * 2
      t.box(px, h / 2, pz, 9.2, h, 13, 0x92b6cc)
      for (let y = 1; y < h; y += 2) {
        t.box(px, y, pz + 6.51, 8.8, 1.4, 0.12, 0x27608b)
        t.box(px, y + 1, pz, 9.65, 0.32, 13.5, white)
        for (let j = -3; j <= 3; j++) t.box(px + j * 1.24, y, pz + 6.62, 0.1, 1.65, 0.2, 0xf1f6ff)
      }
      for (let j = -1; j <= 1; j++)
        t.box(px + j * 3, 2.1, pz + 7.2, 2.84, 0.17, 1.6, [0xee7052, 0xf4ac49, 0x1cab89][j + 1])
      t.box(px + 1, h + 0.55, pz - 2, 4, 1.2, 5, 0xb1d1db)
      t.box(px - 2, h + 0.27, pz + 4, 4, 0.5, 2, 0x47b179)
      for (let j = 0; j < 3; j++) t.round(px + 0.3 + j, h + 1.28, pz - 2, 0.77, 0.34, 0.77, 0x6c98ad)
    }
    for (let j = 0; j < 7; j++) tree(t, side * (20 + j * 3), -20, 1.1 + (j % 2) * 0.25)
    for (let j = 0; j < 4; j++) {
      const x = side * (14 + 6 * j)
      t.box(x, 0.49, 18.98, 2.87, 0.21, 0.59, 0xb27a4e)
      t.box(x, 0.91, 18.72, 2.87, 0.55, 0.17, 0xc9915d)
      for (const d of [-1, 1]) t.box(x + d, 0.24, 19, 0.12, 0.49, 0.36, ink)
    }
  }
  t.box(0, 0.001, -17, 160, 0.06, 5.66, 0x647996)
  for (let i = -20; i <= 20; i++) t.box(i * 3, 0.05, -17, 1.47, 0.02, 0.14, white)
  const towers = new Model()
  skyline(towers)
  const city = t.build('Central waterfront')
  const landmarks = towers.build('Central skyline')
  landmarks.scale.y = 0.83
  city.add(landmarks)
  site.add(city)
  const boat = ferry(),
    cab = taxi(),
    rail = tram()
  const secondCab = cab.clone()
  city.add(boat, cab, rail, secondCab)
  for (const vehicle of [boat, cab, rail, secondCab])
    vehicle.traverse((o) => {
      o.castShadow = false
    })
  return {
    site,
    city,
    animate(seconds: number) {
      cab.position.set(((seconds * 6 + 56) % 94) - 47, 0.05, 16.5)
      secondCab.position.set(((seconds * 6 + 19) % 94) - 47, 0.05, 16.5)
      rail.position.set(47 - ((seconds * 2.7 + 33) % 94), 0.05, 13.1)
      boat.position.set(((seconds * 2.15 + 38) % 114) - 57, -0.28 + Math.sin(seconds * 1.7) * 0.034, 29.7)
      boat.rotation.z = 0.009 * Math.sin(seconds * 1.3)
    },
  }
}
