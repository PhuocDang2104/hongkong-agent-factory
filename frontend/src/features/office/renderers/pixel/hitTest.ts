export function hitTest(x: number, y: number, scale: number, left: number, top: number, cells: number[][]) {
  return cells.findIndex(
    ([a, b]) => Math.abs((x - left) / scale - a * 16) <= 40 && Math.abs((y - top) / scale - b * 16) <= 24,
  )
}
