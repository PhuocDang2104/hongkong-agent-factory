import {
  home,
  ids,
  type Desk,
  type OfficeRenderer,
  type Options,
  type Painter,
  type Point,
} from './OfficeRenderer'
export abstract class Scene implements OfficeRenderer {
  protected host!: HTMLElement
  protected painter?: Painter
  protected ended = false
  private desks: readonly Desk[] = []
  private selected: string | null = null
  private controller = new AbortController()
  private labels: HTMLButtonElement[] = []
  private observer?: ResizeObserver
  private tween?: { from: number; start: number; x: number; y: number }
  private frame = 0
  private select!: (id: string) => void
  constructor(protected options: Options) {}
  protected abstract setup(): Promise<Painter>
  mount(host: HTMLElement, select: (id: string) => void) {
    this.host = host
    this.select = select
    this.setup()
      .then((p) => {
        if (this.ended) {
          p.dispose()
          return
        }
        this.painter = p
        host.append(p.canvas)
        this.labels = ids.map((id) => {
          const b = document.createElement('button')
          b.className = 'placard'
          b.onclick = () => select(id)
          host.append(b)
          return b
        })
        this.render(this.desks, this.selected)
        this.observer = new ResizeObserver(() => {
          p.resize()
          this.paint(performance.now())
        })
        this.observer.observe(host)
        this.controls(p)
        p.resize()
        this.animate(performance.now())
        document.addEventListener(
          'visibilitychange',
          () => {
            cancelAnimationFrame(this.frame)
            if (!document.hidden) this.animate(performance.now())
          },
          { signal: this.controller.signal },
        )
      })
      .catch(() => {
        if (!this.ended) this.options.error()
      })
  }
  private paint(t: number) {
    const p = this.painter
    if (!p) return
    const cam = this.options.camera
    if (this.tween) {
      const tw = this.tween,
        k = 1 - Math.pow(1 - Math.min(1, (t - tw.start) / 420), 3)
      cam.zoom = tw.from + (1.54 - tw.from) * k
      cam.x = tw.x * k
      cam.y = tw.y * k
      if (k >= 1) this.tween = undefined
    }
    p.draw(t)
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    const used: Point[] = []
    const order = [0, 1, 2, 3].sort(
      (a, b) => Number(ids[b] === this.selected) - Number(ids[a] === this.selected),
    )
    for (const i of order) {
      const b = this.labels[i],
        pt = p.project(i)
      if (!pt) {
        b.hidden = true
        continue
      }
      const [x, y] = pt
      const left = Math.min(w - 79, Math.max(79, x))
      const top = Math.min(h - 20, Math.max(20, y))
      b.hidden =
        x < 0 ||
        x > w ||
        y < 0 ||
        y > h ||
        used.some(([a, c]) => Math.abs(a - left) < 150 && Math.abs(c - top) < 34)
      if (!b.hidden) {
        b.style.transform = 'translate(-50%,-50%) translate(' + left + 'px,' + top + 'px)'
        used.push([left, top])
      }
    }
  }
  private animate = (t: number) => {
    if (this.ended || document.hidden) return
    this.paint(t)
    if (this.options.motion || this.tween) this.frame = requestAnimationFrame(this.animate)
  }
  private controls(p: Painter) {
    const cam = this.options.camera,
      c = this.host,
      opt = { signal: this.controller.signal }
    const hit = (e: PointerEvent) => {
      const rect = c.getBoundingClientRect()
      return p.hit(e.clientX - rect.left, e.clientY - rect.top)
    }
    const pointers = new Map<number, Point>()
    let distance = 0,
      moved = false,
      sx = 0,
      sy = 0
    c.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target !== c && e.target !== p.canvas) return
        c.setPointerCapture(e.pointerId)
        this.tween = undefined
        pointers.set(e.pointerId, [e.clientX, e.clientY])
        sx = e.clientX
        sy = e.clientY
        moved = pointers.size > 1
      },
      opt,
    )
    c.addEventListener(
      'pointermove',
      (e) => {
        const last = pointers.get(e.pointerId)
        if (!last) {
          if (e.target !== c && e.target !== p.canvas) return
          const i = hit(e)
          c.style.cursor = i < 0 ? 'grab' : 'pointer'
          c.title = this.desks[i]?.label ?? ''
          return
        }
        pointers.set(e.pointerId, [e.clientX, e.clientY])
        moved ||= Math.hypot(e.clientX - sx, e.clientY - sy) > 6
        if (!moved) return
        const dx = e.clientX - last[0],
          dy = e.clientY - last[1]
        if (pointers.size === 2) {
          const [a, b] = Array.from(pointers.values())
          const d = Math.hypot(a[0] - b[0], a[1] - b[1])
          if (distance) cam.zoom = Math.min(3, Math.max(0.6, (cam.zoom * d) / distance))
          distance = d
        } else if (e.shiftKey) {
          cam.angle = this.options.enter
            ? cam.angle + dx / 4
            : Math.max(-25, Math.min(25, cam.angle + dx / 4))
          cam.tilt = Math.max(45, Math.min(80, cam.tilt + dy / 4))
        } else {
          cam.x += dx
          cam.y += dy
        }
        if (!this.options.motion) this.paint(performance.now())
      },
      opt,
    )
    c.addEventListener(
      'pointerup',
      (e) => {
        if (!pointers.delete(e.pointerId)) return
        distance = 0
        if (moved) return
        const index = hit(e)
        if (index === ids.length) this.options.enter?.()
        else if (ids[index]) this.select(ids[index])
      },
      opt,
    )
    c.addEventListener(
      'pointercancel',
      (e) => {
        pointers.delete(e.pointerId)
        distance = 0
      },
      opt,
    )
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.move(e.deltaY > 0 ? 'out' : 'in')
      },
      { ...opt, passive: false },
    )
  }
  overview(building: boolean) {
    if (this.options.building === building) return
    this.options.building = building
    this.move('fit')
  }
  turn(degrees: number) {
    this.tween = undefined
    this.options.camera.angle += degrees
    this.paint(performance.now())
  }
  move(action: 'in' | 'out' | 'fit' | 'focus') {
    const cam = this.options.camera
    this.tween = undefined
    if (action === 'focus' && this.selected) {
      const i = ids.indexOf(this.selected)
      const [x, y] = this.painter?.focus?.(i) ?? [
        (i % 2 ? -1 : 1) * 0.35 * this.host.clientWidth,
        (i < 2 ? 1 : -1) * 0.27 * this.host.clientHeight,
      ]
      Object.assign(cam, home)
      if (this.options.motion) this.tween = { from: cam.zoom, start: performance.now(), x, y }
      else Object.assign(cam, { zoom: 1.54, x, y })
    } else if (action === 'fit') Object.assign(cam, home)
    else cam.zoom = Math.max(0.6, Math.min(3, cam.zoom + (action === 'in' ? 0.15 : -0.15)))
    this.paint(performance.now())
  }
  render(desks: readonly Desk[], selected: string | null) {
    this.desks = desks
    this.selected = selected
    this.painter?.update?.(desks, selected)
    this.labels.forEach((b, i) => {
      const desk = desks.find((d) => d.id === ids[i])
      if (b.textContent !== (desk?.label ?? '')) b.textContent = desk?.label ?? ''
      b.classList.toggle('chosen', selected === ids[i])
      b.setAttribute('aria-pressed', String(selected === ids[i]))
    })
    if (!this.options.motion) this.paint(performance.now())
  }
  dispose() {
    this.ended = true
    cancelAnimationFrame(this.frame)
    this.controller.abort()
    this.observer?.disconnect()
    this.painter?.dispose()
    this.host.style.removeProperty('cursor')
    this.host.removeAttribute('title')
    this.host.replaceChildren()
  }
}
