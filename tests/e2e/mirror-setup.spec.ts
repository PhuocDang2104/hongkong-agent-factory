import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { shot } from './session'

const mesa = process.env.VNPT_MESA === '1'
const guide = /view=mirror-setup&welcome=1/
const signIn = async (page: Page, lang = 'en') => {
  await page.goto('/login?lang=' + lang)
  await page.getByRole('button', { name: lang === 'vi' ? 'Đăng nhập' : 'Sign in', exact: true }).click()
}
const step = (page: Page) => page.locator('.setup-step[aria-current=step] h2')
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test.describe('First visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('Sign-in opens the Mirror guide once and it can be skipped', async ({ page }) => {
    await signIn(page, 'vi')
    await page.waitForURL(guide, { waitUntil: 'commit' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Để ATOMS học cách bạn làm việc')
    await expect(step(page)).toHaveText('Cài tiện ích Chrome')
    await page.locator('.languages [data-lang=en]').press('Enter')
    await expect(step(page)).toHaveText('Install the Chrome extension')
    await expect(page.getByText('Waiting for the extension')).toBeVisible()
    await shot(page, 'mirror-guide')
    await page.getByRole('link', { name: 'Later, go to Factory' }).press('Enter')
    await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
    await signIn(page)
    await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
    await page.goto('/?view=settings&lang=en')
    await page.locator('.settings-row', { hasText: 'Mirror' }).getByRole('button', { name: 'Open' }).click()
    await expect(step(page)).toHaveText('Install the Chrome extension')
  })

  test('A phone goes straight to Factory and the guide asks for a computer', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' })
    try {
      const page = await context.newPage()
      await signIn(page)
      await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
      await page.goto('/?view=mirror-setup&lang=en')
      await expect(page.getByText('Mirror needs Google Chrome on a computer')).toBeVisible()
      await expect(page.locator('.setup-step')).toHaveCount(0)
      expect(await fits(page)).toBe(true)
    } finally { await context.close() }
  })
})

test('The landing page explains both downloads and serves working files', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const section = page.locator('#mirror')
  // The second visit starts elsewhere on the page with #mirror already in the address.
  for (let visit = 0; visit < 2; visit++) {
    await page.evaluate(() => scrollTo(0, 0))
    await page.getByRole('button', { name: 'Menu', exact: true }).press('Enter')
    await page.locator('#directory').getByRole('link', { name: 'Set up Mirror' }).press('Enter')
    await expect(page.locator('#directory')).toBeHidden({ timeout: 15000 })
    await expect(section.locator('h2')).toBeInViewport({ timeout: 15000 })
  }
  await expect(section.locator('ol li')).toHaveCount(3)
  await expect(section.locator('.mirror-go')).toHaveAttribute('href', '/?view=mirror-setup')
  await page.getByRole('button', { name: 'Tiếng Việt' }).click()
  await expect(section.locator('h2')).toHaveText('Để ATOMS học cách bạn làm việc.')
  await expect(section.locator('.mirror-go')).toHaveAttribute('href', '/?view=mirror-setup&lang=vi')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 760 })
    expect(await fits(page)).toBe(true)
  }
  const zip = await request.get(await section.getByRole('link', { name: 'Tải file ZIP' }).getAttribute('href') ?? '')
  expect(Object.keys(unzipSync(new Uint8Array(await zip.body())))).toContain('manifest.json')
  const windows = await (await request.get(await section.getByRole('link', { name: 'Tải file cài đặt' }).getAttribute('href') ?? '')).text()
  expect(windows).toMatch(/^@echo off\r\n/)
  expect(await (await request.get('/mirror/mac.sh')).text()).toMatch(/^#!\/bin\/zsh\n/)
})

