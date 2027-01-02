import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { assessedBrief, shot, stubPipBuild } from './session'

test.use({ storageState: { cookies: [], origins: [] } })

const cards = (page: Page) => page.locator('.pa-suggestions').getByRole('article')
const monitor = { supported: false, ask: true, reason: 'continuous' }
const title = 'Procurement table'

async function enter(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.goto('/login')
  await page.getByRole('button', { name: 'Try the demo', exact: true }).press('Enter')
  await page.getByRole('link', { name: 'Try it with sample data' }).press('Enter')
}

test('HK-04 starts with reviewed sample text and leaves monitoring as two explicit alternatives', async ({ page }) => {
  const checks: string[] = []
  const sent: string[] = []
  await page.route('**/api/pa/learn/recommendation', route => {
    const data = route.request().postDataJSON()
    expect(data.input_reports).toBe(true)
    if (!checks.length) expect(data.description).toMatch(/^Procurement table · One run Printer /)
    expect(data).not.toHaveProperty('device')
    expect(data).not.toHaveProperty('recipes')
    checks.push(data.brief)
    return route.fulfill({ json: checks.length === 1 ? { supported: true } : monitor })
  })
  await page.route('**/api/pa/learn/chat', route => {
    const message = route.request().postDataJSON().message
    sent.push(message)
    return route.fulfill({ json: { reply: 'Review your brief.', tools: [], memory: null, proposal: null,
      assessment: assessedBrief(), discovery: { stage: 'ready', brief: message, choices: [] } } })
  })
  await stubPipBuild(page)
  await enter(page)
  await expect(cards(page)).toHaveCount(3)
  const first = cards(page).first()
  await expect(first).toHaveAccessibleName(title)
  await expect(first).toContainText('12 switches between Zalo and Excel')
  await expect(first).toContainText('On 9 occasions')
  await expect(first).toContainText('update the original spreadsheet yourself.')
  await expect(first).not.toContainText('background monitoring')
  await expect(cards(page).nth(1)).toHaveAccessibleName('Procurement progress')
  await expect(cards(page).last()).toHaveAccessibleName('Invoices to payment sheet')
  await expect(page.getByText('Advanced · Background monitoring', { exact: true })).toHaveCount(0)
  await expect(cards(page).locator('.pa-ask')).toHaveCount(0)
  await shot(page, 'hk04-suggestions')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await first.getByRole('button', { name: 'Show example' }).press('Enter')
  await expect(first).toContainText('Printer — Awaiting quote — Lan')
  await expect(first.getByRole('table').locator('td')).toHaveText(['Printer','Awaiting quote','Lan'])
  await first.getByRole('button', { name: 'Review prompt' }).press('Enter')
  await expect(page.getByRole('heading',{name:'What would you like to do today?'})).toBeVisible()
  const box = page.locator('#lr-message')
  await expect(box).toHaveValue(checks[0])
  await expect(box).toHaveValue(/one run at a time[\s\S]*original spreadsheet myself[\s\S]*Printer — Awaiting quote — Lan/)
  expect(sent).toEqual([])
  await page.getByRole('button', { name: 'Send', exact: true }).press('Enter')
  await expect(page.getByLabel('Agent brief', { exact: true })).toHaveValue(checks[0])
  expect(sent).toEqual([checks[0]])
})

for (const failure of ['unverified', 'outage']) {
  test('HK-04 preserves monitoring and safely retries a one-run check after ' + failure, async ({ page }) => {
    let attempts = 0
    await page.route('**/api/pa/learn/recommendation', route => {
      if (!route.request().postDataJSON().description.startsWith(title))
        return route.fulfill({ json: monitor })
      if (++attempts > 1) return route.fulfill({ json: { supported: true } })
      return failure === 'outage'
        ? route.fulfill({ status: 503, json: { detail: 'PROVIDER_UNAVAILABLE' } })
        : route.fulfill({ json: { supported: false, ask: true, reason: 'unverified' } })
    })
    await enter(page)
    const retry = page.getByRole('button', { name: /check suggestions. Retry/ })
    await expect(retry).toBeVisible()
    await expect(cards(page)).toHaveCount(2)
    await expect(cards(page).first()).toHaveAccessibleName('Procurement progress')
    await retry.press('Enter')
    await expect(cards(page)).toHaveCount(3)
    await expect(cards(page).first()).toHaveAccessibleName(title)
    expect(attempts).toBe(2)
  })
}
