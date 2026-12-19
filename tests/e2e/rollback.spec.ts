import { test, expect } from '@playwright/test'
import { login } from './session'
import { read } from './api'
test('private cutover restores identity, SSE and saved receipts', async ({ page }) => {
  await login(page)
  const list = await read(page, '/runs')
  const receipts = new Set<string>()
  for (const run of list) {
    const data = await read(page, '/runs/' + run.id)
    for (const c of data.cases) if (c.case_ref === 'TF-1044' && c.receipt_id) receipts.add(c.receipt_id)
  }
  expect(receipts.size).toBe(1)
  await page.reload()
  await expect(page.locator('.connection')).toHaveText('Connected')
})
