import {expect, test, type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'

const live=process.env.PA_LIVE==='1'
const directory='/?view=agents&mode=2d&lang=en'
const card=(p:Page,name:string)=>p.locator('.agent-card').filter({hasText:name})
async function shot(p:Page,name:string) {
  if (process.env.ATOMS_RENDERS) await p.screenshot({path:process.env.ATOMS_RENDERS+'/'+name+'.png',animations:'allow'})
}

test.beforeEach(async({page})=>{
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  page.on('pageerror',e=>{throw e})
  await page.goto('/login?lang=en')
  await page.locator('#sign-in button[type=submit]').press('Enter')
  await page.waitForURL(/view=agents/,{waitUntil:'commit'})
  await page.goto(directory)
  await expect(page.locator('.agent-card')).toHaveCount(3)
})
test.afterEach(async({page},info)=>{
  if(info.status !== info.expectedStatus) await shot(page,'failed-'+info.title.split(' ')[0])
})

test('Directory runs, repeats and opens a tracker preview without auto-approval',async({page:p})=>{
  const buttons=p.locator('.agent-cta')
  await expect(buttons).toHaveText(['Run','Run','Run'])
  await expect(p.locator('.agent-card').last()).toHaveCSS('opacity','1')
  await shot(p,'agents')
  const calls=card(p,'Call Review')
  for (let i=0;i<2;i++){
    await calls.locator('.agent-cta').press('Enter')
    await expect(calls.locator('.agent-result')).toContainText('SR-122')
    await expect(calls.locator('.agent-result')).not.toContainText('Hội thoại · Tiêu cực')
    await expect(calls.locator('.agent-cta')).toBeEnabled()
    await calls.locator('.agent-result button').first().click()
  }
  const tender=card(p,'Tender Radar')
  for (let i=0;i<2;i++){
    const req=p.waitForResponse(r=>r.url().endsWith('/studio/apify'))
    await tender.locator('.agent-cta').click()
    const res=await req
    const data=await res.json()
    console.log('Tender provider',data.provider,data.cached,data.rows?.length)
    if(live){
      expect(data.provider).toBe('Apify')
      if(i)expect(data.cached).toBe(true)
    }
    await expect(tender.locator('.agent-result')).toContainText('NET-108',{timeout:30000})
    await expect(tender.locator('.agent-result')).toContainText('Due in 1 day')
    await expect(tender.locator('.agent-result a').first()).toHaveAttribute('href','/tenders.html#notice-9')
    await expect(tender.locator('.agent-cta')).toHaveText('Run')
    await shot(p,'tenders')
  }
  await p.reload()
  await expect(buttons).toHaveText(['Run','Run','Run'])
  const req=p.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith('/studio/tracker'))
  await card(p,'Supplier Status Tracker').locator('.agent-cta').click()
  const preview=await req
  expect(preview.request().postDataJSON().action).toBe('preview')
  expect((await preview.json()).phase).toBe('preview')
  await p.goto(directory)
  await card(p,'Supplier Status Tracker').locator('.agent-cta').click()
  await expect(p.locator('.sd-sheet')).toBeVisible()
  await shot(p,'review')
})

test('Mobile Vietnamese layout and 3D without shortcuts',async({page:p})=>{
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setViewportSize({width:390,height:844})
  await p.goto('/?view=agents&mode=2d&lang=vi')
  await expect(p.locator('.agent-cta')).toHaveText(['Chạy','Chạy','Chạy'])
  await expect(p.locator('.agent-title').filter({hasText:'Tin mời thầu'})).toBeVisible()
  expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await shot(p,'mobile')
  await p.setViewportSize({width:1280,height:820})
  await p.goto('/?view=agents&mode=3d&lang=en')
  await expect(p.locator('.desk-tag:not(.vacant)')).toHaveCount(3,{timeout:20000})
  await expect(p.locator('.desk-shortcuts')).toHaveCount(0)
  await expect(p.locator('.desk-tag strong').first()).toBeVisible({timeout:30000})
  for (const node of await p.locator('.desk-tag strong').all())
    expect(await node.evaluate(el=>el.getBoundingClientRect().width)).toBeLessThanOrEqual(100.5)
  await shot(p,'office')
})

test('Pip sends one brief, displays real nodes, runs a new text report twice',async({page:p})=>{
  test.skip(!live,'Requires metered PA access')
  test.setTimeout(155000)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.locator('.query-trigger').click()
  const input=p.locator('.pa-conversation .sol-compose textarea')
  await input.fill('Create a manual agent. I paste synthetic invoice CSV at Run, review the text and extract invoice number and total VND in a table with source excerpts. No extra approval or email.')
  await input.press('Enter')
  const brief=p.locator('.pa-brief textarea').last()
  await expect(brief).toBeVisible({timeout:55000})
  const proposal=await brief.inputValue()
  const builds:string[]=[]
  p.on('request',r=>{if (r.url().endsWith('/learn/project')) builds.push(r.postDataJSON().brief)})
  await p.locator('.pa-continue').last().click()
  await expect(p.locator('.pip-brief p')).toHaveText(proposal)
  await shot(p,'handoff')
  const cursor=p.locator('.build-pointer[data-visible]')
  await expect(cursor).toBeVisible({timeout:48000})
  await expect(p.locator('.canvas-pointer')).toBeHidden()
  await p.waitForTimeout(830)
  await shot(p,'assembly')
  await expect(cursor).toHaveCount(0,{timeout:8000})
  await expect(p.locator('.coach-controls [role=switch]')).toHaveAttribute('aria-checked','true')
  expect(builds).toEqual([proposal])
  await expect(p.locator('.react-flow__node')).toHaveCount(3)
  await expect(p.locator('.react-flow__edge')).toHaveCount(2)
  await shot(p,'completed')
  for (let i=0;i<2;i++){
    await p.goto(directory)
    await expect(p.locator('.agent-cta')).toHaveCount(4)
    const generated=p.locator('.agent-card').filter({hasNotText:/Supplier Status Tracker|Tender Radar|Call Review/})
    const title=await generated.locator('.agent-title strong').innerText()
    expect(title.length).toBeLessThanOrEqual(18)
    await generated.locator('.agent-cta').click()
    const form=p.locator('.report-input')
    await form.locator('#review-text').fill('Invoice,Total VND\nINV-00'+i+',1234000')
    await form.locator('input[type=checkbox]').check()
    const req=p.waitForResponse(r=>r.url().endsWith('/studio/report'))
    await form.locator('.report-actions button').last().click()
    expect((await req).ok()).toBeTruthy()
    await expect(form).toHaveCount(0)
    await expect(p.locator('.flow-run')).toBeEnabled({timeout:18000})
    await shot(p,'report')
  }
})
