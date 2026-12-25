import logo from '@/features/studio/vnpt.svg?raw'

// Both working floors, the glazed bridge and the full tower share this cylinder.
// Use the source asset's radius only for baked coordinates and texture density.
export const radius = 21.6
export const assetRadius = 18.4
export const radialOffset = radius - assetRadius
export const lanternRadius = radius - 4.83
export const lobbyRadius = radius - 3.6
export const storey = 4.25
export const glassLine = -0.55
export const grade = -82
export const podium = glassLine - 15 * storey
export const crown = glassLine + 3 * storey
export const windowArc = Math.PI / 7

// Use the same outlines as the UI, without waiting for an image or a system font.
let paths: { orbit: Path2D; letters: Path2D } | undefined
function artwork() {
  if (!paths) {
    const svg = new DOMParser().parseFromString(logo, 'image/svg+xml')
    const outline = (id: string) => new Path2D(svg.getElementById(id)!.getAttribute('d')!)
    paths = { orbit: outline('orbit'), letters: outline('letters') }
  }
  return paths
}

export function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, color = '#1465b2') {
  g.save()
  g.translate(x, y)
  g.scale(size / 1860, size / 1860)
  g.translate(-960, -930)
  g.fillStyle = color
  g.fill(artwork().orbit, 'evenodd')
  g.restore()
}

// The long roof fascia uses the horizontal lockup seen at street level.
export function drawWordmark(g: CanvasRenderingContext2D, x: number, y: number, width: number, color = '#1465b2') {
  const left = x - width / 2
  drawMark(g, left + width * .117, y, width * .247, color)
  g.save()
  g.translate(left + width * .27, y)
  const scale = width * .73 / 1910
  g.scale(scale, scale)
  g.translate(0, -2359.5)
  g.fillStyle = color
  g.fill(artwork().letters, 'evenodd')
  g.restore()
}
