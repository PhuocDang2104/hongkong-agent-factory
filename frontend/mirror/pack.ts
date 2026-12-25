import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import type { Plugin } from 'vite'

const source = (path: string) => readFileSync(resolve('mirror', path))
const text = (path: string) => source(path).toString().replace(/\r\n/g, '\n')

// Chrome derives the ID from the public key, so an unpacked copy has the same ID on every computer.
export function extensionId() {
  const { key } = JSON.parse(text('chrome/manifest.json')) as { key: string }
  return createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)
    .replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)))
}
// manifest.json must sit at the top of the ZIP. Chrome ignores a dropped ZIP with a wrapping folder.
export function extensionZip() {
  return zipSync(Object.fromEntries(readdirSync(resolve('mirror/chrome')).sort()
    .map(file => [file, new Uint8Array(source('chrome/' + file))])), { level: 6, mtime: new Date(2026, 11, 25) })
}
export function macInstaller() {
  return text('desktop/install.sh').replace('__HOST__\n', () => text('desktop/host.js')).replace('__ID__', extensionId())
}
export function windowsInstaller() {
  // A here-string ends at '@ in the first column, so the one inside the module is written as '#@.
  const host = text('desktop/host.ps1').replace(/^'@/m, "'#@")
  return text('desktop/install.cmd').replace('__HOST__\n', () => host).replace('__ID__', extensionId())
    .replace(/\n/g, '\r\n')
}
const files = {
  'mirror/ATOMS-Mirror-Chrome.zip': { type: 'application/zip', make: extensionZip },
  'mirror/ATOMS-Mirror-Windows.cmd': { type: 'application/octet-stream', make: windowsInstaller },
  'mirror/mac.sh': { type: 'text/plain; charset=utf-8', make: macInstaller },
}

// Mirror belongs to the public sites named in its manifest. Private builds do not ship it.
export function mirrorModule(): Plugin {
  let enabled = false
  return {
    name: 'atoms-mirror-module',
    configResolved({ mode, env }) {
      enabled = ['standalone', 'atomix'].includes(mode) && env.VITE_ATOMS_PRIVATE !== 'true'
    },
    configureServer(server) {
      if (!enabled) return
      for (const [name, file] of Object.entries(files))
        server.middlewares.use('/' + name, (_, res) => {
          res.setHeader('Content-Type', file.type)
          res.end(file.make())
        })
    },
    generateBundle() {
      if (!enabled) return
      for (const [fileName, file] of Object.entries(files))
        this.emitFile({ type: 'asset', fileName, source: file.make() })
    },
  }
}
