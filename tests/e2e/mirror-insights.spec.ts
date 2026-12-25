import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { shot } from './session'

test.use({ actionTimeout: 20000 })

const endpoint = '**/api/v1/studio/mirror'
const tab = (page: Page) => page.locator('.rail [data-page="Mirror"]')
const mirror = (page: Page) => page.locator('.mirror-insights')
const button = (page: Page, name: string) => mirror(page).getByRole('button', { name, exact: true })
const suggestion = {
  decision: 'create', evidence: ['P1'], title: 'Invoice register',
  reason: 'You repeatedly transfer invoice details to a spreadsheet.',
  human: 'Check the amounts and approve each entry.',
  prompt: 'Build a table from the invoice text I supply.',
}
const response = { source: 'ai', model: 'test-model', suggestions: [suggestion] }
const pattern = { steps: ['invoice.copy', 'sheet.paste', 'sheet.save'], count: 3, cases: 2 }
const summary = {
  steps: 12, tabs: 2, errors: 0, sites: { invoice: 6, sheet: 6 }, apps: { excel: 8.5, zalo: 4 },
  switches: [{ between: ['excel', 'zalo'], count: 9 }],
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.route('https://accounts.google.com/**', route => route.abort())
  await page.route('**/api/v1/studio/assist', route => route.abort())
})

async function signIn(page: Page) {
  await page.goto('/login?lang=en')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=agents/, { waitUntil: 'commit' })
}

// A synthetic extension reply, including extra local fields that must not cross the network.
async function extension(page: Page, legacy = false) {
  await page.addInitScript(({ legacy, summary, pattern }) => {
    const started = Date.now() - 900000, ended = Date.now() - 1000
    const report = {
      ...summary, started, ended, schema: 'atoms.mirror/1',
      patterns: [legacy ? pattern : { ...pattern, fields: ['vendor', 'amount'] }],
      ...(!legacy && { recent: ['invoice.open', 'invoice.copy', 'sheet.paste', 'sheet.save'] }),
      localOnly: 'synthetic private note',
    }
    const chrome = (window as Window & { chrome?: object }).chrome ??= {}
    let cleared = false
    window.addEventListener('mirror-test-clear', () => { cleared = true })
    Object.defineProperty(chrome, 'runtime', { configurable: true, value: {
      sendMessage(id: string, message: { op: string }, reply: (answer: object) => void) {
        if (id !== 'fgnbaomkdnpnegbgfhponmahkmgcdpjh' || !['status', 'report'].includes(message.op)) return reply({ failed: true })
        const base = { version: legacy ? '1.0.0' : '1.1.0', module: 'ready', connected: false }
        reply(cleared ? { ...base, state: 'idle', steps: 0, report: null }
          : { ...base, state: 'stopped', started, ended, steps: summary.steps, report: message.op === 'report' ? report : undefined })
      },
    } })
  }, { legacy, summary, pattern })
}

test('Mirror restores the guest sample after sign-in without starting analysis', async ({ page }) => {
  const calls: string[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().url())
    return route.abort()
  })
  await page.goto('/?view=mirror&lang=en')
  await button(page, 'View sample data').press('Enter')
  await mirror(page).locator('a[href*="next=mirror-sample"]').press('Enter')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await expect(page).toHaveURL(/view=mirror&sample=1/)
  await expect(mirror(page)).toContainText('Sample data')
  await expect(button(page, 'Analyze with AI')).toBeEnabled()
  expect(calls).toHaveLength(0)
})

test('Mirror opens from the rail, labels the sample and returns to an empty session', async ({ page }) => {
  await signIn(page)
  const calls: unknown[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({ json: { source: 'rules', model: null, suggestions: [
      { ...suggestion, title: 'Bảng theo dõi công việc', reason: 'Bạn thường chuyển tin nhắn sang bảng tính.',
        human: 'Kiểm tra từng dòng trước khi lưu.', prompt: 'Tạo bảng từ các tin nhắn tôi cung cấp.' },
    ] } })
  })
  await page.goto('/?view=agents&lang=vi&mode=2d')
  await tab(page).press('Enter')
  await expect(page).toHaveURL(/view=mirror(&|$)/)
  await expect(tab(page)).toHaveAttribute('aria-current', 'page')
  await expect(mirror(page).getByRole('heading', { name: 'Mirror', exact: true })).toBeVisible()
  await expect(button(page, 'Xem dữ liệu mẫu')).toBeVisible()
  await shot(page, 'mirror-empty-vi')
  await button(page, 'Xem dữ liệu mẫu').press('Enter')
  await expect(mirror(page)).toContainText('Dữ liệu mẫu')
  await expect(button(page, 'Phân tích bằng AI')).toBeEnabled()
  await shot(page, 'mirror-sample-vi')
  expect(calls).toHaveLength(0)
  await button(page, 'Phân tích bằng AI').press('Enter')
  await expect(mirror(page)).toContainText('Gợi ý theo quy tắc')
  await expect(button(page, 'Tạo agent')).toBeVisible()
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ lang: 'vi', reviewed: true })
  await shot(page, 'mirror-rules-vi')
  await page.getByRole('button', { name: 'Chế độ tối', exact: true }).click()
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(tab(page)).toBeInViewport()
    await expect(button(page, 'Tạo agent')).toBeVisible()
    expect(await mirror(page).evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await button(page, 'Tạo agent').focus()
    await shot(page, 'mirror-mobile-vi-' + width)
  }
  await button(page, 'Về ca của tôi').press('Enter')
  await expect(button(page, 'Xem dữ liệu mẫu')).toBeVisible()
  await expect(button(page, 'Tạo agent')).toHaveCount(0)
  expect(calls).toHaveLength(1)
})

