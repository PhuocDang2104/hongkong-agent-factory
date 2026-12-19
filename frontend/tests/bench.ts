import { createScene } from '../src/features/office/renderers/factory'
import { home, ids } from '../src/features/office/renderers/OfficeRenderer'
const host = document.querySelector('main')!
const mode = location.search.includes('three') ? 'three' : 'pixel'
const camera = { ...home }
const frames: number[] = []
const view = await createScene(mode, {
  theme: 'harbour-day',
  motion: true,
  camera,
  light: 'lite',
  copies: 3,
  onFrame() {
    frames.push(performance.now())
    if (frames.length === 1) console.info("Frame ready", mode)
  },
  error() {
    document.title = 'failed'
  },
})
view.mount(host, () => {})
let events = 0,
  start = 0
function pan() {
  if (start) {
    const elapsed = performance.now() - start
    camera.x = Math.sin(elapsed / 2900) * 45
    camera.zoom = 1.1 + Math.cos(elapsed / 4200) * 0.1
  }
  if (document.title !== 'complete') requestAnimationFrame(pan)
}
requestAnimationFrame(pan)
const interval = setInterval(() => {
  if (!frames.length && !start) return
  if (!start) {
    start = performance.now()
    frames.length = 0
  }
  const elapsed = performance.now() - start
  if (elapsed >= events * 100 + 1000 || events % 100 === 0) document.title = "Sampling " + mode + " " + events + " / " + frames.length
  while (events < Math.min(600, Math.floor(elapsed / 100))) {
    events++
    view.render(
    ids.map((id, i) => ({ id, label: id, state: 'active', count: (events + i) % 3 })),
    ids[Math.floor(events / 10) % 4],
    )
  }
  if (elapsed >= 60000) {
    clearInterval(interval)
    const canvas = host.querySelector('canvas')!
    const gl = mode === 'three' ? canvas.getContext('webgl2') : null
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
    const deltas = frames
      .slice(1)
      .map((t, i) => t - frames[i])
      .filter((n) => n > 0)
      .sort((a, b) => a - b)
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const result = {
      mode,
      lighting: 'lite',
      browser: navigator.userAgent,
      renderer: dbg ? gl!.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'Canvas 2D',
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      width: innerWidth,
      height: innerHeight,
      cores: navigator.hardwareConcurrency,
      dpr: devicePixelRatio,
      avatars: 12,
      events,
      durationMs: elapsed,
      fpsMedian: 1000 / deltas[Math.floor(deltas.length / 2)],
      fpsAverage: (frames.length * 1000) / elapsed,
      p95FrameMs: deltas[Math.floor(deltas.length * 0.95)],
      jsHeapBytes: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
        ?.usedJSHeapSize,
      sceneBytes: resources
        .filter((r) => r.name.includes('/office/'))
        .reduce((n, r) => n + r.encodedBodySize, 0),
      totalBytes: resources.reduce((n, r) => n + r.encodedBodySize, 0),
      streams: 0,
    }
    document.body.textContent = JSON.stringify(result)
    document.title = 'complete'
    view.dispose()
  }
}, 100)
