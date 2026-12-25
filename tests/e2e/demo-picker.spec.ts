import { expect, test } from '@playwright/test'
import { shot } from './session'

test.use({ viewport: {width: 1440, height: 900}, launchOptions: {
  executablePath: process.env.PA_CHROME, headless: false, args: ['--disable-dev-shm-usage'],
} })

test('Demo picker shares the light Studio theme and restores keyboard focus', async ({page}) => {
  await page.goto('/?view=pa&lang=en')
  const trigger = page.getByRole('link', {name: 'Watch demo', exact: true})
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', {name: 'Choose a demo'})
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.pa-scenarios-head')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(dialog.locator('.pa-scenarios-head')).toHaveCSS('box-shadow', 'none')
  await expect(dialog.getByRole('heading')).toBeFocused()
  await expect(dialog).toHaveCSS('color-scheme', 'light')
  await shot(page, 'demo-picker-light')
  await page.keyboard.press('Tab')
  const close = dialog.getByRole('button', {name: 'Close'})
  await expect(close).toBeFocused()
  await expect(close).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('link', {name: 'Invoice reconciliation'})).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('link', {name: 'Supplier Status Tracker'})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('Demo picker fits a small dark screen and keeps the popup retry accessible', async ({page}) => {
  await page.setViewportSize({width: 320, height: 568})
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.addInitScript(() => {
    localStorage.setItem('atomix.theme', 'dark')
    window.open = () => null
  })
  await page.goto('/?view=recorder&lang=vi')
  const trigger = page.getByRole('link', {name: 'Xem demo', exact: true})
  await trigger.click()
  const chooser = page.getByRole('dialog', {name: 'Chọn demo', exact: true})
  await expect(chooser).toHaveCSS('color-scheme', 'dark')
  const supplier = chooser.getByRole('link', {name: 'Supplier Status Tracker'})
  await expect(supplier).toBeInViewport({ratio: 1})
  const spills = await chooser.evaluate(el=>el.scrollWidth > el.clientWidth)
  expect(spills).toBe(false)
  await shot(page, 'demo-picker-dark-mobile')
  await supplier.click()
  const blocked = page.getByRole('dialog', {name: 'Trình duyệt đã chặn tab mới'})
  await expect(blocked.getByRole('heading')).toBeFocused()
  await expect(blocked.getByRole('link', {name: 'Thử lại'})).toHaveAttribute('href', /demo=supplier/)
  await expect(blocked).toHaveCSS('color-scheme', 'dark')
  await shot(page, 'demo-picker-retry')
  await blocked.getByRole('button', {name: 'Hủy'}).click()
  await expect(blocked).toBeHidden()
  await trigger.click()
  await expect(chooser.getByRole('link')).toHaveCount(2)
})
