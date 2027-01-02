import { expect, type Page, type Response } from '@playwright/test'
import { createHash } from 'node:crypto'
import { shot } from './session'

// Digests of Thái’s rendered Vietnamese prompts from b7ad2be, before any model sees them.
const examples = {
  progress: ['Cập nhật tiến độ mua sắm', 'f29db5436b5c11e7bdbeaa4ea101299a38edf6609882b0dfd489bca1bcb22578'],
  invoices: ['Nhập hóa đơn vào bảng thanh toán', 'be28c2a8bfa411bcd80da5b7a3d10de236e15ec6e64b1c8ad1a8e6aac923695e'],
}
export type Example = keyof typeof examples

// The background trigger is part of the requirement. A one-pass proposal needs separate consent.
export async function submitOriginal(page: Page, example: Example, label: string) {
  const [title, digest] = examples[example]
  const inbox = page.locator('.pa-suggestions')
  const box = page.locator('#lr-message')
  const checks: Response[] = []
  const sent: string[] = []
  const observe = (response: Response) => {
    if (response.url().endsWith('/learn/recommendation')) {
      checks.push(response)
      console.log(label, 'recommendation', response.status())
    }
    if (response.url().endsWith('/learn/chat')) sent.push(response.request().postDataJSON().message)
  }
  page.on('response', observe)
  try {
    await page.getByRole('button', { name: 'Gợi ý chủ động', exact: true }).click()
    const cards = inbox.getByRole('article').filter({ has: page.getByRole('heading', {
      name: /Cập nhật tiến độ mua sắm|Nhập hóa đơn vào bảng thanh toán/,
    }) })
    const retry = inbox.getByRole('button', { name: /Chưa kiểm tra được gợi ý/ })
    await expect(cards.nth(1).or(retry)).toBeVisible({ timeout: 135000 })
    await expect(retry).toHaveCount(0)
    await expect(cards).toHaveCount(2)
    const selected = cards.filter({ has: page.getByRole('heading', { name: title }) })
    await expect(selected.locator('.pa-ask')).toHaveCount(0)
    await shot(page, label + '-offers')
    await selected.getByRole('button', { name: 'Xem yêu cầu' }).click()
    const brief = await box.inputValue()
    expect(createHash('sha256').update(brief).digest('hex')).toBe(digest)
    expect(sent).toEqual([])
    const checked = checks.find(response => response.request().postDataJSON().brief === brief)
    expect(checked).toBeDefined()
    expect(await checked!.json()).toMatchObject({ supported: false, ask: true, reason: 'continuous' })
    const checkedBody = checked!.request().postDataJSON()
    if (label.startsWith('extension-')) {
      expect(checkedBody.device?.protocol).toBe(2)
      expect(checkedBody.input_reports).toBe(process.env.PA_SIGNED_MIRROR === '1')
    } else {
      expect(checkedBody.input_reports).toBe(label.startsWith('signed-'))
    }
    console.log(label, 'verified original', brief.length, digest, 'protocol', checkedBody.device?.protocol, 'reports', checkedBody.input_reports)
    await shot(page, label + '-draft')
    const reply = page.waitForResponse(r => r.url().endsWith('/learn/chat'), { timeout: 185000 })
    await box.press('Enter')
    const result = await reply
    expect(result.status()).toBe(200)
    expect(sent).toEqual([brief])
    const answer = await result.json()
    console.log(label, answer.discovery?.stage, answer.assessment?.blockers, answer.reply?.slice(0, 320), answer.discovery?.choices)
    expect(answer.discovery?.stage).toBe('clarify')
    expect(answer.discovery.brief).toBe('')
    expect(answer.assessment?.id).toBeUndefined()
    await expect(page.locator('.pa-continue')).toHaveCount(0)
    await expect(page.locator('.pip-chat-turn').last()).toContainText('theo dõi nền', { timeout: 30000 })
    await shot(page, label + '-clarify')
    return answer
  } finally {
    page.off('response', observe)
  }
}
