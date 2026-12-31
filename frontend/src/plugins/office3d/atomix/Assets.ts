import * as T from 'three'
import { contactLight } from './BakedOffice'
import { mascots } from './Mascots'
import { pixelWorker } from './PixelWorker'
import type { LiftPose } from './RobotLift'
import { assetRadius } from './TowerProfile'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const sources = ['studio', 'armchair', 'plant', 'succulent', 'tree', 'canopy', 'shrub', 'coupe', 'hennessy'] as const
type Model = (typeof sources)[number]
export type Finish = 'oak' | 'wool' | 'stone' | 'metal' | 'road' | 'paving'
const surfaces: Finish[] = ['oak', 'wool', 'stone', 'metal', 'road', 'paving']
declare const __DISTRICT_URLS__: Record<string, string>
function district(name: string) {
  return typeof __DISTRICT_URLS__ === 'undefined' ? '/district/' + name : __DISTRICT_URLS__[name]
}
type Palette = Record<string, number | T.Color>
type Placement = { target: T.Object3D; local: T.Matrix4; color: number | T.Color }
type Bucket = {
  name: string
  geo: T.BufferGeometry
  mat: T.Material
  placements: Placement[]
  casts: boolean
}

// The scan has 5,592 triangles for a single shoot. At street distances the
// silhouette spans only a few pixels. Use the same planting line for both meshes.
function distantHedge() {
  const shape = new T.SphereGeometry(0.5, 12, 6)
  const p = shape.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const lobe = 1 + 0.17 * Math.cos(x * 23) + 0.09 * Math.sin(z * 17)
    p.setXYZ(i, x * 0.575, 0.073 + y * 0.189 * lobe, z * 0.168 * lobe)
  }
  shape.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({ color: 0x597536, roughness: 0.92 })
  mat.name = 'Hedge'
  return new T.Mesh(shape, mat)
}

