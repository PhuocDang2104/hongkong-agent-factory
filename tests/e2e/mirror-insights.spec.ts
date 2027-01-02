import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { assessedBrief, shot, stubPipBuild } from './session'

test.use({ actionTimeout: 20000 })

const endpoint = '**/api/v1/studio/mirror'
const tab = (page: Page) => page.locator('.rail [data-page="Mirror"]')
const mirror = (page: Page) => page.locator('.mirror-insights')
const button = (page: Page, name: string) => mirror(page).getByRole('button', { name, exact: true })
const inbox = (page: Page) => page.locator('.pa-suggestions')
const pipNotice = (page: Page) => page.locator('.notification-row:has([data-status="pip"])')
const newDot = (page: Page) => page.locator('.pa-modes .pa-unread')
const railDot = (page: Page) => page.locator('.rail [data-page="Assistant"] .pa-unread')
const control = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const suggestion = {
  decision: 'create', action: 'extract', evidence: ['P1'], title: 'Invoice register',
  reason: 'Tired of retyping invoices? You moved them into the spreadsheet 3 times.',
  human: 'Check the amounts and approve each entry.',
  prompt: 'Build a table from the invoice text I supply.',
}
const response = { source: 'ai', model: 'test-model', suggestions: [suggestion] }
const pattern = { steps: ['invoice.copy', 'sheet.paste', 'sheet.save'], count: 3, cases: 2 }
const summary = {
  steps: 12, tabs: 2, errors: 0, sites: { invoice: 6, sheet: 6 }, apps: { excel: 8.5, zalo: 4 },
  switches: [{ between: ['excel', 'zalo'], count: 9 }],
}

test.beforeEach(async ({ page }, info) => {
  // Keep layout tests independent of the model. Live integration always uses the real compiler.
  if (!info.title.includes('@integration')) {
    await page.route('**/api/pa/learn/recommendation', route => route.fulfill({json:{supported:true}}))
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
  await page.route('https://accounts.google.com/**', route => route.abort())
  await page.route('**/api/v1/studio/assist', route => route.abort())
})

async function signIn(page: Page) {
  await page.goto('/login?lang=en')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=(?:agents|mirror-setup)/, { waitUntil: 'commit' })
  if (new URL(page.url()).searchParams.get('view')==='mirror-setup') await page.goto('/?view=agents&lang=en')
}

// A synthetic extension reply, including extra local fields that must not cross the network.
async function extension(page: Page, legacy = false) {
  await page.addInitScript(({ legacy, summary, pattern }) => {
    const started = Date.now() - 900000, ended = Date.now() - 1000
    const report = {
      ...summary, started, ended, schema: 'atoms.mirror/1',
      patterns: [legacy ? pattern : { ...pattern, fields: ['vendor', 'amount'] }],
      ...(!legacy && { recent: ['invoice.open', 'invoice.copy', 'sheet.paste', 'sheet.save'] }),
      localOnly: 'synthetic private note',
    }
    const chrome = (window as Window & { chrome?: object }).chrome ??= {}
    let cleared = false
    window.addEventListener('mirror-test-clear', () => { cleared = true })
    Object.defineProperty(chrome, 'runtime', { configurable: true, value: {
      sendMessage(id: string, message: { op: string }, reply: (answer: object) => void) {
        if (id !== 'fgnbaomkdnpnegbgfhponmahkmgcdpjh' || !['status', 'report'].includes(message.op)) return reply({ failed: true })
        const base = { version: legacy ? '1.0.0' : '1.1.0', module: 'ready', connected: false }
        reply(cleared ? { ...base, state: 'idle', steps: 0, report: null }
          : { ...base, state: 'stopped', started, ended, steps: summary.steps, report: message.op === 'report' ? report : undefined })
      },
    } })
  }, { legacy, summary, pattern })
}

