import * as T from 'three'
import { reactions, type Reaction } from './RobotLift'

// The entire display is about 30 pixels wide on a phone. Use broad, round
// strokes so the expressions are readable even while the head is tilting.
function draw(g: CanvasRenderingContext2D, face: Reaction) {
  const white = '#f6fcff', blue = '#6adfff', pink = '#ff91b5'
  function oval(x: number, y: number, w: number, h: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    g.fill()
  }
  function line(path: string, color = white, width = 22) {
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke(new Path2D(path))
  }
  g.lineCap = g.lineJoin = 'round'
  // Draw matching eyes in mirrored coordinates around the centre of the visor.
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    switch (face) {
      case 'startled':
        oval(86, -22, 34, 43, white)
        oval(82, -16, 15, 23, '#0d2647')
        oval(131, 33, 20, 10, blue)
        break
      case 'grumpy':
        line('M 47 -9 L 117 -46', white, 26)
        oval(82, -5, 22, 24, white)
        oval(130, 34, 22, 11, pink)
        break
      case 'teary':
        line('M 48 -53 Q 71 -22 116 -24', white, 20)
        line('M 90 -9 L 90 53', blue, 28)
        break
      case 'happy':
        line('M 48 -6 Q 82 -83 118 -6', white, 24)
        oval(125, 32, 25, 12, pink)
        break
      case 'dizzy':
        line('M 53 -53 L 112 6 M 112 -53 L 53 6', white, 23)
        oval(128, 43, 19, 9, blue)
        break
    }
    g.restore()
  }
  switch (face) {
    case 'startled': oval(0, 40, 25, 31, blue); break
    case 'grumpy': line('M -37 51 Q 0 14 37 51', blue, 18); break
    case 'teary': line('M -39 59 Q 0 -4 39 59', white, 17); break
    case 'happy': line('M -43 28 Q 0 86 43 28', blue, 20); break
    case 'dizzy': line('M -53 48 Q -26 17 0 45 T 53 42', blue, 17); break
  }
}

// Only one robot can be picked up at once. Share a single screen across
// desks and prepaint all reactions to avoid uploads during the drag.
export function robotFace(parent: T.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 340 * reactions.length
  canvas.height = 190
  const ctx = canvas.getContext('2d')!
  reactions.forEach((face, i) => {
    ctx.setTransform(1, 0, 0, 1, 170 + 340 * i, 95)
    draw(ctx, face)
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.repeat.x = 1 / reactions.length
  // Match the slight slope and rotation of the authored visor.
  const surface = new T.PlaneGeometry(0.34, 0.19)
    .rotateZ(0.106).rotateX(0.07).rotateY(0.05).translate(0.01, 0.496, 0.248)
  const screen = new T.Mesh(surface, new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }))
  screen.matrixAutoUpdate = false
  screen.visible = false
  parent.add(screen)
  return (head?: T.Object3D, face?: Reaction) => {
    screen.visible = !!head && !!face
    if (!head || !face) return
    map.offset.x = reactions.indexOf(face) / reactions.length
    screen.matrix.copy(head.matrixWorld)
    screen.matrixWorldNeedsUpdate = true
  }
}
