import { readFileSync } from 'node:fs'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import type { Plugin } from 'vite'

const name = 'mirror/ATOMS-Mirror.zip'
const files = ['Mirror.command', 'Mirror.cmd', 'mirror.py', 'Mirror-Demo.html', 'README.txt', 'requirements.txt']
function archive() {
  return zipSync(Object.fromEntries(files.map(file => {
    const data = readFileSync('mirror-desktop/' + file)
    return ['ATOMS-Mirror/' + file, file === 'Mirror.cmd'
      ? Buffer.from(data.toString().replace(/\r?\n/g, '\r\n')) : data]
  })), { level: 6, mtime: new Date(2026, 11, 23) })
}

export function mirrorInstaller(): Plugin {
  let enabled = false
  return {
    name: 'mirror-desktop-installer',
    configResolved({ mode, env }) {
      enabled = ['standalone', 'atomix'].includes(mode) && env.VITE_ATOMS_PRIVATE !== 'true'
    },
    configureServer(server) {
      if (!enabled) return
      server.middlewares.use('/' + name, (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next()
        res.setHeader('Content-Type', 'application/zip')
        res.end(archive())
      })
    },
    generateBundle() {
      if (enabled) this.emitFile({ type: 'asset', fileName: name, source: archive() })
    },
  }
}
