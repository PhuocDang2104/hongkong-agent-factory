import { Kit, ink, cream, wood, walnut, oak, frame } from './Kit'

const covers = [0xebe4d1, 0x386076, 0x955a47, 0x263245, 0xd29a4d, 0x44625d, 0xaeb5b1]

export function plant(m: Kit, x: number, z: number, s: number, y = 0, pot = 0xfff5db) {
  const small = s < 0.65
  m.shade(x, z, s * 1.16, s * 1.17, y + 0.018)
  if (!small && s >= 1.3) {
    m.add('pot', x, y + s * 0.207, z, s * 0.563, s * 0.414, s * 0.563, pot)
    m.post(x, y + s * 0.412, z, s * 0.572, 0.044, pot)
    m.post(x, y + s * 0.425, z, s * 0.497, 0.023, 0x49382d)
    m.prop('canopy', x, y + s * 0.428, z, s * 0.31, x + z)
    return
  }
  m.prop(small ? 'succulent' : 'plant', x, y, z, small ? s * 4.2 : s * 1.23, x + z)
}

export function shelf(m: Kit, x: number, z: number, yaw: number, w: number, tall = false) {
  m.at(x, 0, z, yaw, () => {
    const h = tall ? 2.16 : 1.08
    m.shade(0, 0, w * 1.44, 1.5)
    for (const a of [-1, 1]) {
      m.box(a * (w / 2 - 0.044), h / 2, 0, 0.079, h, 0.56, ink)
      m.box(a * (w / 2 - 0.044), h / 2, 0.285, 0.06, h, 0.04, frame)
    }
    for (let j = 0; j <= (tall ? 4 : 2); j++) {
      m.add('oak', 0, j * 0.52 + 0.046, 0, w, 0.072, 0.57, oak)
      if (j === (tall ? 4 : 2)) break
      for (let k = 0; k < w * 5.1; k++) {
        const xx = -w / 2 + 0.204 + k * 0.176
        if ((j * 7 + k) % 11 > 7 || xx > w / 2 - 0.2 || Math.abs(xx - w * 0.31) < 0.41) continue
        const height = 0.27 + (((k + 3) * 11 + j * 7) % 7) * 0.025
        m.box(xx, j * 0.52 + 0.084 + height / 2, 0.041, 0.146, height, 0.34, covers[(k * 5 + j) % 7])
        m.box(xx, j * 0.52 + 0.145, 0.22, 0.11, 0.031, 0.012, cream)
      }
      m.box(w * 0.31, 0.281 + j * 0.52, 0, 0.64, 0.37, 0.43, j % 2 ? 0x96b2b0 : 0xf6ecd6)
      m.box(w * 0.31, 0.3 + j * 0.52, 0.222, 0.2, 0.049, 0.014, ink)
    }
    plant(m, -w * 0.31, 0.01, 0.37, h + 0.014, 0xd88151)
    for (let i = 0; i < 3; i++)
      m.box(w * 0.24, h + 0.05 + i * 0.074, 0, 0.48, 0.074, 0.36, covers[i + 2], 0.11 * i)
  })
}

export function chair(m: Kit, x: number, z: number, yaw: number, _color?: number) {
  m.shade(x, z, 1.69, 1.57)
  m.prop('Chair', x, 0, z, 1, yaw)
}

