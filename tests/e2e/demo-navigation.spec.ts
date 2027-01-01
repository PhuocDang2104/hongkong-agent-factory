import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { shot } from './session'

test.beforeEach(async ({page}) => {
  test.skip(process.env.ATOMS_PRIVATE === '1', 'Public demo')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
})

test('HK-05 the prefilled account is clearly marked until either credential changes', async ({page}) => {
  await page.goto('/login?lang=vi')
  const note = page.locator('.shared-account-note')
  const submit = page.locator('#sign-in [type=submit]')
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(submit).toHaveAccessibleName('Try the demo')
    await expect(note).toContainText('Demo account is ready.')
    await expect(note).toBeInViewport({ratio:1})
    await expect(submit).toBeInViewport({ratio:1})
    await shot(page, 'demo-login-' + width)
    for (const selector of ['#username', '#password']) {
      const input = page.locator(selector)
      await input.press('End')
      await input.press('x')
      await expect(submit).toHaveAccessibleName('Sign in')
      await expect(note).not.toContainText('Demo account is ready.')
      await expect(note).toContainText('Shared workspace. Use sample data only.')
      await input.press('Backspace')
      await expect(submit).toHaveAccessibleName('Try the demo')
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await submit.press('Enter')
  await page.waitForURL(/view=agents/, {waitUntil:'commit'})
})

test('HK-06 Archive opens Activity directly and keeps the 3D floor available', async ({page}) => {
  await page.goto('/?view=skills')
  const archive = page.locator('.rail [data-page="Archive"]')
  const activity = page.getByRole('button', { name:'Activity', exact:true })
  const history = page.locator('.run-history')
  await archive.press('Enter')
  await expect(history).toBeVisible()
  await expect(activity).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.world canvas')).toHaveCount(0)
  await page.reload()
  await expect(history).toBeVisible()
  await page.setViewportSize({ width:390, height:844 })
  await page.getByRole('button', {name:'Workers',exact:true}).click()
  await expect(history).toBeHidden()
  await archive.click()
  await expect(history.locator('h2')).toBeInViewport()
  await shot(page, 'archive-mobile')
  await page.setViewportSize({ width:1366, height:768 })
  await page.getByRole('button', {name:'Agentic Factory',exact:true}).press('Enter')
  await expect(page).toHaveURL(/view=archive&mode=3d/)
  await expect(page.locator('.world canvas')).toHaveAttribute('data-view','floor',{timeout:40000})
  await archive.press('Enter')
  await expect(history).toBeVisible()
  await expect(activity).toHaveAttribute('aria-pressed','true')
  await shot(page, 'archive-history')
})