test('Assistant opens the sample directly without analyzing or sending anything', async ({ page }) => {
  const calls: string[] = []
  page.on('request', r => { if (r.method() === 'POST') calls.push(r.url()) })
  await page.goto('/?view=mirror&sample=1&lang=en')
  await expect(page).toHaveURL(/view=pa/)
  await expect(page.locator('.pa-modes button')).toHaveText(['Write a Prompt', 'Proactive Suggestions'])
  await expect(tab(page)).toHaveCount(0)
  await expect(inbox(page).getByRole('article')).toHaveCount(2)
  await expect(inbox(page)).not.toContainText('HD-1042')
  await expect(inbox(page)).not.toContainText(/paste|before saving/i)
  for (const article of await inbox(page).getByRole('article').all()) {
    await expect(article.getByRole('button', { name: 'Review prompt', exact: true })).toBeEnabled()
  }
  await expect(control(page, 'Analyze with AI')).toHaveCount(0)
  await expect(page.locator('.pa-shell textarea')).toHaveCount(0)
  await control(page, 'Show example').first().press('Enter')
  await expect(inbox(page).locator('.pa-evidence:visible')).toContainText('Lan')
  await control(page, 'Show less').press('Enter')
  await expect(inbox(page).locator('.pa-evidence:visible')).toHaveCount(0)
  await control(page, 'Review prompt').first().click()
  const box = page.locator('#lr-message')
  for (const part of [/Zalo group/, /Tien_do_mua_sam.xlsx/, /Monitor new messages/, /Save the file automatically/, /column G/])
    await expect(box).toHaveValue(part)
  await expect(box).toHaveValue(/Zalo group, https:\/\/zalo\.example\//)
  await expect(box).toHaveValue(/Tien_do_mua_sam\.xlsx, https:\/\/excel\.example\//)
  await expect(box).toHaveValue(/Step 1\. Monitor new messages/)
  await expect(box).toHaveValue(/Step 6\. Save the file automatically/)
  await shot(page, 'proactive-prompt-en')
  await expect(page.locator('#lr-message')).not.toHaveValue(/paste/i)
  expect(calls.filter(url => /studio\/mirror|learn\/chat/.test(url))).toEqual([])
})

test('Built-in suggestions wait for each server check without probing the browser or sharing local recipes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('atomix.recipes.v1', JSON.stringify([{ name: 'Private cleanup', steps: [{ op: 'clean' }] }]))
    window.addEventListener('message', ({ data }) => {
      if (data?.channel === 'atoms.web.1' && ['inventory', 'capabilities'].includes(data.request?.op))
        sessionStorage.setItem('test.pip.probe', data.request.op)
    })
  })
  const chats: string[] = []
  await page.route('**/api/pa/learn/chat', route => {
    chats.push(route.request().url())
    return route.abort()
  })
  const checks: { method: string; body: { brief: string; description: string }; release: () => void }[] = []
  await page.route('**/api/pa/learn/recommendation', async route => {
    const request = route.request()
    await new Promise<void>(release => {
      checks.push({ method: request.method(), body: request.postDataJSON(), release })
    })
    await route.fulfill({ json: { supported: false, ask: true, reason: 'continuous' } })
  })
  await page.goto('/?view=pa&mode=suggestions&lang=en')
  const cards = inbox(page).getByRole('article')
  const titles = ['Procurement progress', 'Invoices to payment sheet']
  for (const [index, title] of titles.entries()) {
    await expect.poll(() => checks.length).toBe(index + 1)
    await expect(inbox(page)).toContainText('Checking available workflows')
    await expect(cards).toHaveCount(index)
    const { method, body, release } = checks[index]
    expect(method).toBe('POST')
    expect(body).not.toHaveProperty('device')
    expect(body).not.toHaveProperty('recipes')
    expect(body.description).toContain(title)
    expect(body.brief).toContain(title)
    expect(body.brief).toContain(index === 0 ? 'Step 1. Monitor new messages' : 'Step 1. Watch the source for new invoices')
    expect(body.brief).toContain('Step 6. Save')
    release()
    const card = inbox(page).getByRole('article', { name: 'Example — '+title, exact: true })
    await expect(card).toContainText('This request needs background monitoring.')
    await expect(card.getByRole('button', { name: 'Review prompt' })).toBeEnabled()
  }
  await expect(cards).toHaveCount(2)
  await expect(control(page, 'Automate this task')).toHaveCount(0)
  await expect(inbox(page)).not.toContainText('Checking available workflows')
  await control(page, 'Review prompt').last().click()
  await expect(page.locator('#lr-message')).toHaveValue(checks[1].body.brief)
  expect(await page.evaluate(() => sessionStorage.getItem('test.pip.probe'))).toBeNull()
  expect(checks).toHaveLength(2)
  expect(chats).toEqual([])
})

