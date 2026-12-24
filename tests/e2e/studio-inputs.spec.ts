import {test,expect,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
// Live model + synthetic documents. Opt in on the public demo QA host only.
test.skip(process.env.VNPT_FACTORY_PUBLIC_URL!=='https://atoms-vnpt.duckdns.org'||process.env.ATOMS_LIVE_INPUTS!=='1','Live input benchmark')
const path='/api/v1/studio/'
const username='an.tm@acb.example'
const headers={'X-Atoms-Client':'studio','X-Atoms-Account':username}
async function checkLayout(page: Page){
 const form=page.locator('.report-input .report-body')
 await expect(form).toBeVisible()
 expect(await form.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true)
 const box=await page.locator('#review-text').boundingBox()
 expect(box?.width).toBeGreaterThan(250)
 expect(await page.locator('.report-switch').evaluate(node=>getComputedStyle(node).position)).not.toBe('fixed')
}
const snap=async(page:Page,name:string)=>page.screenshot({path:'/evidence/'+name+'.png',animations:'disabled'})
async function start(page:Page) {
 await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
 page.on('pageerror',e=>console.log('page error',e.message.slice(0,160)))
 page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,160))})
 page.on('response',r=>{if(r.url().includes('/ocr/')||r.status()>=400)console.log('response',new URL(r.url()).pathname,r.status())})
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.goto('/login?lang=en')
 await page.locator('#sign-in button[type=submit]').press('Enter')
 await page.waitForURL(/view=agents/,{waitUntil:'commit'})
 await page.goto('/?view=agents&mode=2d&lang=en')
 await expect(page.locator('.agent-card')).toHaveCount(3,{timeout:25000})
}
async function build(page:Page,prompt:string){
 const tag=prompt.includes("approval")?"review-":"input-"
 await page.getByRole('button',{name:'New Agent',exact:true}).click()
 await page.getByRole('link',{name:'Open Query',exact:true}).click({timeout:18000})
 const box=page.getByLabel('Message Query',{exact:true})
 await box.fill(prompt)
 const pending=page.waitForResponse(r=>r.url().endsWith('/studio/assist'),{timeout:36000})
 await box.press('Enter')
 const answer=await (await pending).json()
 console.log('intake',answer.intake?.skills,answer.intake?.spec?.fields.map((f:{name:string})=>f.name),answer.model,answer.reply?.slice(0,100))
 await expect(page.locator('.intake-actions')).toBeVisible({timeout:7000})
 await snap(page,tag+'proposal')
 await page.locator('.intake-actions button').first().click()
 await expect(page.locator('.flow-run')).toBeEnabled({timeout:36500})
 await expect(page.locator('.react-flow__node')).toHaveCount(answer.intake.skills.filter((s:string)=>s!=='hitl').length+1,{timeout:9000})
 await snap(page,tag+'canvas')
}
async function generate(page:Page){
 await page.locator('dialog.report-input input[type=checkbox]').check()
 const wait=page.waitForResponse(r=>r.url().endsWith('/studio/report'),{timeout:34000})
 await page.getByRole('button',{name:'Generate report'}).click()
 const resp=await wait
 console.log('report response',resp.status())
 const data=await resp.json()
 console.log('report',JSON.stringify(data).slice(0,580))
 expect(resp.ok()).toBeTruthy()
 return data
}
async function verify(page:Page,value:string){
 await expect(page.locator('dialog.run-reader')).toBeVisible({timeout:12000})
 const frame=page.frameLocator('.run-reader iframe')
 await expect(frame.locator('table')).toContainText(value)
 await snap(page,'input-output-'+value)
 await page.getByLabel('Close document',{exact:true}).click()
 await expect(page.locator('.bubble.query').filter({hasText:value})).toHaveCount(0)
 const state=await (await page.request.get(path+'workspace',{headers})).json()
 const history=Object.values(state.history).flat()
 console.log('shared receipts',history.map((r:any)=>[r.status,r.table?.rows.length]))
 expect(history.some((r:any)=>r.status==='COMPLETED'&&r.table?.rows.some((x:{cells:string[]})=>x.cells.some(c=>c.includes(value))))).toBe(true)
}
test.afterEach(async({page},info)=>{if(info.status!=='passed'){
 console.log('url',page.url(),(await page.locator('body').innerText()).slice(-630))
 await snap(page,'input-error')
}})
test('Image receipt and CSV',async({page})=>{
 test.setTimeout(175000)
 await start(page)
 await build(page,'Build an agent that reads an invoice photo or pasted text, writes a summary, and makes a table of invoice ID, vendor, date, total amount and currency.')
 const run=page.locator('.flow-run')
 await run.click()
 const file=page.locator('dialog.report-input input[type=file]')
 const img=await page.evaluate(()=>{
  const c=document.createElement('canvas')
  c.width=1080;c.height=525
  const ctx=c.getContext('2d')!
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
  ctx.font='44px Arial';ctx.fillStyle='black'
  ;['INVOICE   INV-204','Vendor: Cedar Print','Date: 2026-12-20','Total: 185.50 USD'].forEach((s,i)=>ctx.fillText(s,60,95+i*98))
  return c.toDataURL('image/png').split(',')[1]
 })
 await file.setInputFiles({name:'invoice.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')})
 const box=page.locator('#review-text')
 await expect(box).toHaveValue(/Cedar/i,{timeout:28000})
 console.log('ocr',await box.inputValue())
 await checkLayout(page)
 await snap(page,'input-ocr')
 await expect(page.getByRole('button',{name:'Generate report'})).toBeDisabled()
 await generate(page)
 await verify(page,'Cedar')
 await run.click()
 await page.getByRole('button',{name:'Text / CSV',exact:true}).click()
 await file.setInputFiles({name:'records.csv',mimeType:'text/csv',buffer:Buffer.from('Invoice ID,Vendor,Date,Total,Currency\nAZ-65,Rose Paper,2026-12-21,47,USD\nAZ-66,Blue Sky,2026-12-22,26,USD')})
 await expect(box).toHaveValue(/Rose Paper/)
 await page.setViewportSize({width:390,height:844})
 await checkLayout(page)
 await snap(page,'input-mobile')
 expect(await page.locator('dialog.report-input').evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBeTruthy()
 const data=await generate(page)
 expect(data.rows.length).toBe(2)
 await verify(page,'Rose Paper')
 await page.setViewportSize({width:1440,height:832})
 await page.reload()
 await page.goto('/?view=agents&mode=2d&lang=en')
 await expect(page.locator('.agent-card')).toHaveCount(4,{timeout:20000})
 const card=page.locator('.agent-card').filter({hasText:/invoice/i}).last()
 await card.locator('.agent-time').click()
 await card.locator('.read-brief').click()
 await expect(page.frameLocator('.run-reader iframe').locator('table')).toContainText('Rose Paper')
})

test('Text report waits for approval',async({page})=>{
 test.setTimeout(125000)
 await start(page)
 await build(page,'Build an agent to turn pasted meeting notes into a summary and a table of owner, task and deadline, and pause for human approval of the report.')
 await page.locator('.flow-run').click()
 const text='Notes from the meeting\nEmily will compare quotes before Friday.\nMax will order supplies before Monday.'
 await page.locator('#review-text').fill(text)
 const data=await generate(page)
 expect(data.rows).toHaveLength(2)
 const approval=page.locator('.hitl-review')
 await expect(approval).toBeVisible({timeout:14000})
 await expect(approval).toContainText('Emily')
 await expect(page.locator('.run-reader')).toHaveCount(0)
 await snap(page,'input-hitl')
 const state=await (await page.request.get(path+'workspace',{headers})).json()
 const history=Object.values(state.history).flat()
 expect(history.some((r:any)=>r.status==='REVIEW'&&!r.table)).toBe(true)
 await approval.getByRole('button',{name:'Approve & continue'}).click()
 await verify(page,'Emily')
})
