import { test, expect } from '@playwright/test'
import { login, shot } from './session'

test('Pixel themes, selection, locale, mobile, profile and activity', async ({ page }) => {
  const pluginRequests: string[] = []
  await page.route(/office\/three|ThreeOffice/i, (route) => {
    pluginRequests.push(route.request().resourceType())
    return route.abort()
  })
  await login(page)
  await expect(page.locator('.pixel canvas')).toBeVisible()
  const box = (await page.locator('.pixel canvas').boundingBox())!
  await page.mouse.click(box.x + (box.width * 9) / 40, box.y + (box.height * 165) / 405)
  await expect(page.locator('.left .agent[aria-pressed=true]')).toContainText('Cam')
  await page.locator('.placard').filter({hasText:'Cốm'}).press('Enter')
  await expect(page.locator('.left .agent[aria-pressed=true]')).toContainText('Cốm')
  const divider = page.getByRole('separator')
  await divider.press('ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow','360')
  await divider.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow','352')
  const nav = (name: string) => page.locator('nav').getByText(name, { exact: true }).click()
  await page.locator('.strip').getByText('View profile').click()
  await page.getByRole('button', { name: 'Skills' }).click()
  await expect(page.getByText('approval.read@1')).toBeVisible()
  await shot(page, 'profile')
  await page.keyboard.press('Escape')
  await expect(page.locator('.strip').getByText('View profile')).toBeFocused()
  await page.getByLabel('Message', { exact: true }).fill('Keep this line')
  const themes = ['Harbour Day', 'Neon Night', 'Jade Classic', 'Blueprint']
  for (const name of themes) {
    await nav('Settings')
    const saved = page.waitForResponse((r) => r.url().includes('/preferences') && r.status() === 200)
    await page.getByRole('button', { name, exact: true }).click()
    await saved
    await page.getByText('Back to office').click()
    await expect(page.locator('canvas')).toBeVisible()
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Keep this line')
    await shot(page, 'theme-' + name.toLowerCase().replace(' ', '-'))
  }
  for (let n = 0; n < 10; n++) {
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await expect(page.locator('canvas')).toHaveCount(0)
    await page.getByRole('button', { name: 'Pixel', exact: true }).click()
    await expect(page.locator('canvas')).toHaveCount(1)
  }
  await nav('Activity')
  await shot(page, 'activity')
  await nav('Office')
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [390, 844],
    [320, 710],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    await shot(page, 'screen-' + width)
  }
  await page.setViewportSize({ width: 1440, height: 832 })
  await nav('Settings')
  await page.locator('.settings select').selectOption('zh-Hant-HK')
  await page.getByText('返回辦公室').click()
  await expect(page.getByText('代理辦公室')).toBeVisible()
  await shot(page, 'zh-hant')
  await nav('設定')
  await page.locator('.settings select').selectOption('en-HK')
  await page.getByText('Back to office').click()
  await nav('Settings')
  await page.getByText('Harbour Day').click()
  await page.getByRole('checkbox').check()
  await page.getByText('Back to office').click()
  await page.getByRole('button',{name:'Focus desk'}).click()
  await page.getByRole('button',{name:'Fit',exact:true}).click()
  await page.setViewportSize({width:720,height:416})
  await shot(page, 'reflow-200')
  await page.getByRole('button',{name:'Ask assistant'}).click()
  await expect(page.getByLabel('Message',{exact:true})).toBeVisible()
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:1440,height:832})
  await nav('Settings')
  await page.getByRole('checkbox').uncheck()
  await page.getByText('Back to office').click()
  expect(pluginRequests).toEqual([])
})