test('Withhold pending or unsupported suggestions, including the editable prompt', async ({ page }) => {
  let release!:()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  let checked=0
  await page.route('**/api/pa/learn/recommendation',async route=>{
    checked++
    await hold
    await route.fulfill({json:{supported:checked===2}})
  })
  await page.goto('/?view=mirror&sample=1&lang=en')
  await expect(inbox(page)).toContainText('Checking available workflows')
  await expect(inbox(page).getByRole('article')).toHaveCount(0)
  release()
  await expect(inbox(page).getByRole('article')).toHaveCount(1,{timeout:18000})
  expect(checked).toBe(2)
  await expect(inbox(page)).not.toContainText('Zalo')
  await control(page,'Review prompt').click()
  await expect(page.locator('#lr-message')).not.toHaveValue(/Zalo/)
})

test('Show a suggestion that still needs details and say that Pip will ask', async ({ page }) => {
  let checked = 0
  await page.route('**/api/pa/learn/recommendation', route => route.fulfill({ json: [
    { supported: false, ask: true, reason: 'details' }, { supported: false, ask: false, reason: 'unsafe' }][checked++] }))
  await page.goto('/?view=mirror&sample=1&lang=en')
  const offers = inbox(page).getByRole('article')
  await expect(offers).toHaveCount(1, { timeout: 18000 })
  await expect(offers).toContainText('Zalo')
  await expect(offers).toContainText('Pip will ask you for a few details before building this agent.')
  await expect.poll(() => checked).toBe(2)
  await expect(inbox(page)).not.toContainText('Checking available workflows')
  await expect(offers).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await control(page, 'Review prompt').click()
  await expect(page.locator('#lr-message')).toHaveValue(/Zalo/)
})

test('Viewing suggestions clears only the Pip notification and stays read after a reload', async ({ page }) => {
  page.on('requestfailed',r=>{if(r.resourceType()==='script')console.log('Module',r.url().split('/').at(-1),r.failure()?.errorText)})
  page.on('pageerror',error=>console.log('Render',error.message.slice(0,120)))
  await page.goto('/?view=agents&mode=2d&lang=en')
  await expect(railDot(page)).toBeInViewport({ ratio: 1 })
  await expect(control(page, 'Assistant')).toHaveAccessibleDescription('New suggestions')
  await control(page, 'Assistant').click()
  await expect(control(page, 'Write a Prompt')).toHaveAttribute('aria-pressed', 'true')
  await expect(railDot(page)).toBeVisible()
  await expect(newDot(page)).toBeVisible()
  await expect(control(page, 'Proactive Suggestions')).toHaveAccessibleDescription('New suggestions')
  const bell = control(page, 'Notifications')
  await bell.click()
  const notice = pipNotice(page)
  await expect(notice).toHaveAttribute('data-unread', 'true')
  await expect(notice).toContainText('2 new suggestions from Pip')
  const previous = await page.locator('.notification-row[data-unread=true]').count()
  await page.keyboard.press('Escape')
  await expect(newDot(page)).toBeVisible()
  await control(page, 'Proactive Suggestions').press('Enter')
  await expect(newDot(page)).toHaveCount(0)
  await expect(railDot(page)).toHaveCount(0)
  await control(page, 'Write a Prompt').click()
  await expect(newDot(page)).toHaveCount(0)
  await bell.click()
  await expect(notice).toHaveAttribute('data-unread', 'false')
  await expect(page.locator('.notification-row[data-unread=true]')).toHaveCount(previous - 1)
  await page.reload()
  await expect(control(page, 'Write a Prompt')).toBeVisible()
  await expect(newDot(page)).toHaveCount(0)
  await expect(railDot(page)).toHaveCount(0)
  await bell.click()
  await expect(notice).toHaveAttribute('data-unread', 'false')
})

