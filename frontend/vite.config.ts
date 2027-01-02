import { defineConfig } from 'vitest/config'
import type { ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { cpSync, readFileSync, realpathSync } from 'node:fs'
import { landingAssets } from './landing-kit/vite'
import { bakedContact, bakePlate, districtAssets } from './officeAssets'
import { mirrorModule } from './mirror/pack'
const full = process.env.BUILD_OFFICE_3D === 'true'
const ocrFiles = new Map([
  ['worker.min.js','tesseract.js/dist/worker.min.js'],
  ['tesseract-core-lstm.wasm.js','tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ...['vie','eng','chi_tra'].map(lang=>[lang+'.traineddata.gz','@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz'] as const),
])

// Only the private loopback server adds the gateway credential. No client define or bundle secret.
function aiProxy(secret: string | undefined): Record<string, ProxyOptions> | undefined {
  if (!secret || !/^[!-~]{32,}$/.test(secret)) return
  return {
    '^/api/ai/(capabilities|stt|ocr|intent)$': {
      target: 'http://127.0.0.1:8091',
      proxyTimeout: 100_000,
      bypass(req) {
        const { host, origin } = req.headers
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false
        if (!host || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return false
        if (req.headers['sec-fetch-site'] !== 'same-origin') return false
        const read = req.url === '/api/ai/capabilities'
        if (req.method !== (read ? 'GET' : 'POST')) return false
        if ((!read || origin) && origin !== 'http://' + host) return false
      },
      configure(proxy) {
        proxy.on('proxyReq', (request) => {
          request.setHeader('X-ATOMS-Gateway', secret)
          request.removeHeader('Cookie')
          request.removeHeader('Authorization')
        })
      },
    },
  }
}
const proxy = aiProxy(process.env.ATOMS_GATEWAY_SECRET)
export default defineConfig(({ mode }) => ({
  define: {
    __OFFICE_PLATE__: JSON.stringify(bakePlate()),
    __OFFICE_CONTACT__: JSON.stringify(bakedContact()),
  },
  server: { host: '127.0.0.1', proxy,
    // Local worktrees share a package store. Allow the linked font files only.
    fs: mode === 'standalone' && process.env.VITE_GUIDE_PREVIEW === 'true'
      ? { allow: [resolve('.'), ...['@fontsource-variable/inter','@fontsource/dm-mono','@fontsource/google-sans','@fontsource/noto-sans-tc']
        .map(font => realpathSync('node_modules/'+font+'/files'))] } : undefined,
  },
  preview: { host: '127.0.0.1', proxy },
  publicDir: mode === 'atomix' || mode === 'standalone' ? 'studio-public' : 'public',
  plugins: [
    react(),
    landingAssets(),
    mirrorModule(),
    (mode === 'atomix' || mode === 'standalone') && districtAssets(),
    {
      name:'studio-local-ocr',
      apply:()=>mode==='standalone'||mode==='atomix',
      configureServer(server) {
        server.middlewares.use('/ocr/',(req,res,next)=>{
          const file=ocrFiles.get(req.url?.slice(1)??'')
          if(!file)return next()
          res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream')
          res.end(readFileSync('node_modules/'+file))
        })
      },
      generateBundle() {
        for(const [name,file] of ocrFiles)this.emitFile({type:'asset',fileName:'ocr/'+name,source:readFileSync('node_modules/'+file)})
      },
    },
    {
      name: 'atomix-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return mode === 'atomix' || mode === 'standalone'
            ? html.replace('src/main.tsx', 'src/atomix.tsx')
                .replace('/mark.svg', '/landing-kit/landing/assets/mark.svg')
            : html
        },
      },
    },
    {
      name: 'office-bundle',
      closeBundle() {
        if (full) cpSync('../assets/three', 'dist/office/three', { recursive: true })
      },
    },
  ],
  resolve: {
    alias: {
      '@': resolve('src'),
      '#registry': resolve('src/plugins/' + (full ? 'office3d/index.ts' : 'registry.ts')),
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
  build: {
    rollupOptions: {
      input: process.env.QA_BENCH === '1' ? 'bench.html' : 'index.html',
      output: {
        manualChunks(id) {
          if (id.endsWith('/office3d/atomix/BakedOffice.ts')) return 'OfficeBake'
        },
      },
    },
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 760,
  },
}))
