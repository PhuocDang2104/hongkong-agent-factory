import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { cpSync } from 'node:fs'
const full = process.env.BUILD_OFFICE_3D === 'true'
export default defineConfig(({ mode }) => ({
  publicDir: mode === 'atomix' || mode === 'standalone' ? 'studio-public' : 'public',
  plugins: [
    react(),
    {
      name: 'atomix-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return mode === 'atomix' || mode === 'standalone'
            ? html.replace('src/main.tsx', 'src/atomix.tsx')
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
