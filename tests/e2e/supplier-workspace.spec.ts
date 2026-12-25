import {randomUUID} from 'node:crypto'
import {expect,test,type Page} from '@playwright/test'
import {shot} from './session'

test.use({viewport:{width:1440,height:900}, actionTimeout:8000, launchOptions:{
  headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']
}})
test.setTimeout(110000)
const pageURL='/?view=workspace&lang=en&demo=supplier'
const press=(p:Page,name:string)=>p.getByRole('button',{name,exact:true}).click()
async function tab(p:Page,name:string){
  if(name==='canvas'){
    await p.locator('.guide-settings summary').click()
    return press(p,'View Canvas')
  }
  await p.locator('.wk-tabs [data-work="'+name+'"]').click()
}

const cues=['read','ariba','contract','terms','risk','lookup','assessment','suppliers','registry','sheet','reference','record','decision','save']

// Advance one timer per visible action. workspace-style.spec also runs at normal speed.
async function runSupplierDemo(p:Page,vi=false,commands?:string[]){
  await p.clock.install()
  await p.goto(vi?pageURL.replace('en','vi'):pageURL)
  await press(p,vi?'Xem thao tác mẫu':'Watch example')
  const frame=p.locator('.wk-stage')
  await expect(frame).toHaveJSProperty('inert',true)
  expect(await frame.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1)
  for(const actor of ['lesson','replay']){
    for(const op of cues){
      const target=p.locator('[data-work="'+op+'"][data-cue]')
      await expect(target).toBeInViewport()
      await expect(p.locator('.wk-pointer')).toBeVisible()
      await expect(p.locator('.wk-pointer .wk-pip')).toHaveCount(actor==='lesson'?0:1)
      if(vi&&p.viewportSize()!.width<500&&['read','assessment','save'].includes(op))await shot(p,'supplier-mobile-'+actor+'-'+op)
      if(actor==='lesson'&&commands){
        const labels:Record<string,string>={read:'teams',terms:'ariba',assessment:'risk',registry:'list'}
        if(labels[op])await shot(p,'supplier-'+labels[op])
      }
      if(op==='assessment'&&!vi)await expect(target).toContainText(actor==='lesson'?'In review':'Cleared')
      await p.clock.fastForward(5000)
    }
    if(actor==='lesson'){
      await expect(p.locator('dialog.wk-handoff')).toContainText('AR-26009')
      if(commands)expect(commands).toEqual([])
      await press(p,vi?'Bắt đầu':'Start')
    }
  }
  await expect(p.locator('dialog.wk-complete')).toBeVisible()
  if(!commands)await press(p,vi?'Tiếp tục khám phá':'Keep exploring')
}
const room=(p:Page)=>p.locator('.supplier-room')
test.beforeEach(async({page})=>{
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  page.on('pageerror',e=>{throw e})
})
test.afterEach(async({page},info)=>{
  if(info.status!==info.expectedStatus)await shot(page,'supplier-failure-'+info.title.split(' ')[0])
})

test('Chooser preserves both invoices and contracts and opens an isolated tab',async({page:p})=>{
  await p.goto('/?view=pa&lang=vi')
  await expect(p.locator('.work-window > .pa-shell')).toBeVisible({timeout:25000})
  await p.getByRole('link',{name:'Xem demo',exact:true}).click()
  await expect(p.getByRole('link',{name:'Đối soát hóa đơn'})).toHaveAttribute('href','/?view=workspace&lang=vi')
  await shot(p,'supplier-picker')
  const popup=p.waitForEvent('popup')
  await p.getByRole('link',{name:'Supplier Status Tracker'}).click()
  const next=await popup
  await expect(next).toHaveURL(/view=workspace&lang=vi&demo=supplier/)
  await expect(next.getByRole('dialog')).toContainText('Người dùng làm mẫu')
  expect(await next.evaluate(()=>window.opener===null)).toBe(true)
  await shot(next,'supplier-intro')
  await next.close()
  await p.goto('/?view=recorder&lang=en')
  await expect(p.getByRole('button',{name:'Start recording'})).toBeVisible()
  await expect(p.locator('.work-window .lr-app')).toBeVisible()
  await expect(p.locator('.lr-pick,.lr-practice,.lr-examples,.lr-header')).toHaveCount(0)
  await expect(p.locator('.lr-home')).not.toContainText(/practice sheet/i)
  await shot(p,'supplier-recorder')
  await p.getByRole('link',{name:'Watch demo',exact:true}).click()
  await expect(p.getByRole('link',{name:'Supplier Status Tracker'})).toHaveAttribute('href',pageURL)
  await p.keyboard.press('Escape')
  await expect(p.getByRole('dialog')).toHaveCount(0)
})

