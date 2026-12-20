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
  await openTour(page, 'reduce')
  for (const [width, height] of [[1440, 832], [1024, 720], [768, 1024], [390, 844], [320, 690]]) {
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
  await tour.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Reset camera' })).toBeVisible()
  await tour.press('Home')
  await expect(page.getByRole('button', { name: 'Reset camera' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Pause tour' }).click()
  for (const p of [.655, 1.1, 1.655, 2.1, 1.1, 0]) {
    await page.evaluate(p => window.scrollTo(0, document.querySelector('.tour-steps')!.clientHeight * p / 2.5), p)
    const expected = Math.floor(p) + (p % 1 > .5 ? .5 : 0)
    await expect.poll(async () => Number(await tour.getAttribute('data-progress'))).toBeCloseTo(expected, 2)
    if (p % 1 > .5) await shot(page, 'hero-crossing-' + Math.floor(p))
  }
  expect(await tour.evaluate((node, first) => node === first, handle)).toBe(true)
  await page.getByRole('button', { name: 'Play tour' }).click()
  await page.getByRole('link', { name: 'Log in' }).first().click()
  await expect(tour).toHaveAttribute('data-loaded', 'true', { timeout: 35000 })
  await shot(page, 'hero-login')
})

// Capture the transparent scene alone for the matching no-WebGL posters.
test('render tour posters', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1040 })
  await openTour(page, 'reduce')
  await page.addStyleTag({ content: `
    html, body, body * { background: transparent !important }
    .world-frame::before, .world-frame::after, .world-frame > :not(.tour-stage), .tour-poster { opacity: 0 !important }
    .tour-stage { left: 50%; width: 1400px; mask: none }
  ` })
  for (let i = 0; i < chapters.length; i++) {
    await page.locator('.chapter-nav button').nth(i).evaluate(button => (button as HTMLElement).click())
    await expect(page.locator(canvas)).toHaveAttribute('data-progress', i.toFixed(4))
    await expect.poll(() => page.locator(canvas).evaluate(c => (c as HTMLCanvasElement).width)).toBeGreaterThan(1100)
    await page.locator(canvas).screenshot({
      path: (process.env.ATOMIX_EVIDENCE ?? '/evidence') + '/tour-' + i + '.png',
      omitBackground: true,
    })
  }
})
