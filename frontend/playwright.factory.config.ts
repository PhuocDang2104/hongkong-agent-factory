import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'

process.env.ATOMIX_STANDALONE = '1'
process.env.ATOMIX_EVIDENCE = resolve('../evidence/local')

export default defineConfig({
  testDir: '../tests/e2e',
  testMatch: ['**/workshop.spec.ts', '**/atomix.spec.ts', '**/agent-library.spec.ts', '**/workflows.spec.ts'],
  workers: 1,
  timeout: 120000,
  expect: { timeout: 12000 },
  use: {
    baseURL: process.env.ATOMIX_URL ?? 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 832 },
    locale: 'en-HK',
    launchOptions: {
      executablePath: process.env.ATOMIX_BROWSER,
      args: [
        '--enable-unsafe-swiftshader',
        '--use-angle=swiftshader',
        '--disable-gpu-compositing',
        '--disable-gpu-rasterization',
      ],
    },
  },
  reporter: 'list',
  outputDir: '../evidence/test-results',
})
