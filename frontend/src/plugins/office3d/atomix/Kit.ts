import * as T from 'three'
import { Assets, Instances } from './Assets'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

type Shape =
  | 'box'
  | 'soft'
  | 'orb'
  | 'post'
  | 'pot'
  | 'leaf'
  | 'glow'
  | 'pane'
  | 'shade'
  | 'oak'
  | 'metal'
  | 'alloy'
  | 'upholstery'
  | 'wool'
  | 'stone'
type Part = { matrix: T.Matrix4; color: number }
export const ink = 0x293038,
  cream = 0xfff7e6,
  wood = 0xd99659,
  oak = 0xf0b376,
  walnut = 0x995836,
  frame = 0x19242c
export const tau = Math.PI * 2

export function canvasMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function gradient() {
  return canvasMap(96, 96, (g) => {
    const v = g.createRadialGradient(48, 48, 0, 48, 48, 48)
    v.addColorStop(0, 'rgba(18,27,37,.52)')
    v.addColorStop(0.44, 'rgba(18,27,37,.29)')
    v.addColorStop(0.74, 'rgba(18,27,37,.08)')
    v.addColorStop(1, 'rgba(36,26,32,0)')
    g.fillStyle = v
    g.fillRect(0, 0, 96, 96)
  })
}

export class Library {
  readonly props: Instances
  readonly terraces: Instances
  constructor(readonly art: Assets) {
    this.props = new Instances(art)
    this.terraces = new Instances(art, false, 245)
  }
  private meshes = new Map<Shape, [T.BufferGeometry, T.Material]>()
  private graphics = new Map<string, T.MeshBasicMaterial>()
  private plane = new T.PlaneGeometry()
  graphic(id: string, draw: (ctx: CanvasRenderingContext2D) => void) {
    let mat = this.graphics.get(id)
    if (!mat) {
      mat = new T.MeshBasicMaterial({ map: canvasMap(512, 288, draw), side: T.DoubleSide })
      this.graphics.set(id, mat)
    }
    return new T.Mesh(this.plane, mat)
  }
  primitive(shape: Shape): [T.BufferGeometry, T.Material] {
    const cached = this.meshes.get(shape)
    if (cached) return cached
    let geom: T.BufferGeometry
    let mat: T.Material = new T.MeshStandardMaterial({ roughness: 0.59, metalness: 0.062 })
    switch (shape) {
      case 'orb':
        geom = new T.SphereGeometry(0.5, 14, 9)
        break
      case 'soft':
        geom = new RoundedBoxGeometry(1, 1, 1, 2, 0.087)
        break
      case 'post':
        geom = new T.CylinderGeometry(0.5, 0.5, 1, 20)
        break
      case 'pot':
        geom = new T.CylinderGeometry(0.5, 0.357, 1, 14)
        break
      case 'leaf':
        geom = new T.SphereGeometry(0.5, 7, 5)
        break
      case 'shade':
        geom = this.plane
        mat = new T.MeshBasicMaterial({ map: gradient(), transparent: true, depthWrite: false })
        break
      case 'pane':
        geom = new T.BoxGeometry()
        mat = new T.MeshPhysicalMaterial({
          transparent: true,
          opacity: 0.21,
          metalness: 0.045,
          roughness: 0.065,
          clearcoat: 1,
          clearcoatRoughness: 0.07,
          envMapIntensity: 1.55,
          depthWrite: false,
        })
        break
      case 'alloy':
        geom = new T.BoxGeometry()
        mat = new T.MeshStandardMaterial({ metalness: 0.67, roughness: 0.31 })
        break
      case 'upholstery':
        geom = new RoundedBoxGeometry(1, 1, 1, 1, 0.09)
        mat = new T.MeshStandardMaterial({
          roughness: 0.94,
          map: this.art.maps.get('wool'),
          bumpMap: this.art.maps.get('wool'),
          bumpScale: 0.003,
        })
        break
      case 'glow':
        geom = new T.BoxGeometry()
        mat = new T.MeshBasicMaterial()
        break
      case 'oak':
      case 'metal':
      case 'wool':
      case 'stone':
        geom = new T.BoxGeometry()
        mat = this.art.material(shape, shape === 'wool' ? 4 : 1)
        break
      default:
        geom = new T.BoxGeometry()
    }
    this.meshes.set(shape, [geom, mat])
    return [geom, mat]
  }
}