export function screen(m: Kit, x: number, z: number, base: number, w: number, kind: number, angle = 0) {
  m.at(x, base, z, angle, () => {
    const h = w * 0.58,
      top = h / 2 + (w < 1.5 ? 0.126 : 0.197)
    m.soft(0, 0.021, 0, 0.46 * w, 0.042, 0.32, 0xa8b5ba)
    m.add('alloy', 0, top / 2, -0.064, 0.095, top, 0.081, 0x9eacb3)
    m.soft(0, top, 0, w, h, 0.065, 0x243345)
    m.add('alloy', 0, top, -0.046, w * 0.967, h * 0.947, 0.035, kind % 2 ? 0x839199 : 0x536573)
    m.box(0, top, -0.073, w * 0.128, h * 0.21, 0.025, 0x374755)
    m.add('alloy', 0, top - h * 0.2, -0.089, w * 0.067, h * 0.39, 0.041, 0xb6c5cb)
    for (const s of [-1, 1]) m.box(w * 0.275 * s, top + h * 0.34, -0.066, w * 0.29, 0.013, 0.007, 0x29323b)
    if (w < 1.5) {
      m.box(0, 0.093, -0.114, 0.047, 0.022, 0.013, 0x233640)
      m.add('glow', w * 0.395, top - h * 0.404, -0.066, 0.031, 0.009, 0.006, 0x92dbe8)
    }
    m.panel('screen' + kind, 0, top, 0.043, w * 0.928, h * 0.887, (g) => {
      const palette = ['#5281ef', '#58dedb', '#feb656', '#ed8cad']
      g.fillStyle = '#172947'
      g.fillRect(0, 0, 512, 288)
      g.fillStyle = '#2a405d'
      g.fillRect(0, 0, 512, 32)
      g.fillRect(0, 0, 43, 288)
      for (let j = 0; j < 4; j++) {
        g.fillStyle = palette[j]
        g.fillRect(19, 24 + j * 44, 11, 11)
      }
      if (kind === 0) {
        for (let i = 0; i < 13; i++) {
          g.fillStyle = palette[(i * 3) % 4]
          g.fillRect(67 + (i % 3) * 21, 51 + i * 17, 77 + ((i * 127) % 246), 7)
        }
      } else if (kind === 1) {
        g.fillStyle = '#e9f2fa'
        g.fillRect(45, 33, 467, 255)
        for (let j = 0; j < 3; j++) {
          g.fillStyle = 'white'
          g.fillRect(64 + j * 143, 70, 127, 186)
          g.fillStyle = palette[j]
          g.fillRect(74 + j * 143, 87, 107, 63)
          for (let k = 0; k < 4; k++) g.fillRect(74 + j * 143, 172 + k * 17, 97 - k * 9, 5)
        }
      } else {
        for (let j = 0; j < 18; j++) {
          const bar = 24 + ((j * 67) % 75)
          g.fillStyle = palette[j % 3 ? 0 : 1]
          g.fillRect(76 + j * 23, 263 - bar, 14, bar)
        }
        g.beginPath()
        for (let j = 0; j < 24; j++) g.lineTo(73 + j * 18, 114 - j * 2 + 21 * Math.sin(j * 3 + kind))
        g.lineWidth = 7
        g.strokeStyle = '#53eab6'
        g.stroke()
      }
    })
  })
}

export function table(m: Kit, x: number, z: number, w: number, d: number, paint = oak) {
  m.shade(x, z, w * 1.6, d * 1.95)
  m.add('oak', x, 0.862, z, w, 0.076, d, paint === oak ? 0xf5ebdc : paint === wood ? 0xffddbd : paint)
  m.box(x, 0.805, z, w - 0.055, 0.039, d - 0.055, 0x755541)
  for (const i of [-1, 1]) {
    const xx = x + i * (w / 2 - 0.142)
    for (const j of [-1, 1]) {
      const zz = z + j * (d / 2 - 0.119)
      m.add('alloy', xx, 0.405, zz, 0.087, 0.806, 0.084, 0x465361)
      m.shade(xx, zz, 0.37, 0.38, 0.028)
    }
    m.box(xx, 0.083, z, 0.09, 0.08, d - 0.155, ink)
    m.box(x, 0.748, z + i * (d / 2 - 0.119), w - 0.17, 0.074, 0.088, ink)
  }
}

function mug(m: Kit, x: number, z: number, y: number, tint: number) {
  m.post(x, y + 0.121, z, 0.184, 0.232, tint)
  m.post(x, y + 0.238, z, 0.149, 0.008, walnut)
  m.post(x + 0.147, y + 0.123, z, 0.025, 0.117, tint)
  for (const dy of [0.067, 0.179]) m.box(x + 0.109, y + dy, z, 0.079, 0.024, 0.026, tint)
}

