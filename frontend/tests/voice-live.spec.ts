import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const sample = JSON.parse(readFileSync('src/features/studio/sample.json', 'utf8'))

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'http://127.0.0.1:4186' || route.request().method() !== 'GET') return route.abort()
    if (url.pathname === '/api/v1/office')
      return route.fulfill({ json: { ...sample, schema_version: 1, now: Date.now()/1000, started: Date.now()/1000 - 100 } })
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
    return route.continue()
  })
  await page.addInitScript(() => {
    const root = document.documentElement
    let count = 0
    const mark = (key: string, text: string) => (root ?? document.documentElement).setAttribute('data-' + key, text)
    class Input {
      lang = ''
      onresult?: (e: unknown) => void
      onerror?: (e: unknown) => void
      start() {
        mark('listens', String(++count))
        mark('lang-mic', this.lang)
        // Leave callbacks attached to exercise late arrivals after cancellation.
        window.addEventListener('mock-transcript', event => {
          const { text, final } = (event as CustomEvent).detail
          this.onresult?.({ results: [{ isFinal: final, 0: { transcript: text } }] })
        })
        window.addEventListener('mock-denied', () => this.onerror?.({ error: 'not-allowed' }))
      }
      abort() { mark('aborted', 'yes') }
    }
    class Output { constructor(public text: string) {} }
    Object.defineProperties(window, {
      SpeechRecognition: { configurable: true, value: Input },
      SpeechSynthesisUtterance: { configurable: true, value: Output },
      speechSynthesis: { configurable: true, value: {
        speak: (msg: { text: string; lang: string }) => {
          mark('spoken', msg.text)
          mark('lang-speaker', msg.lang)
        },
        cancel: () => mark('cancelled', 'yes'),
      } },
    })
  })
})

test('Vietnamese review is hands-free after opt-in, interruptible, and read only', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 })
  await page.goto('/?view=mirror&lang=vi')
  await page.getByText('Hỏi Mirror Live').click()
  const html = page.locator('html')
  const call = page.locator('.mirror-call')
  await expect(call).toBeVisible()
  expect(await call.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  expect(await html.getAttribute('data-listens')).toBeNull()
  await call.locator('.live-mic').click()
  await expect(html).toHaveAttribute('data-lang-mic', 'vi-VN')
  const say = (text: string, final: boolean) => page.evaluate(detail => {
    window.dispatchEvent(new CustomEvent('mock-transcript', { detail }))
  }, { text, final })
  await say('ngoại', false)
  await expect(call.locator('.live-caption')).toHaveText('ngoại')
  expect(await html.getAttribute('data-spoken')).toBeNull()
  await say('ngoại lệ', true)
  await expect(html).toHaveAttribute('data-spoken', /tín hiệu lỗi là 1/)
  await expect(html).toHaveAttribute('data-lang-speaker', 'vi-VN')
  await call.locator('.live-interrupt').click()
  await expect(html).toHaveAttribute('data-listens', '2')
  await say('Xác nhận và gửi', true)
  await expect(html).toHaveAttribute('data-spoken', /chỉ giải thích/)
  await page.keyboard.press('Escape')
  await expect(call).toHaveCount(0)
  await expect(page.locator('.mir-agree input')).not.toBeChecked()
  await expect(page.locator('.mir-primary')).toBeDisabled()
  await expect(page).toHaveURL(/view=mirror/)
})

test('dictation stays editable, live replies preserve unsent text and ignore late input', async ({ page }) => {
  await page.goto('/?view=canvas&lang=en')
  await page.locator('.assistant-float').click()
  const pane = page.locator('.personal-assistant')
  const draft = pane.locator('.pa-input')
  await draft.fill('Draft')
  await pane.getByRole('button', { name: 'Dictate', exact: true }).click()
  const say = (text: string) => page.evaluate(text => {
    window.dispatchEvent(new CustomEvent('mock-transcript', { detail: { text, final: true } }))
  }, text)
  await say('one')
  await expect(draft).toHaveValue('Draft one')
  await expect(pane.locator('.pa-turn')).toHaveCount(0)
  await pane.locator('.live-entry').click()
  await pane.locator('.live-mic').click()
  await expect(page.locator('html')).toHaveAttribute('data-listens', '2')
  await say('Call me Fox')
  await expect(pane.locator('.chat-reply')).toContainText('Fox')
  await pane.locator('.end-live').click()
  await say('Call me Bear')
  await expect(pane.locator('.pa-turn')).toHaveCount(1)
  await expect(draft).toHaveValue('Draft one')
  await expect(page.locator('html')).toHaveAttribute('data-cancelled', 'yes')
})

test('denying the mic leaves a working text conversation', async ({ page }) => {
  await page.goto('/?view=mirror&lang=en')
  await page.locator('.mir-talk').click()
  await page.locator('.live-mic').click()
  await expect(page.locator('html')).toHaveAttribute('data-listens', '1')
  await page.evaluate(() => { window.dispatchEvent(new Event('mock-denied')) })
  await expect(page.locator('.live-note')).toContainText('Microphone access is off')
  const message = page.getByRole('textbox', { name: 'Live message', exact: true })
  await message.fill('Why?')
  await message.press('Enter')
  await expect(page.locator('.chat-reply')).toContainText('3 matching runs')
})

test('Qwen uses only the current call and renders model output as plain text', async ({ page }) => {
  test.skip(process.env.VITE_ATOMS_QWEN_LIVE !== '1', 'Opt-in preview only')
  const requests: unknown[] = []
  await page.route('**/api/atoms/live', route => {
    requests.push(route.request().postDataJSON())
    return route.fulfill({ json: { reply: '<b>Sample reply</b>' } })
  })
  await page.goto('/?view=canvas&lang=en')
  await page.locator('.assistant-float').click()
  const pane = page.locator('.personal-assistant')
  await pane.locator('.pa-input').fill('Unsent draft')
  await pane.getByText('Qwen Live', { exact: true }).click()
  const message = pane.getByRole('textbox', { name: 'Live message', exact: true })
  await message.fill('Help with my demo')
  await message.press('Enter')
  await expect(pane.locator('.live-plain')).toHaveText('<b>Sample reply</b>')
  expect(requests).toEqual([{ language: 'en', turns: [{ role: 'user', content: 'Help with my demo' }] }])
  await pane.locator('.end-live').click()
  await expect(pane.locator('.pa-input')).toHaveValue('Unsent draft')
  await expect(pane.locator('.pa-turn')).toHaveCount(0)
})

test('hiding a live tab cancels listening and discards stale speech', async ({ page }) => {
  await page.goto('/?view=mirror&lang=en')
  await page.locator('.mir-talk').click()
  await page.locator('.live-mic').click()
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-listens', '1')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new CustomEvent('mock-transcript', { detail: { text: 'Late transcript', final: true } }))
  })
  await expect(html).toHaveAttribute('data-aborted', 'yes')
  await expect(page.locator('.live-mic')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.live-caption')).toHaveCount(0)
})
