import { expect, type Page } from '@playwright/test'

export function assessedBrief(){
  const fields=['goal','input','logic','output','exceptions','trigger','approval']
  return {id:crypto.randomUUID(),blockers:[],decisions:Object.fromEntries(
    fields.map(field=>[field,{detail:field,status:'user'}]))}
}

export async function stubPipBuild(page:Page){
  const briefs:string[]=[]
  const previews=new Map<string,string>()
  await page.route('**/api/pa/learn/project/preview',route=>{
    const {brief,assessment}=route.request().postDataJSON()
    expect(assessment).toBeTruthy()
    const ticket=crypto.randomUUID()
    previews.set(ticket,brief)
    return route.fulfill({json:{ticket}})
  })
  await page.route('**/api/pa/learn/project',route=>{
    const {ticket,brief}=route.request().postDataJSON()
    expect(previews.get(ticket)).toBe(brief)
    briefs.push(brief)
    const nodes=['operation','unique','output'].map((skill,index)=>({
      id:skill,type:'skill',data:{skill},position:{x:index*220,y:0},
    }))
    const edges=nodes.slice(1).map(({id},i)=>({id:'edge-'+i,source:nodes[i].id,target:id}))
    return route.fulfill({json:{factory:{id:ticket,phase:'TESTED',digest:'a'.repeat(64),graph:{nodes,edges}},
      spec:{title:'Báo giá',fields:[{name:'Đơn giá',type:'number'}],layout:'Table',formula:'Sum',accent:'blue',
        search:true,csv:true,summary:true},skills:['unique'],checkpoints:Array(9).fill(0),reply:'Đã dựng bảng báo giá.'}})
  })
  return briefs
}

export async function recordSheet(page:Page,language:'vi'|'en',video=false) {
  const url=new URL(page.url())
  url.searchParams.set('sheet','incidents')
  await page.goto(url.href)
  const name=language==='vi'?(video?'Ghi thao tác kèm video':'Ghi thao tác'):(video?'Record steps with video':'Record steps')
  await page.locator('.lr-standalone').getByRole('button',{name,exact:true}).press('Enter')
}

export async function openPageChat(page: Page) {
  const pip = page.locator('.rail [data-page="Assistant"]')
  const standalone = page.locator('.assistant-float')
  await expect(pip.or(standalone)).toBeVisible()
  if (await pip.count()) {
    await expect(standalone).toHaveCount(0)
    await expect(pip).toHaveAttribute('aria-keyshortcuts', 'Shift+Enter')
    await pip.press('Shift+Enter')
  } else {
    await standalone.press('Enter')
  }
  await expect(page.locator('dialog.personal-assistant')).toBeVisible()
}

// Public Studio starts at Pip. Tests of the blank editor use the existing Canvas deep link.
export async function newQuery(page: Page) {
  await page.getByRole('button', { name: 'New Agent', exact: true }).click()
  if (process.env.ATOMS_FACTORY_PUBLIC_URL?.startsWith('https://') &&
      [process.env.ATOMS_FACTORY_PUBLIC_URL, 'https://' + process.env.ATOMS_ALT_HOST].includes(new URL(page.url()).origin)) {
    await expect(page.locator('.pa-greeting')).toBeVisible({timeout:15000})
    await expect(page.getByRole('link', { name: 'Watch demo', exact: true })).toBeVisible()
    await page.goto(new URL('/?view=canvas&from=assistant&lang=en', page.url()).href)
  }
  await expect(page.getByLabel(/^Message (Pip|Query)$/)).toBeVisible()
}

export async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  const output = process.env.ATOMIX_EVIDENCE ?? '/evidence'
  await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
}
export async function login(page: Page, actor = 'checker') {
  page.on('pageerror', (e) => console.error('PAGE_ERROR', e.message.slice(0, 100)))
  page.on('console', (e) => {
    if (e.type() === 'error') console.error('CONSOLE', e.text().slice(0, 110))
  })
  await page.goto('/')
  if (actor === 'checker') await shot(page, 'login')
  await page.getByRole('button', { name: /Sign in/ }).click()
  await page.getByRole('link', { name: actor, exact: true }).click({ timeout: 15000 })
  await expect(page.locator('.connection')).toContainText('Connected', { timeout: 15000 })
  await expect(page.locator('.scene,.list').first()).toBeVisible({ timeout: 15000 })
}