export const lampHead = { x: -1.115, y: 1.592, z: 0.282, yaw: 0.1 }

// An adjustable task light mounted to the desk, with a pivot at each end.
function taskLamp(m: Kit) {
  const x = -1.431,
    z = 0.395
  m.post(x, 0.925, z, 0.269, 0.044, frame)
  const elbow = [x - 0.073, 1.393, z - 0.062]
  const bulb = [lampHead.x, lampHead.y, lampHead.z]
  m.line([x, 0.934, z], elbow, 0.036, ink)
  m.line(elbow, bulb, 0.032, 0x778792)
  m.orb(elbow[0], elbow[1], elbow[2], 0.065, 0.065, 0.065, ink)
  m.soft(bulb[0], bulb[1], bulb[2], 0.395, 0.054, 0.092, ink, 0, lampHead.yaw)
  m.box(bulb[0], bulb[1] - 0.027, bulb[2], 0.364, 0.008, 0.08, 0xabb7bb, lampHead.yaw)
}

export function desk(m: Kit, x: number, z: number, mode: number, yaw = 0) {
  m.at(x, 0, z, yaw, () => {
    table(m, 0, 0, 3.26, 1.371, [0xffe9ca, 0xd9ccc1, 0xfff5e8, 0xe7d7cc][mode])
    chair(m, 0, -0.937, mode % 2 ? -0.072 : 0.055)
    m.add('upholstery', 0, 0.91, -0.165, 1.64, 0.015, 0.885, [0x597681, 0x445362, 0x879891, 0x68758b][mode])
    if (mode === 2 || mode === 3) {
      screen(m, -0.529, 0.306, 0.918, 0.936, mode, Math.PI - 0.24)
      screen(m, 0.529, 0.306, 0.918, 0.936, 0, Math.PI + 0.24)
    } else screen(m, mode ? 0.178 : 0.273, 0.328, 0.918, mode ? 1.13 : 1.015, mode, Math.PI + 0.163)
    m.shade(0.045, -0.29, 1.68, 0.59, 0.921)
    m.soft(0, 0.941, -0.302, 0.83, 0.045, 0.27, mode % 2 ? cream : 0xaab9be)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 14; i++)
        m.box((i - 6.5) * 0.054, 0.968, -0.391 + j * 0.058, 0.046, 0.011, 0.045, 0x545f65)
    if (mode < 2) {
      m.add('alloy', -0.936, 0.925, 0.344, 0.53, 0.041, 0.385, 0xadc1cb, 0, 0.15)
      m.box(-0.936, 0.95, 0.344, 0.065, 0.009, 0.065, 0x26374a, 0.15)
    }
    if (mode !== 2) taskLamp(m)
    m.orb(0.587, 0.967, -0.296, 0.139, 0.085, 0.176, cream)
    const angle = [0.065, -0.14, -0.32, 0.16][mode]
    m.box(-1.144, 0.929, -0.263, 0.467, 0.055, 0.585, covers[mode], angle)
    m.box(-1.144, 0.96, -0.263, 0.451, 0.014, 0.571, 0xf5f4ee, angle)
    m.box(-1.118, 0.979, -0.236, 0.309, 0.017, 0.031, 0x346090, 0.28)
    if (mode !== 3) plant(m, 1.327, 0.33, mode === 0 ? 0.37 : 0.29, 0.9)
    if (mode === 3)
      for (let j = 0; j < 3; j++)
        m.box(1.357, 0.946 + j * 0.091, 0.257, 0.379, 0.087, 0.471, covers[j + 3], j * 0.138)
    mug(m, 1.12, -0.344, 0.9, [0xf1f4ee, 0x436b83, 0xbb7d4f, 0xc6d9d0][mode])
    if (mode !== 2) {
      m.soft(-1.231, 0.388, 0, 0.58, 0.73, 1.05, 0xe6ddd0)
      for (let j = 0; j < 3; j++) m.box(-1.23, 0.206 + j * 0.201, -0.537, 0.19, 0.042, 0.043, frame)
    }
    if (mode === 2) {
      m.add('pot', 1.85, 0.239, 0.151, 0.38, 0.46, 0.38, 0x66717a)
      m.post(1.85, 0.474, 0.151, 0.34, 0.025, ink)
    }
  })
}

