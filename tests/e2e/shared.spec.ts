import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { newQuery, shot } from './session'

const path = '/api/v1/studio/'
const username = 'an.tm@acb.example'
const fields = {'X-Atoms-Client':'studio','X-Atoms-Account':username}
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})
const sandbox = () => ({'X-Atoms-Sandbox':randomUUID()})

test('Shared Studio authorizes each session, rejects stale writes and deduplicates run retries', async ({request}) => {
  const headers = {...fields,...sandbox()}
  const data = {username,password:'atoms-demo'}
  const url = path+'workspace'
  expect((await request.get(url,{headers})).status()).toBe(401)
  expect((await request.post(path+'login',{headers,data})).ok()).toBeTruthy()
  const desk = 'acb-sourcing'
  const change = {
    id:randomUUID(),base:0,items:{['session:'+desk]:{id:desk,messages:[],versions:[]},['desk:'+desk]:{
      settings:{action:'sourcing',keywords:'',source:'',next:'',frequency:'off',clock:'09:00'}, edit:0,due:0,seen:[],
    }},
    runs:[{desk,receipt:{at:Date.now(),version:1,trigger:'Canvas',action:'sourcing',summary:'Review',lines:['PR-26-001'],next:''}}],
  }
  const save = (value:unknown) => request.put(url,{headers,data:value})
  const replies = await Promise.all([save(change),save(change)])
  expect(replies.map(r=>r.status())).toEqual([200,200])
  expect((await save({...change,id:randomUUID()})).status()).toBe(409)
  expect((await save({...change,base:1})).status()).toBe(409)
  const state = await (await request.get(url,{headers})).json()
  // Older clients can still upload the retired seed. Only the audit trail should survive.
  expect(state.items['session:'+desk]).toBeUndefined()
  expect(state.items['desk:'+desk]).toBeUndefined()
  expect(state.history[desk]).toHaveLength(1)
  expect(state.version).toBe(1)
  expect((await request.get(url+'?since=1',{headers})).status()).toBe(204)
  expect((await request.get(url,{headers:{...headers,'X-Atoms-Account':'vy.lt@acb.example'}})).status()).toBe(401)
  expect((await request.post(path+'logout',{headers})).ok()).toBeTruthy()
  expect((await request.get(url,{headers})).status()).toBe(401)
})

test('Sign-in lasts after the tab closes and ends everywhere on sign-out',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,extraHTTPHeaders:sandbox(),reducedMotion:'reduce'})
  try {
    const first=await context.newPage()
    await first.goto('/login')
    await button(first,'Try the demo').click()
    await first.waitForURL(/view=agents/,{waitUntil:'commit'})
    const [cookie]=(await context.cookies()).filter(c=>c.name==='__Host-atoms-procurement')
    expect(cookie.expires-Date.now()/1000).toBeGreaterThan(29*86400)
    const second=await context.newPage()
    await first.close()
    await second.goto('/')
    await expect(second.locator('header .try')).toHaveAttribute('href','/?view=agents&intro=1')
    await second.goto('/?view=settings&lang=en')
    await expect(second.locator('.settings-account',{hasText:'Sign out'})).toBeVisible()
    // The browser's copy never replaces the cookie.
    await context.clearCookies()
    await second.reload()
    await second.waitForURL(/\/login\?role=procurement/)
    await second.goto('/?view=settings&lang=en')
    await expect(second.locator('.settings-account',{hasText:'Log in'})).toBeVisible()
    await second.goto('/login')
    await button(second,'Try the demo').click()
    await second.waitForURL(/view=agents/,{waitUntil:'commit'})
    await second.goto('/?view=settings&lang=en')
    await second.locator('.settings-account',{hasText:'Sign out'}).click()
    await second.waitForURL(url=>url.pathname==='/')
    const third=await context.newPage()
    await third.goto('/?view=settings&lang=en')
    await expect(third.locator('.settings-account',{hasText:'Log in'})).toBeVisible()
  } finally { await context.close() }
})

