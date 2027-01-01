import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { shot } from './session'

const mesa = process.env.ATOMS_MESA === '1'
const guide = /view=mirror-setup&welcome=1/
const signIn = async (page: Page, lang = 'en') => {
  await page.goto('/login?lang=' + lang)
  await page.getByRole('button', { name: 'Try the demo', exact: true }).click()
}
const step = (page: Page) => page.locator('.setup-step h1')
const current = (page: Page) => page.locator('.setup-progress [aria-current=step]')
const coach = (page: Page, state: string) => page.locator(`.coach [data-state=${state}] h2`)
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test.describe('First visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('Someone already signed in still gets the guide from the landing page until it is finished', async ({ page }) => {
    await signIn(page, 'vi')
    await page.waitForURL(guide, { waitUntil: 'commit' })
    // Leave without skipping or installing, then come back through the front page.
    for (const lang of ['en', 'vi']) {
      await page.goto('/?lang=' + lang)
      const links = page.locator('a.try, a.agent-open')
      await expect(links.first()).toHaveAttribute('href', '/?view=mirror-setup&welcome=1')
      expect(new Set(await links.evaluateAll(all => all.map(a => a.getAttribute('href')))).size).toBe(1)
    }
    await page.locator('header a.try').click()
    await page.waitForURL(guide, { waitUntil: 'commit' })
    await page.getByRole('link', { name: 'Skip to the demo' }).press('Enter')
    await page.waitForURL(/view=agents&intro=1/, { waitUntil: 'commit' })
    await page.goto('/?lang=vi')
    await expect(page.locator('header a.try')).toHaveAttribute('href', '/?view=agents&intro=1')
  })

  test('Sign-in opens the Mirror guide once and it can be skipped', async ({ page }) => {
    await signIn(page, 'vi')
    await page.waitForURL(guide, { waitUntil: 'commit' })
    // An example comes first. Nothing asks for an installation yet.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work as usual and let ATOMS learn it')
    await expect(page.locator('.story > li')).toHaveCount(3)
    await expect(page.locator('.setup-step, .setup-progress')).toHaveCount(0)
    // Someone who only came for the demo sees the way past this page without scrolling.
    await expect(page.locator('.setup-skip')).toContainText('Here for a quick demo?')
    await expect(page.getByRole('link', { name: 'Skip to the demo' })).toBeInViewport({ ratio: 1 })
    await shot(page, 'mirror-intro-legacy')
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await fits(page)).toBe(true)
      await expect(page.getByRole('link', { name: 'Skip to the demo' })).toBeInViewport({ ratio: 1 })
      await shot(page, 'mirror-intro-legacy-' + width)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('[data-lang],.languages')).toHaveCount(0)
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
    await page.goto('/?view=mirror-setup&from=settings&lang=vi')
    await page.getByRole('link', { name: 'Back to Settings' }).click()
    await expect(page).toHaveURL(/view=settings$/)
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  })

  test('Going back returns to the first screen and never leaves the guide', async ({ page }) => {
    await signIn(page, 'vi')
    await page.waitForURL(guide, { waitUntil: 'commit' })
    const intro = 'Work as usual and let ATOMS learn it', heading = page.getByRole('heading', { level: 1 })
    const back = page.getByRole('button', { name: 'Previous step' })
    await expect(heading).toHaveText(intro)
    await expect(back).toHaveCount(0)
    // Once with the button, once with the browser's own.
    for (const leave of [() => back.press('Enter'), () => page.goBack()]) {
      await page.getByRole('button', { name: 'Set up Mirror' }).press('Enter')
      await expect(step(page)).toHaveText('Install the Chrome extension')
      await leave()
      await expect(heading).toHaveText(intro)
      await expect(heading).toBeFocused()
      await expect(page).toHaveURL(guide)
    }
    await page.getByRole('button', { name: 'Set up Mirror' }).press('Enter')
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await fits(page)).toBe(true)
      await expect(back).toBeVisible()
      await shot(page, 'mirror-back-en-' + width)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await back.press('Enter')
    // The sample and the way past the guide can be undone as well.
    for (const [name, opened] of [['Try it with sample data', /view=mirror&sample=1|mode=suggestions/], ['Skip to the demo', /view=agents&intro=1/]] as const) {
      await page.getByRole('link', { name }).press('Enter')
      await page.waitForURL(opened, { waitUntil: 'commit' })
      await page.goBack({ waitUntil: 'commit' })
      await expect(page).toHaveURL(guide)
      await expect(heading).toHaveText(intro)
    }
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

test.describe('With a simulated desktop module', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' })
  test('An installed module moves the guide on once and is still known after going back', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { chrome: object; installed: boolean }
      w.chrome ??= {}
      Object.defineProperty(w.chrome, 'runtime', { configurable: true, value: { sendMessage(_: string, m: { op: string }, reply: (a: object) => void) {
        // The extension only knows about the module right after looking for it.
        reply({ version: '9.0.0', state: 'idle', steps: 0, connected: false, module: !w.installed ? 'missing' : m.op === 'module' ? 'ready' : 'unknown' })
      } } })
    })
    await page.goto('/?view=mirror-setup&lang=en')
    const back = page.getByRole('button', { name: 'Previous step' })
    await page.getByRole('button', { name: 'Yes, add the module' }).click()
    await page.locator('.copy-text button').click()
    await expect(page.getByText('Waiting for the module')).toBeVisible()
    await back.click()
    await page.getByRole('button', { name: 'Yes, add the module' }).click()
    await page.evaluate(() => { (window as unknown as { installed: boolean }).installed = true })
    await expect(step(page)).toHaveText('Start your first session', { timeout: 15000 })
    await page.waitForTimeout(3500)
    await expect(page.locator('.setup-progress [data-state=done]')).toHaveCount(2)
    await back.click()
    await expect(step(page)).toHaveText('The desktop module is installed')
    await page.waitForTimeout(3500)
    await expect(step(page)).toHaveText('The desktop module is installed')
    await shot(page, 'mirror-back-module-installed')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(step(page)).toHaveText('Start your first session')
  })
})

