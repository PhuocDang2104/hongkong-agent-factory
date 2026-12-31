import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

// No real mic, cloud model calls, personal workspace or billing. Only use the synthetic account.
test.use({ launchOptions: { headless: true, args: [
  '--disable-webgl', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
  '--autoplay-policy=no-user-gesture-required',
] } })

test('one Qwen voice turn reaches Pip once and reads the validated reply', async ({ page }) => {
  const question = 'What are the inputs for this agent?'
  const reply = 'This workflow combines four supplier sources.'
  const requests: string[] = []
  const readings: string[] = []
  let heard = false
  let playback = false
  const ticket = 's'.repeat(43)
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox': randomUUID()})
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/v1/studio/models', route => route.fulfill({
    json: { qwen: true, live: 'qwen/qwen3.8-omni-flash-realtime' },
  }))
  await page.route('**/api/pa/learn/voice-ticket', route => {
    expect(route.request().postDataJSON()).toEqual({
      consent: true, locale: 'en', source: 'tab', purpose: 'query',
    })
    return route.fulfill({ json: { ticket } })
  })
  await page.routeWebSocket('**/api/pa/learn/realtime', ws => {
    ws.onMessage(data => {
      if (typeof data === 'string') {
        expect(JSON.parse(data)).toEqual({ ticket })
        ws.send(JSON.stringify({ type: 'ready', model: 'qwen/qwen3.8-omni-flash-realtime' }))
      } else if (data.length && !heard) {
        heard = true
        ws.send(JSON.stringify({ type: 'speech', id: 'fixture' }))
        ws.send(JSON.stringify({ type: 'heard', id: 'fixture', text: question }))
      }
    })
  })
  await page.route('**/api/v1/studio/assist', route => {
    requests.push(route.request().postDataJSON().prompt)
    return route.fulfill({ json: { reply } })
  })
  await page.route('**/api/pa/learn/speak', route => {
    const body = route.request().postDataJSON()
    expect(body.consent).toBe(true)
    readings.push(body.text)
    // 100 ms of mono PCM silence, so playback exercises Blob URLs under the real media policy.
    const wav = Buffer.alloc(4844)
    Buffer.from('UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQAAAAA=', 'base64').copy(wav)
    wav.writeUInt32LE(wav.length - 8, 4)
    wav.writeUInt32LE(wav.length - 44, 40)
    return route.fulfill({ json: { audio: wav.toString('base64') } })
  })
  await page.exposeFunction('atomsTestPlayed', () => { playback = true })
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = async function () {
      await play.call(this)
      if (this.src.startsWith('blob:')) await (window as Window & { atomsTestPlayed(): Promise<void> }).atomsTestPlayed()
    }
  })
  await page.goto('/login?lang=en')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=(?:agents|mirror-setup)/, { waitUntil: 'commit' })
  await page.goto('/?view=agents&mode=2d&lang=en')
  await page.locator('.agent-card', { hasText: 'Supplier Status Tracker' }).locator('.tool-info').press('Enter')
  await page.locator('.flow-chat-toggle').press('Enter')
  await page.getByRole('button', { name: 'Chat Live', exact: true }).press('Enter')
  await expect(page.locator('.live-mic')).toBeEnabled()
  const unmute = page.getByRole('button', { name: 'Enable voice replies' })
  if (await unmute.count()) await unmute.click()
  await page.locator('.live-mic').click()
  await expect.poll(() => playback, { timeout: 20000 }).toBe(true)
  await page.locator('.live-mic').click()
  expect(heard).toBe(true)
  expect(requests).toEqual([question])
  expect(readings).toEqual([reply])
})
