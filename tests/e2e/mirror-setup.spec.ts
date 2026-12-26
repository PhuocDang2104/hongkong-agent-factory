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
const step = (page: Page) => page.locator('.setup-step h1')
const current = (page: Page) => page.locator('.setup-progress [aria-current=step]')
const coach = (page: Page, state: string) => page.locator(`.coach [data-state=${state}] h2`)
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test.describe('First visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('Sign-in opens the Mirror guide once and it can be skipped', async ({ page }) => {
    await signIn(page, 'vi')
    await page.waitForURL(guide, { waitUntil: 'commit' })
    // An example comes first. Nothing asks for an installation yet.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bạn cứ làm như mọi ngày, ATOMS học theo')
    await expect(page.locator('.story > li')).toHaveCount(3)
    await expect(page.locator('.setup-step, .setup-progress')).toHaveCount(0)
    // Someone who only came for the demo sees the way past this page without scrolling.
    await expect(page.locator('.setup-skip')).toContainText('Muốn vào demo nhanh?')
    await expect(page.getByRole('link', { name: 'Bỏ qua, vào demo' })).toBeInViewport({ ratio: 1 })
    await shot(page, 'mirror-intro-vi')
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await fits(page)).toBe(true)
      await expect(page.getByRole('link', { name: 'Bỏ qua, vào demo' })).toBeInViewport({ ratio: 1 })
      await shot(page, 'mirror-intro-vi-' + width)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.languages [data-lang=en]').press('Enter')
    await expect(page.getByRole('link', { name: 'Try it with sample data' })).toHaveAttribute('href', /view=mirror&sample=1/)
    await shot(page, 'mirror-intro-en')
    await page.getByRole('button', { name: 'Set up Mirror' }).press('Enter')
    await expect(step(page)).toHaveText('Install the Chrome extension')
    await expect(step(page)).toBeFocused()
    await expect(current(page)).toHaveText('1Chrome extension')
    await expect(page.getByText('Waiting for the extension')).toBeVisible()
    await shot(page, 'mirror-guide')
    await page.getByRole('link', { name: 'Skip to the demo' }).press('Enter')
    await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
    await signIn(page)
    await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
    await page.goto('/?view=settings&lang=en')
    await page.locator('.settings-row', { hasText: 'Mirror' }).getByRole('button', { name: 'Open' }).click()
    // Settings reopens the same page, with the example and the way back.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work as usual and let ATOMS learn it')
    await expect(page.locator('.setup-skip')).toHaveCount(0)
    await page.getByRole('link', { name: 'Back to Settings' }).press('Enter')
    await expect(page).toHaveURL(/view=settings/)
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
    await page.goto('/?view=mirror-setup&lang=en')
    await expect(step(page)).toHaveText('Install the Chrome extension')
    await expect(page.locator('.intro, .setup-skip')).toHaveCount(0)
    await page.locator('.languages [data-lang=vi]').press('Enter')
    await page.getByRole('link', { name: 'Quay lại Cài đặt' }).click()
    await expect(page).toHaveURL(/view=settings&lang=vi/)
    await expect(page.getByRole('heading', { name: 'Cài đặt', exact: true })).toBeVisible()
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

