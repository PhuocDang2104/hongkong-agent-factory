import { test, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'
for (const mode of ['pixel', 'three']) {
  test('60s ' + mode + ' render benchmark', async ({ page }) => {
    test.setTimeout(145000)
    await page.setViewportSize({ width: 1920, height: 1080 })
    page.on('pageerror', (e) => console.error(e.message))
    page.on("console", msg=>{if(msg.type()==='info'||msg.type()==='error')console.log(msg.text().slice(0,75))})
    await page.goto('/bench.html?' + mode)
    await expect(page).toHaveTitle(/complete|failed/, { timeout: 120000 })
    expect(await page.title()).toBe('complete')
    const data = JSON.parse(await page.locator('body').innerText())
    expect(data.avatars).toBe(12)
    expect(data.events).toBe(600)
    console.log(data)
    writeFileSync('/evidence/benchmark-' + mode + '.txt', JSON.stringify(data, null, 2))
  })
}