test.describe('With the published extension', () => {
  let context: BrowserContext, folder: string
  const work = 'https://work.example'
  const page = (heading: string, body: string) => `<!doctype html><title>${heading}</title><h1>${heading}</h1>${body}`
  const label = (tab: Page) => tab.locator('html > div')
  const secret = 'Khách hàng mẫu 48.200.000'

  test.beforeEach(async ({ request, baseURL }) => {
    folder = mkdtempSync(join(tmpdir(), 'mirror-'))
    mkdirSync(join(folder, 'extension'))
    const zip = await request.get('/mirror/ATOMS-Mirror-Chrome.zip')
    for (const [name, bytes] of Object.entries(unzipSync(new Uint8Array(await zip.body()))))
      writeFileSync(join(folder, 'extension', name), bytes as Uint8Array)
    context = await chromium.launchPersistentContext(join(folder, 'profile'), {
      baseURL, channel: 'chromium', headless: !mesa, ignoreHTTPSErrors: true, viewport: { width: 1280, height: 860 }, locale: 'en',
      args: ['--load-extension=' + join(folder, 'extension'), '--disable-extensions-except=' + join(folder, 'extension'), '--disable-dev-shm-usage'],
    })
    await context.route(work + '/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: {
      '/invoice': page('PO-1042', `<label>Vendor <input id="v" value="${secret}"></label>`),
      '/ledger': page('Ledger', '<label>Note <input id="n"></label><button id="s" type="button">Save</button>'),
      '/account': page('Account', '<input type="password">'),
    }[new URL(route.request().url()).pathname] ?? page('Other', '') }))
  })
  test.afterEach(async () => {
    await context.close()
    rmSync(folder, { recursive: true, force: true })
  })

  test('Records only after consent, finds repeated work and deletes it', async () => {
    test.setTimeout(120000)
    const setup = await context.newPage()
    await setup.goto('/?view=mirror-setup&lang=en')
    await expect(step(setup)).toHaveText('Add the desktop module')
    const invoice = await context.newPage(), ledger = await context.newPage()
    await ledger.goto(work + '/ledger')
    await invoice.goto(work + '/invoice')
    expect(await invoice.evaluate(() => typeof (window as { chrome?: { runtime?: unknown } }).chrome?.runtime)).toBe('undefined')
    await invoice.waitForTimeout(1500)
    await expect(label(invoice)).toHaveCount(0)

    await setup.bringToFront()
    await setup.getByRole('button', { name: 'Skip this step' }).click()
    await expect(step(setup)).toHaveText('Agree and start')
    await expect(setup.getByText('What you type, copy or read')).toBeVisible()
    await shot(setup, 'mirror-consent')
    await setup.getByRole('radio', { name: '1 hour' }).check({ force: true })
    await setup.getByRole('button', { name: 'Agree and start recording' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is recording')

    const account = await context.newPage()
    await account.goto(work + '/account')
    await account.waitForTimeout(1200)
    await expect(label(account)).toHaveCount(0)
    for (let i = 0; i < 2; i++) {
      await invoice.bringToFront()
      await expect(label(invoice)).toHaveCount(1)
      await invoice.locator('#v').selectText()
      await invoice.keyboard.press('ControlOrMeta+c')
      await invoice.waitForTimeout(600)
      await ledger.bringToFront()
      await expect(label(ledger)).toHaveCount(1)
      await ledger.locator('#n').click()
      await ledger.keyboard.press('ControlOrMeta+v')
      await expect(ledger.locator('#n')).toHaveValue(new RegExp(secret))
      await ledger.waitForTimeout(600)
      await ledger.locator('#s').click()
      await ledger.waitForTimeout(600)
    }

    await setup.bringToFront()
    const found = setup.locator('.results li')
    await expect(found).toHaveCount(1, { timeout: 15000 })
    await expect(found.locator('.found-steps span')).toHaveText(['Copy in invoices', 'Paste in a web page', 'Save in a web page'])
    await expect(found).toContainText('Repeated 2 times')
    await shot(setup, 'mirror-recording')
    await setup.getByRole('button', { name: 'Pause' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is paused')
    await expect(label(ledger)).toHaveCount(0)
    await setup.getByRole('button', { name: 'Resume' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is recording')
    await setup.getByRole('button', { name: 'End session' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Session ended')

    const [download] = await Promise.all([setup.waitForEvent('download'), setup.getByRole('button', { name: 'Download the summary' }).click()])
    const text = readFileSync(await download.path(), 'utf8')
    expect(JSON.parse(text).patterns).toHaveLength(1)
    expect(JSON.parse(text)).not.toHaveProperty('recent')
    for (const hidden of [secret, 'work.example', '1042', 'Ledger', 'Vendor']) expect(text).not.toContain(hidden)
    // A second tab reads the actual installed extension without sending the session to Studio.
    const insights = await context.newPage()
    const calls: string[] = []
    await insights.route('**/api/v1/studio/mirror', route => {
      calls.push(route.request().url())
      return route.abort()
    })
    await insights.goto('/?view=mirror&lang=en')
    const view = insights.locator('.mirror-insights')
    await expect(view).toContainText(/invoices/i)
    await expect(view).toContainText(/paste/i)
    await expect(view).not.toContainText(secret)
    expect(calls).toHaveLength(0)
    await shot(insights, 'mirror-extension-session')
    await insights.close()
    await setup.bringToFront()
    // Everything the extension kept, not only the summary.
    const [worker] = context.serviceWorkers()
    const kept = await worker.evaluate(async () => JSON.stringify(await (globalThis as unknown as {
      chrome: { storage: { local: { get(): Promise<object> } } } }).chrome.storage.local.get()))
    expect(kept).toContain('invoice')
    for (const hidden of [secret, 'work.example', '1042', 'Ledger', 'Vendor', 'seed']) expect(kept).not.toContain(hidden)

    await setup.getByRole('button', { name: 'Delete and record a new session' }).click()
    await setup.getByRole('button', { name: 'Permanently delete this session' }).click()
    await expect(step(setup)).toHaveText('Agree and start')
    expect(await worker.evaluate(async () => Object.keys(await (globalThis as unknown as {
      chrome: { storage: { local: { get(): Promise<object> } } } }).chrome.storage.local.get()))).toEqual([])
  })

  test('A tab can be skipped, and a found pattern becomes a request to review', async () => {
    test.setTimeout(120000)
    const setup = await context.newPage()
    await setup.goto('/?view=mirror-setup&lang=vi')
    await setup.getByRole('button', { name: 'Bỏ qua bước này' }).click()
    await setup.getByRole('button', { name: 'Đồng ý và bắt đầu ghi' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror đang ghi')
    const invoice = await context.newPage(), ledger = await context.newPage()
    await invoice.goto(work + '/invoice')
    await ledger.goto(work + '/ledger')
    for (let i = 0; i < 2; i++) {
      await invoice.bringToFront()
      await expect(label(invoice)).toHaveCount(1)
      await invoice.locator('#v').selectText()
      await invoice.keyboard.press('ControlOrMeta+c')
      await invoice.waitForTimeout(600)
      await ledger.bringToFront()
      await expect(label(ledger)).toHaveCount(1)
      await ledger.locator('#n').click()
      await ledger.keyboard.press('ControlOrMeta+v')
      await ledger.waitForTimeout(600)
    }
    // The label sits in a closed shadow root, at a fixed corner.
    await ledger.mouse.click(1280 - 60, 860 - 26)
    await expect(label(ledger)).toHaveCount(0)
    await invoice.bringToFront()
    await ledger.bringToFront()
    await ledger.waitForTimeout(1200)
    await expect(label(ledger)).toHaveCount(0)

    await setup.bringToFront()
    await setup.getByRole('button', { name: 'Tạo agent từ việc này' }).click({ timeout: 15000 })
    const brief = setup.getByLabel('Xem và sửa yêu cầu trước khi gửi sang Factory')
    await expect(brief).toHaveValue(/sao chép trong hóa đơn, rồi dán trong trang web/)
    await brief.fill('Tạo bảng theo dõi hóa đơn và chờ tôi duyệt.')
    await context.route('**/api/v1/studio/assist', route => route.abort())
    await setup.getByRole('button', { name: 'Mở trong Factory' }).click()
    await setup.waitForURL(/view=canvas&lang=vi&project=/, { waitUntil: 'commit' })
    await expect(setup.locator('.conversation')).toContainText('Tạo bảng theo dõi hóa đơn và chờ tôi duyệt.', { timeout: 30000 })
  })
})
