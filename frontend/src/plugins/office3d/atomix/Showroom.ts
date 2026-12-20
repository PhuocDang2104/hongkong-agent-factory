import * as T from 'three'
import { acquire, type Assets } from './Assets'
import { Library, disposeScene } from './Kit'
import { stations } from './TourStations'
import { flight, tourProgress } from './TourCamera'

export { acquire }
export function showroom(canvas: HTMLCanvasElement, login: boolean, fail: () => void, art: Assets,
  onChapter: (chapter: number) => void) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.07
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(44, 1, .074, 690)
  const moveCamera = flight(camera)
  const library = new Library(art)
  const animate = stations(library,scene)
  const floor = new T.Mesh(new T.PlaneGeometry(210, 110),
    new T.ShadowMaterial({ color: 0x193e72, opacity: .14 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -.85
  floor.receiveShadow = true
  scene.add(floor)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(art.hdr)
  pmrem.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = .57
  const sun = new T.DirectionalLight(0xffefd1,2.26)
  sun.position.set(-22,87,54)
  sun.target.position.set(12,0,8)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  sun.shadow.bias = -.00025
  sun.shadow.normalBias = .03
  Object.assign(sun.shadow.camera,{left:-65,right:65,top:53,bottom:-53,near:2,far:205})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target,new T.HemisphereLight(0xf6fbff,0xd9e2f8,1.42))
  const fill = new T.DirectionalLight(0xfff5ed,.81)
  fill.position.set(-4,4,7)
  scene.add(fill)

  const gpu = renderer.getContext() as WebGL2RenderingContext
  const debug = gpu.getExtension('WEBGL_debug_renderer_info')
  const software = !!debug && /swiftshader|llvmpipe|software/i.test(gpu.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  let fence: WebGLSync | null = null
  let target = 0, seconds = 0, delivery = 0, then = 0, chapter = -1
  const travel = tourProgress()
  let paused = false, visible = true, dirty = true, frame = 0, size = 0, manual = 0, aim = 0
  const resize = new ResizeObserver(() => { dirty = true; size = 0 })
  resize.observe(canvas)
  const visibility = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; dirty = true })
  visibility.observe(canvas)
  function render(time: number) {
    frame = requestAnimationFrame(render)
    if (!visible || document.hidden) { then = time; return }
    const moving = travel.position !== target || manual !== aim
    if (!dirty && !moving && (paused || time-then < 30)) return
    if (fence) {
      if (gpu.clientWaitSync(fence,0,0) === gpu.TIMEOUT_EXPIRED) return
      gpu.deleteSync(fence)
      fence = null
    }
    const dt = Math.min((time-then)/1000,.05)
    then = time
    if (!paused) seconds += dt
    const current = travel.advance(target, dt, paused)
    manual = paused || Math.abs(aim-manual)<.001 ? aim : T.MathUtils.lerp(manual,aim,1-Math.exp(-9*dt))
    if (current<1.88) delivery=0
    else if (!paused) delivery += dt
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    if (!size) {
      size=w
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,Math.sqrt((software && !paused ? 960000 : 2070000)/(w*h))))
      renderer.setSize(w,h,false)
    }
    moveCamera(current,manual,w,h)
    art.wind.value = seconds
    animate(seconds,delivery,camera)
    renderer.render(scene,camera)
    if (software) fence = gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE,0)
    canvas.dataset.loaded = 'true'
    if (moving || dirty) {
      // Avoid restarting the heading animation on small reversals at a boundary.
      if (chapter < 0 || Math.abs(current - chapter) > .54) {
        chapter = Math.round(current)
        canvas.dataset.chapter = String(chapter)
        if (!login) onChapter(chapter)
      }
      canvas.dataset.progress = current.toFixed(4)
    }
    dirty = false
  }
  frame = requestAnimationFrame(render)
  canvas.addEventListener('webglcontextlost', fail)
  return {
    update(next: number, stop: boolean, orbit: number) {
      target = next
      if (paused !== stop && software) size = 0
      paused = stop
      aim = orbit
      dirty = true
    },
    dispose() {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', fail)
      resize.disconnect()
      visibility.disconnect()
      if(fence) gpu.deleteSync(fence)
      disposeScene(scene)
      env.dispose()
      renderer.dispose()
      art.dispose()
    },
  }
}
