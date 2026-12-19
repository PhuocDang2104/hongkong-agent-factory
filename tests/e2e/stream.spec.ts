import { test, expect } from '@playwright/test'
import { command, read } from './api'
import { login } from './session'

test('expired cursor, session invalidation and isolated reconnection', async ({ page }) => {
  let subscriptions = 0
  page.on('request', (r) => {
    if (r.resourceType() === 'eventsource') subscriptions++
  })
  await login(page, 'checker_2')
  await expect.poll(() => subscriptions).toBe(1)
  const run = (await read(page, '/runs'))[0]
  const reset = await page.request.get('/api/v1/runs/' + run.id + '/events?after=-1', { timeout: 6000 })
  expect(reset.headers()['content-type']).toContain('text/event-stream')
  expect(await reset.text()).toContain('event: snapshot.required')
  await page.getByLabel('Message', { exact: true }).fill('Draft only for this login')
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await expect(page.locator('.list')).toBeVisible()
  await page.getByRole('button', { name: 'Pixel', exact: true }).click()
  await expect(page.locator('canvas')).toHaveCount(1)
  expect(subscriptions).toBe(1)
  expect((await command(page, '/session/logout', {})).status).toBe(200)
  await expect(page.getByRole('button', { name: /Sign in/ })).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.chat')).toHaveCount(0)
  await login(page, 'checker_2')
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('')
  await expect.poll(() => subscriptions).toBe(2)
  await page.getByLabel('Message', { exact: true }).fill('Discard on access loss')
  await page.route('**/api/v1/preferences', (route) =>
    route.fulfill({ status: 403, json: { code: 'ACCESS_REVOKED' } }),
  )
  const next = await page.locator('.list').count() ? 'Pixel' : 'List'
  await page.getByRole('button', { name: next, exact: true }).click()
  await expect(page.getByRole('button', { name: /Sign in/ })).toBeVisible()
  await expect(page.locator('.chat')).toHaveCount(0)
})
