import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

const officeModel = /\/AgentOffice(?:-[\w-]+)?\.glb$/

test.beforeEach(async ({ page }) => {
  test.skip(process.env.ATOMS_PRIVATE === '1', 'Public demo workspace')
  test.setTimeout(165000)
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.setViewportSize({ width: 1440, height: 832 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('Agent office loads independently of the tower and recovers from a missing office model', async ({ page }) => {
  let requests = 0
  await page.route(officeModel, route => ++requests === 1 ? route.abort() : route.fallback())
  const canvas = page.locator('.world canvas')
  await page.goto('/?view=building&lang=en')
  await expect(canvas).toHaveAttribute('data-view', 'building', { timeout: 50000 })
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  expect(requests).toBe(0)
  await page.goto('/?view=agents&mode=2d&lang=en')
  const card = page.locator('.agent-card').first()
  await expect(card).toBeVisible({ timeout: 20000 })
  const color = await card.locator('.card-flow').evaluate(el => getComputedStyle(el).color)
  expect(requests).toBe(0)
  await page.getByRole('button', { name: '3D', exact: true }).click()
  const retry = page.getByRole('button', { name: 'Retry 3D' })
  await expect(retry).toBeVisible({ timeout: 50000 })
  await expect(page.locator('dialog.factory-loader[open]')).toHaveCount(0)
  await retry.click()
  await expect(canvas).toHaveAttribute('data-view', 'library', { timeout: 50000 })
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  const dot = page.locator('[data-anchor=desk-0] .agent-dot')
  await expect(dot).toBeVisible()
  await expect(dot).toBeEmpty()
  await expect(dot).toHaveCSS('background-color', color)
  expect(requests).toBe(2)
})

test('Agents closes over the visible factory when returning from Archive', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?view=agents&mode=3d&lang=en')
  const canvas = page.locator('.world canvas')
  await expect(canvas).toHaveAttribute('data-view', 'library', { timeout: 50000 })
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  await page.locator('.rail [data-page=Archive]').click()
  await page.getByRole('button', { name: 'Agentic Factory', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-view', 'floor')
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  await expect(canvas).toHaveAttribute('data-factory-visible', 'true')

  // Observe painted frames so even a short flight is covered on a fast GPU.
  const trace = await canvas.evaluateHandle(el => {
    const frames: string[] = []
    const observer = new MutationObserver(() => {
      const { view, cameraMotion, factoryVisible } = el.dataset
      if (view !== 'library' || cameraMotion !== 'flight' || !factoryVisible) return
      if (frames.at(-1) !== factoryVisible) frames.push(factoryVisible)
    })
    observer.observe(el, { attributes: true, attributeFilter: ['data-view', 'data-factory-visible'] })
    return () => { observer.disconnect(); return frames }
  })
  await page.locator('.rail [data-page=Agents]').press('Enter')
  await expect(canvas).toHaveAttribute('data-view', 'library')
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  expect(await trace.evaluate(read => read())).toEqual(['true', 'false'])
  await expect(canvas).toHaveAttribute('data-factory-visible', 'false')
  await expect(page.locator('.world [data-anchor=desk-0]')).toBeVisible()
})

test('Agent office supports dragging the seated robot and moving to the far corner by keyboard', async ({ page }) => {
  await page.goto('/login?lang=en')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  const world = page.locator('.world')
  const canvas = world.locator('canvas')
  await expect(canvas).toHaveAttribute('data-view', 'library', { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
  await expect(page.locator('dialog.factory-loader[open]')).toHaveCount(0)
  const desk = (n: number) => world.locator('[data-anchor=desk-' + n + ']')
  const title = (n: number) => desk(n).locator('strong')
  const first = await title(0).innerText()
  const second = await title(1).innerText()
  await expect(title(0)).toHaveCSS('text-overflow', 'ellipsis')
  await expect(title(0)).toHaveCSS('text-align', 'center')
  await expect(title(0)).toHaveCSS('white-space', 'nowrap')
  await expect(title(0)).toHaveCSS('overflow', 'hidden')
  expect(await title(0).evaluate(el =>
    Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
  )).toBe(1)
  expect(await title(0).evaluate(el => el.clientWidth)).toBeLessThanOrEqual(100)
  expect(await desk(0).getAttribute('title')).toContain(first)
  const dotColor = await desk(0).locator('.agent-dot').evaluate(el => getComputedStyle(el).backgroundColor)
  const a = await desk(0).boundingBox()
  const b = await desk(1).boundingBox()
  if (!a || !b) throw Error('Missing occupied desks')
  // Start below the label at the robot itself. This exercises the 3D raycast.
  const x = a.x + a.width / 2 - 18
  const y = a.y + a.height + 48
  expect(await canvas.evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el, { x, y })).toBe(true)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 })
  await expect(world).toHaveAttribute('data-moving', 'true')
  await expect(world).toHaveAttribute('data-lifting', 'true')
  await expect(world.locator('.seat-drag-layer span')).toHaveCount(15)
  await page.mouse.up()
  await expect(world).not.toHaveAttribute('data-lifting', 'true')
  await expect(title(0)).toHaveText(second)
  await expect(title(1)).toHaveText(first)
  await expect(desk(1).locator('.agent-dot')).toHaveCSS('background-color', dotColor)
  // A swap leaves the same desks occupied. Check the label before any camera input.
  await expect.poll(async () => {
    const moved = await desk(1).boundingBox()
    return moved && Math.abs(moved.x + moved.width / 2 - (b.x + b.width / 2))
  }).toBeLessThan(2)
  await desk(1).press('Shift+Enter')
  const destination = page.getByLabel('Destination')
  await expect(destination).toBeFocused()
  await destination.selectOption('14')
  const layoutSaved = page.waitForResponse(response =>
    response.url().endsWith('/api/v1/studio/workspace') &&
    response.request().method() === 'PUT' &&
    Object.values(response.request().postDataJSON().items.layout ?? {}).includes(14))
  await page.getByRole('button', { name: 'Move to desk', exact: true }).click()
  await expect(title(14)).toHaveText(first)
  await expect(desk(1)).toHaveCount(0)
  expect((await layoutSaved).ok()).toBe(true)
  await page.reload()
  await expect(title(14)).toHaveText(first, { timeout: 50000 })
  await expect(title(0)).toHaveText(second)
})

test('An interrupted Agent office download cannot replace the Archive with an error', async ({ page }) => {
  let attempts = 0
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  await page.route(officeModel, async route => {
    if (++attempts !== 1) return route.fallback()
    await hold
    await route.abort()
  })
  const canvas = page.locator('.world canvas')
  await page.goto('/?view=agents&mode=3d&lang=en', { waitUntil: 'domcontentloaded' })
  const interrupted = page.waitForEvent('requestfailed', r => officeModel.test(r.url()))
  try {
    await expect.poll(() => attempts, { timeout: 50000 }).toBe(1)
    await page.locator('.rail [data-page=Archive]').click()
    await page.getByRole('button', { name: 'Agentic Factory', exact: true }).click()
    await expect(canvas).toHaveAttribute('data-view', 'floor', { timeout: 30000 })
  } finally {
    release()
  }
  await interrupted
  // A late response from the previous section must leave the other 3D floor usable.
  await page.locator('.world [data-anchor=architecture]').press('Enter', { timeout: 12000 })
  await expect(page.locator('.world .tag.pin:visible')).toHaveCount(2)
  await page.locator('.rail [data-page=Agents]').click()
  await expect(canvas).toHaveAttribute('data-view', 'library', { timeout: 30000 })
  await expect(page.locator('[data-anchor=desk-0]')).toBeVisible()
  expect(attempts).toBe(2)
})
