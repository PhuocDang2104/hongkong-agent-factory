import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('the office keeps one live scene briefly, then frees and restores it from cache', async ({ page }) => {
  test.skip(process.env.ATOMS_PRIVATE === '1', 'Public Studio')
  test.setTimeout(190000)
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 900, height: 660 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { value: 4 }))
  const canvas = page.locator('.world canvas')
  const view = (name: string) => page.getByRole('button', { name, exact: true }).press('Enter')
  const model = /\/AgentOffice-[\w-]+\.glb$/
  const loaded = () => page.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => /\/district\/|\/AgentOffice-[\w-]+\.glb$/.test(r.name))
    .map(r => ({ path: new URL(r.name).pathname, start: r.startTime, bytes: (r as PerformanceResourceTiming).transferSize })))
  const ready = async () => {
    await expect(canvas).toHaveAttribute('data-view', 'library', { timeout: 60000 })
    await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
    await expect(page.locator('[data-anchor=desk-0]')).toBeVisible({ timeout: 20000 })
  }
  await page.goto('/?view=agents&mode=2d&lang=en')
  await expect(page.locator('.agent-card').first()).toBeVisible({ timeout: 20000 })
  expect(await loaded()).toHaveLength(0)
  await view('3D')
  await ready()
  const initial = await canvas.elementHandle()
  const files = await loaded()
  expect(files.filter(r => model.test(r.path))).toHaveLength(1)
  expect(files.filter(r => r.path.startsWith('/district/'))).toHaveLength(23)
  expect(files.find(r => model.test(r.path))!.start).toBeLessThanOrEqual(
    Math.min(...files.filter(r => r.path.startsWith('/district/')).map(r => r.start)))
  await view('2D')
  await expect(canvas).toBeHidden()
  await view('3D')
  await ready()
  expect(await canvas.evaluate((el, first) => el === first, initial)).toBe(true)
  expect(await loaded()).toHaveLength(files.length)
  await view('2D')
  await expect(canvas).toHaveCount(0, { timeout: 45000 })
  await view('3D')
  await ready()
  expect(await canvas.evaluate((el, first) => el !== first, initial)).toBe(true)
  if (files.some(f => /^\/district\/[a-f0-9]{20}\//.test(f.path))) {
    const again = (await loaded()).slice(files.length)
    expect(again.filter(r => r.bytes > 0)).toEqual([])
  }
})