test('Two independent browsers share saved agents, Query, Canvas, settings and Activity',async({browser,baseURL})=>{
  test.setTimeout(150000)
  const options = {baseURL,extraHTTPHeaders:sandbox(),reducedMotion:'reduce' as const}
  const first = await browser.newContext(options)
  const second = await browser.newContext(options)
  const errors:string[]=[]
  const open = async (page: Page) => {
    page.on('pageerror',e=>errors.push(e.name))
    page.on('response',r=>{
      if (r.url().includes(path) && r.status()>=400 && r.status()!==409) errors.push(String(r.status()))
    })
    await page.goto('/login')
    await button(page,'Try the demo').click()
    await page.waitForURL(/view=agents/,{waitUntil:'commit'})
    await page.goto('/?view=agents&mode=2d')
    await expect(page.locator('.agent-card')).toHaveCount(3)
    await page.locator('.agent-card .tool-info').first().click()
    await button(page,'Workflow assistant').click()
    await expect(page.locator('.side-tabs .download,.query-body .desk-link')).toHaveCount(0)
    await expect(page.locator('.conversation')).not.toContainText('Query · v1')
  }
  try {
    const a=await first.newPage(), b=await second.newPage()
    await open(a)
    await open(b)
    const input=a.getByLabel('Message Query')
    await input.fill('Limit to 3')
    await input.press('Enter')
    await expect(b.locator('.bubble.you').last()).toContainText('Limit to 3',{timeout:16000})
    await expect(b.locator('.kind-limit')).toHaveCount(1)
    await shot(b,'shared-query')
    await button(b,'Activity panel').click()
    await expect(b.locator('.run-card')).toHaveCount(0)
    await button(a,'Close panel').click()
    await button(a,'Run').click()
    await expect(a.locator('.flow-items p')).toHaveCount(3)
    await expect(b.locator('.run-card')).toHaveCount(1,{timeout:16000})
    await b.locator('.run-card > summary').press('Enter')
    await expect(b.locator('.run-detail li')).toHaveCount(3)
    await expect(b.locator('.run-card time')).toHaveAttribute('datetime',/T/)
    await shot(b,'shared-activity')
    // Independent clicks must create two separate receipts even from the same base version.
    // Hold only the first write from each tab to force a race without mocking the API.
    let waiting = 0, release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    for (const tab of [a,b])
      await tab.route('**/api/v1/studio/workspace', async route => {
        if (++waiting === 2) release()
        await gate
        await route.continue()
      },{times:1})
    await Promise.all([button(a,'Run').click(),button(b,'Run').click()])
    await button(b,'Return to chat').click()
    await button(b,'Activity panel').click()
    await expect(b.locator('.run-card')).toHaveCount(3,{timeout:16000})
    await button(b,'Agent settings').click()
    await expect(b.locator('.desk-form')).toBeVisible()
    await expect(b.locator('.workflow-editor')).toBeVisible()
    await b.getByLabel('Schedule',{exact:true}).selectOption('hourly')
    await button(b,'Save configuration').click()
    await expect(b.locator('.desk-summary')).toContainText('Next')
    await newQuery(a)
    await a.getByLabel('Message Query').fill('Build an expense tracker')
    await button(a,'Send message').click()
    await expect(a.locator('.agent-settings')).toBeEnabled({timeout:35000})
    await b.goto('/?view=agents&mode=2d')
    await expect(b.locator('.agent-card')).toHaveCount(4,{timeout:15000})
    await expect(b.locator('.agent-card').last()).toContainText('Expense tracker')
    await a.reload()
    const state = await (await first.request.get(path+'workspace',{headers:fields})).json()
    expect(state.items['desk:acb-banking'].settings.frequency).toBe('hourly')
    expect(state.items['desk:acb-banking'].workflow).toBeUndefined()
    expect(state.history['acb-banking']).toHaveLength(3)
    expect(state.history['acb-banking'][0].trigger).toBe('Canvas')
    expect(await b.evaluate(()=>localStorage.getItem('acb.atomix.workspace.v1'))).toBeNull()
    // Import is explicit. It can add an old browser-only agent, never overwrite a shared one.
    await b.evaluate(seed => {
      const original = structuredClone(seed)
      const copy = structuredClone(seed)
      copy.id = 'legacy-only'
      copy.versions[0].spec.title = 'Legacy workflow'
      original.versions[0].spec.title = 'Stale local title'
      localStorage.setItem('acb.atomix.workspace.v1',JSON.stringify({sessions:[original,copy]}))
    },state.items['session:acb-banking'])
    await b.goto('/?view=settings')
    const imported = button(b,'Import from browser')
    await expect(imported).toBeEnabled()
    expect((await (await second.request.get(path+'workspace',{headers:fields})).json()).items['session:legacy-only']).toBeUndefined()
    b.once('dialog',dialog=>dialog.accept())
    await Promise.all([b.waitForEvent('load'),imported.click()])
    await a.goto('/?view=agents&mode=2d')
    await expect(a.locator('.agent-card')).toHaveCount(5)
    await expect(a.locator('.agent-card').filter({hasText:'Stale local title'})).toHaveCount(0)
    await expect(a.locator('.agent-card').filter({hasText:'Legacy workflow'})).toHaveCount(1)
    // Both the in-place launcher and a fresh tab with no sessionStorage must read
    // the same tool revision. The downloaded offline HTML remains independent.
    await a.locator('.agent-card').filter({hasText:'Expense tracker'}).locator('.tool-info').click()
    await button(a,'Workflow assistant').click()
    await button(a,'Agent settings').click()
    await button(a,'Overview').click()
    const launch = a.locator('.open-tool')
    const address = await launch.evaluate(el=>(el as HTMLAnchorElement).href)
    const cleanTab = await second.newPage()
    await cleanTab.goto(address)
    await expect(cleanTab.locator('#count')).toHaveText('0 entries')
    await launch.click()
    await a.getByLabel('Expense',{exact:true}).fill('Demo supplies')
    await a.getByLabel('Amount',{exact:true}).fill('42000')
    await button(a,'Save entry').click()
    await expect(a.locator('#feedback')).toHaveText('Entry saved')
    await expect(cleanTab.locator('#rows')).toContainText('Demo supplies',{timeout:12000})
    await cleanTab.reload()
    await expect(cleanTab.locator('#count')).toHaveText('1 entry')
    await cleanTab.close()
    await b.goto('/?view=agents&mode=2d')
    await b.locator('.agent-card').filter({hasText:'Expense tracker'}).locator('.agent-cta').click()
    await expect.poll(async()=>{
      const {history}=await (await second.request.get(path+'workspace',{headers:fields})).json()
      return history[new URL(address).searchParams.get('tool')!]?.[0]?.lines.join(' ')
    }).toContain('42,000')
    expect(errors).toEqual([])
  } finally {
    await first.close()
    await second.close()
  }
})

