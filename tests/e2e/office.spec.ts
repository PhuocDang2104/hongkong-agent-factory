import { test, expect } from '@playwright/test'
import { login, shot } from './session'
test('office and evidence', async ({ browser }) => {
  test.setTimeout(180000)
  const page = await browser.newPage({
    viewport: { width: 1440, height: 832 },
    recordVideo: { dir: '/tmp/video', size: { width: 1080, height: 624 } },
  })
  const video = page.video()!
  const faults: string[] = []
  page.on('pageerror', (e) => faults.push(e.name))
  page.on('console', (e) => {
    if (e.type() === 'error') faults.push(e.text().slice(0, 50))
  })
  await login(page)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.placard')).toHaveCount(4)
  await expect(page.locator('.three canvas')).toBeVisible()
  await shot(page, 'office')
  const scene = page.locator('.three canvas')
  await page.getByRole('button', { name: 'Building', exact: true }).click()
  await expect(scene).toHaveAttribute('data-view', 'building', { timeout: 15000 })
  await expect(page.locator('.placard:visible')).toHaveCount(0)
  await shot(page, 'harbour')
  await page.getByRole('button', { name: 'Rotate right' }).press('Enter')
  await page.getByRole('button', { name: 'Floor 11' }).press('Enter')
  await expect(scene).toHaveAttribute('data-view', 'floor', { timeout: 15000 })
  await page.getByRole('button', { name: 'Fit', exact: true }).click()
  await expect(page.locator('.placard:visible')).toHaveCount(4)
  await page.locator('.left .agent').filter({ hasText: 'Cốm' }).click()
  await page.locator('.strip').getByText('TF-1044', { exact: true }).first().click()
  await page.getByLabel('Message', { exact: true }).fill('Why is TF-1044 waiting for me?')
  await page.getByLabel('Message', { exact: true }).press('Enter')
  await expect(page.locator('.chat')).toContainText('INV-77')
  await shot(page, 'ask')
  await page.getByRole('button', { name: 'Review draft', exact: true }).click()
  await expect(page.locator('.review')).toContainText('transport')
  await shot(page, 'leo')
  await page
    .locator('canvas')
    .evaluate((c) =>
      (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
    )
  await expect(page.getByText('3D unavailable · Pixel')).toBeVisible()
  await page.getByText('3D unavailable · Pixel').click()
  await expect(page.locator('.pixel canvas')).toBeVisible()
  await shot(page, 'pixel')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const tab = (name: string) => page.getByRole('button', { name, exact: true })
  for (let i = 0; i < 5; i++) {
    for (const name of ['List', 'Pixel', '3D', 'Pixel']) {
      await tab(name).click()
      if (name === 'List') {
        await expect(page.locator('.list')).toBeVisible()
        await expect(page.locator('canvas')).toHaveCount(0)
      } else {
        await expect(page.locator(name === '3D' ? '.three canvas' : '.pixel canvas')).toBeVisible({
          timeout: 15000,
        })
        await expect(page.locator('canvas')).toHaveCount(1)
        await expect(page.locator('.placard.chosen')).toContainText('Cốm')
      }
      await expect(page.locator('.chat')).toContainText('INV-77')
      await expect(page.locator('.strip')).toContainText('TF-1044')
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'mobile')
  expect(faults).toEqual([])
  await page.close()
  await video.saveAs('/evidence/office.webm')
})

test('3D reduced motion, full screen and building entry', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  await login(page, 'checker_2')
  const canvas = page.locator('.three canvas')
  await expect(canvas).toHaveAttribute('data-view', 'floor', { timeout: 15000 })
  await page.getByRole('button', { name: 'Day, light or dusk' }).click()
  await expect(canvas).toHaveAttribute('data-view', 'floor', { timeout: 15000 })
  await shot(page, 'office-lite')
  await page.getByRole('button', { name: 'Building', exact: true }).press('Enter')
  await expect(canvas).toHaveAttribute('data-view', 'building')
  await page.getByRole('button', { name: 'Full screen', exact: true }).click({ timeout: 10000 })
  await expect(page.locator('.scene:fullscreen')).toBeVisible()
  await shot(page, 'harbour-full')
  await canvas.click()
  await expect(canvas).toHaveAttribute('data-view', 'floor')
  await page.getByRole('button', { name: 'Exit full screen' }).click({ timeout: 10000 })
  await expect(page.locator('.scene:fullscreen')).toHaveCount(0)
  await page.getByRole('button', { name: 'Day, light or dusk' }).click()
  await expect(canvas).toHaveAttribute('data-view', 'floor', { timeout: 15000 })
  await shot(page, 'office-dusk')
  await page.close()
})