test('Lotus walkthrough, handoff, prebuilt Canvas and each manual review',async({page:p})=>{
  const commands:string[]=[]
  p.on('request',req=>{if(req.url().endsWith('/learn/supplier/command'))commands.push(req.postDataJSON().action)})
  await runSupplierDemo(p,false,commands)
  await expect(p.locator('[data-result="AR-26001"]')).toContainText('Awaiting review')
  await expect(p.locator('[data-result="AR-26009"]')).toContainText('Ready to sign')
  expect(commands).toEqual(['preview'])
  await shot(p,'supplier-pair')
  await p.locator('dialog.wk-complete').getByRole('link',{name:'View Canvas'}).click()
  await expect(p.locator('[data-node]')).toHaveCount(11)
  await shot(p,'supplier-canvas')
  await press(p,'View sheet')
  await expect(p.locator('[data-row]')).toHaveCount(10)
  await expect(p.locator('[data-ready=true]')).toHaveCount(3)
  await expect(p.getByRole('button',{name:'Confirm & draft'})).toHaveCount(0)
  await tab(p,'canvas')
  await press(p,'Approve & run')
  await expect(p.locator('[data-row]')).toHaveCount(10)
  await shot(p,'supplier-review')
  await press(p,'Risk platform · AR-26001')
  await expect(p.locator('[data-fact]')).toContainText('In review')
  await p.locator('.ss-r-version').last().click()
  await expect(p.locator('.ss-r-details dd').first()).toHaveText('Cleared')
  await p.locator('.ss-r-version').first().click()
  await expect(p.locator('.ss-r-details dd').first()).toHaveText('In review')
  await tab(p,'sheet')
  await p.getByRole('combobox',{name:'Filter status'}).selectOption('ready')
  await expect(p.locator('[data-row]')).toHaveCount(3)
  await expect(p.locator('.supplier-review')).toContainText('all 10 contracts')
  await press(p,'Confirm & draft')
  await expect(p.locator('.sr-mail [data-status=pending]')).toHaveCount(6)
  expect(commands).toEqual(['preview','run','review'])
  await expect(p.getByRole('button',{name:'Send',exact:true})).toHaveCount(0)
  await expect(p.locator('textarea')).toHaveValue(/39/)
  await p.locator('textarea').fill('Hi Mai Linh, please confirm the risk review date for AR-26001.')
  await press(p,'Approve draft')
  await expect(p.locator('[data-status=approved]')).toHaveCount(1)
  await expect(p.locator('[data-status=pending]')).toHaveCount(5)
  await expect(p.locator('[data-status=sent]')).toHaveCount(0)
  await shot(p,'supplier-drafts')
  await press(p,'Send')
  await expect(p.locator('[data-status=sent]')).toHaveCount(1)
  await p.locator('.sr-mail aside button').nth(1).click()
  await press(p,'Reject')
  await expect(p.locator('[data-status=rejected]')).toHaveCount(1)
  await tab(p,'canvas')
  await press(p,'Activity')
  await expect(p.locator('.sr-canvas li')).toHaveCount(6)
  expect(commands).toEqual(['preview','run','review','approve','send','reject'])
})

