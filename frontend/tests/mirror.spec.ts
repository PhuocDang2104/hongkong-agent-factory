import { test, expect } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const sample = JSON.parse(readFileSync('src/features/studio/sample.json', 'utf8'))
const qa = process.env.QA_MIRROR ?? 'evidence/mirror'
mkdirSync(join(qa, 'evidence'), { recursive: true })
const api = 'http://127.0.0.1:4186'
test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== api) return route.abort()
    if (u.pathname === '/api/v1/office')
      return route.fulfill({
        json: { ...sample, schema_version: 1, now: Date.now() / 1000, started: Date.now() / 1000 - 94 },
      })
    if (u.pathname === '/api/auth/session') return route.fulfill({ json: { enabled: true, account: null } })
    return route.continue()
  })
})
for (const width of [1280, 390, 320])
  test('Review and reset at ' + width, async ({ page }) => {
    const vi = width !== 1280
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/?view=mirror' + (vi ? '&lang=vi' : ''))
    await expect(page.locator('.mir-brief h2')).toHaveText(
      vi ? 'Đối chiếu hóa đơn' : 'Invoice reconciliation',
    )
    const v = page.locator('video')
    if (process.env.VITE_MIRROR_MEDIA === '1')
      await expect(v).toHaveAttribute('src', vi ? '/mirror/vi.mp4' : '/mirror/en.mp4')
    else await expect(v).toHaveCount(0)
    await page.screenshot({ path: join(qa, 'evidence', width + '.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    const approve = page.locator('.mir-agree input')
    await expect(page.getByLabel('INV-3144')).toBeDisabled()
    await expect(page.locator('.mir-primary')).toBeDisabled()
    await approve.check()
    await page.getByLabel('INV-3141').uncheck()
    await expect(approve).not.toBeChecked()
    await page.getByLabel('INV-3142').uncheck()
    await expect(page.locator('.mir-primary')).toHaveCount(0)
    await page.locator('.mir-reset').click()
    await approve.check()
    await page
      .locator('.mir-langs button')
      .nth(vi ? 0 : 1)
      .click()
    await expect(approve).not.toBeChecked()
    await page.goto('/?view=canvas&lang=en')
    await expect(page.getByLabel('Message Query')).toBeAttached()
    const nav = page.locator('.mirror-nav')
    await expect(nav).toBeVisible()
    expect(
      await page.locator('.studio header').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2)
  })
test('Local report, approved design, editable Query and a real local tool', async ({ page }) => {
  const errors: string[] = [],
    requests: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?view=mirror')
  await expect(page.locator('.mir-primary')).toBeDisabled()
  page.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().includes('/api/')) requests.push(r.url())
  })
  const input = page.locator('input[type=file]')
  const upload = (value: string) =>
    input.setInputFiles({ name: 'summary.json', mimeType: 'application/json', buffer: Buffer.from(value) })
  for (const bad of ['bad', 'x'.repeat(132000), '{"state":"running"}']) {
    await upload(bad)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.locator('.mir-agree input')).toBeDisabled()
  }
  const report = JSON.parse(readFileSync('tests/fixtures/mirror-synthetic.json', 'utf8'))
  await upload(JSON.stringify({ ...report, secret: 'not-for-export' }))
  await expect(page.locator('.mir-task')).toHaveCount(1)
  await expect(page.locator('.mir-task')).toContainText('× 3')
  await page.locator('.mir-agree input').check()
  const download = page.waitForEvent('download')
  await page.locator('.mir-download').click()
  const receipt = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  expect(receipt.matches).toBe(3)
  expect(receipt.exceptions).toBe(1)
  expect(JSON.stringify(receipt)).not.toMatch(/not-for-export|12480000|INV-314|Vela|08:42/)
  expect(requests).toEqual([])
  await page.locator('.mir-primary').click()
  const message = page.getByLabel('Message Query')
  await expect(message).toHaveValue(receipt.request)
  await expect(page.locator('.conversation .bubble')).toHaveCount(0)
  await page.screenshot({ path: join(qa, 'evidence', 'draft.png') })
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.locator('.conversation')).toContainText('Local draft for human review')
  const button = page.locator('.side-tabs .download')
  await expect(button).toBeEnabled({ timeout: 35000 })
  const result = page.waitForEvent('download')
  await button.click()
  const tool = readFileSync(await (await result).path(), 'utf8')
  expect(tool).toContain('Invoice reconciliation')
  await page.route('**/local-tool', (r) => r.fulfill({ contentType: 'text/html', body: tool }))
  await page.goto('/local-tool')
  await page.locator('#editor input').nth(0).fill('SAMPLE')
  await page.locator('#editor input[type=number]').first().fill('12500')
  await page.locator('#editor input[type=number]').last().fill('12300')
  await expect(page.locator('#result')).toContainText('Difference · 200')
  await page.locator('#editor input[type=number]').last().fill('12500')
  await expect(page.locator('#result')).toContainText('Difference · 0')
  expect(errors).toEqual([])
})

