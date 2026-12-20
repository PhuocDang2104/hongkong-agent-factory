import * as T from 'three'
import { acquire, type Assets } from './Assets'
import { Library, disposeScene } from './Kit'
import { road, stations, tourLandings } from './TourStations'
import { surroundings } from './Tower'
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
  const camera = new T.PerspectiveCamera(44, 1, .65, 750)
  const moveCamera = flight(camera)
  const library = new Library(art)
  const animate = stations(library,scene)
  const floor = new T.Mesh(new T.PlaneGeometry(26, 26),
    new T.ShadowMaterial({ color: 0x193e72, opacity: .14 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0,-.85,5.64)
  floor.receiveShadow = true
  const street = floor.clone()
  street.scale.set(11,3,1)
  street.position.set(0,road-.85,0)
  scene.add(floor,street)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(art.hdr)
  pmrem.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = .57
  const sun = new T.DirectionalLight(0xffefd1,2.26)
  sun.position.set(-75,156,108)
  sun.target.position.set(0,-43,0)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  sun.shadow.bias = -.00025
  sun.shadow.normalBias = .03
  Object.assign(sun.shadow.camera,{left:-137,right:137,top:130,bottom:-130,near:2,far:450})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target,new T.HemisphereLight(0xf6fbff,0xd9e2f8,1.42))
  const fill = new T.DirectionalLight(0xfff5ed,.81)
  fill.position.set(-4,4,7)
  scene.add(fill)

  const skyline = new T.Scene()
  const hasCity = art.maps.has('sky')
  if (hasCity) skyline.add(tourLandings(library))
  const district = hasCity ? surroundings(library,true) : null
  let cityShadows = false
  skyline.environment = env.texture
  skyline.environmentIntensity = .61
  skyline.fog = new T.FogExp2(0xd0e4fa,.0023)
  if (district) {
    const daylight = new T.DirectionalLight(0xffefd9,2.22)
    daylight.position.set(-107,212,88)
    daylight.castShadow = true
    daylight.shadow.mapSize.setScalar(2048)
    Object.assign(daylight.shadow.camera,{left:-190,right:190,top:180,bottom:-180,near:2,far:520})
    daylight.shadow.camera.updateProjectionMatrix()
    daylight.shadow.normalBias = .09
    daylight.shadow.bias = -.00019
    skyline.add(district.district,daylight,new T.HemisphereLight(0xf7fbff,0xcdddf2,1.55))
  }

  // Soften just the surroundings on the approach. Preserve the projected
  // depth of the streets and walls so they still occlude the correct objects.
  const veil = new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
    transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending,
    blendSrc:T.ZeroFactor, blendDst:T.OneMinusSrcAlphaFactor,
  }))
  const orthographic = new T.OrthographicCamera(-1,1,1,-1,0,2)
  veil.position.z = -1
  renderer.autoClear = false
  const stage = canvas.parentElement!
  const gpu = renderer.getContext() as WebGL2RenderingContext
  const debug = gpu.getExtension('WEBGL_debug_renderer_info')
  const software = !!debug && /swiftshader|llvmpipe|software/i.test(gpu.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  let fence: WebGLSync | null = null
  let target = 0, seconds = 0, delivery = 0, then = 0, chapter = -1
  const travel = tourProgress()
  let paused = false, visible = true, dirty = true, frame = 0, size = 0, manual = 0, aim = 0
  const resize = new ResizeObserver(() => { dirty = true; size = 0 })
  resize.observe(canvas)
  resize.observe(stage)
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
    // The canvas extends beyond the model frame, leaving room for the
    // skyline without enlarging the subject or changing its screen position.
    const sw = stage.clientWidth, sh = stage.clientHeight
    if (!sw || !sh) return
    const { city, cutaway } = moveCamera(current,manual,sw,sh)
    camera.setViewOffset(sw,sh,(sw-w)/2,(sh-h)/2,w,h)
    art.wind.value = seconds
    renderer.clear()
    if (district && city > 0) {
      district.upper.position.y = cutaway * 108
      district.upper.visible = cutaway < 1
      district.move(seconds,camera,false,false)
      // Cache sunlight separately for the skyline and the detailed machinery.
      const refreshModels = renderer.shadowMap.needsUpdate
      renderer.shadowMap.needsUpdate = !cityShadows
      renderer.render(skyline,camera)
      cityShadows = true
      renderer.shadowMap.needsUpdate = refreshModels
      if (city < 1) {
        veil.material.opacity = 1 - city
        renderer.render(veil,orthographic)
      }
    }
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
      canvas.dataset.city = (district ? city : 0).toFixed(3)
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
      disposeScene(skyline)
      veil.geometry.dispose()
      veil.material.dispose()
      env.dispose()
      renderer.dispose()
      art.dispose()
    },
  }
}