test('A Pip notification opens the suggestions directly and Mark all read clears the dot', async ({ page }) => {
  await page.goto('/?view=agents&mode=2d&lang=vi')
  await control(page, 'Thông báo').click()
  const notice = pipNotice(page)
  await expect(notice).toContainText('Pip có 2 gợi ý mới cho bạn')
  await notice.click()
  await expect(control(page, 'Gợi ý chủ động')).toHaveAttribute('aria-pressed', 'true')
  await expect(railDot(page)).toHaveCount(0)
  await expect(inbox(page).getByRole('article')).toHaveCount(2)
  await expect(page.locator('.notification-list')).toHaveCount(0)
  await control(page, 'Nhập yêu cầu').click()
  await expect(newDot(page)).toHaveCount(0)
  await control(page, 'Thông báo').click()
  await expect(notice).toHaveAttribute('data-unread', 'false')

  // A different demo employee has their own notification history.
  await signIn(page)
  await page.goto('/?view=pa&lang=en')
  await page.setViewportSize({ width: 320, height: 724 })
  await expect(newDot(page)).toBeInViewport({ ratio: 1 })
  await expect(railDot(page)).toBeInViewport({ ratio: 1 })
  await control(page, 'Notifications').click()
  await expect(notice).toHaveAttribute('data-unread', 'true')
  await control(page, 'Mark all read').click()
  await expect(newDot(page)).toHaveCount(0)
  await expect(railDot(page)).toHaveCount(0)
  await expect(notice).toHaveAttribute('data-unread', 'false')
  await expect(page.locator('.notification-center > button i')).toHaveCount(0)
  await expect(control(page, 'Write a Prompt')).toHaveAttribute('aria-pressed', 'true')
})

