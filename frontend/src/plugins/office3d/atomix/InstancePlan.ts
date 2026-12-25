import * as T from 'three'

export type Shape =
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

// The same transform math runs in Vite for the fixed plate and in the browser
// for the moving assemblies. Keep full precision down to the GPU upload.
export class InstancePlan {
  private pose = new T.Object3D()
  readonly parts = new Map<Shape, Part[]>()
  protected basis = new T.Matrix4()
  at(x: number, y: number, z: number, yaw: number, build: () => void) {
    const prev = this.basis
    this.basis = prev.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z))
    build()
    this.basis = prev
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
}
