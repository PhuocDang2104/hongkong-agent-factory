import { test, expect } from '@playwright/test'
import { shot } from './session'

test('VNPT Tower floor, rooms and exterior', async ({ page }) => {
  test.setTimeout(420000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 240))
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=building')
  await expect(page).toHaveTitle('ATOMS | VNPT Group')
  const brand = page.getByRole('button', { name: 'ATOMS home', exact: true })
  await expect(brand.locator('.wordmark')).toHaveText('ATOMS')
  await expect(brand.locator('.atoms-mark + .wordmark + .group-mark')).toHaveAttribute('alt', 'VNPT Group')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /\/atoms(?:-[\w-]+)?\.svg$/)
  await brand.locator('img').evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())))
  const canvas = page.locator('.world canvas')
  async function capture(name: string) {
    await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 35000 })
    const count = Number(await canvas.getAttribute('data-triangles'))
    console.log(name, count, 'triangles', await canvas.getAttribute('data-draws'), 'draws')
    expect(count).toBeGreaterThan(100)
    await shot(page, 'atomix-' + name)
  }
  const tap = (name: string) =>
    page.getByRole('button', { name, exact: true }).first().click({ timeout: 30000 })
  await expect(canvas).toHaveAttribute('data-view', 'building', { timeout: 35000 })
  await tap('Go to Agentic Factory')
  await expect(page.locator('.sample-question')).toBeVisible()
  await expect(page.locator('.sample-download')).toBeVisible()
  await tap('Close panel')
  await capture('floor')
  await expect(canvas).toHaveAttribute('data-structure', 'section')
  await expect(page.locator('.world .tag:visible')).toHaveCount(5)
  await expect(page.locator('.rail button')).toHaveCount(6)
  await tap('ATOMS home')
  await capture('street')
  await expect(canvas).toHaveAttribute('data-structure', 'whole')
  for (const label of ['Street', 'Plaza', 'Aerial', 'Floor 23', 'Artifacts'])
    await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  await canvas.press('e')
  await canvas.press('e')
  await expect(canvas).toHaveAttribute('data-elevation', '159', { timeout: 35000 })
  await capture('height')
  await canvas.press('e')
  await expect(canvas).toHaveAttribute('data-elevation', '172', { timeout: 35000 })
  await canvas.press('Home')
  await expect(canvas).toHaveAttribute('data-elevation', '134', { timeout: 35000 })
  await tap('Go to Agentic Factory')
  await expect(page.locator('.query-body')).toBeVisible()
  await tap('Workers panel')
  await expect(page.locator('.mini-person')).toHaveCount(10)
  for (const [id, room] of [
    ['engineering', 'Software Engineering'],
    ['management', 'Product & Business'],
    ['architecture', 'Solution Architecture'],
    ['operations', 'Platform Operations'],
    ['quality', 'Quality & Risk'],
  ]) {
    await page.locator('.roster-head').filter({ hasText: room }).click()
    await capture(id)
    if (id === 'engineering') {
      await page.locator('.mini-jobs button').filter({ hasText: 'Mia' }).click()
      await capture('mia')
    }
    await tap('Workers panel')
  }
  await tap('Close panel')
  await tap('Dark mode')
  await capture('evening')
  await tap('Light mode')
  await page.setViewportSize({ width: 1180, height: 710 })
  const renderMode = page.getByRole('combobox', { name: 'Rendering quality' })
  await tap('Settings')
  await renderMode.selectOption('enhanced')
  await tap('Office')
  await expect(canvas).toHaveAttribute('data-quality', 'enhanced', { timeout: 35000 })
  await capture('enhanced')
  await tap('ATOMS home')
  await capture('reflection')
  await tap('Agentic Factory')
  await tap('Settings')
  await renderMode.selectOption('auto')
  await tap('Office')
  await expect(canvas).toHaveAttribute('data-quality', 'standard', { timeout: 35000 })
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('mobile')
  await expect(page.locator('.query-body')).toBeVisible()
  await tap('Workers panel')
  await page.locator('.mini-person').filter({ hasText: 'Jude' }).click()
  await capture('mobile-agent')
  expect(errors).toEqual([])
})

