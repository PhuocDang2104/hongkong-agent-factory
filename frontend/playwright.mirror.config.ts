import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: ['mirror.spec.ts', 'voice-live.spec.ts'],
  workers: 1,
  timeout: 65000,
  use: {
    baseURL: 'http://127.0.0.1:4186',
    launchOptions: { executablePath: process.env.ATOMS_BROWSER, args: ['--disable-gpu'] },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  },
  webServer: {
    command: 'node_modules/.bin/vite preview --host 127.0.0.1 --port 4186 --strictPort',
    url: 'http://127.0.0.1:4186',
    reuseExistingServer: false,
  },
  outputDir: (process.env.QA_MIRROR ?? 'evidence/mirror') + '/evidence/playwright',
})