test('The landing page omits installation instructions and Mirror downloads remain available', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#faq')
  await expect(page.locator('#sovereignty + #faq h2')).toBeInViewport()
  await expect(page.locator('#mirror, #directory a[href="#mirror"], .mirror-go')).toHaveCount(0)
  await expect(page.locator('[data-lang]')).toHaveCount(0)
  await expect(page.locator('#faq-title')).toHaveText('Frequently asked questions.')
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

  test('Every choice can be changed before the first session starts', async () => {
    const setup = await context.newPage()
    await setup.goto('/?view=mirror-setup&lang=en')
    const back = setup.getByRole('button', { name: 'Previous step' }), question = 'Do you use Excel, Word or Zalo on this computer?'
    await expect(step(setup)).toHaveText(question)
    // A finished step says so and waits for the person instead of jumping ahead again.
    await back.click()
    await expect(step(setup)).toHaveText('The Chrome extension is installed')
    await setup.waitForTimeout(3500)
    await expect(step(setup)).toHaveText('The Chrome extension is installed')
    await shot(setup, 'mirror-back-installed')
    await back.click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Work as usual and let ATOMS learn it')
    await setup.getByRole('button', { name: 'Set up Mirror' }).click()
    await expect(step(setup)).toHaveText(question)
    // Yes, then no.
    await setup.getByRole('button', { name: 'Yes, add the module' }).click()
    await expect(step(setup)).toHaveText('Add the desktop module')
    await shot(setup, 'mirror-back-module')
    await back.click()
    await expect(step(setup)).toHaveText(question)
    await setup.getByRole('button', { name: 'No, skip this' }).click()
    await expect(step(setup)).toHaveText('Start your first session')
    await setup.getByRole('radio', { name: '1 hour' }).check({ force: true })
    await shot(setup, 'mirror-back-start')
    await back.click()
    await expect(step(setup)).toHaveText(question)
    await setup.goForward()
    await expect(step(setup)).toHaveText('Start your first session')
    await expect(setup.getByRole('radio', { name: '1 hour' })).toBeChecked()
    await setup.goBack()
    await expect(step(setup)).toHaveText(question)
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
    // Links and field names stay in this browser. Page titles, record numbers and values are not kept at all.
    for (const part of ['https://work.example/ledger', 'Vendor', 'Note']) expect(kept).toContain(part)
    for (const hidden of [secret, '1042', 'Ledger', 'seed']) expect(kept).not.toContain(hidden)

    await setup.getByRole('button', { name: 'Delete and record a new session' }).click()
    await setup.getByRole('button', { name: 'Permanently delete this session' }).click()
    await expect(step(setup)).toHaveText('Start your first session')
    expect(await worker.evaluate(async () => Object.keys(await (globalThis as unknown as {
      chrome: { storage: { local: { get(): Promise<object> } } } }).chrome.storage.local.get()))).toEqual([])
  })

  test('The prompt tells the recorded routine with links, sheets and columns, only when the person asks', async () => {
    test.setTimeout(150000)
    const book = 'https://docs.google.com/spreadsheets/d/1SourceFile/edit#gid=11'
    const excel = 'https://contoso.sharepoint.com/:x:/r/Doc.aspx?sourcedoc=1TargetFile'
    // Both products draw their cells and name the selected one in a box. Excel does so inside a frame.
    // Excel does so up to a second after the click, so here a copy always comes before the box follows.
    const cells = (box: string, ids: string[], late = 0) => ids.map(id => `<input id="${id}" value="${secret}">`).join('')
      + `<script>addEventListener('focusin', e => { if (/^[A-Z]\\d+$/.test(e.target.id)) setTimeout(() => { document.getElementById('${box}').value = e.target.id }, ${late}) })</script>`
    const html = (body: string) => ({ contentType: 'text/html; charset=utf-8', body: '<!doctype html>' + body })
    await context.route('https://docs.google.com/**', route => route.fulfill(html('<title>Hoa_don_thang_12 - Google Sheets</title>'
      + '<input id="t-name-box"><div class="docs-sheet-active-tab"><span class="docs-sheet-tab-name">Đầu vào</span></div><button id="f">Filter</button>'
      + cells('t-name-box', ['B7', 'D7']))))
    await context.route('https://contoso.sharepoint.com/**', route => route.fulfill(html('<title>Theo_doi.xlsx</title>'
      + '<iframe name="wac" width="900" height="500"></iframe><script>setTimeout(() => { document.querySelector("iframe").src = "https://psg4-excel.officeapps.live.com/x/grid" }, 1500)</script>')))
    await context.route('https://psg4-excel.officeapps.live.com/**', route => route.fulfill(html('<title>Excel</title>'
      + '<input id="FormulaBar-NameBox-input" value="N6"><b role="tab" aria-selected="true" aria-label="Home">Home</b>'
      + '<b role="tab" aria-selected="true" aria-label="Worksheet Chờ duyệt">Chờ duyệt</b>' + cells('FormulaBar-NameBox-input', ['C4', 'E4'], 500))))
    const setup = await context.newPage()
    await signIn(setup, 'vi')
    await setup.waitForURL(guide, { waitUntil: 'commit' })
    await setup.goto('/?view=mirror-setup&lang=vi')
    await setup.getByRole('button', { name: 'No, skip this' }).click()
    await expect(setup.getByText('Page links and the names of files, sheets, columns and fields you use')).toBeVisible()
    await shot(setup, 'mirror-consent-links')
    await setup.getByRole('button', { name: 'Agree and start recording' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is learning')
    const source = await context.newPage(), target = await context.newPage()
    await source.goto(book.replace('#', '?usp=sharing#'))
    await target.goto(excel + '&wdSession=private')
    const grid = target.frameLocator('iframe')
    for (const tab of [source, target]) {
      await tab.bringToFront()
      await expect(label(tab)).toHaveCount(1)
    }
    await expect(grid.locator('html > div')).toHaveCount(1, { timeout: 12000 })
    for (let pass = 0; pass < 2; pass++) {
      await source.bringToFront()
      await source.locator('#f').click()
      await source.waitForTimeout(500)
      for (const [from, to] of [['#B7', '#C4'], ['#D7', '#E4']]) {
        await source.bringToFront()
        await source.locator(from).click()
        await source.locator(from).selectText()
        await source.keyboard.press('ControlOrMeta+c')
        await source.waitForTimeout(600)
        await target.bringToFront()
        await grid.locator(to).click()
        await grid.locator(to).selectText()
        await target.keyboard.press('ControlOrMeta+v')
        await target.waitForTimeout(900)
      }
    }
    await setup.bringToFront()
    await setup.getByRole('link', { name: 'See suggestions', exact: true }).click({ timeout: 15000 })
    await setup.waitForURL(/view=mirror$/, { waitUntil: 'commit' })
    const sent = setup.waitForRequest(r => r.url().endsWith('/api/v1/studio/mirror') && r.method() === 'POST')
    await setup.getByRole('button', { name: 'Analyze with AI', exact: true }).click({ timeout: 30000 })
    const body = (await sent).postData()!, names = ['docs.google.com', 'sharepoint', '1SourceFile', 'Hoa_don', 'Theo_doi', 'Chờ duyệt', 'Đầu vào']
    expect(body).toContain('sheet.copy')
    for (const hidden of names) expect(body).not.toContain(hidden)
    const offer = setup.locator('.pa-suggestions').getByRole('article').first()
    await expect(offer).toBeVisible({ timeout: 45000 })
    for (const hidden of names) await expect(setup.locator('body')).not.toContainText(hidden)
    await shot(setup, 'mirror-links-offer')
    const later: string[] = []
    setup.on('request', r => { if ((r.postData() ?? '').includes('1SourceFile')) later.push(r.url()) })
    await offer.getByRole('button', { name: 'Automate this task' }).click()
    const prompt = setup.locator('.pip-chat-compose textarea')
    await expect(prompt).toHaveValue(/One full pass/)
    const written = await prompt.inputValue()
    writeFileSync(join(process.env.ATOMIX_EVIDENCE ?? '/evidence', 'mirror-prompt.txt'), written)
    for (const part of [`Step 1. Go to “Hoa_don_thang_12”, sheet “Đầu vào”: ${book}\nStep 2. Filter the list.\nStep 3. Copy column B.\n`
      + `Step 4. Go to “Theo_doi.xlsx”, sheet “Chờ duyệt”: ${excel}\nStep 5. Paste into column C.\nStep 6. Back in “Hoa_don_thang_12”, sheet “Đầu vào”, copy column D.\n`
      + 'Step 7. Back in “Theo_doi.xlsx”, sheet “Chờ duyệt”, paste into column E.\n',
      `“Hoa_don_thang_12”, sheet “Đầu vào”, ${book}\n`, `“Theo_doi.xlsx”, sheet “Chờ duyệt”, ${excel}\n`,
      '  1) column B in the source → column C in the destination, 2 times\n  2) column D in the source → column E in the destination, 2 times\n',
      'column C from column B and column E from column D', 'I will paste it into column C and column E in “Theo_doi.xlsx”, sheet “Chờ duyệt” myself.', 'Mirror saw me filter the list'])
      expect(written).toContain(part)
    expect(written).not.toMatch(/usp=sharing|wdSession|48\.200\.000/)
    await shot(setup, 'mirror-links-prompt')
    // Filling the box sends nothing by itself.
    await setup.waitForTimeout(2500)
    expect(later).toEqual([])
  })

  test('A tab can be skipped, and a found pattern leads to Pip with a ready prompt', async () => {
    test.setTimeout(120000)
    const setup = await context.newPage()
    await setup.goto('/?view=mirror-setup&lang=vi')
    await setup.getByRole('button', { name: 'No, skip this' }).click()
    await setup.getByRole('button', { name: 'Agree and start recording' }).click()
    await expect(setup.getByRole('heading', { level: 1 })).toHaveText('Mirror is learning')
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
    await setup.getByRole('link', { name: 'See suggestions', exact: true }).click({ timeout: 15000 })
    await setup.waitForURL(/view=mirror$/, { waitUntil: 'commit' })
    await expect(setup.locator('.mirror-insights')).toContainText(/invoice/i, { timeout: 30000 })
  })
})
