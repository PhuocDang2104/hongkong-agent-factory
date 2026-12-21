import { readFile, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import runtime from './runtime.json'

// Preserve the relative imports in the standalone renderer and keep the
// authoring kit out of the public bundle. Office still owns studio-public.
export function landingAssets(): Plugin {
  const files = new Map(Object.entries(runtime))
  const source = (path: string) => resolve('landing-kit/landing', path)
  let enabled = false
  return {
    name: 'atoms-landing-assets',
    configResolved({ mode, env }) {
      enabled = (mode === 'standalone' || mode === 'atomix') && env.VITE_ATOMS_PRIVATE !== 'true'
    },
    configureServer(server) {
      if (!enabled) return
      server.middlewares.use('/landing', (req, res, next) => {
        const path = req.url?.split('?')[0].slice(1) ?? ''
        const type = files.get(path)
        if (!type || (req.method !== 'GET' && req.method !== 'HEAD')) return next()
        readFile(source(path), (error, data) => {
          if (error) return next(error)
          res.setHeader('Content-Type', type)
          res.setHeader('Cache-Control', 'no-cache')
          res.end(data)
        })
      })
    },
    generateBundle() {
      if (!enabled) return
      for (const path of files.keys()) {
        this.emitFile({ type: 'asset', fileName: 'landing/' + path, source: readFileSync(source(path)) })
      }
    },
  }
}
