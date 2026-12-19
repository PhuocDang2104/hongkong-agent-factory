// Run offline in the VM packer after Blender. The browser never contacts an asset provider.
import fs from 'node:fs'
import crypto from 'node:crypto'
import sharp from 'sharp'
import { NodeIO, Logger, Accessor } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import {
  cloneDocument,
  simplify,
  dedup,
  prune,
  textureCompress,
  weld,
  reorder,
  join,
  flatten,
} from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const cache = '/cache/',
  output = '/art/'
const report = {}
sharp.concurrency(2)
const pack = async (doc, name, ratio, px, joinMeshes = false) => {
  doc.setLogger(new Logger(Logger.Verbosity.ERROR))
  const root = doc.getRoot()
  if (joinMeshes) await doc.transform(flatten(), join({ keepNamed: false }))
  await doc.transform(dedup(), prune())
  if (ratio < 1) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.015 }))
  await doc.transform(
    prune(),
    dedup(),
    reorder({ encoder: MeshoptEncoder }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 84 }),
  )
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  const triangles = root
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((t, p) => t + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0)
  await io.write(output + name + '.glb', doc)
  report[name] = triangles
  console.log(name, triangles, 'triangles', fs.statSync(output + name + '.glb').size, 'bytes')
}
await pack(await io.read(cache + 'crew.glb'), 'studio', 1, 256)
const car = await io.read(cache + 'car.glb')
for (const node of car.getRoot().listNodes()) {
  if (/License|InteriorSteeringEmblem|Engine/.test(node.getName())) node.setMesh(null)
  if (/^Wheel(Front|Rear)[LR]$/.test(node.getName())) node.setRotation([0, 0, 0, 1])
}
for (const ext of car.getRoot().listExtensionsUsed()) ext.dispose()
for (const m of car.getRoot().listMaterials()) {
  if (!/Tire|Headlight|Brake|Rim/.test(m.getName())) {
    m.setBaseColorTexture(null)
      .setNormalTexture(null)
      .setMetallicRoughnessTexture(null)
      .setEmissiveTexture(null)
      .setOcclusionTexture(null)
  }
}
for (const mesh of car.getRoot().listMeshes())
  for (const p of mesh.listPrimitives()) {
    p.setAttribute('TANGENT', null)
    p.setAttribute('TEXCOORD_1', null)
  }
