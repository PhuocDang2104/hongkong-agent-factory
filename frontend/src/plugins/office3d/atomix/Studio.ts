import * as T from 'three'
import { develop } from './Optics'
import { Assets } from './Assets'
import { disposeScene, Library } from './Kit'
import { workspace, rooms } from './Floor'
import { arrivalReveal, agentsFlight, entranceShot, entranceHold, entranceRange, revealDuration, orbitAngle, orbitRadius, overviewRise, streetYaw } from './Tour'
import { seats } from './Seating'
import { agentFloor, rise as levelHeight } from './AgentFloor'
import { loadAgentModels } from './AgentModels'
import { assistantAt, pitch, racks, slots, taskLightSlots } from './Bays'
import { deskInteraction } from './DeskInteraction'
import { placeDeskLabel, placeLabel, type LabelBox } from './Labels'
import { surroundings } from './Tower'
import { crown, grade, lanternRadius, radialOffset, halfSpan, side } from './TowerProfile'

export { acquire } from './Assets'

export type View = 'floor' | 'building' | 'library'
type Pose = { x: number; z: number; span: number; yaw: number; tilt: number }
export type Quality = 'auto' | 'enhanced' | 'standard'
type Mode = {
  quality: Quality
  view: View
  arrival?: number
  lobby: boolean
  selected: string
  preview: boolean
  evening: boolean
  motion: boolean
  occupants: string
  hues: (number | undefined)[]
  activity: string
  links: string
}
type Hooks = {
  enter: (id: string) => void
  error: () => void
  ready: () => Promise<void>
  move: (from: number, to: number) => void
}
const rad = Math.PI / 180
const home: Pose = { x: 0, z: 0, span: side + 16, yaw: -9, tilt: 36 }
const clamp = T.MathUtils.clamp
const lerp = T.MathUtils.lerp
const canArrive = (mode: Mode) =>
  !!mode.arrival && mode.motion && mode.view === 'library' && !mode.selected && !mode.preview

function framed(key: string): Pose {
  const rack = racks.find(r => r.id === key)
  if (rack) return { ...home, x: rack.x, z: rack.z, yaw: rack.yaw / rad + 11, span: 9.55, tilt: 22 }
  const slot = slots.find((_, i) => key === 'desk-' + i)
  if (slot) return { ...home, x: slot.x, z: slot.z + 0.36, yaw: 21, span: 7.55, tilt: 23 }
  const s = seats.find((a) => a.id === key)
  if (s) return { ...home, x: s.x, z: s.z - 0.37, span: 7.32, yaw: -49, tilt: 26.6 }
  const room = rooms[key]
  return room ? { ...home, x: room[0], z: room[1], span: room[2], tilt: 31 } : { ...home }
}

