import { expect, test, type Page } from '@playwright/test'
import { shot } from './session'

async function employee(page: Page, vi = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login' + (vi ? '?lang=vi' : ''))
  await expect(page.locator('#username')).toHaveValue('an.tm@acb.example')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=building/)
  await page.goto('/?view=agents' + (vi ? '&lang=vi' : ''))
  await expect(page.locator('.agent-card')).toHaveCount(3)
}

test('Explain the current agent without editing it across Canvas, personal chat and Query', async ({page}) => {
  const faults: string[] = []
  page.on('pageerror', e=>faults.push(e.message))
  await employee(page)
  await page.locator('.agent-card .tool-info').first().click()
  const input = page.getByLabel('Edit workflow',{exact:true})
  const nodes = page.locator('.react-flow__node')
  await expect(nodes).toHaveCount(4)
  const prompt = 'explain this agent for me'
  await input.fill(prompt)
  await input.press('Enter')
  const reply = page.locator('.flow-exchange .chat-reply').last()
  await expect(reply.getByRole('heading')).toHaveText('Procurement review')
  await expect(reply.locator('table')).toContainText('Review queue')
  await expect(reply.locator('.katex-display')).toHaveCount(1)
  const figure = reply.locator('.reply-diagram')
  await figure.scrollIntoViewIfNeeded()
  await expect(figure.locator('.reply-preview img')).toBeVisible({timeout:15000})
  await figure.getByRole('button',{name:'Expand diagram'}).press('Enter')
  await expect(figure.getByRole('dialog')).toBeVisible()
  await figure.getByRole('button',{name:'Zoom in'}).click()
  await expect(figure.getByRole('dialog')).toContainText('150%')
  await page.keyboard.press('Escape')
  await expect(figure.getByRole('dialog')).toHaveCount(0)
  await expect(nodes).toHaveCount(4)
  await input.fill('Limit to 3')
  await input.press('Enter')
  await expect(nodes).toHaveCount(5)
  await page.getByRole('button',{name:'Chat with personal assistant'}).click()
  await page.locator('.pa-input').fill(prompt)
  await page.locator('.pa-input').press('Enter')
  await expect(page.locator('.pa-turn table')).toContainText('Input')
  await expect(page.locator('.pa-turn')).toContainText('Keep up to 3 rows')
  const follow = page.locator('.pa-follow')
  await follow.getByRole('button',{name:'Show steps'}).click()
  const lastTurn = page.locator('.pa-turn').last()
  await expect(lastTurn.locator('tbody tr')).toHaveCount(5)
  await follow.getByRole('button',{name:'Diagram'}).click()
  await lastTurn.locator('.reply-preview').click()
  await expect(lastTurn.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(lastTurn.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.pa-input')).toBeVisible()
  await follow.getByRole('button',{name:'Formula'}).click()
  await expect(lastTurn.locator('.katex-display')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.personal-assistant')).toHaveCount(0)
  await page.locator('.flow-upgrade').click()
  const query = page.getByLabel('Message Query')
  await query.fill('Giải thích agent này')
  await query.press('Enter')
  const response = page.locator('.bubble.query').last()
  await expect(response.locator('table')).toContainText('Đầu vào')
  await expect(response).toContainText('Giữ tối đa 3 dòng')
  await expect(page.locator('.bubble.you')).not.toContainText([prompt])
  await page.setViewportSize({width:390,height:844})
  const content = response.locator('.chat-reply')
  await expect.poll(()=>content.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true)
  await shot(page,'acb-chat-guide-mobile')
  expect(faults).toEqual([])
})

test('ACB public edition has only synthetic records, matching documents and a separate guest projection', async ({request}) => {
  const office = '/api/v1/office'
  expect((await (await request.get(office)).json()).bank).toBeUndefined()
  const { bank } = await (await request.get(office + '?workspace=acb')).json()
  expect(bank.requests).toHaveLength(16)
  expect(bank.policies).toHaveLength(12)
  expect(bank.services).toHaveLength(8)
  expect(bank.profile[0].platform).toBe('VNPT Cloud')
  for (const p of bank.policies) {
    for (const ext of ['pdf','docx']) {
      const file = await request.get('/api/v1/acb/documents/' + p.code + '.' + ext)
      expect(file.status()).toBe(200)
      expect((await file.body()).subarray(0,2).toString()).toBe(ext === 'pdf' ? '%P' : 'PK')
    }
  }
  expect((await request.get('/api/v1/acb/documents/ZZ-00.pdf')).status()).toBe(404)
})

test('ACB employee runs all three desks, reopens history and switches to guest', async ({page}) => {
  const faults: string[] = []
  page.on('pageerror', error => faults.push(error.message))
  await employee(page)
  const cards = page.locator('.agent-card')
  await expect(page.locator('.bank-toggle')).toContainText('Trần Minh An')
  await shot(page, 'acb-desks')
  const feeds: string[] = []
  page.on('response', r => {
    if (r.url().includes('/api/v1/acb/feeds/') && r.ok()) feeds.push(new URL(r.url()).pathname)
  })
  for (const [i, expected] of ['DC-04', '8/11', '7/10'].entries()) {
    const card = cards.nth(i)
    await card.locator('.agent-cta').click()
    await expect(card.locator('.agent-result')).toContainText(expected)
  }
  expect(feeds).toEqual(['/api/v1/acb/feeds/banking.rss', '/api/v1/acb/feeds/signals.html'])
  await expect(cards.nth(1).locator('.agent-result')).toContainText('NEWS-BANK-01')
  await expect(cards.nth(2).locator('.agent-result')).toContainText('NEWS-AI-01')
  await shot(page, 'acb-results')
  await page.reload()
  await expect(page.locator('.agent-time[aria-expanded]')).toHaveCount(3)
  await page.locator('.bank-toggle').press('Enter')
  await page.getByRole('searchbox', {name:'Search records'}).fill('NCC-02')
  await expect(page.locator('.bank-entry')).toHaveCount(1)
  await expect(page.locator('.bank-entry')).toContainText('Supplier checks')
  const download = page.waitForEvent('download')
  await page.getByLabel('NCC-02 docx').click()
  expect((await download).suggestedFilename()).toBe('NCC-02.docx')
  await page.locator('.bank-groups button').filter({hasText:'Requests'}).click()
  await page.getByRole('searchbox',{name:'Search records'}).fill('PR-26-008')
  await expect(page.locator('.bank-entry')).toContainText('240.000.001')
  await shot(page, 'acb-requests')
  await page.locator('.bank-toggle').click()
  await page.locator('.assistant-float').click()
  for (const [prompt, evidence] of [['PR-26-003','2/3 suppliers'], ['PO-008','Δ 1 VND'], ['RTO','S3'], ['batch','LO-2612-03'], ['P1','INC-001'], ['AI-08','AI Platform']]) {
    await page.locator('.pa-input').fill(prompt)
    await page.locator('.pa-input').press('Enter')
    await expect(page.locator('.pa-log')).toContainText(evidence)
  }
  await page.keyboard.press('Escape')
  await page.locator('.rail [aria-label="Log out"]').click()
  await page.waitForURL(/\/$/)
  await page.goto('/?view=agents')
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Industry Radar')
  await expect(page.locator('.bank-toggle')).toHaveCount(0)
  expect(faults).toEqual([])
})

test('ACB source failure retains the receipt and Retry scrapes the updated bulletin', async ({page}) => {
  await employee(page)
  const card = page.locator('.agent-card').last()
  const button = card.locator('.agent-cta')
  const receipt = card.locator('.agent-time')
  await button.click()
  await expect(receipt).toHaveAttribute('title', /7\/10/)
  const first = await receipt.getAttribute('title')
  await page.route('**/acb/feeds/signals.html', route => route.fulfill({status:503}), {times:1})
  await button.click()
  await expect(card.locator('.agent-result')).toContainText('Could not load the feed')
  expect(await receipt.getAttribute('title')).toBe(first)
  await page.route('**/acb/feeds/signals.html', route => route.fulfill({
    contentType:'text/html', body:'<article data-code="NEWS-AI-32" data-channel="X" data-visibility="public" data-authorized="true"><time datetime="2026-12-22"></time><h2>Agentic AI rollout</h2></article>',
  }), {times:1})
  await card.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(card.locator('.agent-result')).toContainText('NEWS-AI-32')
  await expect(card.locator('.agent-result')).toContainText('Agentic AI rollout')
})

test('ACB Canvas keeps agent controls visible in both languages', async ({ page }) => {
  await employee(page, true)
  await page.locator('button.tool-info').first().click()
  const toolbar = page.locator('.flow-bar')
  const actions = toolbar.locator('.flow-action')
  await expect(actions).toHaveText(['Quản lý agent', 'Áp dụng workflow', 'Thêm kỹ năng'])
  await toolbar.getByRole('button', { name: 'Áp dụng workflow' }).click()
  await expect(toolbar.locator('.flow-saved')).toHaveText('Đã áp dụng')
  await page.locator('button[data-lang="en"]').first().click()
  await toolbar.getByRole('button', { name: 'Use default' }).click()
  await expect(actions).toHaveText(['Manage agent', 'Apply workflow', 'Add skill'])
  for (const lang of ['en', 'vi']) {
    await page.locator('button[data-lang="' + lang + '"]').first().click()
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await expect.poll(() => toolbar.evaluate(bar =>
        bar.scrollWidth <= bar.clientWidth + 1 && bar.getBoundingClientRect().right <= innerWidth + 1)).toBe(true)
      await expect(actions.last()).toBeInViewport({ ratio: 0.99 })
    }
  }
  await expect(actions).toHaveText(['Quản lý agent', 'Áp dụng workflow', 'Thêm kỹ năng'])
})

test('ACB mobile Vietnamese policy search, run and table', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await employee(page,true)
  await page.locator('.bank-toggle').click()
  await page.getByRole('searchbox',{name:'Tìm hồ sơ'}).fill('doi chieu ba ben')
  await expect(page.locator('.bank-entry')).toContainText('DC-04')
  await shot(page,'acb-mobile')
  expect(await page.locator('.work-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.locator('.bank-toggle').click()
  await page.locator('.agent-cta').first().click()
  await expect(page.locator('.agent-result')).toContainText('hồ sơ cần xử lý')
  await page.locator('.agent-view-trigger').click()
  await page.getByRole('menuitemradio',{name:'Bảng'}).click()
  await expect(page.locator('.agent-table tbody tr')).toHaveCount(3)
})

test('ACB tech watch parses Atom and excludes unauthorised social posts', async ({page}) => {
  await employee(page)
  const card = page.locator('.agent-card').last()
  for (const [input,expected] of [
    ['<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>LLM evaluation</title><updated>2026-12-21T19:00:00Z</updated></entry></feed>', 'LLM evaluation'],
    ['<article data-visibility="public" data-channel="Facebook" data-authorized="true"><time datetime="2026-12-21"></time><h2>Agentic AI test</h2></article><article data-visibility="private"><h2>RAG closed</h2></article>', 'Agentic AI test'],
    [JSON.stringify([{channel:'X',date:'2026-12-20',text:'MCP lab',visibility:'public',authorized:true},
      {channel:'Facebook',date:'2026-12-20',text:'RAG closed',visibility:'private',authorized:true}]), 'MCP lab'],
  ]) {
    await card.locator('summary').click()
    await card.getByRole('button',{name:/Manage agent/}).click()
    const panel = page.locator('.desk-panel')
    await panel.getByRole('button',{name:'Configure',exact:true}).click()
    await panel.locator('textarea').fill(input)
    await panel.getByRole('button',{name:'Save configuration'}).click()
    await expect(panel.locator('.desk-summary')).toBeVisible()
    await panel.getByRole('button',{name:'Close panel'}).click()
    await expect(page).toHaveURL(/view=agents/)
    await expect(page.locator('.world canvas')).toHaveCount(0)
    await card.locator('.agent-cta').click()
    await expect(card.locator('.agent-result')).toContainText(expected)
    await expect(card.locator('.agent-result')).not.toContainText('RAG closed')
  }
})

test('ACB agent graph links policies and a fresh Query can build an incident desk', async ({page}) => {
  await employee(page)
  await page.locator('.agent-view-trigger').click()
  await page.getByRole('menuitemradio',{name:'Graph'}).click()
  await expect(page.locator('[data-node^="Source:"]')).toHaveCount(6)
  await page.locator('[data-node="Source:DC-04"]').press('Enter')
  await expect(page.locator('.kg-view')).toContainText('Match the order')
  await shot(page,'acb-graph')
  await page.locator('.new-agent').click()
  const query = page.getByLabel('Message Query')
  await query.fill('Create an agent to review P1 incidents')
  await query.press('Enter')
  await expect(page.locator('.side-tabs .download')).toBeEnabled({timeout:35000})
  await page.locator('.rail [data-page="Agents"]').click()
  const extra = page.locator('.agent-card').filter({hasText:'P1 incident review'})
  await extra.locator('.agent-cta').click()
  await expect(extra.locator('.agent-result')).toContainText('INC-001')
  await expect(extra.locator('.agent-result')).not.toContainText('INC-002')
})