test('Challenge runs the same actions on a missing Risk record without losing notes or duplicating rows',async({page:p})=>{
  await runSupplierDemo(p)
  await press(p,'Sheet1')
  await p.locator('[data-cell="A1"]').fill('=8+2')
  await tab(p,'teams')
  await tab(p,'sheet')
  await press(p,'Sheet1')
  await expect(p.locator('[data-cell="A1"]')).toHaveValue('=8+2')
  await press(p,'Status sheet')
  await tab(p,'canvas')
  await press(p,'View sheet')
  await expect(p.locator('[data-row]')).toHaveCount(10)
  await p.locator('.guide-settings summary').click()
  await press(p,'Challenge ATOMS')
  await p.getByRole('dialog').getByRole('button',{name:/AR-26006/}).click()
  for(const op of cues){
    await expect(p.locator('[data-work="'+op+'"][data-cue]')).toBeInViewport()
    if(op==='assessment')await shot(p,'supplier-missing')
    await p.clock.fastForward(5000)
  }
  await expect(p.locator('dialog.wk-complete')).toContainText('AR-26006')
  await p.keyboard.press('Escape')
  await expect(p.locator('[data-result="AR-26006"]')).toContainText('Missing data')
  await expect(p.locator('[data-row]')).toHaveCount(3)
  await p.locator('.guide-settings summary').click()
  await press(p,'Challenge ATOMS')
  await expect(p.getByRole('dialog').getByRole('button',{name:/AR-26006/})).toHaveCount(0)
  await p.keyboard.press('Escape')
  await press(p,'Restart demo')
  await press(p,'Restart')
  await expect(p.locator('dialog.wk-intro')).toContainText('A user demonstrates the task')
})

test('Mobile Vietnamese exploration and source records are reachable without login',async({page:p})=>{
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setViewportSize({width:360,height:780})
  await runSupplierDemo(p,true)
  for(const app of ['teams','ariba','risk','suppliers']){
    await tab(p,app)
    if(app!=='teams')await p.locator('[data-pick="AR-26001"]').click()
    await expect(p.locator('[data-fact]')).toBeVisible()
    await p.locator('[data-fact]').scrollIntoViewIfNeeded()
    await expect(p.locator('[data-fact]')).toBeInViewport()
    await shot(p,'supplier-mobile-'+app)
    expect(await room(p).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await press(p,'Mở trợ lý')
  await expect(p.locator('.sol-compose textarea')).toBeEditable()
  await p.locator('.sol-compose textarea').fill('PIP-LOCAL-732')
  await p.keyboard.press('Escape')
  await press(p,'Mở trợ lý')
  await expect(p.locator('.sol-compose textarea')).toHaveValue('')
  await p.keyboard.press('Escape')
  expect(await p.evaluate(()=>[localStorage,sessionStorage].every(store=>!JSON.stringify(store).includes('PIP-LOCAL-732')))).toBe(true)
  await p.goto('/?view=recorder&lang=vi')
  await expect(p.getByRole('button',{name:'Bắt đầu ghi'})).toBeVisible({timeout:22000})
  await expect(p.getByRole('button',{name:'Làm trên bảng mẫu'})).toHaveCount(0)
  await shot(p,'supplier-mobile-recorder')
})

test('Supplier chat explains the visible case with the configured model',async({page:p})=>{
  test.skip(process.env.PA_LIVE!=='1')
  await runSupplierDemo(p,true)
  await press(p,'Mở trợ lý')
  const input=p.locator('.sol-compose textarea')
  await input.fill('Trong hai hợp đồng Lotus, mã nào trình ký được và vì sao hợp đồng kia vẫn bị giữ? So sánh phiên bản Risk và nêu tên người cần nhắc.')
  const result=p.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:90000})
  await input.press('Enter')
  const response=await result
  expect(response.ok()).toBe(true)
  const {reply,proposal}=await response.json()
  expect(proposal).toBeFalsy()
  console.log('Supplier response',JSON.stringify(reply).slice(0,900))
  expect(reply).toMatch(/26009/)
  expect(reply).toMatch(/26001/)
  expect(reply).toContain('Mai Linh')
  await expect(p.locator('.sol-turn').first()).toBeVisible()
  await shot(p,'supplier-chat')
  await p.keyboard.press('Escape')
  await press(p,'Mở trợ lý')
  await expect(p.locator('.sol-turn')).toHaveCount(0)
})

