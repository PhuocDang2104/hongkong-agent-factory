import { expect, test } from '@playwright/test'
import { shot } from './session'

test('the lobby link holds the entrance, then returns to the whole tower', async ({ page }) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)) })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=lobby')
  const scene = page.locator('.world canvas')
  const settle = () => expect(scene).toHaveAttribute('data-settled', 'true', { timeout: 40000 })
  await expect(scene).toHaveAttribute('data-distance', '42', { timeout: 45000 })
  await settle()
  await shot(page, 'vnpt-entrance')
  for (const [width, height] of [[390, 844], [320, 690]]) {
    await page.setViewportSize({ width, height })
    await settle()
    const button = page.getByRole('button', { name: 'Tower', exact: true })
    await button.click({ trial: true })
    await page.locator('.assistant-float').click({ trial: true })
    const overlap = await button.evaluate(el => el.getBoundingClientRect().right >
      document.querySelector('.peek')!.getBoundingClientRect().left)
    expect(overlap).toBe(false)
    await shot(page, 'vnpt-entrance-' + width)
  }
  await page.setViewportSize({ width: 1440, height: 832 })
  await page.getByRole('button', { name: 'Tower', exact: true }).click()
  await expect(page).toHaveURL(/view=building/)
  await expect(scene).toHaveAttribute('data-structure', 'whole')
  await expect(scene).not.toHaveAttribute('data-distance', '42', { timeout: 30000 })
  await settle()
  await shot(page, 'vnpt-tower')
  await page.getByRole('button', { name: 'Lobby', exact: true }).click()
  await expect(scene).toHaveAttribute('data-distance', '42', { timeout: 30000 })
  expect(errors).toEqual([])
})