test('Pip volunteers concrete examples and fills only the selected draft', async ({ page }) => {
  await signIn(page)
  const calls: string[] = []
  page.on('request', r => { if (r.method() === 'POST' && /studio\/mirror|learn\/chat/.test(r.url())) calls.push(r.url()) })
  await page.goto('/?view=agents&lang=vi&mode=2d')
  const assistant = page.locator('.rail [data-page="Assistant"]')
  const skills = page.locator('.rail [data-page="Skills/Tools"]')
  await expect(page.locator('.rail [data-page="Agents"] + [data-page="Assistant"] + [data-page="Skills/Tools"]')).toBeVisible()
  await assistant.click()
  await expect(page.locator('.pa-modes button')).toHaveText(['Nhập yêu cầu', 'Gợi ý chủ động'])
  await expect(tab(page)).toHaveCount(0)
  await expect(control(page, 'Nhập yêu cầu')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#lr-message')).toBeEditable()
  await control(page, 'Gợi ý chủ động').click()
  await skills.click()
  await expect(skills).toHaveAttribute('aria-current', 'page')
  await assistant.click()
  await expect(control(page, 'Nhập yêu cầu')).toHaveAttribute('aria-pressed', 'true')
  await control(page, 'Gợi ý chủ động').click()
  await expect(control(page, 'Gợi ý chủ động')).toHaveAttribute('aria-pressed', 'true')
  await expect(inbox(page)).toContainText('9 lần')
  await expect(inbox(page)).toContainText('Tien_do_mua_sam.xlsx')
  await expect(inbox(page)).toContainText('Mua sắm IT')
  await expect(inbox(page).getByRole('heading')).toHaveCount(3)
  await expect(inbox(page).locator('article > .wk-pip[data-motion="idle"]')).toHaveCount(3)
  await expect(control(page, 'Xem yêu cầu')).toHaveCount(3)
  await control(page, 'Xem ví dụ').nth(1).press('Enter')
  const example = inbox(page).locator('.pa-evidence:visible')
  await expect(example).toContainText('Đang chờ báo giá')
  await expect(example).toContainText('“Lan” vào cột G')
  await expect(inbox(page)).not.toContainText(/→|Phần bạn làm|Gợi ý theo quy tắc|Mirror|tự lưu/)
  await shot(page, 'proactive-example-vi')
  await control(page, 'Thu gọn').click()
  await control(page, 'Chế độ tối').click()
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(control(page, 'Gợi ý chủ động')).toBeInViewport({ ratio: 1 })
    await expect(control(page, 'Nhập yêu cầu')).toBeInViewport({ ratio: 1 })
    expect(await inbox(page).evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot(page, 'proactive-mobile-vi-' + width)
  }
  await control(page, 'Xem yêu cầu').last().click()
  const brief = page.locator('#lr-message')
  await expect(brief).toBeFocused()
  for (const part of [/Hoa_don_thang_12.xlsx/, /Theo_doi_thanh_toan.xlsx/, /hạn trả từ cột F sang cột E/, /tránh nhập trùng/])
    await expect(brief).toHaveValue(part)
  await expect(brief).toHaveValue(/Hoa_don_thang_12\.xlsx, https:\/\/excel\.example\//)
  await expect(brief).toHaveValue(/Theo_doi_thanh_toan\.xlsx, https:\/\/excel\.example\//)
  await expect(brief).toHaveValue(/Giữ số tiền ở cột D, không làm tròn hay đổi đơn vị/)
  await expect(brief).toHaveValue(/Bước 6\. Tự lưu các dòng đủ thông tin/)
  await expect(brief).not.toHaveValue(/dán|trước khi lưu|nhập tay|CSV/i)
  await shot(page, 'proactive-prompt-vi-320')
  await expect(brief).toHaveValue(/KHI CÓ VẤN ĐỀ/)
  await expect(page.locator('.pa-glide')).toHaveCount(1)
  expect(await page.locator('.pa-glide').evaluate(el => el.getAnimations().length)).toBe(0)
  await control(page, 'Gợi ý chủ động').click()
  await control(page, 'Xem yêu cầu').nth(1).click()
  await expect(brief).toHaveValue(/Mua sắm IT[\s\S]*Tien_do_mua_sam.xlsx/)
  await expect(brief).toHaveValue(/Ghi tiến độ vào cột F và tên người phụ trách vào cột G/)
  await expect(brief).toHaveValue(/Bước 6\. Tự lưu file/)
  await expect(brief).not.toHaveValue(/dán|trước khi lưu|nhập tay|CSV/i)
  await expect(brief).toHaveValue(/KHI CÓ VẤN ĐỀ/)
  expect(calls).toEqual([])
})

test('Pip reverses in flight without queuing transitions or losing a draft', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?view=pa&lang=en')
  await expect(control(page, 'Write a Prompt')).toHaveAttribute('aria-pressed', 'true')
  const text = 'Keep this across switches'
  await page.locator('#lr-message').fill(text)
  const bird = page.locator('.pa-glide .wk-pip')
  const original = await bird.elementHandle()
  const glide = page.locator('.pa-glide')
  const start = await glide.boundingBox()
  for (let i = 0; i < 9; i++) {
    await control(page, i % 2 ? 'Write a Prompt' : 'Proactive Suggestions').click()
    expect(await bird.evaluate((el, ref) => el === ref, original)).toBe(true)
    expect(await glide.evaluate(el => el.getAnimations().length)).toBeLessThanOrEqual(1)
  }
  await expect.poll(() => glide.evaluate(el => el.getAnimations().length)).toBe(0)
  expect((await glide.boundingBox())!.y).toBeLessThan(start!.y)
  await control(page, 'Write a Prompt').click()
  await expect(page.locator('#lr-message')).toHaveValue(text)
  await expect(page.locator('.pa-shell .wk-pip')).toHaveCount(1)
})

test('The sleeping Pip has room for all three Zs in both modes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?view=pa&lang=en')
  const sleeping = page.locator('.pa-glide [data-nap=sleep]')
  await expect(sleeping).toBeVisible({ timeout: 12000 })
  await sleeping.evaluate(el => Promise.all(el.getAnimations().filter(a =>
    a instanceof CSSAnimation && a.animationName === 'pa-settle').map(a => a.finished)))
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 724 : 844 })
    for (const name of ['Proactive Suggestions', 'Write a Prompt']) {
      await control(page, name).click()
      await expect.poll(() => page.locator('.pa-glide').evaluate(el => el.getAnimations().length)).toBe(0)
      const margins = await sleeping.evaluate(el => {
        const top = el.closest('.pa-desk')!.getBoundingClientRect().top
        return [...el.querySelectorAll('.pip-zzz path')].map(z => z.getBoundingClientRect().top - top)
      })
      expect(margins).toHaveLength(3)
      expect(Math.min(...margins)).toBeGreaterThan(2)
    }
  }
})

