import { mirrorInstaller } from './mirrorInstaller'
import { qwenLive } from './qwenLive'
import { defineConfig } from 'vitest/config'
import type { ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { cpSync } from 'node:fs'
import { landingAssets } from './landing-kit/vite'
const full = process.env.BUILD_OFFICE_3D === 'true'

// Only the private loopback server adds the gateway credential. No client define or bundle secret.
function vnptProxy(secret: string | undefined): Record<string, ProxyOptions> | undefined {
  if (!secret || !/^[!-~]{32,}$/.test(secret)) return
  return {
    '^/api/vnpt/(capabilities|stt|ocr|intent)$': {
      target: 'http://127.0.0.1:8091',
      proxyTimeout: 100_000,
      bypass(req) {
        const { host, origin } = req.headers
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false
        if (!host || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return false
        if (req.headers['sec-fetch-site'] !== 'same-origin') return false
        const read = req.url === '/api/vnpt/capabilities'
        if (req.method !== (read ? 'GET' : 'POST')) return false
        if ((!read || origin) && origin !== 'http://' + host) return false
      },
      configure(proxy) {
        proxy.on('proxyReq', (request) => {
          request.setHeader('X-VNPT-Gateway', secret)
          request.removeHeader('Cookie')
          request.removeHeader('Authorization')
        })
      },
    },
  }
}
const proxy = vnptProxy(process.env.VNPT_GATEWAY_SECRET)
export default defineConfig(({ mode }) => ({
  server: { host: '127.0.0.1', proxy },
  preview: { host: '127.0.0.1', proxy },
  publicDir: mode === 'atomix' || mode === 'standalone' ? 'studio-public' : 'public',
  plugins: [
    react(),
    process.env.VITE_ATOMS_QWEN_LIVE === '1' && process.env.VITE_ATOMS_PRIVATE !== 'true' && qwenLive(),
    landingAssets(),
    mirrorInstaller(),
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
    rollupOptions: { input: process.env.QA_BENCH === '1' ? 'bench.html' : 'index.html' },
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 760,
  },
}))
