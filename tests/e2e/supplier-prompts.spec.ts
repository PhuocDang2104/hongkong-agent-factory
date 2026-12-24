import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { supplierCases } from '../../frontend/tests/supplier-cases'

test('Supplier Status Tracker · 50 offline fallback questions and edits in one isolated employee session', async ({page}) => {
  // This benchmark compares fixed strings. Live prose has a separate semantic smoke check.
  await page.route('**/studio/assist',route=>route.fulfill({json:{reply:null}}))
  test.setTimeout(180_000)
  const errors:string[] = []
  const actions:string[] = []
  page.on('pageerror', e=>errors.push(e.message))
  page.on('request', req=>{
    if (req.method()==='POST' && req.url().endsWith('/api/v1/studio/tracker')) {
      actions.push(req.postDataJSON().action)
    }
  })
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/login?lang=en')
  await expect(page.locator('#username')).toHaveValue('an.tm@acb.example')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=agents/, {waitUntil:'commit'})
  await page.goto('/?view=agents&mode=2d&lang=en')
  const card = page.locator('.agent-card').filter({hasText:'Supplier Status Tracker'})
  await card.locator('.tool-info').click()
  const editor = page.locator('.supplier-editor')
  await editor.locator('.flow-chat-toggle').click()
  const chat = page.locator('.query-body')
  const input = chat.getByLabel('Message Query')
  const replies = chat.locator('.bubble.query .chat-reply')
  await expect(input).toBeVisible()
  const cases:{id:string;group:string;ms:number;passed:boolean}[] = []
  for (const c of supplierCases) {
    await input.fill(c.prompt)
    const index = await replies.count()
    // Wait for each turn's own workspace write before sending the next prompt.
    // Rendering latency is sampled before waiting on the persistence assertion.
    const commit = page.waitForResponse(r => r.url().endsWith('/api/v1/studio/workspace') &&
      r.request().method()==='PUT' &&
      r.request().postDataJSON()?.items?.['session:acb-supplier']?.messages?.at(-2)?.text===c.prompt,
      {timeout:10_000})
    const start = performance.now()
    await input.press('Enter')
    const reply = replies.nth(index)
    await reply.waitFor({state:'visible',timeout:10_000})
    const text = (await reply.innerText()).replace(/\s+/g,' ')
    const ms = Number((performance.now()-start).toFixed(2))
    const saved = await commit
    const {items,runs} = saved.request().postDataJSON()
    const patch = items.supplierConfig
    const editOK = c.patch ? Object.entries(c.patch).every(([key,v])=>patch?.[key]===v) : patch===undefined
    const passed = text.toLowerCase().includes(c.en.toLowerCase()) &&
      !/(?:AR-|RK-|EM-)\d{4,}|@acb\.example|https?:\/\//i.test(text) &&
      saved.ok() && editOK && !runs.length && !actions.length
    cases.push({id:c.id,group:c.group,ms,passed})
    expect.soft(passed,c.id+' '+saved.status()+' '+JSON.stringify(patch)+' '+text).toBe(true)
    if (c.patch) {
      for (const key of ['mail','extract','gmail'] as const) {
        const value = c.patch[key]
        if (value !== undefined) await expect.soft(editor.locator('[data-node="'+key+'"]')).toHaveCount(value ? 1 : 0)
      }
    }
  }
  const count = cases.length
  const passed = cases.filter(c=>c.passed).length
  const p95ms = cases.map(c=>c.ms).sort((a,b)=>a-b)[Math.ceil(count*.95)-1]
  console.log('SUPPLIER_UI_BENCHMARK '+JSON.stringify({count,passed,p95ms,cases}))
  expect(count).toBe(50)
  expect(passed).toBe(count)
  expect(actions).toEqual([])
  expect(errors).toEqual([])
})