export function mount(
  host: HTMLElement, hooks: Hooks, initial: Mode, art: Assets,
  officeDownload?: Promise<ArrayBuffer | Error>,
) {
  const web = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false })
  const canvas = web.domElement
  const ctx = web.getContext(),
    debug = ctx.getExtension('WEBGL_debug_renderer_info')
  const cpu =
    !!debug && /swiftshader|llvmpipe|software/i.test(ctx.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  // Backpressure prevents slow software WebGL drivers from queueing whole scenes ahead of input.
  const gpu = ctx as WebGL2RenderingContext
  let inFlight: WebGLSync | null = null
  web.outputColorSpace = T.SRGBColorSpace
  web.toneMapping = T.ACESFilmicToneMapping
  web.toneMappingExposure = 1.04
  web.shadowMap.enabled = true
  web.shadowMap.autoUpdate = false
  web.shadowMap.needsUpdate = true
  web.shadowMap.type = T.PCFShadowMap
  const abort = new AbortController()
  const opt = { signal: abort.signal }
  canvas.setAttribute(
    'aria-label',
    'Interactive 3D factory. Drag to explore. Use arrows or WASD to move. Q and E change elevation. Home resets.',
  )
  canvas.tabIndex = 0
  // Mark pointer focus before desk dragging can capture the event.
  host.addEventListener('pointerdown', (e) => {
    if (e.target === canvas) canvas.dataset.pointerFocus = 'true'
  }, { ...opt, capture: true })
  canvas.addEventListener('blur', () => {
    // Switching windows blurs the canvas without moving focus to another element.
    if (document.activeElement !== canvas) delete canvas.dataset.pointerFocus
  }, opt)
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      hooks.error()
    },
    opt,
  )
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 0.552, 640)
  const library = new Library(art)
  const { floor, people, crew, walks } = workspace(library)
  const { upper, lower, district, dome, sunset, clearSight, move, gallery } = surroundings(library)
  const pmrem = new T.PMREMGenerator(web)
  const env = pmrem.fromEquirectangular(art.hdr)
  pmrem.dispose()
  let optics: ReturnType<typeof develop> | undefined
  const parallel = gpu.getExtension('KHR_parallel_shader_compile')
  let warmingUntil = 0
  function prepareFirstFrame(enhance: boolean) {
    // Compile just the meshes in the first shot. Keep their real parents
    // and transforms intact while giving Three a flat list of materials.
    scene.updateMatrixWorld()
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const visible = new T.Group()
    scene.traverseVisible(object => {
      if (!(object instanceof T.Mesh) || (object instanceof T.InstancedMesh && !object.count)) return
      if (!object.frustumCulled || frustum.intersectsObject(object)) visible.children.push(object)
    })
    if (enhance) {
      optics ??= develop(web)
      optics.compile(visible, camera, scene)
    } else web.compile(visible, camera, scene)
    warmingUntil = performance.now() + 5000
  }
  const canGrade = web.extensions.has('EXT_color_buffer_float')
  scene.environment = env.texture
  scene.environmentIntensity = 0.53
  // Static sun shadows span the district. A second, tighter map resolves desk legs and mullions.
  const solar = (extent: number, resolution: number, y: number) => {
    const l = new T.DirectionalLight(0xffefd2)
    l.target.position.set(0, y, 0)
    l.position.set(122, y + 151, 74)
    l.castShadow = true
    Object.assign(l.shadow.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      near: 2,
      far: 489,
    })
    l.shadow.camera.updateProjectionMatrix()
    l.shadow.mapSize.setScalar(resolution)
    l.shadow.normalBias = extent * 0.00067
    l.shadow.bias = extent > 100 ? -0.00013 : -0.000061
    l.shadow.radius = extent > 100 ? 1.4 : 2
    scene.add(l, l.target)
    return l
  }
  const sun = solar(152, cpu ? 1536 : 3072, -25)
  const local = solar(25.6, cpu ? 1536 : 2560, 0)
  const hemi = new T.HemisphereLight(0xfffdf6, 0xd1dfef, 2.03)
  const bounce = new T.DirectionalLight(0xffdcac, 0.5)
  bounce.position.set(-15, 8, 16)
  const sky = new T.Color(0xcadbe8),
    fog = new T.Fog(0xe4eff4, 50, 130)
  scene.background = sky
  scene.fog = fog
  scene.add(hemi, bounce, floor, district)
  const outline = new T.Mesh(
    new T.RingGeometry(1.08, 1.16, 64),
    new T.MeshBasicMaterial({ color: 0x2661f1, transparent: true, opacity: 0.9, side: T.DoubleSide }),
  )
  outline.rotation.x = -Math.PI / 2
  scene.add(outline)
  let operations: ReturnType<typeof agentFloor> | undefined
  let preparing = false
  const rackRegions = racks.map(({ x, z, size, yaw }) => ({
    inverse: new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z).invert(),
    bounds: new T.Box3(new T.Vector3(-1.21 * size, 0, -0.63 * size), new T.Vector3(1.21 * size, 3.7, 0.26 * size)),
  }))
  const localRay = new T.Ray()
  const deskRegions = slots.map(({ x, z }) =>
    new T.Box3(new T.Vector3(x - 2.05, 0, z - 1), new T.Vector3(x + 2.08, 3.29, z + 2.34)),
  )

  let mode = { ...initial }
  // The workspace already belongs to Agents. Only its first camera shot is outside.
  let arriving = false
  const ray = new T.Raycaster(),
    pointer = new T.Vector2()
  const regions = seats.map(
    (s) => new T.Box3(new T.Vector3(s.x - 1.66, 0, s.z - 1.64), new T.Vector3(s.x + 1.66, 2, s.z + 0.721)),
  )
  function hitsTower(ray: T.Ray) {
    // Match the recess and the glazed podium, including corner views.
    return ray.intersectsBox(new T.Box3(new T.Vector3(-18.8, -60.2, -12.7), new T.Vector3(18.8, 57.5, 12.7))) ||
      ray.intersectsBox(new T.Box3(new T.Vector3(-9.8, -71.5, -7.8), new T.Vector3(9.8, -60, 7.8))) ||
      ray.intersectsBox(new T.Box3(new T.Vector3(-22.6, grade, -17.2), new T.Vector3(22.6, -71, 19.3)))
  }
  const point = new T.Vector3()
  let width = 1,
    height = 1,
    dirty = true,
    ended = false,
    raf = 0,
    then = 0,
    idle = 0,
    quality = 1,
    slow = 0,
    fast = 0,
    light = initial.evening ? 1 : 0
  const framing = (): Pose => {
    const narrow = width < 680 && width <= height * 0.92
    if (mode.view === 'library' && !mode.selected) {
      return { x: 0, z: 0, span: side + (narrow ? 10 : 14.2), yaw: narrow ? 5 : 8, tilt: narrow ? 55 : 36.5 }
    }
    return mode.selected || !narrow ? framed(mode.selected) : { x: 0, z: 0, span: side + 10.5, yaw: -6, tilt: 51 }
  }
  let desired = framed(mode.selected)
  const pose = { ...desired }
  // The exterior is one continuous orbit. Its centre can also travel independently.
  const overview = overviewRise
  const exterior = () => mode.lobby
    ? { yaw: 0, rise: 0, range: entranceRange, x: 0, z: 0, pitch: 0 }
    : { yaw: streetYaw, rise: overview, range: 1, x: 0, z: 0, pitch: 0 }
  const destination = exterior()
  const city = exterior()
  const walking = seats.map(() => false)
  const body = new T.Box3()
  const bodySize = new T.Vector3(0.88, 1.9, 0.88)
  const indexOf = new Map(seats.map((s, i) => [s.id, i]))
  // Store the last painted camera so reversing a flight starts at the current position.
  const aim = new T.Vector3()
  let cutaway = mode.view === 'building' ? 0 : 1
  let deck = mode.view === 'library' ? 1 : 0
  function departure(next: View) {
    return {
      eye: camera.position.clone(),
      aim: aim.clone(),
      fov: camera.fov,
      near: fog.near,
      far: fog.far,
      cutaway,
      deck,
      elapsed: 0,
      duration: arriving || (mode.view === 'building' && next === 'library')
        ? agentsFlight : next === 'building' || mode.view === 'building' ? 1.85 : 1.35,
    }
  }
  let flight: ReturnType<typeof departure> | undefined
  function fly(progress: number) {
    if (!flight) return
    const { eye } = flight
    const start = Math.atan2(eye.x, eye.z)
    const turn = Math.atan2(camera.position.x, camera.position.z) - start
    const angle = start + Math.atan2(Math.sin(turn), Math.cos(turn)) * progress
    // Orbit clear of the facade, pull back for the storey change, then ease into the desk.
    const arc = 4 * progress * (1 - progress)
    const radius = lerp(Math.hypot(eye.x, eye.z), Math.hypot(camera.position.x, camera.position.z), progress)
    const distance = radius + 13 * arc
    const height = lerp(eye.y, camera.position.y, progress) + arc * 12
    camera.position.set(Math.sin(angle) * distance, height, Math.cos(angle) * distance)
    aim.lerpVectors(flight.aim, aim, progress)
    camera.fov = lerp(flight.fov, camera.fov, progress)
    fog.near = lerp(flight.near, fog.near, progress)
    fog.far = lerp(flight.far, fog.far, progress)
  }
  let intro = initial.motion && initial.view === 'building' && !initial.lobby
  let introTime = 0,
    orbitTime = 0,
    resumeAfter = 0
  let previousFrame = 0,
    sceneSeconds = 0,
    painted = false,
    revealed = false
  function startArrival() {
    arriving = intro = true
    introTime = entranceHold - 0.28
    previousFrame = 0
    Object.assign(city, destination)
  }
  if (canArrive(initial)) startArrival()
  function firstFrame() {
    if (painted) return
    painted = true
    void hooks.ready().then(() => {
      revealed = true
      previousFrame = 0
    }, hooks.error)
  }
  function enterAgents() {
    flight = departure('library')
    arriving = intro = false
    dirty = true
  }
  function takeControl() {
    if (arriving) return enterAgents()
    if (mode.view !== 'building') return
    intro = false
    orbitTime = 0
    resumeAfter = 8
  }
  function direct(dt: number) {
    if (arriving && !intro) enterAgents()
    if (flight) {
      canvas.dataset.cameraMotion = 'flight'
      return
    }
    if (mode.lobby || !mode.motion || (!arriving && mode.view !== 'building')) {
      canvas.dataset.cameraMotion = 'off'
      return
    }
    if (intro) {
      // A long shader compilation or a slow graphics driver must not skip the reveal.
      const speed = arriving ? revealDuration / arrivalReveal : 1
      introTime = introTime < entranceHold
        ? Math.min(entranceHold, introTime + dt)
        : introTime + Math.min(0.32, dt) * speed
      const shot = entranceShot(introTime)
      destination.rise = city.rise = overview * (1 - shot.close)
      destination.yaw = city.yaw = shot.yaw
      destination.range = city.range = shot.range
      canvas.dataset.cameraMotion = shot.stage
      if (introTime >= entranceHold + revealDuration) intro = false
      return
    }
    if (pointers.size || resumeAfter > 0) {
      if (!pointers.size) resumeAfter = Math.max(0, resumeAfter - dt)
      canvas.dataset.cameraMotion = 'manual'
      return
    }
    dt = Math.min(0.25, dt)
    const step = orbitAngle(orbitTime + dt) - orbitAngle(orbitTime)
    orbitTime += dt
    destination.yaw -= step
    city.yaw -= step
    canvas.dataset.cameraMotion = 'orbit'
  }
  const roomLamps = [
    [-12, -6],
    [0, -10.72],
    [12, -6],
    [-10.45, 5.19],
    [10.3, 5.19],
  ]
  const lamps = roomLamps.map(([x, z]) => {
    const lamp = new T.PointLight(0xffdbac, 0, 8.08, 1.7)
    lamp.position.set(x, 3.61, z)
    scene.add(lamp)
    return lamp
  })
  const porticoLamps = [
    [-6.8, 6.65, 19.8],
    [6.8, 6.65, 19.8],
    [0, 4.05, 12.2],
    [-7.2, 10.41, 21.3],
    [7.2, 10.41, 21.3],
  ]
  let litDesks = taskLightSlots(initial.occupants, initial.selected, initial.activity)
  host.prepend(canvas)
  const observer = new ResizeObserver(() => {
    const oldWidth = width
    width = host.clientWidth || 1
    height = host.clientHeight || 1
    if (oldWidth === 1 || oldWidth < 680 !== width < 680) {
      desired = framing()
      if (!host.dataset.docking || oldWidth === 1) Object.assign(pose, desired)
    }
    dirty = true
  })
  observer.observe(host)
  // Keep the closest square corner in frame at wide aspect ratios. Labels
  // use the same projected scale as the camera when the viewport changes.
  const heightFactor = () => width < 680 && !mode.selected ? 1.15 : mode.selected ? 0.635 : 0.68
  const labels = () => Array.from(host.querySelectorAll<HTMLElement>('[data-anchor]'))
  const marker = new T.Vector3()
  function placeLabels() {
    const placed: LabelBox[] = []
    const overview = !mode.selected && pose.span > 33
    const portrait = overview && width < 680 && height > width * 1.15
    let deskSpread = 1
    let compactDesks = false
    if (mode.view === 'library') {
      const pixels = Math.min(width, height / heightFactor()) / pose.span
      const spacing = pitch * pixels
      compactDesks = spacing < 112
      // Leave room for perspective in the back row. Panning must not change the text cutoff.
      host.style.setProperty('--desk-width', Math.floor(spacing * 0.93) + 'px')
      // Keep the 32 px touch targets in their own rows on a full 320 px bay.
      // Allow a small margin for the perspective of the most distant row.
      if (portrait) deskSpread = clamp(38 / spacing, 1, 1.11)
      host.classList.toggle('compact-desks', compactDesks)
    }
    if (mode.view === 'floor' && overview) {
      // Avoid sitting a department name over a worker's face.
      for (const person of people) {
        marker.copy(person.root.position)
        marker.y += 1.45
        marker.project(camera)
        const face = Math.max(12, Math.min(width, height / 0.635) / pose.span)
        placed.push({ x: (width * (1 + marker.x)) / 2, y: (height * (1 - marker.y)) / 2, w: face, h: face })
      }
    }
    const boxes = labels().map(el => ({ el, w: el.offsetWidth || 116, h: el.offsetHeight || 32 }))
    for (const { el, w, h } of boxes) {
      const id = el.dataset.anchor!
      const index = indexOf.get(id)
      const target = rooms[id]
      if (mode.view === 'library') {
        const rack = racks.find(r => r.id === id)
        const slot = slots[Number(el.dataset.slot)]
        if (rack) marker.set(rack.x, 4.32, rack.z)
        // Keep the dot on the right of its own monitor,
        // clear of the seated robot in the preceding row.
        else if (slot && compactDesks) marker.set(slot.x + 1.2, 2.25, slot.z + 0.42)
        else if (slot) marker.set(slot.x - 0.33, 3.46, slot.z + 0.29)
        else continue
      } else if (index !== undefined) {
        marker.copy(people[index].root.position)
        marker.y = walking[index] ? 2.67 : 2.42
      } else if (target) marker.set(target[0], 0.22, target[1] + (portrait ? 0 : 4.15))
      else continue
      marker.project(camera)
      if (deskSpread > 1 && el.dataset.slot !== undefined) {
        marker.x *= deskSpread
        marker.y *= deskSpread
      }
      const x = (width * (1 + marker.x)) / 2,
        y = (height * (1 - marker.y)) / 2
      const callout = target && portrait
      const up = marker.y >= 0
      const offsetY = callout ? (up ? -1 : 1) * (width * 0.16 + 31) : target ? 2 : -h / 2
      const anchor = { x: x + (callout ? marker.x * 33 : 0), y: y + offsetY, w, h }
      const inView =
        !arriving &&
        !flight &&
        mode.view !== 'building' &&
        Math.abs(marker.z) <= 1
      let box: LabelBox | undefined
      if (inView && id.startsWith('desk-')) {
        // Include neighbours just outside the viewport so panning past an
        // edge doesn't reflow the row. The canvas container clips the ends.
        const desk = placeDeskLabel(anchor, placed)
        placed.push(desk)
        if (desk.x + w / 2 > 0 && desk.x - w / 2 < width && desk.y + h / 2 > 0 && desk.y - h / 2 < height)
          box = desk
      } else if (inView && x >= 0 && x < width && y >= 0 && y < height) {
        box = placeLabel(anchor, placed, width, height)
        if (box) placed.push(box)
      }
      el.style.visibility = box ? 'visible' : 'hidden'
      el.toggleAttribute('data-leader', !!(box && callout))
      if (box) {
        const { x: cx, y: cy } = box
        el.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0) translate(-50%,-50%)'
        if (callout) {
          el.style.setProperty('--line-angle', Math.atan2(y - cy, x - cx) + 'rad')
          el.style.setProperty('--line-length', Math.max(0, Math.hypot(y - cy, x - cx) - 12) + 'px')
        }
      }
    }
  }

  function frame(t: number) {
    if (ended) return
    try {
      render(t)
    } catch (error) {
      console.error(error)
      hooks.error()
      return
    }
    raf = requestAnimationFrame(frame)
  }
  function render(t: number) {
    // Wait for the first ResizeObserver notification. Compiling the city for
    // the initial 1x1 canvas can otherwise queue a whole invisible GPU frame.
    if (width <= 1 || height <= 1 || document.hidden || host.closest('[hidden]')) {
      previousFrame = 0
      return
    }
    // Poll from the existing loop so navigation/disposal cancels the wait.
    // A driver that never signals completion falls back to a normal draw.
    if (!painted && parallel && t < warmingUntil && web.info.programs?.some(
      p => p.program && !gpu.getProgramParameter(p.program, parallel.COMPLETION_STATUS_KHR),
    )) return
    // The office model is independent of the street. Let the entrance animation
    // run while it loads, and hold the last frame before a direct floor change.
    if (mode.view === 'library' && !operations) {
      if (!preparing) {
        preparing = true
        const source = officeDownload
        officeDownload = undefined
        loadAgentModels(art, abort.signal, source).then(models => {
          if (!models || ended) return
          operations = agentFloor(models)
          operations.setHues(mode.hues)
          operations.group.visible = false
          scene.add(operations.group)
          web.shadowMap.needsUpdate = true
          dirty = true
        }).catch(error => {
          if (ended) return
          // The user may have left Agents while its own model was downloading.
          // Keep the current floor usable and fetch again on the next visit.
          if (mode.view !== 'library') {
            preparing = false
            return
          }
          console.error(error)
          hooks.error()
        })
      }
      if (!arriving) {
        previousFrame = t
        return
      }
    }
    if (host.dataset.docking) {
      then = previousFrame = t
      return
    }
    if (inFlight) {
      if (gpu.clientWaitSync(inFlight, 0, 0) === gpu.TIMEOUT_EXPIRED) return
      gpu.deleteSync(inFlight)
      inFlight = null
      firstFrame()
    }
    // Avoid queuing more heavy frames while the splash is still covering the first one.
    if (painted && !revealed) return
    const elapsed = t - then
    const frameSeconds = painted && previousFrame ? Math.max(0, (t - previousFrame) * 0.001) : 0
    previousFrame = t
    direct(frameSeconds)
    if (mode.motion) sceneSeconds += frameSeconds
    if (!cpu && mode.motion && elapsed < 240) {
      slow = elapsed > 33 ? slow + 1 : 0
      fast = elapsed < 20 ? fast + 1 : 0
      if (slow > 11) {
        quality = Math.max(0.57, quality - 0.14)
        slow = 0
      }
      if (fast > 140) {
        quality = Math.min(1, quality + 0.07)
        fast = 0
      }
    }
    const dt = Math.min(Math.max(elapsed, 0) / 1000, cpu ? 0.36 : 0.105)
    const ease = mode.motion ? 1 - Math.exp(-9 * dt) : 1
    const view = arriving ? 'building' : mode.view
    const inLibrary = view === 'library'
    const interior = view !== 'building'
    const seconds = mode.motion ? sceneSeconds : 0
    const focusIndex = indexOf.get(mode.selected)
    let reposition = false
    if (mode.view === 'floor' && (dirty || (mode.motion && elapsed >= (cpu ? 112 : 12)))) {
      const typing = host.dataset.working?.split(',') ?? []
      for (const [i, walk] of walks.entries()) {
        const moving = walk(dt, seconds, typing.includes(seats[i].id), mode.motion)
        if (walking[i] || moving) {
          reposition = true
          if (focusIndex === i) {
            const p = people[i].root.position
            desired.x = p.x
            desired.z = p.z + (seats[i].room === 'architecture' ? 0.96 : 0.567)
          }
        }
        walking[i] = moving
      }
      if (reposition) dirty = true
    }
    let changing = false
    for (const k of Object.keys(pose) as (keyof Pose)[]) {
      if (Math.abs(pose[k] - desired[k]) > 0.003) {
        pose[k] = lerp(pose[k], desired[k], ease)
        changing = true
      } else if (pose[k] !== desired[k]) {
        pose[k] = desired[k]
        dirty = true
      }
    }
    const night = mode.evening ? 1 : 0
    if (light !== night) {
      light = lerp(light, night, ease)
      if (Math.abs(light - night) < 0.006) light = night
      changing = true
    }
    function approach(current: number, goal: number) {
      if (Math.abs(goal - current) < 0.001) {
        if (current !== goal) dirty = true
        return goal
      }
      changing = true
      return lerp(current, goal, ease)
    }
    for (const k of Object.keys(city) as (keyof typeof city)[]) {
      city[k] = approach(city[k], destination[k])
    }
    let progress = 1
    if (flight) {
      flight.elapsed += Math.min(frameSeconds, cpu ? 0.22 : 0.08)
      progress = T.MathUtils.smootherstep(flight.elapsed / flight.duration, 0, 1)
      if (progress >= 1) {
        flight = undefined
        web.shadowMap.needsUpdate = true
        dirty = true
      } else changing = true
    }
    // The Agents floor starts above the frame. Use the full camera easing on
    // descent so the visible part of the landing isn't compressed into a few frames.
    const closingArchive = inLibrary && flight && flight.cutaway > flight.deck
    const reveal = closingArchive ? progress : T.MathUtils.smoothstep(progress, 0.16, 0.89)
    cutaway = lerp(flight?.cutaway ?? cutaway, interior ? 1 : 0, reveal)
    const previousDeck = deck
    deck = lerp(flight?.deck ?? deck, inLibrary ? 1 : 0, reveal)
    // Reusing the old shadow maps projects Factory furniture onto the descending
    // Agents floor. Refresh them only while the two floors move relative to each other.
    if (cutaway === 1 && deck !== previousDeck) web.shadowMap.needsUpdate = true
    // Reduced motion applies poses immediately. Avoid rendering a second, lower-resolution frame.
    if (!mode.motion && changing) {
      dirty = true
      changing = false
    }
    const moving = arriving || changing || pointers.size !== 0
    if (moving) idle = t
    const adaptive = cpu && mode.motion && (moving || t - idle < 175)
    const enhance =
      canGrade && (mode.quality === 'enhanced' || (mode.quality === 'auto' && !cpu && width >= 900))
    const ratio = cpu
      ? Math.min(1.12, Math.sqrt((adaptive ? 204800 : mode.motion ? 375000 : 1250000) / (width * height)))
      : quality *
        Math.min(1.72, devicePixelRatio, Math.sqrt((enhance ? 2300000 : 3450000) / (width * height)))
    const resize = canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)
    if (
      !dirty &&
      !pickup.needsFrame(mode.motion) &&
      !changing &&
      !resize &&
      canvas.dataset.settled === String(!moving && !adaptive) &&
      (!mode.motion || t - then < (mode.preview ? (cpu ? 240 : 40) : cpu ? 112 : 12))
    )
      return
    if (resize) {
      web.setPixelRatio(ratio)
      web.setSize(width, height, false)
    }
    if (canvas.dataset.settled === 'false' && !moving && !adaptive) web.shadowMap.needsUpdate = true
    // The tower crown slides up out of frame as the camera approaches the cutaway.
    upper.position.y = cutaway * 108
    upper.visible = cutaway < 1
    // The close desk shot is entirely indoors. Skip city draws behind the floor.
    district.visible = !mode.preview || !inLibrary || pose.span > 10
    lower.visible = true
    canvas.dataset.structure = upper.visible ? 'whole' : 'section'
    // On the tower flight both layers move together. Only Archive separates them.
    // Use the current gap in both directions so reversing mid-flight keeps the lid in place.
    const archiveOpen = cutaway - deck
    floor.visible = archiveOpen > 0
    canvas.dataset.factoryVisible = String(floor.visible)
    floor.position.y = -levelHeight * deck
    district.position.y = floor.position.y
    // Clear the top of the portrait frame as Archive lifts the square floor.
    const liftHeight = 56 * Math.max(1, height / width)
    gallery.position.y = archiveOpen * liftHeight
    gallery.visible = archiveOpen < 1
    if (operations) {
      operations.group.visible = deck > 0
      operations.group.position.y = (1 - cutaway) * levelHeight + archiveOpen * liftHeight
    }
    camera.aspect = width / height
    const mobile = width < 680
    camera.clearViewOffset()
    if (interior) {
      const inset = mode.selected && !inLibrary && !mode.preview && innerWidth <= 1040 && innerWidth > 700
        ? host.closest('main')?.querySelector('.work-drawer')?.clientWidth ?? 0
        : 0
      const scale = Math.max(
        pose.span / (width - inset),
        (pose.span * heightFactor()) / height,
      )
      if (inset) camera.setViewOffset(width, height, inset * 0.48, 0, width, height)
      // Keep the selected robot readable in the small workflow preview.
      const dist = (height * scale * (mode.preview ? 0.65 : 1)) / (2 * Math.tan(11 * rad))
      const tilt = pose.tilt * rad,
        angle = pose.yaw * rad
      camera.fov = 22
      const targetHeight = mode.selected ? (inLibrary ? 1.48 : 1.06) : mobile ? 0.55 : -0.95
      aim.set(pose.x, targetHeight, pose.z)
      camera.position
        .set(Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt))
        .multiplyScalar(dist)
        .add(aim)
      fog.near = dist + 9
      fog.far = dist + 208
    } else {
      const { yaw, rise, range, x, z, pitch } = city
      const aerial = T.MathUtils.smoothstep(rise, 0, 1)
      const close = clamp((1 - range) / (1 - entranceRange), 0, 1) * (1 - aerial)
      const a = (yaw + close * (mobile ? 10 : 17)) * rad
      const r = orbitRadius(rise, range, camera.aspect)
      const h = lerp(-79.31, 105, rise)
      camera.position.set(x + Math.sin(a) * r, h, z + Math.cos(a) * r)
      // Centre the recessed lobby before rising past the transfer collar.
      const entranceWidth = lerp(29, 36, T.MathUtils.smoothstep(camera.aspect, 0.54, 1.55))
      const doorFov = clamp((2 * Math.atan(entranceWidth / (2 * 25 * camera.aspect))) / rad, 41, 105)
      camera.fov = clamp(
        lerp(lerp(72, doorFov, close), 46, aerial) + (mobile ? 7 * (1 - close) : 0),
        23,
        110,
      )
      canvas.dataset.yaw = yaw.toFixed(2)
      aim.set(x, lerp(-42, 1, rise) + pitch - close * 30.9, z + close * 15.95)
      fog.near = lerp(69, 169, aerial)
      fog.far = lerp(276, 406, aerial)
      canvas.dataset.elevation = String(Math.round(h + 82))
      canvas.dataset.distance = String(Math.round(r))
    }
    fly(progress)
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sky.setHex(0xa3c2da).lerp(new T.Color(0xb4cee0), cutaway).lerp(new T.Color(0x132742), light)
    fog.color.copy(sky)
    dome.material.color.setHex(0xffffff).lerp(new T.Color(0x213766), light)
    sun.color.setHex(0xfff0d1).lerp(new T.Color(0xffad75), light)
    sun.intensity = lerp(3.44, 0.66, cutaway) * (1 - 0.921 * light)
    local.intensity = cutaway * 2.13 * (1 - 0.81 * light)
    local.color.copy(sun.color)
    hemi.color.setHex(0xe3edff).lerp(new T.Color(0x789add), light)
    hemi.intensity = 1.015 - light * 0.45
    scene.environmentIntensity = lerp(0.57, 0.49, cutaway) * (1 - light * 0.68)
    bounce.intensity = 0.495 - light * 0.113
    sunset.value = light
    clearSight(camera.position, cutaway > 0.55)
    // Reuse the five room luminaires as task lights upstairs. Put the
    // selected desk first and never leave a bright pool at a vacated seat.
    lamps.forEach((lamp, i) => {
      if (!interior) {
        // The two upper lamps graze the crown after it enters the shot.
        const roof = city.rise > 0.41 && i >= 3
        const [x, y, z] = porticoLamps[i]
        if (roof) lamp.position.set(Math.sign(x) * 5.27, crown + 10 * 4.25 + 2, lanternRadius - 2.1)
        else lamp.position.set(x, grade + y, z + radialOffset)
        lamp.distance = roof ? 11 : i < 2 ? 11.8 : 7.6
        lamp.color.setHex(roof ? 0xc7e5ff : 0xffd7a3)
        const fade = i < 3 ? 1 : T.MathUtils.smoothstep(Math.abs(city.rise - 0.41), 0, 0.08)
        const power = roof ? 21 * light : i < 2 ? 12 + 88 * light : 4 + 37 * light
        lamp.intensity = (1 - cutaway) * fade * power
        return
      }
      lamp.color.setHex(0xffdbac)
      const [x, z] = roomLamps[i]
      const spot = inLibrary ? litDesks[i] : undefined
      lamp.distance = inLibrary ? 5.9 : 8.6
      lamp.position.set(spot?.x ?? x, inLibrary ? 3.76 : 3.61, spot ? spot.z + 1.18 : z)
      lamp.intensity = cutaway * (inLibrary ? (spot ? 5.5 + 20 * light : 0) : 2.4 + 23 * light)
    })
    art.wind.value = seconds
    if (district.visible) move(seconds, camera, cutaway > 0.55, city.rise > 0.68)
    outline.visible = false
    const held = pickup.frame(t, mode.motion, width, height)
    if (operations?.group.visible) {
      const index = slots.findIndex((_, i) => mode.selected === 'desk-' + i)
      if (index >= 0) {
        const slot = slots[index]
        outline.position.set(slot.x + assistantAt.x, 0.049, slot.z + assistantAt.z)
        outline.visible = true
      }
      canvas.dataset.walkers = ''
      canvas.dataset.occupied = String(mode.occupants.split('1').length - 1)
      operations.update(
        camera, seconds, mode.occupants, mode.activity.split(',').filter(Boolean).map(Number), mode.links,
        held,
      )
    }
    if (floor.visible) {
      outline.visible = focusIndex !== undefined && !flight
      if (focusIndex !== undefined) {
        const p = people[focusIndex].root.position
        outline.position.set(p.x, 0.037, p.z + (walking[focusIndex] ? 0 : 0.417))
      }
      canvas.dataset.walkers = seats
        .filter((_, i) => walking[i])
        .map((s) => s.id)
        .join(',')
      crew.tick(camera)
      library.props.tick(camera)
    }
    if (flight) outline.visible = false
    if (!painted && inLibrary && parallel && !warmingUntil) {
      prepareFirstFrame(enhance)
      dirty = true
      return
    }
    canvas.dataset.view = view
    canvas.dataset.settled = String(!moving && !adaptive)
    if (dirty || changing || resize) placeLabels()
    let counts
    if (enhance) {
      optics ??= develop(web)
      counts = optics.render(scene, camera)
    } else {
      optics?.dispose()
      optics = undefined
      web.render(scene, camera)
      counts = web.info.render
    }
    canvas.dataset.quality = enhance ? 'enhanced' : 'standard'
    canvas.dataset.triangles = String(counts.triangles)
    canvas.dataset.draws = String(counts.calls)
    if (cpu && mode.motion && !gpu.isContextLost()) {
      inFlight = gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gpu.flush()
    }
    if (!painted && !inFlight) firstFrame()
    then = t
    dirty = false
  }

  function zoom(factor: number) {
    takeControl()
    if (mode.view !== 'building') desired.span = clamp(desired.span * factor, 6.2, 63)
    else destination.range = clamp(destination.range * factor, 0.405, 1.87)
    dirty = true
  }
  function rotate(delta: number) {
    takeControl()
    if (mode.view !== 'building') desired.yaw += delta
    else destination.yaw += delta
    dirty = true
  }
  function fit() {
    takeControl()
    Object.assign(destination, exterior())
    desired = framing()
    dirty = true
  }
  function hit(e: PointerEvent) {
    if (arriving || flight) return ''
    const box = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - box.left) * 2) / width - 1, 1 - ((e.clientY - box.top) * 2) / height)
    ray.setFromCamera(pointer, camera)
    if (mode.view === 'building') return hitsTower(ray.ray) ? 'floor' : ''
    let chosen = '',
      min = Infinity
    const inLibrary = mode.view === 'library'
    if (inLibrary) {
      const rack = rackRegions.findIndex(({ inverse, bounds }) =>
        localRay.copy(ray.ray).applyMatrix4(inverse).intersectsBox(bounds),
      )
      if (rack >= 0) return racks[rack].id
    }
    const zones = inLibrary ? deskRegions : regions
    zones.forEach((b, i) => {
      if (inLibrary && mode.occupants[i] !== '1') return
      if (!inLibrary && walking[i]) {
        marker.copy(people[i].root.position)
        marker.y = 0.95
        body.setFromCenterAndSize(marker, bodySize)
        if (ray.ray.intersectBox(body, point)) {
          const d = point.distanceToSquared(camera.position)
          if (d < min) {
            chosen = seats[i].id
            min = d
          }
        }
      }
      if (ray.ray.intersectBox(b, point)) {
        const d = point.distanceToSquared(camera.position)
        if (d < min) {
          chosen = inLibrary ? 'desk-' + i : seats[i].id
          min = d
        }
      }
    })
    return chosen
  }
  function pan(dx: number, dz: number) {
    takeControl()
    const indoor = mode.view !== 'building'
    const target = indoor ? desired : destination
    const a = target.yaw * rad
    const span = indoor ? halfSpan - 2.4 : 112
    target.x = clamp(target.x + Math.cos(a) * dx + Math.sin(a) * dz, -span, span)
    target.z = clamp(target.z - Math.sin(a) * dx + Math.cos(a) * dz, -span, span)
    dirty = true
  }
  function elevate(delta: number) {
    takeControl()
    if (mode.view !== 'building') desired.tilt = clamp(desired.tilt + delta * 65, 14, 79)
    else destination.rise = clamp(destination.rise + delta, 0, 1)
    dirty = true
  }
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const step = (mode.view !== 'building' ? desired.span * 0.044 : 2.8) * (e.shiftKey ? 2 : 1)
      switch (e.key.toLowerCase()) {
        case 'arrowleft':
        case 'a':
          pan(-step, 0)
          break
        case 'arrowright':
        case 'd':
          pan(step, 0)
          break
        case 'arrowup':
        case 'w':
          pan(0, -step)
          break
        case 'arrowdown':
        case 's':
          pan(0, step)
          break
        case 'q':
          elevate(-0.07)
          break
        case 'e':
          elevate(0.07)
          break
        case '=':
        case '+':
          zoom(0.82)
          break
        case '-':
          zoom(1.22)
          break
        case 'home':
          fit()
          break
        default:
          return
      }
      e.preventDefault()
    },
    opt,
  )
  const pickup = deskInteraction(host, canvas, camera,
    () => mode.view === 'library' && !mode.selected && !mode.preview && !arriving && !flight,
    hit, hooks.enter, hooks.move, abort.signal)
  const pointers = new Map<number, T.Vector2>()
  let dragged = false,
    total = 0
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      takeControl()
      canvas.focus({ preventScroll: true })
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
      dragged = pointers.size > 1
      total = 0
    },
    opt,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId)
      if (!p) {
        const over = hit(e)
        const rack = racks.find(r => r.id === over)
        if (rack) host.dataset.rack = rack.id
        else delete host.dataset.rack
        canvas.style.cursor = over ? 'pointer' : 'grab'
        return
      }
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y
      total += Math.hypot(dx, dy)
      dragged ||= total > 5
      if (!dragged) return
      if (pointers.size === 2) {
        const other = Array.from(pointers.values()).find((v) => v !== p)!
        zoom(other.distanceTo(p) / Math.max(1, other.distanceTo(new T.Vector2(e.clientX, e.clientY))))
        if (mode.view === 'building') pan(-dx * 0.045, -dy * 0.045)
      } else if (mode.view === 'building') {
        if (e.buttons === 2) pan(-dx * 0.082, -dy * 0.082)
        else {
          rotate(-dx * 0.29)
          if (e.shiftKey) destination.pitch = clamp(destination.pitch + dy * 0.23, -80, 80)
          else elevate(-dy / Math.max(280, height * 0.7))
        }
      } else if (e.shiftKey || e.buttons === 2) {
        rotate(-dx * 0.29)
        elevate((dy * 0.23) / 65)
      } else {
        const pixels = desired.span / Math.min(width, height / 0.626)
        pan(-pixels * dx, (-pixels * dy) / Math.sin(desired.tilt * rad))
      }
      p.set(e.clientX, e.clientY)
      dirty = true
    },
    opt,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!pointers.delete(e.pointerId) || dragged) return
      const id = hit(e)
      if (id) hooks.enter(id)
    },
    opt,
  )
  canvas.addEventListener(
    'pointercancel',
    (e) => {
      pointers.delete(e.pointerId)
    },
    opt,
  )
  canvas.addEventListener('pointerleave', () => { delete host.dataset.rack }, opt)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opt)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(clamp(e.deltaY, -125, 125) * 0.0019))
    },
    { ...opt, passive: false },
  )
  raf = requestAnimationFrame(frame)
  return {
    fit,
    update(next: Mode) {
      const replay = !!next.arrival && next.arrival !== mode.arrival
      if (arriving && (replay || !canArrive(next))) arriving = intro = false
      const change = next.view !== mode.view,
        refocus = next.lobby !== mode.lobby,
        focus = next.selected !== mode.selected
      if (!next.motion || next.preview || replay) flight = undefined
      else if (change) flight = painted ? departure(next.view) : undefined
      else if (mode.arrival && !next.arrival) flight = undefined
      if (next.occupants !== mode.occupants || next.activity !== mode.activity || focus) {
        litDesks = taskLightSlots(next.occupants, next.selected, next.activity)
        if (next.occupants !== mode.occupants) web.shadowMap.needsUpdate = true
      }
      mode = { ...next }
      operations?.setHues(mode.hues)
      if (change || refocus || replay || (focus && mode.view !== 'building')) fit()
      if (change || !mode.motion) {
        if (intro) {
          Object.assign(destination, exterior())
          Object.assign(city, destination)
        }
        intro = false
        orbitTime = resumeAfter = 0
      }
      if (replay && canArrive(mode)) startArrival()
      canvas.dataset.settled = 'false'
      if (change || focus || replay) {
        delete host.dataset.rack
        web.shadowMap.needsUpdate = true
      }
      dirty = true
    },
    dispose() {
      ended = true
      cancelAnimationFrame(raf)
      if (inFlight) gpu.deleteSync(inFlight)
      abort.abort()
      observer.disconnect()
      disposeScene(scene)
      optics?.dispose()
      env.dispose()
      art.dispose()
      web.dispose()
      web.forceContextLoss()
      canvas.remove()
    },
  }
}
