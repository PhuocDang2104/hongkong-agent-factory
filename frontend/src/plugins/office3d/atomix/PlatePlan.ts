import { InstancePlan } from './InstancePlan'
import { halfSpan, side, storey } from './TowerDimensions'

const silver = 0xd4e1ea
const blue = 0x005697
const light = 0x87e8ff

// Each chord shares endpoints with the next one. The local +z axis faces the centre.
export function arc(
  m: InstancePlan, r: number, start: number, sweep: number, count: number,
  place: (width: number, index: number, angle: number) => void,
) {
  const step = sweep / count
  const distance = r * Math.cos(step / 2)
  const width = 2 * r * Math.sin(step / 2)
  for (let i = 0; i < count; i++) {
    const a = start + (i + 0.5) * step
    m.at(-distance * Math.sin(a), 0, -distance * Math.cos(a), a, () => place(width, i, a))
  }
}

// A panel's local +Z points into the room on every elevation.
export function elevation(m: InstancePlan, face: number, inset: number, build: () => void) {
  const a = face * Math.PI / 2
  const d = halfSpan - inset
  m.at(-d * Math.sin(a), 0, -d * Math.cos(a), a, build)
}

// Both floors share the baked perimeter. Full-height windows at the back
// transition into a low glass rail so the front desks are always visible.
export function platePlan() {
  const m = new InstancePlan()
  const inset = 0.2
  const run = side - 2 * inset
  const count = 24
  const w = run / count
  const high = storey - 0.12
  for (let face = 0; face < 4; face++) {
    elevation(m, face, inset, () => {
      for (let i = 0; i < count; i++) {
        const full = face === 0 || (face === 1 && i >= count / 2) || (face === 3 && i < count / 2)
        const h = full ? high : 0.84
        const x = -run / 2 + (i + 0.5) * w
        const post = i % 4 === 0 ? 0.124 : 0.056
        m.add('pane', x, h / 2, 0, w, h, 0.044, full ? 0x91ccef : 0xa5dcf0)
        m.add('alloy', x - w / 2, h / 2, 0, post, h, 0.118, full ? 0x607586 : silver)
        m.add('alloy', x, h, 0, w, 0.075, 0.137, 0x455965)
        if (full) {
          m.box(x, 0.96, 0, w, 0.034, 0.069, 0x8ba6ba)
          m.add('glow', x, h - 0.04, 0.065, w, 0.018, 0.038, 0xfff4d4)
        } else {
          m.add('oak', x, h + 0.047, 0, w, 0.046, 0.15, 0xe4d3b6)
        }
      }
      // Cap the tall end at both changes of height.
      if (face === 3) m.add('alloy', 0, high / 2, 0, 0.125, high, 0.126, 0x607586)
      m.box(0, 0.079, 0, run + 0.13, 0.158, 0.133, blue)
      m.add('alloy', 0, -0.11, -0.296, side + 0.25, 0.21, 0.064, silver)
      m.add('glow', 0, -0.21, -0.315, side + 0.27, 0.039, 0.036, light)
      m.add('metal', 0, -0.4, -0.312, side + 0.26, 0.12, 0.042, blue)
      m.box(0, 0.005, 0.75, run - 1.4, 0.011, 0.105, blue)
      m.add('metal', 0, 0.005, 0.57, run - 1.09, 0.011, 0.048, silver)
    })
  }
  return m
}