test('The landing page omits installation instructions and Mirror downloads remain available', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#faq')
  await expect(page.locator('#sovereignty + #faq h2')).toBeInViewport()
  await expect(page.locator('#mirror, #directory a[href="#mirror"], .mirror-go')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tiếng Việt' }).click()
  await expect(page.locator('#faq-title')).toHaveText('Câu hỏi thường gặp.')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 760 })
    expect(await fits(page)).toBe(true)
  }
  const zip = await request.get('/mirror/ATOMS-Mirror-Chrome.zip')
  expect(Object.keys(unzipSync(new Uint8Array(await zip.body())))).toContain('manifest.json')
  const windows = await (await request.get('/mirror/ATOMS-Mirror-Windows.cmd')).text()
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
    await expect(step(setup)).toHaveText('Do you use Excel, Word or Zalo on this computer?')
    await expect(setup.locator('.setup-progress li').first()).toHaveAttribute('data-state', 'done')
    await expect(setup.locator('.copy-text')).toHaveCount(0)
    await shot(setup, 'mirror-module-question')
    const invoice = await context.newPage(), ledger = await context.newPage()
    await ledger.goto(work + '/ledger')
    await invoice.goto(work + '/invoice')
    expect(await invoice.evaluate(() => typeof (window as { chrome?: { runtime?: unknown } }).chrome?.runtime)).toBe('undefined')
    await invoice.waitForTimeout(1500)
    await expect(label(invoice)).toHaveCount(0)

    await setup.bringToFront()
    await setup.getByRole('button', { name: 'No, skip this' }).click()
    await expect(step(setup)).toHaveText('Start your first session')
    await expect(setup.getByText('What you type, copy or read')).toBeVisible()
    await shot(setup, 'mirror-consent')
    await setup.getByRole('radio', { name: '1 hour' }).check({ force: true })
    await setup.getByRole('button', { name: 'Agree and start recording' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is learning')

    await expect(coach(setup, 'active')).toHaveText('Open a page you work in')
    await expect(setup.getByRole('link', { name: 'See suggestions' })).toHaveCount(0)
    await shot(setup, 'mirror-coach-start')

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
    await expect(coach(setup, 'done')).toHaveText(['Open a page you work in (done)', 'Do a familiar task at least twice (done)'])
    await expect(coach(setup, 'active')).toHaveText('See what Pip suggests')
    await expect(setup.getByRole('link', { name: 'See suggestions' })).toHaveAttribute('href', /view=mirror/)
    await shot(setup, 'mirror-recording')
    await setup.getByRole('button', { name: 'Pause' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is paused')
    await expect(label(ledger)).toHaveCount(0)
    await setup.getByRole('button', { name: 'Resume' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is learning')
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
    // Links stay in this browser. Page titles, record numbers and field labels are not kept at all.
    expect(kept).toContain('https://work.example/ledger')
    for (const hidden of [secret, '1042', 'Ledger', 'Vendor', 'seed']) expect(kept).not.toContain(hidden)

    await setup.getByRole('button', { name: 'Delete and record a new session' }).click()
    await setup.getByRole('button', { name: 'Permanently delete this session' }).click()
    await expect(step(setup)).toHaveText('Start your first session')
    expect(await worker.evaluate(async () => Object.keys(await (globalThis as unknown as {
      chrome: { storage: { local: { get(): Promise<object> } } } }).chrome.storage.local.get()))).toEqual([])
  })

  test('Links and file names reach the prompt only when the person asks for it', async () => {
    test.setTimeout(150000)
    const sheets = 'https://docs.google.com/spreadsheets/d/'
    const files = { source: ['1SourceFile', 'Hoa_don_thang_12'], target: ['1TargetFile', 'Theo_doi_thanh_toan'] }
    await context.route(sheets + '**', route => {
      const [, name] = Object.values(files).find(([id]) => route.request().url().includes(id))!
      return route.fulfill({ contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><title>${name} - Google Sheets</title><label>Cell <input id="c" value="${secret}"></label>` })
    })
    const setup = await context.newPage()
    await signIn(setup, 'vi')
    await setup.waitForURL(guide, { waitUntil: 'commit' })
    await setup.goto('/?view=mirror-setup&lang=vi')
    await setup.getByRole('button', { name: 'Không, bỏ qua' }).click()
    await expect(setup.getByText('Link trang, tên file bảng tính và tài liệu')).toBeVisible()
    await shot(setup, 'mirror-consent-links')
    await setup.getByRole('button', { name: 'Đồng ý và bắt đầu ghi' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror đang học')
    const source = await context.newPage(), target = await context.newPage()
    await source.goto(sheets + files.source[0] + '/edit?usp=sharing#gid=11')
    await target.goto(sheets + files.target[0] + '/edit#gid=22')
    for (let i = 0; i < 2; i++) {
      await source.bringToFront()
      await expect(label(source)).toHaveCount(1)
      await source.locator('#c').selectText()
      await source.keyboard.press('ControlOrMeta+c')
      await source.waitForTimeout(600)
      await target.bringToFront()
      await expect(label(target)).toHaveCount(1)
      await target.locator('#c').selectText()
      await target.keyboard.press('ControlOrMeta+v')
      await target.waitForTimeout(600)
    }
    await setup.bringToFront()
    await setup.getByRole('link', { name: 'Xem gợi ý', exact: true }).click({ timeout: 15000 })
    await setup.waitForURL(/view=mirror&lang=vi/, { waitUntil: 'commit' })
    const sent = setup.waitForRequest(r => r.url().endsWith('/api/v1/studio/mirror') && r.method() === 'POST')
    await setup.getByRole('button', { name: 'Phân tích bằng AI', exact: true }).click({ timeout: 30000 })
    const body = (await sent).postData()!
    expect(body).toContain('sheet.copy')
    for (const hidden of ['docs.google.com', '1SourceFile', 'Hoa_don', 'Theo_doi']) expect(body).not.toContain(hidden)
    const offer = setup.locator('.pa-suggestions').getByRole('article').first()
    await expect(offer).toBeVisible({ timeout: 45000 })
    for (const hidden of ['docs.google.com', 'Hoa_don', 'Theo_doi']) await expect(setup.locator('body')).not.toContainText(hidden)
    await shot(setup, 'mirror-links-offer')
    const later: string[] = []
    setup.on('request', r => { if ((r.postData() ?? '').includes('1SourceFile')) later.push(r.url()) })
    await offer.getByRole('button', { name: 'Tự động hóa việc này' }).click()
    const prompt = setup.locator('.sol-compose textarea')
    await expect(prompt).toHaveValue(new RegExp('Nguồn, link hoặc tên file ở bảng tính: “Hoa_don_thang_12”, ' + sheets + '1SourceFile/edit#gid=11\n'))
    await expect(prompt).toHaveValue(new RegExp('Nơi nhận kết quả, link hoặc tên file ở bảng tính: “Theo_doi_thanh_toan”, ' + sheets + '1TargetFile/edit#gid=22\n'))
    await expect(prompt).toHaveValue(/Các cột cần có: chưa có, hãy hỏi tôi/)
    await expect(prompt).not.toHaveValue(/usp=sharing|48\.200\.000/)
    await shot(setup, 'mirror-links-prompt')
    // Filling the box sends nothing by itself.
    await setup.waitForTimeout(2500)
    expect(later).toEqual([])
  })

  test('A tab can be skipped, and a found pattern leads to Pip with a ready prompt', async () => {
    test.setTimeout(120000)
    const setup = await context.newPage()
    await setup.goto('/?view=mirror-setup&lang=vi')
    await setup.getByRole('button', { name: 'Không, bỏ qua' }).click()
    await setup.getByRole('button', { name: 'Đồng ý và bắt đầu ghi' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror đang học')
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
    await setup.getByRole('link', { name: 'Xem gợi ý', exact: true }).click({ timeout: 15000 })
    await setup.waitForURL(/view=mirror&lang=vi/, { waitUntil: 'commit' })
    await expect(setup.locator('.mirror-insights')).toContainText(/hóa đơn/i, { timeout: 30000 })
  })
})