export async function acquire(onProgress?: (loaded: number, total: number) => void) {
  await MeshoptDecoder.ready
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const tex = new T.TextureLoader()
  const maps = new Map<string, T.Texture>()
  const templates = new Map<string, T.Object3D>()
  const wind = { value: 0 }
  const specular = new Map<string, T.MeshStandardMaterial>()
  const get = async (name: string) => {
    const t = await tex.loadAsync(district(name + '.webp'))
    if (!name.endsWith('-n') && name !== 'irradiance') t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    t.wrapS = t.wrapT = T.RepeatWrapping
    maps.set(name, t)
  }
  const contact = new T.CanvasTexture(contactLight())
  contact.colorSpace = T.SRGBColorSpace
  contact.anisotropy = 4
  maps.set('contact', contact)
  const assets = [
    get('sky'),
    get('irradiance'),
    ...surfaces.flatMap((s) => [get(s), get(s + '-n')]),
    ...sources.map(async (id) => {
      const { scene } = await loader.loadAsync(district(id + '.glb'))
      scene.updateMatrixWorld(true)
      if (id === 'studio') for (const part of scene.children) templates.set(part.name, part)
      else templates.set(id, scene)
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        const mat: T.MeshStandardMaterial = o.material
        const key = mat.name
        if (['skin', 'hair', 'cotton'].includes(key)) mat.color.set(0xffffff)
        if (id === 'coupe') {
          if (!specular.has(key)) {
            if (/Paint|Glass/.test(key)) {
              specular.set(
                key,
                new T.MeshPhysicalMaterial({
                  name: key,
                  color: key === 'Glass' ? 0x233341 : 0xffffff,
                  metalness: key === 'Glass' ? 0.15 : 0.37,
                  roughness: key === 'Glass' ? 0.11 : 0.32,
                  clearcoat: 0.61,
                  clearcoatRoughness: 0.18,
                }),
              )
            } else {
              if (/Headlight|Brakelight/.test(key))
                mat.emissive.set(key === 'Headlight' ? 0xffedcc : 0xa40802)
              if (key.includes('Tire')) mat.color.set(0x48464a)
              specular.set(key, mat)
            }
          }
          o.material = specular.get(key)!
          if (/^(Tire|Rim|Disc)/.test(key)) {
            // Spin in model space about the actual front or rear axle. Odometer
            // distance follows the instance translation, including acceleration.
            const attr = o.geometry.getAttribute('position')
            const pivot = new Float32Array(attr.count * 2)
            const point = new T.Vector3(),
              inverse = o.matrixWorld.clone().invert()
            for (let j = 0; j < attr.count; j++) {
              point.fromBufferAttribute(attr, j).applyMatrix4(o.matrixWorld)
              point.y = 0.38376
              point.z = point.z > 0 ? 1.48568 : -1.31406
              point.applyMatrix4(inverse)
              pivot[2 * j] = point.y
              pivot[2 * j + 1] = point.z
            }
            o.geometry.setAttribute('axle', new T.BufferAttribute(pivot, 2))
            const wheel = o.material as T.MeshStandardMaterial
            wheel.onBeforeCompile = (shader) => {
              shader.vertexShader =
                'attribute vec2 axle;\n' +
                shader.vertexShader
                  .replace(
                    '#include <beginnormal_vertex>',
                    `
                  #include <beginnormal_vertex>
                  float travel=dot(instanceMatrix[3].xz,normalize(-instanceMatrix[1].xz));
                  float spin=travel/.374;
                  mat2 roll=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
                  objectNormal.yz=roll*objectNormal.yz;`,
                  )
                  .replace(
                    '#include <begin_vertex>',
                    `
                  #include <begin_vertex>
                  transformed.yz=roll*(transformed.yz-axle)+axle;`,
                  )
            }
          }
        }
        if (key.includes('leaves') || id === 'shrub') {
          if (id === 'shrub') {
            // Its origin sits at the end of the stems, 24 cm off centre.
            o.geometry.center().translate(0, 0.102, 0)
            mat.color.setHex(0xb2da8e)
          }
          mat.alphaTest = 0.32
          mat.transparent = false
          mat.side = T.DoubleSide
          mat.emissive.set(0x192009)
          mat.emissiveMap = mat.map
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.wind = wind
            shader.vertexShader =
              'uniform float wind;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
              #include <begin_vertex>
              float oscillation=sin(wind*1.8+position.y*3.+position.z*5.+instanceMatrix[3].x);
              transformed.x+=oscillation*.008*max(0.,position.y-.12);`,
              )
          }
        }
      })
    }),
  ]
  let loaded = 0
  async function track<T>(asset: Promise<T>) {
    const result = await asset
    onProgress?.(++loaded, assets.length + 1)
    return result
  }
  const [hdr] = await Promise.all([
    track(new HDRLoader().loadAsync(district('harbour.hdr'))),
    ...assets.map(track),
  ])
  hdr.mapping = T.EquirectangularReflectionMapping
  templates.set('hedge', distantHedge())
  return new Assets(templates, maps, hdr, wind)
}

export class Assets {
  constructor(
    readonly models: Map<string, T.Object3D>,
    readonly maps: Map<string, T.Texture>,
    readonly hdr: T.DataTexture,
    readonly wind: { value: number },
  ) {}
  material(id: Finish, repeatX = 1, repeatY = repeatX) {
    const map = this.maps.get(id)!.clone(),
      normalMap = this.maps.get(id + '-n')!.clone()
    for (const t of [map, normalMap]) {
      t.repeat.set(repeatX, repeatY)
      t.needsUpdate = true
    }
    const mat = new T.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new T.Vector2().setScalar(id === 'oak' ? 0.24 : id === 'wool' ? 0.34 : 0.53),
      metalness: id === 'metal' ? 0.88 : 0,
      roughness: 1,
    })
    mat.name = id
    mat.customProgramCacheKey = () => 'finish-' + id
    mat.onBeforeCompile = (shader) => {
      if (id === 'wool') {
        shader.uniforms.irradianceMap = { value: this.maps.get('irradiance') }
        shader.vertexShader =
          'varying vec2 atlasUV;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
        #include <project_vertex>
        vec4 textile = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          textile = instanceMatrix*textile;
        #endif
        atlasUV=vec2(.5)+(modelMatrix*textile).xz/${(2 * assetRadius).toFixed(2)};
        `,
          )
        shader.fragmentShader =
          'uniform sampler2D irradianceMap; varying vec2 atlasUV;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
          #include <map_fragment>
          // Neutralise the beige cast before applying the yarn dye. A faint
          // change in nap at the carpet tile seams keeps the weave in scale.
          vec2 tile = floor(atlasUV * 64.);
          float nap = mod(tile.x+tile.y,2.);
          diffuseColor.rgb *= vec3(.92,1.07,1.31)*(.94+.06*nap);
          diffuseColor.rgb*=.48+.57*texture2D(irradianceMap,atlasUV).rgb;`,
          )
      }
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=clamp(texture2D(normalMap, vNormalMapUv).b, ${id === 'wool' ? '.78' : id === 'oak' ? '.36' : '.19'}, .98);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          T.ShaderChunk.normal_fragment_maps.replace(
            'mapN.xy *= normalScale;',
            'mapN.z=sqrt(max(0.01,1.-dot(mapN.xy,mapN.xy))); mapN.xy *= normalScale;',
          ),
        )
    }
    return mat
  }
  dispose() {
    this.maps.forEach((t) => t.dispose())
    this.hdr.dispose()
    const bitmaps = new Set<ImageBitmap>()
    for (const o of this.models.values())
      o.traverse((p) => {
        if (p instanceof T.Mesh) {
          p.geometry.dispose()
          const mat = p.material as T.Material
          for (const item of Object.values(mat))
            if (item instanceof T.Texture) {
              if (typeof ImageBitmap !== 'undefined' && item.image instanceof ImageBitmap)
                bitmaps.add(item.image)
              item.dispose()
            }
          mat.dispose()
        }
      })
    bitmaps.forEach((b) => b.close())
  }
}

// One instance buffer per geometry/material, including articulated body parts.
export class Instances {
  private groups = new Map<string, Bucket>()
  private planes = new T.Frustum()
  private view = new T.Matrix4()
  private lastProjection = new T.Matrix4()
  private lastCamera = new T.Matrix4()
  private lastLayout?: string | boolean
  private updates: ((camera: T.Camera) => void)[] = []
  private roots = new Set<T.Object3D>()
  constructor(
    private art: Assets,
    private moving = false,
    private maxDistance = Infinity,
  ) {}
  // Share geometry across articulated workers and robots, tinting each instance separately.
  robotPart(
    parent: T.Object3D,
    x: number, y: number, z: number,
    width: number, height: number, depth: number,
    color: number,
    finish: 'shell' | 'visor' | 'light' | 'sphere' | 'pixel' = 'shell',
  ) {
    const name = 'Robot-' + finish
    if (!this.art.models.has(name)) {
      const geometry = finish === 'sphere'
        ? new T.SphereGeometry(0.5, 16, 12)
        : finish === 'pixel'
          ? new T.BoxGeometry()
          : new RoundedBoxGeometry(1, 1, 1, 2, finish === 'light' ? 0.46 : 0.29)
      const material =
        finish === 'light'
          ? new T.MeshBasicMaterial({ toneMapped: false })
          : finish === 'visor'
            ? new T.MeshPhysicalMaterial({
                roughness: 0.14,
                metalness: 0.31,
                clearcoat: 0.8,
                clearcoatRoughness: 0.08,
              })
            : new T.MeshStandardMaterial({
                roughness: finish === 'pixel' ? 0.54 : 0.29,
                metalness: finish === 'pixel' ? 0.025 : 0.15,
              })
      material.name = name
      this.art.models.set(name, new T.Mesh(geometry, material))
    }
    const piece = joint(parent, x, y, z)
    piece.scale.set(width, height, depth)
    this.use(name, piece, { [name]: color }, false)
    return piece
  }
  use(name: Model | string, target: T.Object3D, palette: Palette = {}, casts = true) {
    const src = this.art.models.get(name)!
    if (!src) throw new Error('Missing district part ' + name)
    let root = target
    while (root.parent) root = root.parent
    this.roots.add(root)
    src.traverse((item) => {
      if (!(item instanceof T.Mesh)) return
      const mat = item.material as T.Material
      const id = item.geometry.uuid + mat.uuid
      let bucket = this.groups.get(id)
      if (!bucket) {
        bucket = { name, geo: item.geometry, mat, placements: [], casts }
        this.groups.set(id, bucket)
      }
      const color = palette[mat.name] ?? (mat.name.includes('Paint') ? palette.paint : undefined) ?? 0xffffff
      bucket.placements.push({ target, local: item.matrixWorld.clone(), color })
    })
    return target
  }
  at(name: Model | 'Chair', x: number, y: number, z: number, scale: number, yaw = 0, palette: Palette = {}) {
    const pose = new T.Object3D()
    pose.position.set(x, y, z)
    pose.scale.setScalar(scale)
    pose.rotation.y = yaw
    if (name === 'tree') {
      pose.userData.lod = true
      this.use('canopy', pose, palette)
    }
    if (name === 'shrub') {
      pose.userData.lod = true
      this.use('hedge', pose, palette)
    }
    return this.use(name, pose, palette)
  }
  addTo(parent: T.Group) {
    this.roots.forEach((o) => o.updateMatrixWorld(true))
    for (const { name, geo, mat, placements, casts } of this.groups.values()) {
      const inst = new T.InstancedMesh(geo, mat, placements.length)
      inst.name = mat.name
      inst.castShadow = casts && !this.moving
      inst.receiveShadow = true
      const tmp = new T.Matrix4(),
        tint = new T.Color(),
        sphere = new T.Sphere()
      if (!geo.boundingSphere) geo.computeBoundingSphere()
      const update = (camera?: T.Camera) => {
        let n = 0
        for (const p of placements) {
          tmp.multiplyMatrices(p.target.matrixWorld, p.local)
          if (camera) {
            sphere.copy(geo.boundingSphere!).applyMatrix4(tmp)
            sphere.radius += 0.04
            // Evaluate both tree meshes from the trunk so the crown and branches change LOD together.
            const distance = (p.target.userData.lod ? p.target.position : sphere.center).distanceToSquared(
              camera.position,
            )
            const roof = p.target.userData.roof as T.Group | undefined
            if (roof && (!roof.visible || !roof.parent?.visible)) continue
            if (
              !p.target.visible ||
              distance > this.maxDistance ** 2 ||
              !this.planes.intersectsSphere(sphere)
            )
              continue
            if (name === 'tree' && distance > 48 ** 2) continue
            if (name === 'canopy' && distance <= 48 ** 2 && p.target.userData.lod) continue
            if (name === 'shrub' && distance > 46 ** 2) continue
            if (name === 'hedge' && distance <= 46 ** 2) continue
          }
          inst.setMatrixAt(n, tmp)
          inst.setColorAt(n++, tint.set(p.color))
        }
        inst.count = n
        inst.instanceMatrix.needsUpdate = true
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      }
      update()
      {
        inst.frustumCulled = false
        inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.updates.push(update)
      }
      parent.add(inst)
    }
  }
  // Static batches only change when their layout or the camera changes.
  // Animated actors still update every frame, including while the camera rests.
  tick(camera: T.Camera, layout?: string | boolean) {
    if (!this.moving && layout !== undefined) {
      if (this.lastLayout === layout && this.lastProjection.equals(camera.projectionMatrix) &&
        this.lastCamera.equals(camera.matrixWorldInverse)) return
      this.lastProjection.copy(camera.projectionMatrix)
      this.lastCamera.copy(camera.matrixWorldInverse)
    }
    this.lastLayout = layout
    this.planes.setFromProjectionMatrix(
      this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    if (this.moving) this.roots.forEach((o) => o.updateMatrixWorld(true))
    this.updates.forEach((fn) => fn(camera))
  }
}

function joint(p: T.Object3D, x: number, y: number, z: number) {
  const o = new T.Group()
  o.position.set(x, y, z)
  p.add(o)
  return o
}
export function pedestrian(batch: Instances, look: Palette, style: number) {
  const root = new T.Group()
  const base = joint(root, 0, 0.911, 0)
  const trunk = joint(base, 0, 0, 0)
  const head = joint(trunk, 0, 0.533, 0.041)
  const part = (name: string, object: T.Object3D) => batch.use(name, object, look)
  part('Head', head)
  part(style === 1 ? 'Long' : style === 2 ? 'Bun' : 'Specs', head)
  part('Jacket', trunk)
  part('Waist', base)
  const limbs = [-1, 1].map((s) => {
    const thigh = joint(base, s * 0.106, 0.01, 0.008)
    const calf = joint(thigh, 0, -0.439, 0)
    const arm = joint(trunk, s * 0.215, 0.465, 0)
    arm.rotation.z = s * 0.108
    const sleeve = joint(arm, 0, -0.299, 0)
    part('Trouser', thigh)
    part('Shin', calf)
    part('Arm', arm)
    part('Sleeve', sleeve)
    return { arm, sleeve, thigh, calf, s }
  })
  return {
    root,
    pose(phase: number, stride = 1) {
      base.position.y = 0.911 + 0.019 * Math.cos(2 * phase) * stride
      trunk.rotation.x = 0.026
      trunk.rotation.y = -0.05 * Math.sin(phase) * stride
      head.rotation.y = 0.145 * Math.sin(phase * 0.42)
      head.rotation.x = -0.01 + 0.035 * Math.sin(phase)
      for (const { arm, sleeve, thigh, calf, s } of limbs) {
        const swing = s * Math.sin(phase) * stride
        const bend = s * Math.cos(phase)
        thigh.rotation.x = -0.36 * swing
        calf.rotation.x = 0.065 + 0.54 * Math.max(0, bend) ** 2 * stride
        arm.rotation.x = 0.28 * swing
        sleeve.rotation.x = -0.26 - 0.137 * bend * stride
      }
    },
  }
}

// Assembly fixtures and desk robots share the same face, including the articulated eyes.
export function robotHead(batch: Instances, head: T.Object3D, accent: number, style: number) {
  const part = batch.robotPart.bind(batch)
  const pearl = 0xf3f8ff, ink = 0x152439, cyan = 0x72f6ff
  part(head, 0, 0, 0, 0.76, 0.56, 0.57, pearl)
  part(head, 0, 0, 0.225, 0.696, 0.437, 0.164, 0x758a9e)
  part(head, 0, 0, 0.24, 0.67, 0.406, 0.17, 0x081727, 'visor')
  part(head, 0, 0, -0.279, 0.35, 0.114, 0.035, accent)
  part(head, 0, 0, -0.298, 0.16, 0.03, 0.01, cyan, 'light')
  const antenna = joint(head, 0, 0.26, -0.04)
  antenna.rotation.z = (1 - style) * 0.46
  part(antenna, 0, 0.08, 0, 0.035, 0.18, 0.035, ink)
  part(antenna, 0, 0.17, 0, 0.123, 0.123, 0.123, accent, 'sphere')
  part(head, 0, -0.096, 0.328, 0.072, 0.02, 0.012, cyan, 'light')
  return [-1, 1].map((s) => {
    const eye = part(head, s * 0.146, 0.023, 0.327, 0.071, 0.144, 0.018, cyan, 'light')
    part(head, s * 0.359, 0, 0, 0.094, 0.286, 0.287, ink)
    part(head, s * 0.39, 0, 0, 0.094, 0.25, 0.25, accent)
    part(head, s * 0.434, 0, 0, 0.018, 0.111, 0.103, cyan, 'light')
    part(head, s * 0.207, -0.077, 0.325, 0.079, 0.031, 0.016, 0xff98ad, 'light')
    part(head, s * 0.048, -0.084, 0.328, 0.05, 0.02, 0.012, cyan, 'light').rotation.z = s * 0.6
    return eye
  })
}

export function robot(batch: Instances, accent: number, style: number, seated: boolean, worker?: string) {
  if (worker && mascots[worker]) {
    return pixelWorker((parent, ...dims) => batch.robotPart(parent, ...dims, 'pixel'), mascots[worker], style)
  }
  const root = new T.Group()
  const base = joint(root, 0, seated ? 0.642 : 0.918, 0)
  const trunk = joint(base, 0, 0, 0)
  const head = joint(trunk, 0, 0.655, 0.041)
  const eyes = robotHead(batch, head, accent, style)
  const part = batch.robotPart.bind(batch)
  const pearl = 0xf3f8ff, ink = 0x152439, cyan = 0x72f6ff
  part(trunk, 0, 0.33, 0, 0.24, 0.2, 0.22, ink)
  part(trunk, 0, 0.137, 0, 0.45, 0.449, 0.37, pearl)
  part(trunk, 0, 0.17, 0.172, 0.29, 0.214, 0.065, accent)
  part(trunk, 0, 0.17, 0.21, 0.094, 0.094, 0.022, cyan, 'light')
  part(trunk, 0, 0.16, -0.16, 0.33, 0.31, 0.12, accent)
  const limbs = [-1, 1].map((s, i) => {
    const eye = eyes[i]
    const thigh = joint(base, s * 0.106, 0.01, 0.008)
    const calf = joint(thigh, 0, -0.439, 0)
    const arm = joint(trunk, s * 0.275, 0.255, 0)
    arm.rotation.z = s * 0.108
    const sleeve = joint(arm, 0, -0.299, 0)
    part(thigh, 0, -0.207, 0, 0.17, 0.397, 0.19, pearl)
    part(calf, 0, 0, 0, 0.154, 0.16, 0.16, ink, 'sphere')
    part(calf, 0, -0.21, 0, 0.175, 0.31, 0.18, pearl)
    part(calf, 0, -0.392, 0.051, 0.197, 0.162, 0.31, accent)
    part(arm, 0, 0, 0, 0.19, 0.19, 0.2, accent, 'sphere')
    part(arm, 0, -0.158, 0, 0.145, 0.222, 0.157, pearl)
    part(sleeve, 0, 0, 0, 0.126, 0.126, 0.126, ink, 'sphere')
    part(sleeve, 0, -0.145, 0, 0.158, 0.218, 0.165, pearl)
    part(sleeve, 0, -0.296, 0, 0.155, 0.164, 0.17, accent, 'sphere').name = s < 0 ? 'Palm L' : 'Palm R'
    return { arm, sleeve, thigh, calf, s, eye }
  })
  return {
    root,
    head,
    pose(phase: number, typing: boolean, stand = seated ? 0 : 1, stride = stand, held?: LiftPose) {
      const sit = 1 - stand
      const swing = Math.sin(phase)
      trunk.rotation.x = (typing ? 0.143 : 0.068) * sit + 0.026 * stand + 0.19 * Math.sin(Math.PI * stand)
      trunk.rotation.y = -0.05 * swing * stride
      base.position.y = 0.642 * sit + 0.911 * stand + 0.019 * Math.cos(2 * phase) * stride
      head.rotation.y = 0.145 * Math.sin(phase * 0.42)
      head.rotation.x = (typing ? 0.081 : -0.01) + 0.035 * Math.sin(phase)
      head.rotation.z = 0
      if (held) {
        head.rotation.z = -0.52 * held.roll * stand
        head.rotation.x -= (0.14 + 0.06 * held.kick * Math.cos(held.phase)) * stand
        head.rotation.y *= sit
        trunk.rotation.y += 0.18 * held.kick * Math.sin(held.phase) * stand
      }
      const blink = Math.max(0, Math.cos(phase * 0.24 + style + 0.8)) ** 180
      for (const { arm, sleeve, thigh, calf, s, eye } of limbs) {
        eye.scale.y = 0.144 * (1 - 0.85 * blink)
        const cycle = phase + (s < 0 ? Math.PI : 0)
        thigh.rotation.x = -1.36 * sit - 0.36 * Math.sin(cycle) * stride
        calf.rotation.x = 1.21 * sit + 0.065 * stand + 0.54 * Math.max(0, Math.cos(cycle)) ** 2 * stride
        // Keep both elbows above the desk and the palms on the keycaps as the torso leans.
        arm.position.y = 0.255 + 0.073 * sit
        arm.rotation.x = -(1.452 + trunk.rotation.x) * sit + 0.28 * Math.sin(cycle) * stride
        sleeve.rotation.x =
          (typing ? -0.277 + 0.04 * Math.cos(phase * 6 + s) : -0.237) * sit -
          0.26 * stand -
          0.137 * Math.cos(cycle) * stride
        sleeve.rotation.y = s * 0.16 * sit
        sleeve.rotation.z = -s * 0.34 * sit
        arm.rotation.z = s * 0.108
        thigh.rotation.z = 0
        if (held) {
          // Opposite arms and legs reach out together. Knees and elbows follow half a beat later.
          const reach = s * held.kick * Math.sin(held.phase)
          const bend = s * held.kick * Math.cos(held.phase)
          arm.rotation.z += s * (0.86 + 0.64 * reach) * stand
          arm.rotation.x -= (0.21 + 0.4 * bend) * stand
          sleeve.rotation.z += s * (0.23 + 0.34 * bend) * stand
          sleeve.rotation.x -= (0.26 + 0.22 * reach) * stand
          thigh.rotation.x += (0.59 * reach - 0.26) * stand
          thigh.rotation.z = s * (0.22 - 0.13 * reach) * stand
          calf.rotation.x += (0.39 + 0.35 * bend) * stand
          eye.scale.y += 0.025 * stand
        }
      }
    },
  }
}