// Transform and batch matching primitives once per independently moving assembly.
export class Kit {
  group = new T.Group()
  private pose = new T.Object3D()
  private parts = new Map<Shape, Part[]>()
  private basis = new T.Matrix4()
  constructor(readonly library: Library) {}
  at(x: number, y: number, z: number, yaw: number, build: () => void) {
    const prev = this.basis
    this.basis = prev.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z))
    build()
    this.basis = prev
  }
  prop(
    name: 'plant' | 'succulent' | 'Chair' | 'armchair' | 'canopy',
    x: number,
    y: number,
    z: number,
    size: number,
    yaw = 0,
  ) {
    const o = this.library.props.at(name, x, y, z, size, yaw)
    o.applyMatrix4(this.basis)
  }
  add(
    type: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const obj = this.pose
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.updateMatrix()
    if (!this.parts.has(type)) this.parts.set(type, [])
    this.parts.get(type)!.push({ matrix: obj.matrix.clone().premultiply(this.basis), color })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0, rx = 0, rz = 0) {
    this.add('box', x, y, z, w, h, d, c, rx, ry, rz)
  }
  post(x: number, y: number, z: number, w: number, h: number, c: number, rx = 0, rz = 0) {
    this.add('post', x, y, z, w, h, w, c, rx, 0, rz)
  }
  soft(x: number, y: number, z: number, w: number, h: number, d: number, c: number, rx = 0, ry = 0, rz = 0) {
    this.add('soft', x, y, z, w, h, d, c, rx, ry, rz)
  }
  orb(x: number, y: number, z: number, w: number, h: number, d: number, c: number, rx = 0, ry = 0, rz = 0) {
    this.add('orb', x, y, z, w, h, d, c, rx, ry, rz)
  }
  shade(x: number, z: number, w: number, d: number, y = 0.013) {
    this.add('shade', x, y, z, w, d, 1, 0xffffff, -Math.PI / 2)
  }
  line(a: number[], b: number[], size: number, c: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const delta = end.clone().sub(start)
    const rot = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize()),
      'YXZ',
    )
    const p = start.lerp(end, 0.5)
    this.add('post', p.x, p.y, p.z, size, delta.length(), size, c, rot.x, rot.y, rot.z)
  }
  panel(
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
    ry = 0,
    rx = 0,
  ) {
    const plane = this.library.graphic(id, draw)
    plane.position.set(x, y, z)
    plane.scale.set(w, h, 1)
    plane.rotation.set(rx, ry, 0, 'YXZ')
    plane.applyMatrix4(this.basis)
    this.group.add(plane)
  }
  build(name: string, shadows = true) {
    this.group.name = name
    this.parts.forEach((values, type) => {
      const [geo, mat] = this.library.primitive(type)
      const mesh = new T.InstancedMesh(geo, mat, values.length)
      mesh.name = type
      mesh.castShadow = shadows && !['glow', 'pane', 'shade'].includes(type)
      mesh.receiveShadow = shadows && mesh.castShadow
      values.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(color))
      })
      this.group.add(mesh)
    })
    this.parts.clear()
    return this.group
  }
}

export function disposeScene(root: T.Object3D) {
  const assets = new Set<{ dispose: () => void }>()
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      assets.add(o.geometry)
      for (const mat of [o.material].flat()) {
        assets.add(mat)
        for (const t of Object.values(mat)) if (t instanceof T.Texture) assets.add(t)
      }
      if (o instanceof T.InstancedMesh) assets.add(o)
    }
    if (o instanceof T.DirectionalLight) assets.add(o.shadow)
  })
  assets.forEach((a) => a.dispose())
}