test('Mirror messages open an editable Pip prompt and send only the reviewed text', async ({ page }) => {
  await signIn(page)
  await extension(page)
  const calls: unknown[] = []
  const chat: unknown[] = []
  await page.route('**/api/pa/learn/chat', route => {
    const data = route.request().postDataJSON()
    chat.push(data)
    return route.fulfill({ json: { reply: 'Review your brief.', tools: [], memory: null, proposal: null,
      assessment: assessedBrief(), discovery: { stage: 'ready', brief: data.message, choices: [] } } })
  })
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({ json: { ...response, suggestions: [suggestion, {
      ...suggestion, title: 'Incomplete draft', evidence: ['S2'], prompt: '   ',
    }, {
      evidence: ['S1'], decision: 'wait', title: 'Check the app switches', reason: 'Switches alone do not prove a transfer.',
      human: 'Describe the task first.', prompt: '',
    }] } })
  })
  await page.goto('/?view=mirror&lang=en')
  await expect(mirror(page)).toContainText('Zalo')
  await expect(mirror(page)).toContainText('Excel')
  await expect(mirror(page)).toContainText(/invoices/i)
  await expect(mirror(page)).not.toContainText('synthetic private note')
  await button(page, 'Refresh').press('Enter')
  await shot(page, 'mirror-session-en')
  expect(calls).toHaveLength(0)
  await button(page, 'Analyze with AI').press('Enter')
  await expect(control(page, 'Proactive Suggestions')).toHaveAttribute('aria-pressed', 'true')
  await expect(inbox(page).getByRole('article')).toHaveCount(1)
  await expect(inbox(page)).toContainText('3 times')
  await expect(inbox(page)).not.toContainText('Incomplete draft')
  await expect(inbox(page)).not.toContainText('synthetic private note')
  await expect(inbox(page)).not.toContainText('.xlsx')
  const why = inbox(page).locator('.pa-why').first()
  await why.press('Enter')
  await expect(why).toHaveAttribute('aria-expanded', 'true')
  // The message is written by the server. The details show only what was counted.
  await expect(inbox(page).locator('.pa-bubble > p')).toHaveText([suggestion.reason, suggestion.human])
  await expect(inbox(page).locator('.pa-evidence:visible li')).toHaveText(['Copy in invoices', 'Paste in a spreadsheet', 'Save in a spreadsheet'])
  await expect(inbox(page).locator('.pa-evidence:visible')).toContainText('Fields: supplier, amount')
  await why.press('Enter')
  await expect(inbox(page).locator('.pa-evidence:visible')).toHaveCount(0)
  await expect(page.locator('.pa-shell textarea')).toHaveCount(0)
  await expect(control(page, 'Automate this task')).toHaveCount(1)
  await expect(tab(page)).toHaveCount(0)
  await expect(inbox(page).getByRole('article', { name: suggestion.title })).toBeVisible()
  await expect(inbox(page).getByRole('article', { name: 'Check the app switches' })).toHaveCount(0)
  expect(calls).toEqual([{ ...summary, lang: 'en', reviewed: true, turn: expect.any(Number), patterns: [{ ...pattern, fields: ['vendor', 'amount'] }] }])
  await shot(page, 'mirror-analysis-en')
  await control(page, 'Automate this task').press('Enter')
  const brief = page.locator('.pip-chat-compose textarea')
  await expect(brief).toBeFocused()
  await expect(brief).toHaveValue(suggestion.prompt)
  await expect(control(page, 'Write a Prompt')).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/view=pa/)
  await brief.fill(' ')
  await expect(control(page, 'Send')).toBeDisabled()
  const edited = 'Build an invoice tracker with amount and vendor columns.'
  await brief.fill(edited)
  await control(page, 'Proactive Suggestions').click()
  await expect(page.locator('.pip-chat-compose')).toHaveCount(0)
  await control(page, 'Write a Prompt').click()
  await expect(brief).toHaveValue(edited)
  expect(chat).toHaveLength(0)
  await shot(page, 'mirror-review-en')
  await stubPipBuild(page)
  await control(page, 'Send').press('Enter')
  await page.locator('.pa-continue').press('Enter')
  expect(chat).toMatchObject([{ message: edited, history: [] }])
  expect(JSON.stringify(chat)).not.toContain('synthetic private note')
  await page.waitForURL(/view=canvas.*project=/, { waitUntil: 'commit' })
  expect(decodeURIComponent(page.url())).not.toContain(edited)
  await expect(page.locator('.conversation')).toContainText(edited, { timeout: 30000 })
  await expect(page.locator('.conversation')).not.toContainText(suggestion.prompt)
})