test('A different report revokes keyboard approval before Query', async ({ page }) => {
  await page.goto('/?view=mirror&lang=vi')
  const consent = page.locator('.mir-agree input')
  const next = page.locator('.mir-primary')
  await consent.focus()
  await page.keyboard.press('Space')
  await expect(next).toBeEnabled()
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused()
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/mirror-synthetic.json')
  await expect(page.locator('.mir-task')).toHaveCount(1)
  await expect(consent).not.toBeChecked()
  await expect(next).toBeDisabled()
  await expect(page).toHaveURL(/view=mirror/)
})

test('Zalo desktop report to approved editable intake table', async ({ page }) => {
  await page.goto('/?view=mirror-setup&lang=vi')
  await page.getByRole('button', { name: 'Windows' }).click()
  await expect(page.getByText('Mirror.cmd', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'macOS' }).click()
  await expect(page.getByText('zsh Mirror.command')).toBeVisible()
  const pending = page.waitForEvent('download')
  await page.getByText(/Tải Mirror/).click()
  const zip = await pending
  expect(zip.suggestedFilename()).toBe('ATOMS-Mirror.zip')
  expect(readFileSync(await zip.path()).subarray(0, 2).toString()).toBe('PK')
  await page.locator('.ms-open').click()
  await expect(page.locator('.mir-primary')).toHaveCount(0)
  const file = page.locator('input[type=file]')
  const load = (matches:number) => file.setInputFiles({
    name: 'Mirror-summary.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({schema:'mirror.zalo-excel/1', state:'stopped', from:'17:00', to:'17:01',
      copies:3, rows:3, matches, secret:'never-transfer'}))
  })
  await load(1)
  await expect(page.locator('.mir-stats b').nth(2)).toHaveText('1')
  await expect(page.locator('.mir-primary')).toHaveCount(0)
  await load(3)
  await expect(page.locator('.mir-task')).toContainText('× 3')
  await expect(page.locator('.mir-primary')).toBeDisabled()
  await page.locator('.mir-agree input').check()
  await page.screenshot({path:join(qa,'evidence','zalo-review.png'),fullPage:true})
  await page.locator('.mir-primary').click()
  const draft = page.locator('textarea').filter({visible:true}).first()
  await expect(draft).toHaveValue(/Zalo to Excel intake/)
  await expect(draft).not.toHaveValue(/never-transfer/)
  await expect(page.locator('.conversation .bubble')).toHaveCount(0)
})
for (const width of [1440,390,320]) test('Landing to setup at '+width, async ({page})=>{
  await page.setViewportSize({width, height:width===320?690:844})
  await page.goto('/?lang=vi')
  if(width < 850) await page.locator('#menu-toggle').click({timeout:18000})
  const link = page.locator(width<850?'#directory .install-mirror':'header .install-mirror')
  await expect(link).toHaveText('Cài Mirror')
  await page.screenshot({path:join(qa,'evidence','landing-'+width+'.png')})
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.ms-get')).toBeVisible()
  for(const language of ['EN','VI']){
    await page.getByRole('button',{name:language,exact:true}).click()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.screenshot({path:join(qa,'evidence','setup-'+width+'-'+language+'.png'),fullPage:true})
  }
})
