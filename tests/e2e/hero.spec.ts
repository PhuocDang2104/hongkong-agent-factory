import { writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { shot } from './session'

const canvas = '.tour-stage canvas'
const chapters = ['build', 'office', 'ship']

async function openTour(page: Page, motion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ reducedMotion: motion })
  await page.goto('/')
  await expect(page.locator(canvas)).toHaveAttribute('data-loaded', 'true', { timeout: 35000 })
}

async function stop(page: Page, index: number) {
  await page.locator('.chapter-nav button').nth(index).click()
  await page.mouse.move(0, 0)
  await expect(page.locator(canvas)).toHaveAttribute('data-progress', index.toFixed(4))
}

test('all three panoramas clear the copy, header and controls', async ({ page }) => {
  const streets: string[] = []
  page.on('request', request => {
    if (/\/district\/(coupe|shrub|road|paving|sky|wool|irradiance)/.test(request.url())) streets.push(request.url())
  })
  await openTour(page, 'reduce')
  expect(streets).toEqual([])
  for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768], [844, 390], [768, 1024], [390, 844], [320, 690]]) {
    await page.setViewportSize({ width, height })
    for (const [index, name] of chapters.entries()) {
      await stop(page, index)
      await expect(page.locator('.chapter-nav button').nth(index)).toHaveAttribute('aria-pressed', 'true')
      const layout = await page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const stage = rect('.tour-stage'), copy = rect('.tour-copy')
        return {
          clear: stage.top >= rect('.front-top').bottom && (stage.bottom <= copy.top || stage.left + .05 * stage.width >= copy.right),
          controls: rect('.tour-actions').bottom <= rect('.next-stop').top && rect('.chapter-nav').bottom <= innerHeight,
          fits: document.documentElement.scrollWidth <= innerWidth,
        }
      })
      expect(layout, width + ' ' + name).toEqual({ clear: true, controls: true, fits: true })
      await shot(page, 'hero-' + width + '-' + name)
    }
  }
})

test('keyboard rotation, reset, forward and reverse scroll use the same renderer', async ({ page }) => {
  await openTour(page, 'no-preference')
  const tour = page.locator(canvas)
  const handle = await tour.elementHandle()
  for (let turn = 0; turn < 6; turn++) await tour.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Reset camera' })).toBeVisible()
  await tour.press('Home')
  await expect(page.getByRole('button', { name: 'Reset camera' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Pause tour' }).click()
  async function seek(progress: number) {
    const position = Math.floor(progress) + (progress % 1 === 0 ? .06 : .31 + .69 * (progress % 1))
    await page.evaluate(p => window.scrollTo(0, document.querySelector('.tour-steps')!.clientHeight * p / 2.5), position)
    await expect.poll(async () => Number(await tour.getAttribute('data-progress')), { timeout: 15000 }).toBeCloseTo(progress, 2)
    if (progress % 1 === .5) await expect(tour).toHaveAttribute('data-city', '1.000')
    if (progress % 1 === 0) await expect(tour).toHaveAttribute('data-city', '0.000')
  }
  for (const p of [0, .12, .25, .5, .72, .82, .9, 1, 1.23, 1.5, 1.74, 1.89, 2]) {
    await seek(p)
    await shot(page, 'flight-' + Math.round(p*100))
  }
  await page.setViewportSize({width: 390, height: 844})
  for (const p of [1.5, 1, .5, 0]) {
    await seek(p)
    await shot(page, 'mobile-flight-' + Math.round(p*100))
  }
  expect(await tour.evaluate((node, first) => node === first, handle)).toBe(true)
  await page.getByRole('button', { name: 'Play tour' }).click()
  await page.getByRole('link', { name: 'Log in' }).first().click()
  await expect(tour).toHaveAttribute('data-loaded', 'true', { timeout: 35000 })
  await shot(page, 'hero-login')
})

// Capture the transparent scene alone for the matching no-WebGL posters.
test('render tour posters', async ({ page }) => {
  // Read the rendered frame once outside the animation loop. Only this
  // capture context needs to retain its colour buffer after compositing.
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return Reflect.apply(getContext, this, [type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options])
    } as typeof getContext
  })
  await page.setViewportSize({ width: 1440, height: 1040 })
  await openTour(page, 'reduce')
  await page.addStyleTag({ content: '.tour-stage { left: 50%; width: 1400px }' })
  for (let i = 0; i < chapters.length; i++) {
    await stop(page, i)
    const tour = page.locator(canvas)
    await expect(tour).toHaveJSProperty('width', 1400)
    const data = await tour.evaluate(c => (c as HTMLCanvasElement).toDataURL('image/webp', .95))
    expect(data).toMatch(/^data:image\/webp;base64,/)
    const output = process.env.ATOMIX_EVIDENCE ?? '/evidence'
    writeFileSync(output + '/tour-' + i + '.webp', Buffer.from(data.split(',')[1], 'base64'))
  }
})
