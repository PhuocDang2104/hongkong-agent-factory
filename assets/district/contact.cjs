// On phuoc-web-vm, run with node - in the atomix-qa image under Xvfb.
// Mount an empty QA output directory at /out. The approved 96px canvas is
// stored as straight RGBA, avoiding an extra premultiply step on image decode.
const { chromium } = require('@playwright/test')
const { writeFileSync } = require('node:fs')

async function bake() {
  const browser = await chromium.launch({
    headless: false,
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl', '--disable-dev-shm-usage'],
  })
  try {
    const page = await browser.newPage()
    const pixels = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 96
      const g = canvas.getContext('2d')
      const falloff = g.createRadialGradient(48, 48, 0, 48, 48, 48)
      falloff.addColorStop(0, 'rgba(18,27,37,.52)')
      falloff.addColorStop(0.44, 'rgba(18,27,37,.29)')
      falloff.addColorStop(0.74, 'rgba(18,27,37,.08)')
      falloff.addColorStop(1, 'rgba(36,26,32,0)')
      g.fillStyle = falloff
      g.fillRect(0, 0, 96, 96)
      return Array.from(g.getImageData(0, 0, 96, 96).data)
    })
    writeFileSync('/out/Contact.rgba', Buffer.from(pixels))
  } finally {
    await browser.close()
  }
}
bake().catch(error => {
  console.error(error)
  process.exitCode = 1
})
