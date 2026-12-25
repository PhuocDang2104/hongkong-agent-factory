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
  test.setTimeout(180000)
  for(const key of ['Call Review','Supplier Pulse']){
    const calls=key==='Call Review'
    for(let i=0;i<3;i++){
      const req=p.waitForResponse(r=>r.url().endsWith(calls?'/studio/calls':'/studio/apify'))
      await card(p,key).locator('.agent-cta').click()
      const response=await req
      expect(response.ok()).toBeTruthy()
      const data=await response.json()
      if(!calls){
        console.log('Post feed',data.provider,data.cached,data.posts?.length)
        if(live)expect(data.provider).toBe('Apify')
        if(data.provider==='Apify')expect(data.posts).toHaveLength(8)
      }
      await expect(p.locator('.canvas-artifact')).toBeVisible({timeout:20000})
      await expect(p.locator('.flow-side')).toHaveCount(0)
      await expect(p.locator('.flow-run')).toBeEnabled()
      if(!i){
        await p.locator('.canvas-artifact').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished))})
        await shot(p,calls?'voice-canvas':'pulse-canvas')
      }
      await p.locator('.canvas-artifact').click()
      const sheet=p.locator('dialog.rank-window')
      await expect(sheet).toBeVisible()
      await expect(sheet.locator('tbody tr')).toHaveCount(calls?8:6)
      if(calls){
        await sheet.getByText('SR-120',{exact:true}).click()
        await expect(sheet.locator('.rank-evidence')).toContainText('Please wait')
        await expect(sheet.locator('.rank-practice')).toContainText('understand')
        if(live)await expect.poll(()=>sheet.locator('audio').evaluate((a:HTMLAudioElement)=>a.duration)).toBeGreaterThan(1)
      }else{
        await expect(sheet.locator('.rank-tone.mixed')).toHaveCount(1)
        await sheet.getByText('West Circuit',{exact:true}).first().click()
        await expect(sheet.locator('.rank-evidence a')).toHaveCount(2)
        await expect(sheet.locator('.rank-evidence a').first()).toHaveAttribute('href','/tenders.html#post-1')
      }
      if(!i){
        const download=p.waitForEvent('download')
        await sheet.getByRole('button',{name:'CSV'}).click()
        expect((await download).suggestedFilename()).toBe(calls?'call-ranking.csv':'supplier-ranking.csv')
        await shot(p,calls?'calls':'tenders')
      }
      await p.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      if(!calls&&!i){
        const node=p.locator('.react-flow__node[data-id="feed-b"]')
        await node.click({button:'right'})
        const platform=p.getByRole('combobox',{name:'Platform',exact:true})
        await expect(platform).toHaveValue('facebook')
        await platform.selectOption('x')
        await expect(node.locator('.skill-caption small')).toHaveText('X')
        await platform.selectOption('facebook')
      }
      await p.goto(directory)
      await expect(buttons).toHaveText(['Run','Run','Run'])
    }
  }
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

test('Query changes one Apify input in proactive mode without affecting the other branches',async({page:p})=>{
  test.skip(!live,'Requires metered PA access')
  test.setTimeout(85000)
  await card(p,'Supplier Pulse').locator('.tool-info').click()
  await p.locator('.flow-chat-toggle').click()
  const query=p.getByRole('textbox',{name:/^Message (Pip|Query)$/})
  await expect(p.locator('.canvas-coach [role=switch]')).toHaveCount(0)
  const question=p.waitForResponse(r=>r.url().endsWith('/studio/assist')&&r.request().postDataJSON().mode==='ask',{timeout:40000})
  await query.fill('Please change the Apify Facebook input to LinkedIn. Keep the other two inputs as they are.')
  await query.press('Enter')
  const response=await question
  expect(response.ok()).toBeTruthy()
  expect(response.request().postDataJSON().proactive).toBe(true)
  const target=p.locator('[data-id=feed-b] .skill-caption small')
  const apply=p.locator('.coach-card').filter({hasText:/LinkedIn/i}).getByRole('button',{name:'Apply',exact:true})
  await expect(target.filter({hasText:'LinkedIn'}).or(apply).first()).toBeVisible({timeout:15000})
  if(await apply.isVisible())await apply.click()
  await expect(target).toHaveText('LinkedIn',{timeout:14000})
  await expect(p.locator('[data-id=apify] .skill-caption small')).toHaveText('X')
  await expect(p.locator('[data-id=feed-c] .skill-caption small')).toHaveText('LinkedIn')
})
test('Mobile Vietnamese layout and 3D without shortcuts',async({page:p})=>{
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setViewportSize({width:390,height:844})
  await p.goto('/?view=agents&mode=2d&lang=vi')
  await expect(p.locator('.agent-cta')).toHaveText(['Chạy','Chạy','Chạy'])
  await expect(p.locator('.agent-title').filter({hasText:'Góc nhìn nhà cung cấp'})).toBeVisible()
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
  await expect(p.locator('.canvas-coach [role=switch]')).toHaveCount(0)
  expect(builds).toEqual([proposal])
  await expect(p.locator('.react-flow__node')).toHaveCount(3)
  await expect(p.locator('.react-flow__edge')).toHaveCount(2)
  await shot(p,'completed')
  for (let i=0;i<2;i++){
    await p.goto(directory)
    await expect(p.locator('.agent-cta')).toHaveCount(4)
    const generated=p.locator('.agent-card').filter({hasNotText:/Supplier Status Tracker|Supplier Pulse|Call Review/})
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
    await expect(p.locator('.flow-side')).toHaveCount(0)
    await p.locator('.canvas-artifact').click()
    await expect(p.frameLocator('dialog.run-reader iframe').locator('body')).toContainText('INV-00'+i)
    await shot(p,'report')
  }
})