test('A recorded task that needs details reaches Pip instead of disappearing', async ({ page }) => {
  await signIn(page)
  await extension(page)
  const briefs: string[] = []
  await page.route('**/api/pa/learn/recommendation', route => {
    briefs.push(route.request().postDataJSON().brief)
    return route.fulfill({ json: { supported: false, ask: true, reason: 'details' } })
  })
  await page.route(endpoint, route => route.fulfill({ json: { ...response, suggestions: [suggestion] } }))
  await page.goto('/?view=mirror&lang=vi')
  await button(page, 'Phân tích bằng AI').press('Enter')
  const offer = inbox(page).getByRole('article')
  await expect(offer).toHaveCount(1)
  await expect(offer).toContainText('Pip sẽ hỏi bạn thêm vài chi tiết trước khi tạo agent.')
  await expect(inbox(page)).not.toContainText('Đang kiểm tra')
  // The answer from the Mirror page is reused here. One suggestion is one check.
  expect(briefs).toEqual([suggestion.prompt])
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await shot(page, 'mirror-needs-details-' + width)
  }
  await control(page, 'Tự động hóa việc này').click()
  await expect(page.locator('#lr-message')).toHaveValue(/\S/)
})

test('A brief with whole links reaches Factory unchanged and fits the page', async ({ page }) => {
  await signIn(page)
  const book = 'https://docs.google.com/spreadsheets/d/1TargetFile/edit#gid=1874509233'
  const word = 'https://contoso.sharepoint.com/:w:/r/sites/Finance/_layouts/15/Doc.aspx?sourcedoc=%7B12345678-90AB-4CDE-8F01-23456789ABCD%7D&file=Theo%20doi.docx&action=default'
  const brief = `Read the waiting invoices in ${word}\nPrepare rows for ${book}.`
  await page.route('**/api/pa/learn/chat', route => route.fulfill({ json: { reply: 'Review your brief.', tools: [], memory: null,
    proposal: null, assessment: assessedBrief(), discovery: { stage: 'ready', brief, choices: [] } } }))
  const builds = await stubPipBuild(page)
  await page.goto('/?view=pa&lang=en')
  await page.locator('.pip-chat-compose textarea').fill(brief)
  await control(page, 'Send').press('Enter')
  const editor = page.getByLabel('Agent brief', { exact: true })
  await expect(editor).toHaveValue(brief)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.locator('.pa-continue').scrollIntoViewIfNeeded()
  await expect(page.locator('.pa-continue')).toBeInViewport({ ratio: 1 })
  await shot(page, 'mirror-links-mobile')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.pa-continue').press('Enter')
  await page.waitForURL(/view=canvas.*project=/, { waitUntil: 'commit' })
  await expect(page.locator('.conversation')).toContainText(book, { timeout: 30000 })
  expect(builds).toEqual([brief])
  expect(decodeURIComponent(page.url())).not.toContain('1874509233')
  await shot(page, 'mirror-links-canvas')
})

test('Mirror supports 1.0.0 and discards suggestions when the person deletes the session', async ({ page }) => {
  await signIn(page)
  await extension(page, true)
  const calls: unknown[] = []
  await page.route(endpoint, route => {
    calls.push(route.request().postDataJSON())
    return route.fulfill({ json: response })
  })
  await page.goto('/?view=mirror&lang=en')
  await expect(mirror(page)).toContainText(/invoices/i)
  await button(page, 'Analyze with AI').click()
  await expect(inbox(page).getByRole('article', {name: suggestion.title})).toBeVisible()
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ ...summary, patterns: [pattern] })
  await page.evaluate(() => {
    window.dispatchEvent(new Event('mirror-test-clear'))
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(inbox(page).getByRole('article')).toHaveCount(0)
  await expect(control(page, 'Automate this task')).toHaveCount(0)
  await expect(inbox(page)).not.toContainText('.xlsx')
  expect(calls).toHaveLength(1)
})

