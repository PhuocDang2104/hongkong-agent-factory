import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { shot } from './session'

const endpoint = '**/api/pa/learn/recommendation'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('https://accounts.google.com/**', route => route.abort())
  await page.goto('/login?lang=en')
  await button(page, 'Try the demo').click()
  await page.waitForURL(/view=(?:agents|mirror-setup)/, { waitUntil: 'commit' })
  await page.goto('/?view=skills&lang=en')
})

test('HK-01 and HK-03 keep the invoice result while retrying an unverified plan, outage and rate limit', async ({ page }) => {
  let calls = 0, previews = 0
  let release!: () => void
  const hold = new Promise<void>(resolve => { release = resolve })
  page.on('request', request => { if (request.url().endsWith('/learn/preview')) previews++ })
  await page.route(endpoint, async route => {
    const body = route.request().postDataJSON()
    expect(body).not.toHaveProperty('device')
    expect(body).not.toHaveProperty('recipes')
    switch (++calls) {
      case 1: return route.fulfill({ json: { supported: false, ask: true, reason: 'unverified' } })
      case 2:
        await hold
        return route.fulfill({ status: 503, json: { detail: 'PROVIDER_UNAVAILABLE' } })
      case 3: return route.fulfill({ status: 429, headers: { 'Retry-After': '2' }, json: { detail: 'BUDGET_LIMIT' } })
      default: return route.fulfill({ json: { supported: true } })
    }
  })
  await button(page, 'Reconcile invoices').press('Enter')
  await button(page, 'Try sample data').click()
  const result = page.locator('.pip-sample')
  const status = page.locator('.pip-verification')
  const retry = button(page, 'Check again')
  const create = button(page, 'Create agent with Pip')
  await expect(result).toContainText('PO-008')
  await expect(result).toContainText('+80,000')
  await expect(status).toContainText('could not confirm')
  await expect(button(page, 'Edit request with Pip')).toBeEnabled()
  await expect(create).toHaveCount(0)
  await retry.press('Enter')
  await expect.poll(() => calls).toBe(2)
  await expect(retry).toBeDisabled()
  await expect(result).toContainText('HD-008')
  release()
  await expect(status).toContainText('temporarily unavailable')
  await expect(create).toHaveCount(0)
  await expect(result).toContainText('+80,000')
  await shot(page, 'skills-invoice-provider-outage')
  await retry.click()
  await expect(status).toContainText('Check again at')
  await expect(retry).toBeDisabled()
  await expect(retry).toBeEnabled({ timeout: 5000 })
  expect(calls).toBe(3)
  await retry.click()
  await expect(create).toBeEnabled()
  await expect(retry).toHaveCount(0)
  await expect(result).toContainText('+80,000')
  expect([calls, previews]).toEqual([4, 1])
})

test('HK-01 an open question on mobile only opens the editable draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let brief = ''
  const writes: string[] = []
  page.on('request', request => {
    if (request.method() === 'POST' && /\/learn\/(chat|project)/.test(request.url())) writes.push(request.url())
  })
  await page.route(endpoint, route => {
    brief = route.request().postDataJSON().brief
    return route.fulfill({ json: { supported: false, ask: true, reason: 'details' } })
  })
  await button(page, 'Reconcile invoices').click()
  await expect(page.locator('.pip-verification')).toContainText('needs more details')
  await expect(button(page, 'Create agent with Pip')).toHaveCount(0)
  await shot(page, 'skills-invoice-clarification-mobile')
  await button(page, 'Edit request with Pip').click()
  await expect(page.locator('#lr-message')).toHaveValue(brief)
  await expect(page.locator('#lr-message')).toBeEditable()
  expect(writes).toEqual([])
})

test('HK-01 a refused request offers neither creation nor an editable shortcut', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: { supported: false, ask: false, reason: 'unsafe' } }))
  await button(page, 'Reconcile invoices').click()
  await expect(page.locator('.pip-verification')).toContainText('cannot support')
  await expect(button(page, 'Create agent with Pip')).toHaveCount(0)
  await expect(button(page, 'Edit request with Pip')).toHaveCount(0)
  await expect(page.locator('.pip-prompt')).toHaveCount(0)
})

test('HK-01 @integration the invoice example gets a checked plan and opens the same draft', async ({ page }) => {
  const checked = page.waitForResponse(response => response.url().endsWith('/learn/recommendation'))
  await button(page, 'Reconcile invoices').click()
  await button(page, 'Try sample data').click()
  const response = await checked
  expect(response.ok()).toBe(true)
  expect(await response.json()).toMatchObject({ supported: true })
  await expect(page.locator('.pip-sample')).toContainText('+80,000')
  await shot(page, 'skills-invoice-verified')
  await button(page, 'Create agent with Pip').click()
  await expect(page.locator('#lr-message')).toHaveValue(response.request().postDataJSON().brief)
})