async function library(p:Page){
  return p.evaluate(()=>[localStorage,sessionStorage].map(store=>
    Object.entries(store).filter(([key])=>key.includes('atoms.pa.conversations.'))))
}
async function personalChat(p:Page){
  await p.goto('/?view=pa&lang=en')
  const input=p.getByLabel('Message assistant',{exact:true})
  await expect(input).toBeEditable({timeout:25000})
  await expect(p.locator('.work-window > .pa-shell')).toBeVisible()
  await expect(p.locator('.pa-top,.assistant-float')).toHaveCount(0)
  await input.fill('Personal sample PA-778')
  await input.press('Enter')
  await expect(p.locator('.sol-answer')).toHaveText('Personal answer')
  await press(p,'Save memory')
  await press(p,'New session')
  await p.reload()
  await press(p,'Chat history')
  await expect(p.locator('.sol-history-menu')).toContainText('Personal answer')
  await expect(p.locator('.sol-history-menu')).toContainText('Call me Kai')
  await shot(p,'main-pa-history')
  await press(p,'Personal sample PA-778')
  await expect(p.locator('.sol-answer')).toHaveText('Personal answer')
}

for(const demo of ['supplier','invoice'])test('Temporary '+demo+' chat cannot change the personal library',async({page:p})=>{
  test.setTimeout(225000)
  const sent:{message:string;history:unknown[];preferences:string[];view:{workspaceDemo?:string}}[]=[]
  await p.route('**/api/pa/learn/chat',r=>{
    const body=r.request().postDataJSON()
    const personal=body.view.page==='assistant'
    if(!personal)sent.push(body)
    return r.fulfill({json:{reply:personal?'Personal answer':'Temporary answer',tools:[],proposal:null,
      memory:{action:'remember',text:personal?'Call me Kai':'DEMO-NOTE-391'}}})
  })
  await personalChat(p)
  const before=await library(p)
  expect(JSON.stringify(before)).toContain('PA-778')
  if(demo==='supplier')await runSupplierDemo(p)
  else{
    await p.goto('/?view=workspace&lang=en')
    await press(p,'Watch example')
    const start=p.locator('.wk-handoff').getByRole('button',{name:'Start',exact:true})
    await expect(start).toBeVisible({timeout:85000})
    await start.click()
    await expect(p.locator('dialog.wk-complete')).toBeVisible({timeout:85000})
    await expect(p.locator('[data-saved="HD-008"]')).toContainText(/80[,.]000/)
    await p.keyboard.press('Escape')
  }
  await press(p,'Open assistant')
  await expect(p.locator('.sol-turn,.sol-controls,.sol-history,.sol-offer')).toHaveCount(0)
  const input=p.locator('.sol-compose textarea')
  for(const message of ['DEMO-QUESTION-391','What about next steps?']){
    await input.fill(message)
    await input.press('Enter')
    await expect(input).toHaveValue('')
    await expect(input).toBeEditable()
  }
  expect(sent[0]).toMatchObject({view:{workspaceDemo:demo},history:[],preferences:[]})
  expect(sent[1].history).toEqual([{user:'DEMO-QUESTION-391',assistant:'Temporary answer'}])
  await expect(p.locator('.sol-turn')).toHaveCount(2)
  await expect(p.locator('.sol-controls,.sol-history,.sol-offer')).toHaveCount(0)
  await expect(p.locator('.sol-compose')).toContainText('Temporary chat')
  await shot(p,'main-'+demo+'-drawer')
  await press(p,'Close assistant')
  await press(p,'Open assistant')
  await expect(p.locator('.sol-turn')).toHaveCount(0)
  await expect(input).toHaveValue('')
  expect(await library(p)).toEqual(before)
  expect(await p.evaluate(()=>[localStorage,sessionStorage].some(x=>JSON.stringify(x).includes('DEMO-QUESTION-391')))).toBe(false)
  await p.goto('/?view=workspace&mode=free&scratch=1&lang=en')
  await press(p,'Open assistant')
  await expect(p.locator('.sol-answer')).toHaveText('Personal answer')
  await press(p,'Chat history')
  await expect(p.locator('.sol-history-menu')).toContainText('Call me Kai')
  await p.goto('/?view=assistant&lang=en')
  await expect(p.locator('.sol-answer')).toHaveText('Personal answer')
  expect(await library(p)).toEqual(before)
})