// Explicit opt-in only. The default suite never invokes a real model.
test('Mirror words the same tasks differently after each reload @integration', async ({ page }) => {
  const source = process.env.MIRROR_CHECK
  test.skip(source !== 'rules' && source !== 'ai')
  test.setTimeout(100000)
  await signIn(page)
  const rounds: Record<string, string>[][] = []
  for (let round = 0; round < 3; round++) {
    await page.goto('/?view=mirror&lang=vi')
    await button(page, 'Xem dữ liệu mẫu').click()
    const pending = page.waitForResponse(r => r.url().endsWith('/api/v1/studio/mirror'), { timeout: 45000 })
    await button(page, 'Phân tích bằng AI').click()
    const data = await (await pending).json()
    expect(data.source).toBe(source)
    console.log('VOICE', round, JSON.stringify(data.suggestions.map((s: Record<string, string>) => [s.title, s.reason, s.human]), null, 1))
    rounds.push(data.suggestions)
  }
  for (const key of ['title', 'reason', 'human']) {
    const lines = rounds.flat().map(item => item[key])
    expect(new Set(lines).size, key).toBe(lines.length)
  }
})

test('Mirror sample reaches the authenticated Studio API @integration', async ({ page }) => {
  const source = process.env.MIRROR_CHECK
  test.skip(source !== 'rules' && source !== 'ai')
  page.on('response', async res => {
    if (res.url().endsWith('/learn/recommendation')) {
      const verdict = await res.json().catch(() => ({}))
      console.log('Mirror verification', res.status(), verdict.reason || verdict.detail || verdict.supported)
    }
  })
  await signIn(page)
  await page.goto('/?view=mirror&lang=vi')
  await button(page, 'Xem dữ liệu mẫu').click()
  const pending = page.waitForResponse(r => r.url().endsWith('/api/v1/studio/mirror'), { timeout: 45000 })
  await button(page, 'Phân tích bằng AI').click()
  const result = await pending
  expect(result.status()).toBe(200)
  const data = await result.json()
  const tasks = data.suggestions.filter((item: { decision: string; prompt: string }) => item.decision === 'create' && item.prompt.trim())
  expect(tasks.length).toBeGreaterThan(0)
  await expect(inbox(page).getByRole('article')).toHaveCount(tasks.length, {timeout: 125000})
  await expect(control(page, 'Xem yêu cầu')).toHaveCount(tasks.length)
  for (const task of tasks) {
    const example = task.action === 'extract' && task.evidence[0]
    const title = example === 'P1' ? 'Cập nhật tiến độ mua sắm' :
      example === 'P2' ? 'Nhập hóa đơn vào bảng thanh toán' : task.title
    await expect(inbox(page).getByRole('article', { name: 'Ví dụ — '+title, exact: true }).first()).toBeVisible()
  }
  await shot(page, 'mirror-' + source + '-response')
  expect(data.source).toBe(source)
  const recommended = tasks[0]
  await control(page, 'Xem yêu cầu').first().press('Enter')
  const brief = page.locator('.pip-chat-compose textarea')
  if (recommended.action === 'extract' && ['P1', 'P2'].includes(recommended.evidence[0])) {
    await expect(brief).toHaveValue(recommended.evidence[0] === 'P1'
      ? /Tien_do_mua_sam\.xlsx/ : /Hoa_don_thang_12\.xlsx[\s\S]*Theo_doi_thanh_toan\.xlsx/)
  } else await expect(brief).toHaveValue(recommended.prompt)
  await shot(page, 'mirror-' + source + '-brief')
  await expect(brief).toBeFocused()
  await expect(page.locator('.pip-chat-turn')).toHaveCount(0)
})

test('Invoice practice sheets are separate, usable and start without agent edits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?view=recorder&demo=incoming&lang=vi')
  await expect(page.locator('.br-cells')).toContainText('An Phát')
  const choose = page.getByRole('combobox', { name: 'Hóa đơn hiện tại' })
  await choose.focus()
  await choose.press('ArrowDown')
  await expect(page.locator('.br-cells')).toContainText('Minh Long')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await shot(page, 'incoming-mobile')
  await page.goto('/?view=recorder&demo=pending&lang=en')
  const vendor = page.getByRole('textbox', { name: 'C · Supplier' })
  await expect(vendor).toHaveValue('')
  await vendor.fill('Example')
  await vendor.press('Tab')
  await expect(page.getByRole('textbox', { name: 'D · Amount' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await shot(page, 'pending-mobile')
  await page.reload()
  await expect(vendor).toHaveValue('')
})
