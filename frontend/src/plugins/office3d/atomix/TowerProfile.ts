// The cutaway is the origin of both the street model and the working floors.
export const radius = 18.4
export const storey = 4.25
export const glassLine = -0.55
export const grade = -82
export const podium = glassLine - 15 * storey
export const crown = glassLine + 3 * storey
export const windowArc = Math.PI / 7

// The orbit and wordmark are drawn at texture resolution, including on curved fascias.
export function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, color = '#0066b3') {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  g.fillStyle = color
  g.beginPath()
  g.arc(0, 0, .42, 0, Math.PI * 2)
  g.fill()
  g.rotate(-.9)
  g.beginPath()
  g.ellipse(0, 0, .623, .213, 0, 0, Math.PI * 2)
  g.lineWidth = .044
  g.strokeStyle = color
  g.stroke()
  g.beginPath()
  g.moveTo(-.413, .09)
  g.bezierCurveTo(-.23, .194, .18, .193, .407, .086)
  g.bezierCurveTo(.24, .251, -.19, .29, -.395, .146)
  g.fillStyle = '#f6fbff'
  g.fill()
  g.restore()
}

export function drawWordmark(g: CanvasRenderingContext2D, x: number, y: number, width: number, color = '#0066b3') {
  g.save()
  const size = width / 4.2
  drawMark(g, x - width / 2 + size * .48, y, size, color)
  g.fillStyle = color
  g.font = '900 100px Arial, sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.translate(x - size * 1.03, y + size * .328)
  g.scale(size * 3.13 / g.measureText('VNPT').width, size * .0095)
  g.fillText('VNPT', 0, 0)
  g.restore()
}
