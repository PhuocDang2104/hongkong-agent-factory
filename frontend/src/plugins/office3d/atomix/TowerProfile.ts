export * from './TowerDimensions'

export function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, color = '#2456fa') {
  g.save()
  g.translate(x, y)
  g.scale(size / 44, size / 44)
  g.lineWidth = 2.5
  g.strokeStyle = g.fillStyle = color
  for (const angle of [-Math.PI / 4, Math.PI / 4]) {
    g.beginPath()
    g.ellipse(0, 0, 21.4, 7.7, angle, 0, 2 * Math.PI)
    g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, 3.2, 0, 2 * Math.PI)
  g.fill()
  g.restore()
}

// The long roof fascia uses the horizontal lockup seen at street level.
export function drawWordmark(g: CanvasRenderingContext2D, x: number, y: number, width: number, color = '#1465b2') {
  const left = x - width / 2
  drawMark(g, left + width * .117, y, width * .247, color)
  g.save()
  g.translate(left + width * .27, y)
  g.fillStyle = color
  g.textBaseline = 'middle'
  g.font = 'bold 210px Arial, sans-serif'
  const scale = width * .73 / g.measureText('ATOMS').width
  g.scale(scale, scale)
  g.fillText('ATOMS', 0, 0)
  g.restore()
}
