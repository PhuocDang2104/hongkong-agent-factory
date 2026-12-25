import { InstancePlan } from './InstancePlan'
import { radius, storey } from './TowerDimensions'

const tau = Math.PI * 2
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

// Layout shared by both glazed floors. Vite evaluates it once for the build.
export function platePlan() {
  const m = new InstancePlan()
  arc(m, radius - 0.2, 0, tau, 96, (width, i, angle) => {
    const fullHeight = Math.cos(angle) > 0
    const h = fullHeight ? storey - 0.12 : 0.84
    m.add('pane', 0, h / 2, 0, width, h, 0.044, fullHeight ? 0x91ccef : 0xa5dcf0)
    m.add('alloy', width / 2, h / 2, 0, i % 4 === 0 ? 0.135 : 0.056, h, 0.118, fullHeight ? 0x627580 : silver)
    m.add('alloy', 0, h, 0, width + 0.01, 0.075, 0.137, 0x455965)
    m.box(0, 0.079, 0, width + 0.01, 0.158, 0.133, blue)
    if (fullHeight) {
      m.box(0, 0.96, 0, width, 0.034, 0.069, 0x8ba6ba)
      m.add('glow', 0, h - 0.04, 0.065, width, 0.018, 0.038, 0xfff4d4)
      if (i % 4 === 0) m.add('alloy', width / 2, h / 2, 0.09, 0.04, h, 0.075, 0xc6d0d4)
    } else {
      m.add('oak', 0, h + 0.047, 0, width + 0.01, 0.046, 0.15, 0xe4d3b6)
    }
    m.add('glow', 0, -0.17, -0.314, width + 0.023, 0.048, 0.036, light)
    m.add('metal', 0, -0.43, -0.314, width + 0.023, 0.09, 0.032, blue)
  })
  arc(m, radius - 0.95, 0, tau, 96, (width) => {
    m.box(0, 0.005, 0, width + 0.004, 0.011, 0.11, blue)
    m.add('metal', 0, 0.005, -0.18, width + 0.016, 0.011, 0.048, silver)
  })
  return m
}