await pack(car, 'coupe', 0.29, 384, true)
for (const [name, key, ratio, size] of [
  ['potted_plant_04', 'succulent', 0.28, 384],
  ['modern_arm_chair_01', 'armchair', 0.81, 512],
  ['shrub_04', 'shrub', 0.21, 384],
  ['potted_plant_01', 'plant', 0.073, 512],
  ['tree_small_02', 'tree', 0.065, 512],
]) {
  const dir = cache + name + '/'
  const doc = await io.read(dir + name + '_1k.gltf')
  const root = doc.getRoot()
  for (const mat of root.listMaterials()) {
    if (/leaves|shrub/.test(mat.getName())) {
      const image = mat.getBaseColorTexture()
      const mask = await sharp(dir + 'alpha.png')
        .greyscale()
        .raw()
        .toBuffer()
      const rgba = await sharp(image.getImage())
        .joinChannel(mask, { raw: { width: 1024, height: 1024, channels: 1 } })
        .png()
        .toBuffer()
      image.setImage(rgba).setMimeType('image/png')
      mat.setDoubleSided(true).setAlphaMode('MASK').setAlphaCutoff(0.38)
      mat.setNormalTexture(null).setMetallicRoughnessTexture(null)
    }
  }
  if (key === 'plant')
    for (const node of root.listNodes()) if (node.getName().includes('pebbles')) node.setMesh(null)
  if (key === 'tree') {
    // Use the scan's crown distribution, replacing the two million leaf triangles
    // with two-sided alpha cards. Keep the original trunk, branches and UVs.
    const mesh = root.listMeshes()[0]
    const old = mesh.listPrimitives().find((p) => p.getMaterial().getName().includes('leaves'))
    const material = old.getMaterial()
    const pos = old.getAttribute('POSITION').getArray()
    mesh.removePrimitive(old)
    const a = [],
      uv = [],
      n = [],
      indices = []
    let seed = 7329
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 2050; i++) {
      const o = Math.floor((random() * pos.length) / 3) * 3
      const x = pos[o],
        y = pos[o + 1],
        z = pos[o + 2]
      const angle = random() * 6.28,
        k = random() * 1.82 - 0.91,
        r = 0.107 + random() * 0.096
      const c = Math.cos(angle),
        s = Math.sin(angle),
        d = Math.sin(k),
        h = Math.cos(k)
      const base = a.length / 3
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        a.push(x + r * (u * c - v * d * s), y + r * v * h, z + r * (u * s + v * d * c))
        uv.push((u + 1) * 0.21 + 0.008, (v + 1) * 0.35 + 0.055)
        n.push(-s * h, -d, c * h)
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const acc = (array, type) =>
      doc.createAccessor().setType(type).setArray(array).setBuffer(root.listBuffers()[0])
    const leaves = doc
      .createPrimitive()
      .setMaterial(material)
      .setIndices(acc(new Uint16Array(indices), Accessor.Type.SCALAR))
    leaves
      .setAttribute('POSITION', acc(new Float32Array(a), 'VEC3'))
      .setAttribute('NORMAL', acc(new Float32Array(n), 'VEC3'))
      .setAttribute('TEXCOORD_0', acc(new Float32Array(uv), 'VEC2'))
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.055 }))
    mesh.addPrimitive(leaves)
    // Retain the same sampled crown at distance with fewer, larger leaf clusters.
    const low = cloneDocument(doc)
    const shape = low.getRoot().listMeshes()[0]
    const cards = shape.listPrimitives().find((p) => p.getMaterial().getName().includes('leaves'))
    shape.removePrimitive(cards)
    await low.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.155, error: 0.128 }))
    const positions = cards.getAttribute('POSITION').getArray()
    for (let j = 0; j < 420; j++)
      for (let k = 0; k < 3; k++) {
        const start = j * 12 + k
        const c = (positions[start] + positions[start + 6]) * 0.5
        for (let a = 0; a < 4; a++) positions[start + a * 3] = (positions[start + a * 3] - c) * 1.91 + c
      }
    cards.getIndices().setArray(
      cards
        .getIndices()
        .getArray()
        .slice(0, 420 * 6),
    )
    shape.addPrimitive(cards)
    await pack(low, 'canopy', 1, 256)
  }
  await pack(doc, key, key === 'tree' ? 1 : ratio, size)
}
for (const [src, name] of [
  ['Wood049', 'oak'],
  ['Carpet016', 'wool'],
  ['Metal032', 'metal'],
  ['Concrete034', 'stone'],
  ['PavingStones092', 'paving'],
  ['Asphalt026A', 'road'],
]) {
  const input = cache + src
  const w = ['paving', 'road', 'oak'].includes(name) ? 1024 : 512
  await sharp(input + 'Color.jpg')
    .resize(w, w, { fit: 'fill' })
    .webp({ quality: 88 })
    .toFile(output + name + '.webp')
  const normal = await sharp(input + 'NormalGL.jpg')
    .resize(512, 512, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer()
  const rough = await sharp(input + 'Roughness.jpg')
    .greyscale()
    .resize(512, 512, { fit: 'fill' })
    .raw()
    .toBuffer()
  // Blue stores roughness. Restore Z for tangent-space normals in the shader.
  for (let i = 0; i < rough.length; i++) normal[3 * i + 2] = rough[i]
  await sharp(normal, { raw: { width: 512, height: 512, channels: 3 } })
    .webp({ quality: 88 })
    .toFile(output + name + '-n.webp')
}
await sharp(cache + 'blue.jpg')
  .resize(2048)
  .webp({ quality: 92 })
  .toFile(output + 'sky.webp')
fs.copyFileSync(cache + 'docklands.hdr', output + 'harbour.hdr')
await sharp(cache + 'irradiance.png')
  .blur(1.05)
  .webp({ quality: 96 })
  .toFile(output + 'irradiance.webp')
let sources = {}
for (const path of fs.readdirSync(cache, { recursive: true })) {
  if (/\.(zip|obj|hdr|bin|gltf|glb)$/.test(path) && path !== 'crew.glb' && !path.startsWith('pack/'))
    sources[path] = hash(cache + path)
}
let assets = {}
for (const path of fs.readdirSync(output).sort())
  if (!path.endsWith('.json'))
    assets[path] = { sha256: hash(output + path), bytes: fs.statSync(output + path).size }
fs.writeFileSync(
  output + 'catalog.json',
  JSON.stringify({ sources, triangles: report, assets }, null, 2) + '\n',
)
