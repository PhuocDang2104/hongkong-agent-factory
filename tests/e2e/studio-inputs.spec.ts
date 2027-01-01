import {test,expect,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {newQuery} from './session'
// Explicit opt-in. The isolated QA runner shares the test web container's network namespace.
const testStack = process.env.ATOMS_QA_LOOPBACK==='1' && process.env.ATOMS_FACTORY_PUBLIC_URL==='http://127.0.0.1:8080'
const publicSite = process.env.ATOMS_STUDIO_HOST && process.env.ATOMS_FACTORY_PUBLIC_URL==='https://'+process.env.ATOMS_STUDIO_HOST
test.skip(!(testStack || publicSite) || process.env.ATOMS_LIVE_INPUTS!=='1','Live input benchmark')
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
 await newQuery(page)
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
 console.log('report',data.rows?.length,data.review?.findings?.length)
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

test('A missing required cell survives reload and blocks a legacy receipt in both languages',async({page})=>{
 test.setTimeout(115000)
 await start(page)
 const desk=randomUUID()
 const title='Depot review'
 const fields=[{name:'Item',type:'text'},{name:'Distribution area',type:'text',required:true}]
 const version={started:1,checkpoints:Array(10).fill(1),request:'Read the columns on each row.',
  spec:{title,fields,layout:'Table',formula:'Sum',accent:'blue',search:true,csv:true,summary:true}}
 // Let Chromium send its secure same-origin cookie on trusted loopback. Keep it inside the browser.
 const api=(method:string,route:string,data?:unknown)=>page.evaluate(async a=>{
   const response=await fetch(a.url,{method:a.method,headers:{...a.headers,'Content-Type':'application/json'},
     body:a.data===undefined?undefined:JSON.stringify(a.data)})
   return {status:response.status,data:await response.json().catch(()=>null)}
 },{method,url:path+route,headers,data})
 const workspace=async()=>{
   const current=await api('GET','workspace')
   expect(current.status).toBe(200)
   return current.data
 }
 const state=await workspace()
 const session={id:desk,kind:'agent',deskSince:1,skills:['textInput','tableReport','hitl'],
  versions:[version],messages:[]}
 const seeded=await api('PUT','workspace',{id:randomUUID(),base:state.version,items:{['session:'+desk]:session}})
 expect(seeded.status).toBe(200)
 const request={desk,version:1,lang:'en',reviewed:true,text:'Item,Distribution area\nA-21,\nA-22,East'}
 const generated=await api('POST','report',request)
 expect(generated.status).toBe(200)
 const {review,...legacy}=generated.data
 expect(review.canApprove).toBe(false)
 expect(review.findings[0].reason).toBe('required_missing')
 const current=await workspace()
 expect(current.items['report:'+desk]).toBeUndefined()
 const receipt={at:Date.now(),version:1,trigger:'Canvas',status:'COMPLETED',action:'report',
  table:legacy,lines:[],summary:'Unverified result',next:''}
 const attempted=await api('PUT','workspace',{id:randomUUID(),base:current.version,
  items:{},runs:[{desk,receipt}]})
 expect(attempted.status).toBe(409)
 await page.setViewportSize({width:360,height:800})
 for(const lang of ['vi','en']){
  await page.goto('/?view=canvas&lang='+lang+'&project='+desk)
  await expect(page.locator('.flow-run')).toBeEnabled({timeout:18000})
  await page.locator('.flow-run').press('Enter')
  const dialog=page.locator('dialog.report-input')
  await expect(dialog.locator('.report-cell')).toContainText(lang==='vi'?'Thiếu dữ liệu bắt buộc':'A required value is missing')
  await expect(dialog.locator('.report-actions button').last()).toBeDisabled()
  await expect(dialog.locator('h3')).toBeFocused()
  expect(await dialog.locator('.report-body').evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true)
  await snap(page,'input-required-'+lang)
  if(lang==='vi')await page.keyboard.press('Escape')
  else await dialog.getByRole('button',{name:'Decline'}).press('Enter')
  await expect(dialog).toHaveCount(0)
 }
 expect((await workspace()).history[desk]).toBeUndefined()
 const pending=await api('GET','report/'+desk)
 expect(pending.status).toBe(200)
 expect(pending.data).toBeNull()
})
