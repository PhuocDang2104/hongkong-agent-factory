import * as T from 'three'

// Office GLBs have rigid, single-bone characters. Keep their animation tracks,
// but attach the geometry directly to the joint to avoid skinning every vertex.
// Bake the fixed studio lights only for the software renderer's light preset.
export function batchOffice(root: T.Group, bake: boolean) {
  const groups = new Map<T.Object3D, T.Mesh[]>()
  const light = new T.Vector3(-24, 48, 34).normalize()
  root.updateMatrixWorld(true)
  root.traverse((node) => {
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshLambertMaterial)) return
    if (node.material.transparent || node.material.map) return
    if (node instanceof T.SkinnedMesh && node.skeleton.bones.length !== 1) return
    const parent = node instanceof T.SkinnedMesh ? node.skeleton.bones[0] : root
    if (!groups.has(parent)) groups.set(parent, [])
    groups.get(parent)!.push(node)
  })
  const material = bake
    ? new T.MeshBasicMaterial({ vertexColors: true, fog: false })
    : new T.MeshLambertMaterial({ vertexColors: true })
  const v = new T.Vector3(),
    normal = new T.Vector3()
  const color = new T.Color(),
    hemi = new T.Color()
  const sky = new T.Color(0xf8fbff),
    ground = new T.Color(0xd1e6ff),
    sun = new T.Color(0xfff3d9)
  for (const [parent, nodes] of groups) {
    const positions: number[] = [],
      colors: number[] = [],
      normals: number[] = [],
      indices: number[] = []
    for (const mesh of nodes) {
      const source = mesh.geometry
      const attr = source.getAttribute('position'),
        norms = source.getAttribute('normal')
      const mat = mesh.material as T.MeshLambertMaterial
      const matrix =
        mesh instanceof T.SkinnedMesh
          ? mesh.skeleton.boneInverses[0].clone().multiply(mesh.bindMatrix)
          : root.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
      const normalMatrix = new T.Matrix3().getNormalMatrix(matrix)
      const base = positions.length / 3
      for (let i = 0; i < attr.count; i++) {
        v.fromBufferAttribute(attr, i).applyMatrix4(matrix)
        positions.push(v.x, v.y, v.z)
        normal.fromBufferAttribute(norms, i).applyNormalMatrix(normalMatrix)
        if (!bake) {
          normals.push(normal.x, normal.y, normal.z)
          color.copy(mat.color).add(mat.emissive)
          colors.push(color.r, color.g, color.b)
          continue
        }
        hemi.lerpColors(ground, sky, normal.y * 0.5 + 0.5).multiplyScalar(2.14)
        color
          .copy(sun)
          .multiplyScalar(1.92 * Math.max(0, normal.dot(light)))
          .add(hemi)
          .multiplyScalar(1 / Math.PI)
          .multiply(mat.color)
          .add(mat.emissive)
        colors.push(color.r, color.g, color.b)
      }
      const index = source.getIndex()
      for (let i = 0; i < (index?.count ?? attr.count); i++) indices.push(base + (index?.getX(i) ?? i))
      mesh.removeFromParent()
      source.dispose()
      mat.dispose()
      if (mesh instanceof T.SkinnedMesh) mesh.skeleton.dispose()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    if (!bake) geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setIndex(indices)
    const batch = new T.Mesh(geo, material)
    batch.receiveShadow = !bake
    batch.castShadow = !bake
    parent.add(batch)
  }
}