export function meeting(m: Kit, x: number, z: number) {
  m.at(x, 0, z, 0, () => {
    table(m, 0, 0, 4.65, 1.55, wood)
    for (const i of [-1, 1]) {
      chair(m, 1.358 * i, 1.347, Math.PI + i * 0.1)
      chair(m, 1.52 * i, -1.33, i * 0.09)
      m.box(i * 1.23, 0.924, 0.353, 0.5, 0.02, 0.53, 0xffffff, i * 0.12)
      mug(m, 1.7 * i, -0.141, 0.919, 0xfaf6e3)
    }
    chair(m, 0, -1.22, 0)
    m.box(0.023, 0.93, -0.338, 0.93, 0.051, 0.51, 0xb5bec6)
    m.soft(0.023, 1.22, -0.086, 0.95, 0.575, 0.047, 0xbacbd4, -0.222)
    m.orb(0, 1.25, -0.04, 0.107, 0.117, 0.049, cream)
    plant(m, -0.771, 0.02, 0.31, 0.92)
  })
}

export function board(m: Kit, x: number, z: number, angle: number, wide = 3.55) {
  m.at(x, 0, z, angle, () => {
    m.box(0, 2.081, 0, wide, 1.91, 0.117, 0x67737a)
    m.panel('workboard', 0, 2.08, 0.076, wide - 0.083, 1.79, (g) => {
      g.fillStyle = '#ffeeed'
      g.fillRect(0, 0, 512, 288)
      for (let i = 0; i < 3; i++) {
        g.fillStyle = '#344258'
        g.font = 'bold 18px sans-serif'
        g.fillText(['TO DO', 'ACTIVE', 'REVIEW'][i], 25 + 167 * i, 34)
        g.fillRect(16 + 167 * i, 44, 141, 2)
        for (let k = 0; k < 5 - i; k++) {
          const px = 24 + 167 * i + 69 * (k % 2),
            py = 64 + Math.floor(k / 2) * 72
          g.fillStyle = ['#ffc54e', '#7acee1', '#fa8582', '#91d39b'][(k + i) % 4]
          g.fillRect(px, py, 54, 52)
          g.fillStyle = '#756970'
          g.fillRect(px + 8, py + 13, 33, 4)
          g.fillRect(px + 8, py + 22, 23, 3)
        }
      }
    })
    m.box(0, 1.075, 0.09, wide, 0.083, 0.23, 0x7b8a8c)
  })
}

export function servers(m: Kit, x: number, z: number, angle: number) {
  m.at(x, 0, z, angle, () => {
    m.shade(0, 0, 4.5, 2.1)
    for (let j = -1; j <= 1; j++) {
      m.soft(j * 1.06, 1.32, 0, 1.034, 2.57, 1.101, ink)
      m.box(j * 1.06, 1.29, 0.551, 0.906, 2.282, 0.071, 0x111920)
      for (let i = 0; i < 12; i++) {
        m.box(j * 1.06, 0.28 + i * 0.179, 0.59, 0.871, 0.114, 0.053, 0x465664)
        m.add(
          'glow',
          j * 1.06 - 0.28,
          0.28 + i * 0.179,
          0.621,
          0.13,
          0.039,
          0.025,
          (i + j) % 4 ? 0x62fcc2 : 0x55baff,
        )
        m.box(j * 1.06 + 0.135, 0.28 + i * 0.179, 0.62, 0.398, 0.062, 0.015, frame)
      }
    }
  })
}