test('Delete in 2D requires confirmation, propagates to a second browser and survives provisioning',async({browser,baseURL})=>{
  test.setTimeout(90000)
  const options = {baseURL,extraHTTPHeaders:sandbox(),reducedMotion:'reduce' as const}
  const first=await browser.newContext(options)
  const second=await browser.newContext(options)
  const open=async(page:Page)=>{
    await page.goto('/login?lang=en')
    await page.locator('#sign-in button[type=submit]').press('Enter')
    await page.waitForURL(/view=agents/,{waitUntil:'commit'})
    await page.goto('/?view=agents&mode=2d&lang=en')
    await expect(page.locator('.agent-card')).toHaveCount(3)
  }
  try{
    const a=await first.newPage(), b=await second.newPage()
    await open(a)
    await open(b)
    const target='Supplier Status Tracker'
    const menu=a.locator('.agent-card').filter({hasText:target}).locator('summary')
    const remove=()=>a.locator('.agent-more[open]').getByRole('button',{name:'Delete agent'})
    await menu.press('Enter')
    await remove().press('Enter')
    const dialog=a.locator('dialog.delete-agent')
    await expect(dialog).toContainText(target)
    await shot(a,'agent-delete')
    await dialog.getByRole('button',{name:'Cancel'}).click()
    await expect(a.locator('.agent-card')).toHaveCount(3)
    await menu.click()
    await remove().click()
    await dialog.getByRole('button',{name:'Delete agent'}).click()
    await expect(a.locator('.agent-card')).toHaveCount(2)
    await b.bringToFront()
    await expect(b.locator('.agent-card')).toHaveCount(2,{timeout:14000})
    await b.reload()
    await expect(b.locator('.agent-card')).toHaveCount(2)
    await expect(b.locator('.agent-card').filter({hasText:target})).toHaveCount(0)
  } finally {await first.close();await second.close()}
})
