import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Scene } from '@/features/office/renderers/Scene'
import { ids, type Painter } from '@/features/office/renderers/OfficeRenderer'

import { batchOffice } from './Batch'
import { harbour } from './Harbour'

const finishes: Record<string, number> = {
  finish_915538: 0xf8c481,
  finish_37232a: 0x304c74,
  finish_623d30: 0x739cbc,
  finish_d5a05f: 0xf3ae3c,
  finish_ffdc95: 0xffefa1,
  finish_23544b: 0x169897,
  finish_172531: 0x1a4168,
  finish_f5ebcc: 0xfcf9ee,
  finish_10141e: 0x142a48,
  finish_70dec7: 0x44ffd6,
  finish_28343f: 0x4781b3,
  finish_59535a: 0xdae6f0,
  finish_57505a: 0xcee0ed,
  finish_504e56: 0xd4e2f4,
  finish_92d9db: 0x55b9da,
}

export class ThreeOffice extends Scene {
  async setup(): Promise<Painter> {
    const { light, motion, camera: cam } = this.options
    const lite = light === 'lite',
      day = light !== 'dusk'
    const base = '/office/three/'
    const spec = await fetch(base + 'scene.json').then((r) => r.json())
    const gltf = await new GLTFLoader().loadAsync(base + spec.rooms[lite ? 1 : 0])
    const renderer = new THREE.WebGLRenderer({
      antialias: !lite,
      alpha: false,
      powerPreference: 'high-performance',
    })
    const canvas = renderer.domElement
    const context = renderer.getContext()
    const debug = context.getExtension('WEBGL_debug_renderer_info')
    const software =
      debug && /swiftshader|llvmpipe|software/i.test(context.getParameter(debug.UNMASKED_RENDERER_WEBGL))
    const lost = (e: Event) => {
      e.preventDefault()
      this.options.error()
    }
    canvas.addEventListener('webglcontextlost', lost)
    renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 1.6))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = !lite
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const scene = new THREE.Scene()
    const sky = day ? 0xc3eaff : 0x384b76
    scene.background = new THREE.Color(sky)
    scene.fog = new THREE.Fog(sky, 137, 196)
    const camera = new THREE.OrthographicCamera(-9, 9, 7, -7, 0.1, 300)
    const port = harbour(!day)
    scene.add(port.site)
    if (this.options.copies === 3) {
      const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js')
      const rigs = gltf.scene.children.filter((node) => node.name.startsWith('Rig'))
      if (rigs.length !== 4) throw Error('Rig count mismatch')
      for (const obj of rigs)
        for (const side of [-1, 1]) {
          const copy = clone(obj)
          copy.position.x += side * 1.3
          copy.position.z += 1.15
          gltf.scene.add(copy)
        }
    }
    const rig = new THREE.AnimationMixer(gltf.scene)
    for (const clip of gltf.animations) rig.clipAction(clip).play()
    const glass: THREE.Material[] = []
    // Reuse each finish across the room, its fixtures and the animated rigs.
    const simplified = new Map<THREE.Material, THREE.Material>()
    function simplify(m: THREE.Material) {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m
      if (!simplified.has(m)) {
        simplified.set(
          m,
          new THREE.MeshLambertMaterial({
            color: finishes[m.name] ?? m.color,
            emissive: m.emissive,
            map: m.map,
            side: m.side,
            transparent: m.transparent,
            opacity: m.opacity,
            vertexColors: m.vertexColors,
          }),
        )
        m.dispose()
      }
      return simplified.get(m)!
    }
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.material = Array.isArray(o.material) ? o.material.map(simplify) : simplify(o.material)
        o.castShadow = !o.name.includes('Glass') && !o.name.includes('Window')
        o.receiveShadow = true
        for (const m of [o.material].flat())
          if (m.transparent) {
            m.depthWrite = false
            glass.push(m)
          }
      }
    })
    batchOffice(gltf.scene, !!software && lite)
    scene.add(gltf.scene, new THREE.HemisphereLight(day ? 0xf8fbff : 0xb8dcff, 0xd1e6ff, day ? 2.14 : 1.12))
    const sun = new THREE.DirectionalLight(day ? 0xfff3d9 : 0xffc395, day ? 1.92 : 1.45)
    sun.position.set(-24, 48, 34)
    sun.castShadow = !lite
    sun.shadow.mapSize.set(1536, 1536)
    sun.shadow.bias = -0.00045
    sun.shadow.normalBias = 0.018
    scene.add(sun)
    const anchors = ids.map((id) => new THREE.Vector3(...(spec.anchors[id] as [number, number, number])))
    const picks: THREE.Mesh[] = []
    const bolts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.11, 8),
      new THREE.MeshLambertMaterial({ color: 0xe9c47e }),
      16,
    )
    scene.add(bolts)
    // Soft occlusion under worktops, drawers and plants, also in light mode.
    const occlusion = document.createElement('canvas')
    occlusion.width = occlusion.height = 96
    const ctx = occlusion.getContext('2d')!
    const shade = ctx.createRadialGradient(48, 48, 6, 48, 48, 48)
    shade.addColorStop(0, '#0a203ec0')
    shade.addColorStop(0.6, '#0a203e76')
    shade.addColorStop(1, '#0a203e00')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 96, 96)
    const contact = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(occlusion),
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
      anchors.length * 4,
    )
    const shadow = new THREE.Object3D()
    shadow.rotation.x = -Math.PI / 2
    anchors.forEach((a, i) => {
      const parts = [
        [0, 0.09, 5.5, 2.5],
        [0, -1.94, 6.5, 1.6],
        [-2.9, -1.6, 1.5, 1.5],
        [2.9, -1.6, 1.3, 1.3],
      ]
      parts.forEach(([x, z, w, h], j) => {
        shadow.position.set(a.x + x, 0.058, a.z + z)
        shadow.scale.set(w, h, 1)
        shadow.updateMatrix()
        contact.setMatrixAt(4 * i + j, shadow.matrix)
      })
    })
    scene.add(contact)
    const rings = anchors.map((a) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.04, 1.13, 48),
        new THREE.MeshBasicMaterial({ color: 0x215aff, side: THREE.DoubleSide }),
      )
      ring.rotation.x = -Math.PI / 2
      ring.scale.set(1.94, 1.21, 1)
      ring.position.set(a.x, 0.091, a.z)
      scene.add(ring)
      return ring
    })
    anchors.forEach((a, i) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(6.7, 2.6, 4.4),
        new THREE.MeshBasicMaterial({ visible: false }),
      )
      box.position.set(a.x, 1, a.z)
      scene.add(box)
      picks.push(box)
      if (!day) {
        const point = new THREE.PointLight(0xffb15e, 5, 4.8)
        point.position.set(a.x + 1.26, 2.15, a.z + 0.22)
        scene.add(point)
      }
      for (let j = 0; j < 4; j++)
        bolts.setMatrixAt(
          i * 4 + j,
          new THREE.Matrix4().makeTranslation(
            a.x + (j % 2 ? 1 : -1) * 2.85,
            0.08,
            a.z + (j < 2 ? 1 : -1) * 2.13,
          ),
        )
    })
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(16.6, 35, 12.3), picks[0].material)
    lobby.position.y = -14.5
    scene.add(lobby)
    const raycaster = new THREE.Raycaster()
    let w = 1,
      h = 1,
      prev = 0,
      travel = Number(!!this.options.building),
      from = travel,
      destination = travel,
      start = 0,
      angle = cam.angle,
      wide: boolean | undefined,
      last = ''
    const floorScale = () => Math.max(20.4 / w, 14 / h)
    return {
      focus(i) {
        const p = anchors[i].clone()
        p.y = 1
        p.z += 0.15
        p.y -= 0.6
        p.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 12)
        p.applyAxisAngle(new THREE.Vector3(1, 0, 0), (43 * Math.PI) / 180)
        return [(-p.x * 1.54) / floorScale(), (p.y * 1.54) / floorScale()]
      },
      update(desks, selected) {
        rings.forEach((ring, i) => {
          const active = ids[i] === selected
          ring.visible = active || !!desks.find((d) => d.id === ids[i])?.count
          ring.material.color.setHex(active ? 0x1e55fe : 0xffac16)
        })
        last = ''
      },
      canvas,
      resize: () => {
        w = this.host.clientWidth || 1
        h = this.host.clientHeight || 1
        if (software) renderer.setPixelRatio(Math.min(1, Math.sqrt((lite ? 300000 : 680000) / (w * h))))
        renderer.setSize(w, h, false)
        last = ''
      },
      hit: (x, y) => {
        raycaster.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera)
        if (travel > 0.2) return raycaster.intersectObject(lobby, false).length ? ids.length : -1
        const object = raycaster.intersectObjects(picks, false)[0]?.object
        return picks.findIndex((o) => o === object)
      },
      project: (i) => {
        if (travel > 0.2) return null
        const p = anchors[i].clone()
        p.y = 0.55
        p.z += 1.64
        p.project(camera)
        return [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2]
      },
      draw: (t) => {
        const next = Number(!!this.options.building)
        if (next !== destination) {
          from = travel
          destination = next
          start = t
        }
        const dt = Math.max(0, t - prev)
        const progress = !motion || destination === from ? 1 : THREE.MathUtils.clamp((t - start) / 970, 0, 1)
        travel = THREE.MathUtils.lerp(from, destination, progress * progress * (3 - 2 * progress))
        angle = motion ? THREE.MathUtils.damp(angle, cam.angle, 15, Math.min(dt, 100) / 1000) : cam.angle
        if (Math.abs(angle - cam.angle) < 0.02) angle = cam.angle
        const key = [w, h, angle, cam.tilt, cam.zoom, cam.x, cam.y, travel].join('/')
        if (key === last && (!motion || dt < (software && !lite ? 190 : 14))) return
        last = key
        const view = progress === 1 ? (destination ? 'building' : 'floor') : 'moving'
        if (canvas.dataset.view !== view) canvas.dataset.view = view
        // Keep a tight shadow frustum for close-ups. Re-bake only at the scale boundary.
        if (wide !== travel > 0.11) {
          wide = travel > 0.11
          port.city.visible = wide
          const radius = wide ? 54 : 11.5
          Object.assign(sun.shadow.camera, {
            left: -radius,
            right: radius,
            top: radius,
            bottom: -radius,
            far: 155,
          })
          sun.shadow.camera.updateProjectionMatrix()
          renderer.shadowMap.needsUpdate = true
        }
        const tilt = ((cam.tilt - 10 - 18 * travel) * Math.PI) / 180,
          ang = ((angle - 15 - 4 * travel) * Math.PI) / 180
        const scale = THREE.MathUtils.lerp(floorScale(), Math.max(86 / w, 71 / h), travel) / cam.zoom
        const dx = -cam.x * scale,
          dy = cam.y * scale
        Object.assign(camera, {
          left: (-w * scale) / 2 + dx,
          right: (w * scale) / 2 + dx,
          top: (h * scale) / 2 + dy,
          bottom: (-h * scale) / 2 + dy,
        })
        const target = new THREE.Vector3(0, 0.6 - 14.8 * travel, -0.15 + 2 * travel)
        camera.position
          .set(Math.sin(ang) * Math.cos(tilt), Math.sin(tilt), Math.cos(ang) * Math.cos(tilt))
          .multiplyScalar(120)
          .add(target)
        camera.lookAt(target)
        camera.updateProjectionMatrix()
        glass.forEach((m) => (m.opacity = cam.zoom > 1.2 ? 0.06 : 0.21))
        if (motion) rig.update(Math.min(dt / 1000, 0.15))
        port.animate(motion ? t / 1000 : 0)
        prev = t
        renderer.render(scene, camera)
        this.options.onFrame?.()
      },
      dispose: () => {
        canvas.removeEventListener('webglcontextlost', lost)
        rig.stopAllAction()
        rig.uncacheRoot(gltf.scene)
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose()
            for (const m of [o.material].flat()) {
              m.map?.dispose()
              m.dispose()
            }
            if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
            if (o instanceof THREE.InstancedMesh) o.dispose()
          }
        })
        sun.shadow.dispose()
        renderer.dispose()
        renderer.forceContextLoss()
      },
    }
  }
}
