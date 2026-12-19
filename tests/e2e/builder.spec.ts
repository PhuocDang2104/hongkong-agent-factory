import { writeFileSync, existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { login, shot } from './session'
import { command, read, waitForJob } from './api'

test('request, preview, test, deploy, retry overdue invoices', async ({ page }) => {
  await login(page, 'maker')
  await page.getByRole('button', { name: 'Builder', exact: true }).click()
  await page.getByLabel('Message', { exact: true }).fill('Create tasks for overdue invoices over 9 days')
  await page.getByLabel('Message', { exact: true }).press('Enter')
  await page.getByText(/invoices · Preview workflow/).click()
  await expect(page.getByText('Proposed change')).toBeVisible()
  const columns = await page.locator('.layout').evaluate((e) => getComputedStyle(e).gridTemplateColumns)
  expect(columns).toEqual('208px 816px 352px')
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
  await shot(page, 'builder-diff')
  await page.getByText('Apply to draft').click()
  await page.waitForURL(/builder\/[a-f0-9-]{36}/)
  await page.getByText('Test run', { exact: true }).click()
  await expect(page.getByText('day-9', { exact: true })).toBeVisible()
  await expect(page.getByText('day-10', { exact: true })).toBeVisible()
  await shot(page, 'builder-tested')
  await page.getByText('Deploy workflow', { exact: true }).click()
  await page.getByText('Run now', { exact: true }).click()
  await page.waitForURL(/runs\/[a-f0-9-]{36}/)
  const id = page.url().split('/').pop()
  await expect
    .poll(async () => (await read(page, '/runs/' + id)).cases.map((c: { state: string }) => c.state).sort())
    .toEqual(['SKIPPED', 'internal_task'])
  const data = await read(page, '/runs/' + id)
  expect(
    (await command(page, '/runs', { deployment_id: data.deployment_id, dataset_id: 'invoices' })).status,
  ).toBe(202)
})

test('loan template, layout, stale If-Match, test digest and grant', async ({ page, browser }) => {
  await login(page, 'maker')
  const c = await command(page, '/workflows', { template_id: 'loans', name: 'Loans QA' })
  const url = '/workflows/' + c.body.id
  const v = await read(page, url)
  const test = await command(page, url + '/tests', {})
  expect((await waitForJob(page, test.body.job_id)).passed).toBe(true)
  const saved = await command(
    page,
    url + '/draft',
    { graph: v.graph, base_version: 1, layout: { draft: { x: 35, y: 590 } } },
    undefined,
    1,
  )
  expect(saved.status).toBe(200)
  expect((await read(page, url)).report.passed).toBe(true)
  const deployed = await command(page, url + '/deploy', { version: 1, digest: v.digest })
  expect(deployed.status).toBe(200)
  const run = await command(page, '/runs', {
    deployment_id: deployed.body.deployment_id,
    dataset_id: 'loans',
  })
  expect(run.status).toBe(202)
  await expect
    .poll(
      async () =>
        (await read(page, '/runs/' + run.body.run_id)).cases.filter(
          (c: { approval_id: string }) => c.approval_id,
        ).length,
    )
    .toBe(2)
  const cases = (await read(page, '/runs/' + run.body.run_id)).cases
  const checker = await browser.newPage()
  await login(checker)
  for (const ref of ['LN-1041', 'LN-1044']) {
    const id = cases.find((c: { case_ref: string }) => c.case_ref === ref).approval_id
    const item = await read(checker, '/approvals/' + id)
    if (ref === 'LN-1041') {
      writeFileSync('/evidence/loan.trigger', 'loans')
      await expect.poll(() => existsSync('/evidence/loan.done'), { timeout: 30000 }).toBeTruthy()
    }
    const act = await command(checker, '/approvals/' + id + '/decisions', {
      decision: 'approve',
      draft_hash: item.draft_hash,
    })
    expect(act.status).toBe(ref === 'LN-1041' ? 409 : 200)
  }
  v.graph.nodes.find((n: { id: string }) => n.id === 'verify').config.required = ['statement']
  const changes = { base_version: 1, graph: v.graph, layout: {} }
  expect((await command(page, url + '/draft', changes, undefined, 1)).status).toBe(200)
  expect((await command(page, url + '/draft', changes, undefined, 1)).status).toBe(412)
  const fresh = await read(page, url)
  expect((await command(page, url + '/deploy', { version: 2, digest: fresh.digest })).body.code).toBe(
    'RETEST_REQUIRED',
  )
  const agent = await command(page, '/agents', { name: 'Aster', desk_id: 'desk.bong' })
  const offer = (await read(page, '/agents/' + agent.body.id)).offer
  const path = '/offers/' + offer.id + '/decisions'
  expect((await command(page, path, { decision: 'approve', hours: 1 })).status).toBe(403)
  const owner = await browser.newPage()
  await login(owner, 'data_owner')
  await owner.locator('.left .agent').filter({ hasText: 'Aster' }).click()
  await owner.locator('.strip').getByText('View profile').click()
  await owner.getByRole('button', { name: 'Access', exact: true }).click()
  await expect(owner.getByRole('button', { name: 'Grant access' })).toBeVisible()
  await shot(owner, 'offer')
  expect((await command(owner, path, { decision: 'approve', hours: 1 })).body.status).toBe('ACTIVE')
  expect((await command(owner, path, { decision: 'revoke' })).body.status).toBe('REVOKED')
  await checker.close()
  await owner.close()
})
test('insert case brief, preserve branches and test all four files', async ({ page }) => {
  await login(page, 'maker')
  await page.locator('nav').getByText('Builder', { exact: true }).click()
  await page.getByRole('button', { name: 'Import invoices', exact: true }).click()
  await page.waitForURL(/builder\/[a-f0-9-]{36}/)
  await page.locator('.react-flow__node').filter({ hasText: 'Draft' }).first().click()
  await page.getByRole('button', { name: /Add after/ }).click()
  await expect(page.locator('.react-flow__node').filter({ hasText: 'Case brief' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(/v2 · Draft/)).toBeVisible()
  await shot(page, 'trade-builder')
  await page.getByText('Test run', { exact: true }).click()
  await expect(page.getByText('Test on copies')).toBeVisible()
  await expect(page.locator('aside.right section')).toHaveCount(4)
})