test('ATOMS publishes only the English simulation', async ({ request }) => {
  test.skip(process.env.ATOMIX_STANDALONE === '1', 'The static build does not serve database routes.')
  const data = await (await request.get('/api/v1/office')).json()
  expect(data.schema_version).toBe(1)
  expect(data.rooms.map((r: { name: string }) => r.name)).toEqual([
    'Product & Business',
    'Solution Architecture',
    'Software Engineering',
    'Quality & Risk',
    'Platform Operations',
  ])
  expect(data.agents.map((a: { role: string }) => a.role).sort()).toEqual(
    [
      'Project Manager',
      'Orchestrator',
      'Business Analyst',
      'Architect',
      'UI/UX Designer',
      'Developer',
      'AI Engineer',
      'QA Engineer',
      'Security Engineer',
      'DevOps Engineer',
    ].sort(),
  )
  expect(data.tasks).toHaveLength(10)
  for (const agent of data.agents) {
    expect(data.rooms.some((room: { id: string }) => room.id === agent.room)).toBeTruthy()
    const items = data.tasks.filter((t: { agent: string }) => t.agent === agent.id)
    expect(items).toHaveLength(1)
    expect(items[0].start).toBeLessThan(items[0].end)
    expect(items[0].end).toBeLessThanOrEqual(data.duration)
  }
  expect((await request.post('/api/v1/office')).status()).toBe(405)
  for (const path of [
    '/api/v1/session',
    '/api/v1/agents',
    '/api/v1/login',
    '/api/v1/runs',
    '/qa-idp/authorize',
    '/openapi.json',
    '/bench.html',
    '/office/three/office.glb',
  ])
    expect((await request.get(path)).status()).toBe(404)
})

test('replay, focus, keyboard controls and responsive navigation', async ({ page }) => {
  test.setTimeout(300000)
  await page.goto('/?view=building')
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30000 })
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first()
  await button('Toggle workspace panel').click()
  await expect(page.locator('header .status')).toHaveCount(0)
  await expect(page.locator('.side-scroll .run-summary')).toBeVisible()
  await button('Close panel').click()
  await button('Archive').click()
  await expect(button('Workers')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.agent-record')).toHaveCount(10)
  await page.locator('.team-member').first().click()
  await button('View profile').click()
  await expect(page.locator('.bio')).toContainText('Business Analyst')
  await page.keyboard.press('Escape')
  await button('Activity').click()
  await expect(page.locator('.entry').first()).toBeVisible()
  await button('Office').click()
  await expect(page.locator('.movement-tip, .tools.bottom, header .status')).toHaveCount(0)
  await button('ATOMS home').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-settled', 'true', { timeout: 35000 })
  await page.locator('canvas').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-view', 'floor', { timeout: 35000 })
  await expect(page.locator('.sample-question')).toBeVisible()
  await button('Settings').click()
  await expect(page.locator('.detail-content')).toContainText('VNPT AI Hackathon 2026')
  await page.getByLabel('Reduce motion').check()
  await button('Office').click()
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1024, 768],
    [820, 1180],
    [390, 844],
    [320, 690],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('canvas')).toHaveAttribute('data-settled', 'true', { timeout: 30000 })
    const brand = button('ATOMS home')
    const mark = brand.locator('.atoms-mark')
    const label = brand.locator('.wordmark')
    const group = brand.locator('.group-mark')
    await expect(mark).toBeInViewport({ ratio: 1 })
    await expect(label).toBeInViewport({ ratio: 1 })
    await expect(group).toBeInViewport({ ratio: 1 })
    await expect(group).toHaveCSS('border-inline-start-style', 'solid')
    const iconBottom = await mark.evaluate(el => el.getBoundingClientRect().bottom)
    expect(await label.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(iconBottom)
    await expect(button('Query')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBeTruthy()
    if (width === 1280 || width === 320) await shot(page, 'atomix-' + width)
  }
  await page
    .locator('canvas')
    .evaluate((c) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect(page.getByText('3D view unavailable')).toBeVisible()
  await button('Canvas').click()
  await expect(page.getByRole('heading', { name: 'Build an agent' })).toBeVisible()
  await expect(page.getByLabel('Message Query')).toBeVisible()
})
