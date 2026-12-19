import { expect, type Page } from '@playwright/test'
export async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  const output = process.env.ATOMIX_EVIDENCE ?? '/evidence'
  await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
}
export async function login(page: Page, actor = 'checker') {
  page.on('pageerror', (e) => console.error('PAGE_ERROR', e.message.slice(0, 100)))
  page.on('console', (e) => {
    if (e.type() === 'error') console.error('CONSOLE', e.text().slice(0, 110))
  })
  await page.goto('/')
  if (actor === 'checker') await shot(page, 'login')
  await page.getByRole('button', { name: /Sign in/ }).click()
  await page.getByRole('link', { name: actor, exact: true }).click({ timeout: 15000 })
  await expect(page.locator('.connection')).toContainText('Connected', { timeout: 15000 })
  await expect(page.locator('.scene,.list').first()).toBeVisible({ timeout: 15000 })
}
