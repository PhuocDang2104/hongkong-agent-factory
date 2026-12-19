import { test, expect } from '@playwright/test'
import { writeFileSync, existsSync } from 'node:fs'
import { login, shot } from './session'
import { read, command } from './api'

test('two independent checkers, late document and one receipt', async ({ browser, page }) => {
  const other = await browser.newPage()
  const requested: string[] = []
  for (const p of [page, other]) {
    await p.route('**/office/three/**', (route) => {
      requested.push(route.request().url())
      return route.abort()
    })
  }
  await Promise.all([login(page), login(other, 'checker_2')])
  const run = (await read(page, '/runs')).at(-1).id
  const url = '/runs/' + run
  type Item = { case_ref: string; state: string; approval_id: string; version: number; receipt_id: string }
  const before = await read(page, url)
  const cases: Item[] = before.cases
  const mia = cases.find((c) => c.case_ref === 'TF-1041')!,
    leo = cases.find((c) => c.case_ref === 'TF-1044')!
  expect(mia.version).toBe(3)
  const old = await read(other, '/approvals/' + mia.approval_id)
  expect(old.can_decide).toBe(true)
  const draft = await read(page, '/approvals/' + leo.approval_id)
  expect(draft.body).toContain('INV-77')
  expect(draft.body).toContain('transport document')
  const pdf = await page.request.get('/api/v1/documents/' + draft.documents[0].id)
  expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF')
  await page.locator('nav').getByText('Review').click()
  await page.locator('.queue').filter({ hasText: 'TF-1041' }).click()
  await expect(page.getByText('Approve to test inbox')).toBeEnabled()
  await other.context().setOffline(true)
  await expect(other.locator('.connection')).toHaveText('Reconnecting', { timeout: 10000 })
  await shot(other, 'disconnected')
  writeFileSync('/evidence/late.trigger', 'trade_hk')
  await expect.poll(() => existsSync('/evidence/late.done'), { timeout: 30000 }).toBeTruthy()
  await expect(page.locator('.review')).toContainText('Draft blocked')
  await expect(page.locator('.review')).toContainText('v4')
  await expect(page.getByText('Approve to test inbox')).toHaveCount(0)
  await shot(page, 'mia-stale')
  await page.getByRole('button', { name: 'Open updated case' }).click()
  await expect(page.locator('.review h2')).toContainText('TF-1041 · v4')
  await expect(page.locator('.review')).toContainText('Review task')
  await shot(page, 'mia-updated')
  await other.context().setOffline(false)
  const stale = await command(other, '/approvals/' + mia.approval_id + '/decisions', {
    decision: 'approve',
    draft_hash: old.draft_hash,
  })
  expect(stale.status).toBe(409)
  expect(stale.body.code).toBe('STALE_CASE')
  const route = '/approvals/' + leo.approval_id + '/decisions'
  const data = { decision: 'approve', draft_hash: draft.draft_hash }
  await page.locator('.queue').filter({ hasText: 'TF-1044' }).click()
  await expect(page.getByText('Approve to test inbox')).toBeEnabled()
  await shot(page, 'leo-ready')
  const results = await Promise.all([command(page, route, data), command(other, route, data)])
  expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  expect(results.find((r) => r.status === 409)!.body.code).toBe('ALREADY_DECIDED')
  const winner = results.findIndex((r) => r.status === 200),
    client = [page, other][winner]
  const receipt = results[winner].body.receipt_id
  expect(receipt).toBeTruthy()
  expect((await command(client, route, data, results[winner].key)).body.receipt_id).toBe(receipt)
  expect((await command(client, route, { ...data, reason: 'changed' }, results[winner].key)).body.code).toBe(
    'KEY_REUSED',
  )
  await expect(page.locator('.review')).toContainText('Receipt recorded')
  await page.reload()
  await page.getByRole('button', { name: 'Office', exact: true }).click()
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await expect(page.locator('.list-row:visible')).toHaveCount(5)
  await shot(page, 'report')
  const csv = await (await page.request.get('/api/v1' + url + '/report')).text()
  expect(csv.trim().split('\n')).toHaveLength(5)
  const final: Item[] = (await read(page, url)).cases
  expect(final.map((c) => c.state).sort()).toEqual(['RECEIPT', 'internal_task', 'review_task', 'review_task'])
  expect(requested).toEqual([])
  const maker = await browser.newPage()
  await login(maker, 'maker')
  const repeat = await command(maker, '/runs', {
    deployment_id: before.deployment_id,
    dataset_id: 'trade_hk',
  })
  expect(repeat.status).toBe(202)
  await expect
    .poll(
      async () =>
        ((await read(page, '/runs/' + repeat.body.run_id)).cases as Item[]).find(
          (c) => c.case_ref === leo.case_ref,
        )?.receipt_id,
      { timeout: 10000 },
    )
    .toBe(receipt)
  console.log(
    'Mia 409 STALE_CASE. Leo 200 + 409 ALREADY_DECIDED. Same key and same-day rerun return one receipt. CSV 4 rows.',
  )
  await other.close()
  await maker.close()
})
