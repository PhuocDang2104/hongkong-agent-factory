import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { deflateRawSync, gzipSync } from 'node:zlib'
import { Color } from 'three'
import type { Plugin } from 'vite'
import { platePlan } from './src/plugins/office3d/atomix/PlatePlan'

// Upload-ready transform and linear colour buffers, compressed without quantization.
export function bakePlate() {
  return Array.from(platePlan().parts, ([shape, parts]) => {
    const data = new Float32Array(parts.length * 19)
    parts.forEach(({ matrix, color }, i) => {
      matrix.toArray(data, 16 * i)
      new Color(color).toArray(data, 16 * parts.length + 3 * i)
    })
    return { shape, packed: deflateRawSync(data, { level: 9 }).toString('base64') }
  })
}

export function bakedContact() {
  const rgba = readFileSync('src/plugins/office3d/atomix/Contact.rgba')
  if (rgba.length !== 96 * 96 * 4) throw Error('Invalid contact lightmap')
  return deflateRawSync(rgba, { level: 9 }).toString('base64')
}

// Keep the original district tree for existing tours and the asset integrity gate.
// Only the content-addressed URLs used by Studio may be cached across releases.
export function districtAssets(): Plugin {
  const urls: Record<string, string> = {}
  const files = new Map<string, Buffer>()
  return {
    name: 'studio-district-assets',
    apply: 'build',
    config() {
      const dir = 'studio-public/district'
      for (const name of readdirSync(dir).sort()) {
        if (!/^[a-z0-9-]+\.(glb|webp|hdr)$/.test(name)) continue
        const data = readFileSync(join(dir, name))
        const hash = createHash('sha256').update(data).digest('hex').slice(0, 20)
        const path = 'district/' + hash + '/' + name
        urls[name] = '/' + path
        files.set(path, data)
      }
      return { define: { __DISTRICT_URLS__: JSON.stringify(urls) } }
    },
    generateBundle(_, bundle) {
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source })
      // Keep the original bytes and URLs for integrity checks and clients
      // without gzip. Compress models once per build, never on a page request.
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !/^(district\/[^/]+\/[^/]+\.(glb|hdr)|assets\/AgentOffice-[^/]+\.glb)$/.test(asset.fileName)) continue
        this.emitFile({ type: 'asset', fileName: asset.fileName + '.gz', source: gzipSync(asset.source, { level: 9 }) })
      }
    },
  }
}
