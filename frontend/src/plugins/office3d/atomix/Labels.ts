export type LabelBox = { x: number; y: number; w: number; h: number }

// Desks are ordered from the centre of each row outwards. Separate their
// names along the projected row instead of jumping between fixed offsets.
export function placeDeskLabel({ x, y, w, h }: LabelBox, taken: LabelBox[]) {
  for (const other of taken) {
    const dx = x - other.x, dy = y - other.y
    const scale = Math.min(((w + other.w) / 2 + 4) / Math.abs(dx), ((h + other.h) / 2 + 4) / Math.abs(dy))
    if (scale > 1 && Number.isFinite(scale)) {
      x += dx * (scale - 1)
      y += dy * (scale - 1)
    }
  }
  return { x, y, w, h }
}

// Coordinates are centres in CSS pixels. Prefer a small nudge to suppressing
// a control, especially beside the two cabinets in a narrow portrait view.
export function placeLabel(
  box: LabelBox,
  taken: LabelBox[],
  width: number,
  height: number,
): LabelBox | undefined {
  const { x, y, w, h } = box
  if (x < 0 || x > width || y < 0 || y > height || width < w + 8) return
  const gap = 3
  for (const [dx, dy] of [
    [0, 0],
    [-4, 0],
    [4, 0],
    [0, -8],
    [0, 8],
    [0, h + gap],
    [0, -h - gap],
    [-w / 2, 0],
    [w / 2, 0],
  ]) {
    const cx = Math.max(4 + w / 2, Math.min(width - 4 - w / 2, x + dx))
    const cy = y + dy
    if (cy < 6 + h / 2 || cy > height - 12 - h / 2) continue
    if (!taken.some(r => Math.abs(r.x - cx) < (w + r.w) / 2 + gap && Math.abs(r.y - cy) < (h + r.h) / 2 + gap))
      return { x: cx, y: cy, w, h }
  }
}
