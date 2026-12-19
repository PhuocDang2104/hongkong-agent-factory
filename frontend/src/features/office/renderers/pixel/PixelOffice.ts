import { Scene } from '../Scene'
import { hitTest } from './hitTest'
import type { Painter } from '../OfficeRenderer'
async function image(src: string) {
  const img = new Image()
  img.src = '/office/pixel/' + src
  await img.decode()
  return img
}
export class PixelOffice extends Scene {
  async setup(): Promise<Painter> {
    const base = 'themes/' + this.options.theme + '/'
    const [map, theme] = await Promise.all(
      ['/office/scenes/trade-hk.json', '/office/pixel/' + base + 'theme.json'].map((p) =>
        fetch(p).then((r) => r.json()),
      ),
    )
    const [tiles, sky, actors, icons] = await Promise.all([
      image(base + theme.atlas),
      image(base + theme.background),
      image('shared/actors.png'),
      image('shared/icons.png'),
    ])
    const cells: number[][] = map.desks.map((d: { cell: number[] }) => d.cell)
    const c = document.createElement('canvas'),
      g = c.getContext('2d', { alpha: false })
    if (!g) throw Error('CANVAS')
    c.width = 640
    c.height = 405
    c.style.cssText = 'width:640px;height:405px;transform-origin:0 0;image-rendering:pixelated;will-change:transform'
    this.host.style.backgroundColor = theme.palette[7]
    g.imageSmoothingEnabled = false
    let scale = 1,
      left = 0,
      top = 0,
      w = 0,
      h = 0,
      lastFrame = -1,
      last = ''
    const cam = this.options.camera
    return {
      canvas: c,
      resize: () => {
        w = this.host.clientWidth
        h = this.host.clientHeight
        last = ''
      },
      hit: (x, y) => hitTest(x, y, scale, left, top, cells),
      project: (i) => [left + cells[i][0] * 16 * scale, top + (cells[i][1] * 16 + 44) * scale],
      draw: (time) => {
        const frame = this.options.motion ? [0, 1, 0, 2, 0, 1, 0, 3][Math.floor(time / 200) % 8] : 0
        const key = [frame, cam.x, cam.y, cam.zoom, w, h].join('/')
        if (key === last) return
        last = key
        this.options.onFrame?.()
        scale = Math.min(w / 640, h / 405) * cam.zoom
        left = Math.round((w - 640 * scale) / 2 + cam.x)
        top = Math.round((h - 405 * scale) / 2 + 85 * scale + cam.y)
        // Composite the native pixel grid during camera moves. Only redraw at sprite cadence.
        c.style.transform = 'translate3d(' + left + 'px,' + (top - 85 * scale) + 'px,0) scale(' + scale + ')'
        if (lastFrame === frame) return
        lastFrame = frame
        g.fillStyle = theme.palette[7]
        g.fillRect(0, 0, 640, 405)
        g.save()
        g.translate(0, 85)
        g.drawImage(sky, 0, -85)
        g.drawImage(tiles, 0, 0)
        cells.forEach(([a, b], i) => {
          const x = a * 16,
            y = b * 16
          g.drawImage(actors, frame * 32, i * 48, 32, 48, x - 25, y - 72, 50, 76)
          if (this.options.copies === 3)
            for (const offset of [-63, 63]) {
              g.drawImage(actors, frame * 32, i * 48, 32, 48, x - 16 + offset, y - 48, 32, 48)
            }
          g.drawImage(icons, i * 16, 0, 16, 16, x + 24, y - 56, 22, 22)
        })
        g.restore()
      },
      dispose: () => {
        this.host.style.removeProperty('background-color')
        c.width = 0
        c.height = 0
      },
    }
  }
}
