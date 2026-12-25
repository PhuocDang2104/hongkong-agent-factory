import * as T from 'three'
import { carpetTop, deskScale, emptySeat, occupiedSeat, slots } from './Bays'
import { canvasMap, type Library } from './Kit'
import { drawWordmark } from './TowerProfile'

// Two reusable, synthetic screen graphics replace the tiny extruded plot lines
// from the Cycles model. Mipmaps keep them legible without flickering at a distance.
function dashboard(bars: boolean) {
  return canvasMap(512, 288, g => {
    g.fillStyle = '#0d2848'
    g.fillRect(0, 0, 512, 288)
    g.fillStyle = '#183e64'
    g.fillRect(0, 0, 102, 288)
    drawWordmark(g, 50, 35, 72, '#e4f4ff')
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i === 0 ? '#60e6d6' : '#6ba6d0'
      g.fillRect(14, 80 + 39 * i, 12, 12)
      g.fillRect(37, 83 + 39 * i, 32 + (i % 2) * 15, 6)
    }
    for (let j = 0; j < 3; j++) {
      const x = 121 + 128 * j
      g.fillStyle = '#1c446f'
      g.fillRect(x, 18, 113, 70)
      g.fillStyle = ['#35d5c5', '#89caf9', '#e4f1fa'][j]
      g.fillRect(x + 10, 29, 51, 5)
      for (let k = 0; k < 7; k++) {
        const h = 14 + 7 * Math.sin(k * 2 + j) + 2 * k
        g.fillRect(x + 10 + k * 14, 76 - h, 9, h)
      }
    }
    g.fillStyle = '#173b61'
    g.fillRect(121, 104, 369, 164)
    for (let j = 0; j < 4; j++) {
      g.fillStyle = '#36597c'
      g.fillRect(138, 132 + j * 34, 335, 2)
    }
    if (bars) {
      const heights = [3, 5, 4, 6, 7, 5, 9, 8, 10]
      heights.forEach((value, i) => {
        g.fillStyle = i % 2 ? '#87cdff' : '#268de4'
        g.fillRect(146 + 36 * i, 244 - value * 12, 26, value * 12)
      })
    } else {
      for (let j = 0; j < 2; j++) {
        g.strokeStyle = j ? '#9bdbff' : '#37ddcf'
        g.lineWidth = 5
        g.beginPath()
        for (let x = 0; x <= 323; x++)
          g.lineTo(144 + x, 220 - 0.19 * x - 21 * Math.sin(x * 0.06 + 3 * j) - j * 19)
        g.stroke()
      }
    }
  })
}

export function deskIndicators(group: T.Group, library: Library) {
  const panel = new T.PlaneGeometry(0.625 * deskScale, 0.354 * deskScale)
  const screens = [-1, 1].map(side => {
    const mesh = new T.InstancedMesh(
      panel,
      new T.MeshBasicMaterial({ map: dashboard(side > 0), toneMapped: false }),
      slots.length,
    )
    const turn = -side * 0.178
    slots.forEach(({ x, z }, i) => {
      const pose = new T.Matrix4().makeRotationY(turn)
      pose.setPosition(
        x + (0.195 + 0.326 * side + Math.sin(turn) * 0.023) * deskScale,
        carpetTop + 1.2 * deskScale,
        z + (-0.189 + Math.cos(turn) * 0.023) * deskScale,
      )
      mesh.setMatrixAt(i, pose)
    })
    group.add(mesh)
    return mesh
  })
  const lamps = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ toneMapped: false }),
    slots.length * 2,
  )
  lamps.name = 'Task lamps and seat indicators'
  const [plane, shade] = library.primitive('shade')
  const contact = new T.InstancedMesh(plane, shade, slots.length)
  const footprint = new T.Matrix4().makeRotationX(-Math.PI / 2).scale(new T.Vector3(2.12, 1.79, 1))
  contact.name = 'Chair contact'
  group.add(lamps, contact)
  const lamp = new T.Matrix4().makeRotationY(-2.85).scale(new T.Vector3(0.452, 0.008, 0.10))
  const strip = new T.Matrix4().makeScale(0.96, 0.036, 0.024)
  const tint = new T.Color()
  let previous: string | undefined
  return (occupied: string) => {
    if (previous === occupied) return
    previous = occupied
    lamps.count = 0
    slots.forEach(({ x, z, color }, i) => {
      const inUse = occupied[i] === '1'
      for (const screen of screens) screen.setColorAt(i, tint.setScalar(inUse ? 1.24 : 0.52))
      const seat = inUse ? occupiedSeat : emptySeat
      contact.setMatrixAt(i, footprint.setPosition(x + seat.x, carpetTop + 0.01, z + seat.z))
      if (!inUse) return
      lamps.setMatrixAt(lamps.count, lamp.setPosition(x + 1.542, carpetTop + 3.177, z - 0.5))
      lamps.setColorAt(lamps.count++, tint.setHex(0xffedc9))
      lamps.setMatrixAt(lamps.count, strip.setPosition(x - 1.23, carpetTop + 1.487, z + 0.869))
      lamps.setColorAt(lamps.count++, tint.setHex(color).multiplyScalar(1.7))
    })
    for (const mesh of [lamps, contact]) {
      mesh.boundingSphere = null
      mesh.instanceMatrix.needsUpdate = true
    }
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true
    for (const screen of screens) screen.instanceColor!.needsUpdate = true
  }
}
