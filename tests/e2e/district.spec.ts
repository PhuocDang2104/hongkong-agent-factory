import { test, expect } from '@playwright/test'

test('review the cutaway, main tower and streets', async ({ page }) => {
  test.setTimeout(200000)
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      const text = msg.text().slice(0, 1480)
      if (msg.type() === 'error') errors.push(text)
      if (errors.length < 4) console.log(text)
    }
  })
  page.on('pageerror', (error) => {
    console.log(error.message)
    errors.push(error.message)
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=building')
  const canvas = page.locator('.world canvas')
  const shot = async (name: string) => {
    await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 35000 })
    await page.screenshot({ path: '/evidence/vis-' + name + '.png' })
    console.log(
      name,
      'ready',
      await canvas.getAttribute('data-triangles'),
      await canvas.getAttribute('data-draws'),
    )
    expect(errors).toEqual([])
  }
  const go = (name: string) =>
    page.getByRole('button', { name, exact: true }).first().click({ timeout: 25000 })
  await go('Archive')
  await page.getByRole('button', { name: 'Agentic Factory', exact: true }).click()
  await shot('floor')
  await expect(canvas).toHaveAttribute('data-structure', 'section')
  await page.keyboard.press('Escape')
  await shot('street')
  await canvas.press('e')
  await canvas.press('e')
  await expect(canvas).toHaveAttribute('data-elevation', '159', { timeout: 35000 })
  await shot('height')
  await go('Archive')
  await page.getByRole('button', { name: 'Agentic Factory', exact: true }).click()
  await page.locator('.tag[data-anchor="engineering"]').click()
  await page.locator('.tag[data-anchor="mia"]').click()
  await shot('mia')
  await go('Close panel')
  await go('Dark mode')
  await shot('evening')
  await go('Light mode')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
})