test('Mirror sends only reviewed codes and hands the edited brief to a new project', async ({ page }) => {
  await signIn(page)
  await extension(page)
  const calls: unknown[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({ json: { ...response, suggestions: [suggestion, {
      evidence: ['S1'], decision: 'wait', title: 'Check the app switches', reason: 'Switches alone do not prove a transfer.',
      human: 'Describe the task first.', prompt: '',
    }] } })
  })
  await page.goto('/?view=mirror&lang=en')
  await expect(mirror(page)).toContainText('Zalo')
  await expect(mirror(page)).toContainText('Excel')
  await expect(mirror(page)).toContainText(/invoices/i)
  await expect(mirror(page)).not.toContainText('synthetic private note')
  await button(page, 'Refresh').press('Enter')
  await shot(page, 'mirror-session-en')
  expect(calls).toHaveLength(0)
  await button(page, 'Analyze with AI').press('Enter')
  await expect(mirror(page)).toContainText(suggestion.title)
  await expect(mirror(page)).toContainText(suggestion.reason)
  await expect(mirror(page)).toContainText(suggestion.human)
  await expect(mirror(page)).toContainText('Check the app switches')
  await expect(button(page, 'Create agent')).toHaveCount(1)
  expect(calls).toEqual([{ ...summary, lang: 'en', reviewed: true, patterns: [{ ...pattern, fields: ['vendor', 'amount'] }] }])
  await shot(page, 'mirror-analysis-en')
  await button(page, 'Create agent').press('Enter')
  const brief = mirror(page).locator('textarea')
  await expect(brief).toHaveValue(suggestion.prompt)
  await expect(page).toHaveURL(/view=mirror/)
  await brief.fill(' ')
  await expect(button(page, 'Open in Factory')).toBeDisabled()
  const edited = 'Build an invoice tracker with amount and vendor columns.'
  await brief.fill(edited)
  await shot(page, 'mirror-review-en')
  await button(page, 'Open in Factory').press('Enter')
  await page.waitForURL(/view=canvas&lang=en&project=/, { waitUntil: 'commit' })
  expect(decodeURIComponent(page.url())).not.toContain(edited)
  await expect(page.locator('.conversation')).toContainText(edited, { timeout: 30000 })
  await expect(page.locator('.conversation')).not.toContainText(suggestion.prompt)
})

test('Mirror supports 1.0.0 and discards suggestions when the person deletes the session', async ({ page }) => {
  await signIn(page)
  await extension(page, true)
  const calls: unknown[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({ json: response })
  })
  await page.goto('/?view=mirror&lang=en')
  await expect(mirror(page)).toContainText(/invoices/i)
  await button(page, 'Analyze with AI').click()
  await expect(mirror(page)).toContainText(suggestion.title)
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ ...summary, patterns: [pattern] })
  await button(page, 'Create agent').click()
  await expect(mirror(page).locator('textarea')).toHaveValue(suggestion.prompt)
  await page.evaluate(() => {
    window.dispatchEvent(new Event('mirror-test-clear'))
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(button(page, 'View sample data')).toBeVisible()
  await expect(mirror(page)).not.toContainText(suggestion.title)
  await expect(mirror(page).locator('textarea')).toHaveCount(0)
  expect(calls).toHaveLength(1)
})

// Explicit opt-in only. The default suite never invokes a real model.
test('Mirror sample reaches the authenticated Studio API @integration', async ({ page }) => {
  const source = process.env.MIRROR_CHECK
  test.skip(source !== 'rules' && source !== 'ai')
  await signIn(page)
  await page.goto('/?view=mirror&lang=vi')
  await button(page, 'Xem dữ liệu mẫu').click()
  const pending = page.waitForResponse(r => r.url().endsWith('/api/v1/studio/mirror'), { timeout: 45000 })
  await button(page, 'Phân tích bằng AI').click()
  const result = await pending
  expect(result.status()).toBe(200)
  const data = await result.json()
  expect(data.suggestions.length).toBeGreaterThan(0)
  await expect(mirror(page)).toContainText(data.suggestions[0].title)
  await mirror(page).getByText(data.suggestions[0].title, { exact: true }).first().scrollIntoViewIfNeeded()
  await shot(page, 'mirror-' + source + '-response')
  expect(data.source).toBe(source)
  const recommended = data.suggestions.find((item: { decision: string }) => item.decision === 'create')
  expect(recommended).toBeTruthy()
  await button(page, 'Tạo agent').first().press('Enter')
  const brief = mirror(page).locator('textarea')
  await expect(brief).toHaveValue(recommended.prompt)
  await shot(page, 'mirror-' + source + '-brief')
  // Isolated sandbox, with the downstream model request blocked by beforeEach.
  await button(page, 'Mở trong Factory').press('Enter')
  await page.waitForURL(/view=canvas&lang=vi&project=/, {waitUntil:'commit'})
  await expect(page.locator('.conversation')).toContainText(recommended.prompt, {timeout:30000})
})
