import {randomUUID} from 'node:crypto'
import {expect,test,type Page} from '@playwright/test'

const field=(page:Page)=>page.locator('#lr-message')
const rail=(page:Page,tab:string)=>page.locator('.rail [data-page="'+tab+'"]')
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function enter(page:Page,role='procurement'){
  await page.goto('/login?role='+role)
  await page.evaluate(()=>{
    localStorage.setItem('atoms.mirror.setup','done')
    localStorage.setItem('atoms.factory.tour','done')
  })
  await page.locator('#sign-in button[type=submit]').click()
  await page.waitForURL(/view=agents/, {waitUntil:'commit'})
  await page.goto('/?view=pa')
  await expect(field(page)).toBeEditable({timeout:30000})
}

test.beforeEach(async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await page.route('**/api/pa/learn/recommendation',r=>r.fulfill({json:{supported:true}}))
})

for(const [width,title] of [[1366,'Procurement progress'],[390,'Invoices to payment sheet']] as const){
  test('HK-02 reviewed prompt survives Studio navigation at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:844})
    let sends=0
    await page.route('**/api/pa/learn/chat',r=>{sends++;return r.abort()})
    await enter(page)
    await page.locator('.pa-suggest-mode').click()
    await page.getByRole('article',{name:'Example — '+title,exact:true}).getByRole('button',{name:'Review prompt'}).click()
    const box=field(page)
    await expect(box).not.toHaveValue('')
    const draft=await box.inputValue()+'\nKeep QA-02 in my review.'
    await box.fill(draft)
    for(const tab of ['Settings','Agents']){
      await rail(page,tab).click()
      await expect(box).toHaveCount(0)
      await rail(page,'Assistant').click()
      await expect(box).toHaveValue(draft)
      await expect(button(page,'Send')).toBeEnabled()
    }
    expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain('Keep QA-02')
    page.once('dialog',dialog=>dialog.dismiss())
    await button(page,'New Agent').click()
    await expect(box).toHaveValue(draft)
    page.once('dialog',dialog=>dialog.accept())
    await button(page,'New Agent').click()
    await expect(box).toHaveValue('')
    expect(sends).toBe(0)
  })
}

test('HK-02 failed send keeps text, successful send clears it, drafts stay with their chat',async({page})=>{
  const sent:string[]=[]
  await page.route('**/api/pa/learn/chat',r=>{
    sent.push(r.request().postDataJSON().message)
    if(sent.length===1)return r.fulfill({status:503,json:{detail:'PROVIDER_UNAVAILABLE'}})
    return r.fulfill({json:{reply:'Ready.',tools:[],memory:null,proposal:null}})
  })
  await enter(page)
  const box=field(page)
  await box.fill('Test first request')
  await box.press('Enter')
  await expect(page.locator('.pip-chat-feed [role=alert]')).toBeVisible()
  await rail(page,'Settings').click()
  await rail(page,'Assistant').click()
  await expect(box).toHaveValue('Test first request')
  await box.press('Enter')
  await expect(page.locator('.pip-chat-answer')).toContainText('Ready.')
  await expect(box).toHaveValue('')
  await box.fill('Follow-up for first chat')
  await button(page,'New Agent').click()
  await expect(box).toHaveValue('')
  await box.fill('Request without a reply yet')
  await button(page,'Chat history').click()
  await button(page,'Test first request').click()
  await expect(box).toHaveValue('Follow-up for first chat')
  await button(page,'Chat history').click()
  await button(page,'Unsent prompt').click()
  await expect(box).toHaveValue('Request without a reply yet')
  expect(sent).toEqual(['Test first request','Test first request'])
  await page.locator('.rail [aria-label="Log out"]').click()
  await page.waitForURL(/\/$/)
  await enter(page,'atm')
  await expect(box).toHaveValue('')
  await expect(page.locator('.pip-chat-turn')).toHaveCount(0)
})
