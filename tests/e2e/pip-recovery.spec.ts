import {randomUUID} from 'node:crypto'
import {expect,test} from '@playwright/test'
import {assessedBrief,shot,stubPipBuild} from './session'

test.beforeEach(async({page})=>{
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.route('https://accounts.google.com/**',route=>route.abort())
})

test('Pip recovers a stale ticket only after a fresh preview and explicit approval',async({page})=>{
  const brief='Create a sample quote table and keep missing prices separate.'
  const builds=await stubPipBuild(page)
  const submitted:{project:string;ticket:string}[]=[]
  const chats:string[]=[]
  let previews=0
  await page.route('**/api/pa/learn/chat',route=>{
    chats.push(route.request().postDataJSON().message)
    return route.fulfill({json:{reply:'Review the scope.',tools:[],memory:null,proposal:null,
      assessment:assessedBrief(),discovery:{stage:'ready',choices:[],brief}}})
  })
  await page.route('**/api/pa/learn/project/preview',route=>{previews++;return route.fallback()})
  await page.route('**/api/pa/learn/project',route=>{
    submitted.push(route.request().postDataJSON())
    if(submitted.length===1)return route.fulfill({status:409,json:{detail:'REFRESH_REQUIRED'}})
    return route.fallback()
  })
  await page.goto('/?view=pa&lang=en')
  const editor=page.getByLabel('Message assistant',{exact:true})
  await editor.fill(brief)
  await editor.press('Enter')
  const approve=page.locator('.pa-continue')
  await expect(approve).toHaveText('Create agent')
  await approve.press('Enter')
  const issue=page.locator('.pip-build')
  await expect(issue).toContainText('no longer valid')
  await expect(issue.getByRole('button',{name:'Retry'})).toHaveCount(0)
  await shot(page,'pip-expired-preview')
  await issue.getByRole('link',{name:'Review with Pip'}).press('Enter')
  await page.setViewportSize({width:390,height:844})
  await expect(page.getByLabel('Agent brief',{exact:true})).toHaveValue(brief)
  await expect(approve).toHaveText('Recheck brief')
  expect(chats).toEqual([brief])
  expect(previews).toBe(1)
  await shot(page,'pip-expired-brief-mobile')
  await approve.press('Enter')
  await expect(approve).toHaveText('Create agent')
  expect(chats).toEqual([brief,brief])
  expect(previews).toBe(2)
  expect(submitted).toHaveLength(1)
  await approve.press('Enter')
  await expect(page.getByLabel('Message Pip')).toBeVisible()
  expect(submitted).toHaveLength(2)
  expect(submitted[1].project).toBe(submitted[0].project)
  expect(submitted[1].ticket).not.toBe(submitted[0].ticket)
  await page.reload()
  await expect(page.locator('details.pip-brief p')).toHaveText(brief)
  expect(submitted).toHaveLength(2)
  expect(builds).toEqual([brief])
})

test('Pip keeps the prompt editable after a planning timeout or an invalid model response',async({page})=>{
  const errors=['PLANNING_TIMEOUT','INVALID_MODEL_OUTPUT']
  const message='Review a sample order register.'
  let calls=0
  await page.route('**/api/pa/learn/chat',route=>
    route.fulfill({status:503,json:{detail:errors[calls++]}}))
  await page.goto('/?view=pa&lang=en')
  const editor=page.getByLabel('Message assistant',{exact:true})
  await editor.fill(message)
  for(const part of ['ran out of time','could not use the model response']){
    await editor.press('Enter')
    await expect(page.locator('.pip-chat-feed [role=alert]')).toContainText(part)
    await expect(editor).toBeEditable()
    await expect(editor).toHaveValue(message)
    await expect(page.locator('.pa-continue')).toHaveCount(0)
  }
  expect(calls).toBe(2)
})
