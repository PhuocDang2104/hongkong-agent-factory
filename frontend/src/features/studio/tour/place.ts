const key = 'atoms.factory.tour'

export type TourStop = 'assistant' | 'message' | 'suggestions' | 'run' | 'agents'

// An unfinished tour (including a replay) belongs only to this history entry.
// Fresh links still need an arrival from sign-in, the landing page or Mirror.
export function tourPending(search: string, stop?: TourStop) {
  const params = new URLSearchParams(search)
  const view = params.get('view')
  const entering = view === 'agents' && params.get('intro') === '1'
  if (stop && (view === 'agents' || view === 'pa' || view === 'canvas' || view === 'settings')) return true
  if (!entering) return false
  try { return localStorage.getItem(key) === null }
  catch { return false }
}
export function finishTour() {
  try { localStorage.setItem(key, 'done') } catch { /* The tour can also be skipped next time. */ }
}

export type Size = { width: number; height: number }
export type Box = Size & { left: number; top: number }

const edge = 12, gap = 14

// The lit area is slightly larger than the control and never leaves the screen.
export function outline(target: Box, view: Size, pad = 6): Box | undefined {
  const left = Math.max(2, target.left - pad), top = Math.max(2, target.top - pad)
  const width = Math.min(view.width - 2, target.left + target.width + pad) - left
  const height = Math.min(view.height - 2, target.top + target.height + pad) - top
  if (!target.width || !target.height || width <= 0 || height <= 0) return
  return { left, top, width, height }
}

// Beside the lit control where there is room, otherwise at the far end of the screen.
export function place(lit: Box | undefined, card: Size, view: Size) {
  const inside = (at: number, size: number, room: number) => Math.round(Math.max(edge, Math.min(at, room - size - edge)))
  if (!lit) return { left: inside((view.width - card.width) / 2, card.width, view.width), top: inside((view.height - card.height) / 2, card.height, view.height) }
  const right = lit.left + lit.width + gap, below = lit.top + lit.height + gap
  const before = lit.left - gap - card.width, above = lit.top - gap - card.height
  const x = inside(lit.left + (lit.width - card.width) / 2, card.width, view.width)
  const y = inside(lit.top + (lit.height - card.height) / 2, card.height, view.height)
  if (right + card.width <= view.width - edge) return { left: Math.round(right), top: y }
  if (below + card.height <= view.height - edge) return { left: x, top: Math.round(below) }
  if (above >= edge) return { left: x, top: Math.round(above) }
  if (before >= edge) return { left: Math.round(before), top: y }
  const low = lit.top + lit.height / 2 > view.height / 2
  return { left: x, top: low ? edge : inside(view.height, card.height, view.height) }
}

// Pointer events follow the clip path, so the control inside the hole stays usable.
export function cutout(view: Size, lit?: Box) {
  const { left, top, width, height } = lit ?? { left: view.width / 2, top: view.height / 2, width: 0, height: 0 }
  const r = Math.min(16, width / 2, height / 2), w = width - 2 * r, h = height - 2 * r
  const corner = (x: number, y: number) => `a${r} ${r} 0 0 1 ${x} ${y}`
  return `path(evenodd, "M0 0H${view.width}V${view.height}H0Z M${left + r} ${top}h${w}${corner(r, r)}v${h}${corner(-r, r)}h${-w}${corner(-r, -r)}v${-h}${corner(r, -r)}Z")`
}
