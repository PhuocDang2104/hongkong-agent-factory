import {chromium,expect,test,type BrowserContext,type Page,type Worker} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {shot} from './session'

const base=process.env.VNPT_FACTORY_PUBLIC_URL!
const pip=base+'/?view=pa&lang=vi&new=1'
const browser=base+'/?view=recorder&tool=browser&lang=vi'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const tap=(p:Page,name:string)=>button(p,name).click()
const panel=(p:Page)=>p.locator('.sol-turn .exec-agent').last()
type Env={web:Page;worker:Worker;context:BrowserContext;open:(p:Page)=>Promise<Page>}

test.beforeEach(()=>{
  test.skip(process.env.PA_LIVE!=='1')
  test.setTimeout(365000)
})

async function setup(exercise:(env:Env)=>Promise<void>){
  const folder=mkdtempSync('/tmp/atoms-exec-')
  const context=await chromium.launchPersistentContext('',{
    executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1440,height:900},
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage']})
  context.setDefaultTimeout(19000)
  const web=await context.newPage()
  const errors:string[]=[]
  web.on('pageerror',e=>errors.push(e.message.slice(0,100)))
  web.on('response',async r=>{
    if(r.request().method()!=='POST'||!r.url().includes('/api/pa/learn/'))return
    const path=r.url().split('/learn/')[1]
    const v=await r.json().catch(()=>({}))
    console.log('API',path,r.status(),v.detail||v.execution?.nodes||v.discovery?.stage||v.action||v.supported||'',
      v.assessment?.blockers||'',v.assessment?.recorder||'',v.receipt?.status||'')
    if(path==='execution/step'){
      const {view}=r.request().postDataJSON()
      if(view)console.log('Observation',view.pane,view.excerpts,view.controls,view.fields.map((f:any)=>f.label))
      if(v.facts)console.log('Selected',v.facts)
      expect(JSON.stringify(view??{})).not.toContain('DO-NOT-COLLECT')
    }
    if(path==='chat'){
      const body=r.request().postDataJSON()
      console.log('PIP',body.browser,body.device?.protocol,v.reply?.slice(0,490),v.discovery?.brief?.slice(0,450))
      expect(body.version).toBeUndefined()
    }
  })
  try{
    await web.goto(browser)
    const pending=web.waitForEvent('download')
    await web.getByRole('link',{name:'Tải tệp ZIP'}).click()
    const download=await pending
    const path=folder+'/atoms.zip'
    await download.saveAs(path)
    execFileSync('unzip',['-q',path,'-d',folder])
    const chrome=await context.browser()!.newBrowserCDPSession()
    const {id}=await chrome.send('Extensions.loadUnpacked',{path:folder})
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker')
    await expect(web.locator('.br-status')).toHaveText('Đã kết nối tiện ích')
    async function open(target:Page){
      await target.bringToFront()
      if(target.url().startsWith('https://')){
        const tabs=await chrome.send('Target.getTargets',{filter:[{type:'tab'}]})
        const tab=tabs.targetInfos.find(t=>t.url===target.url())!
        await chrome.send('Extensions.triggerAction' as any,{id,targetId:tab.targetId})
      }
      let popup=context.pages().find(p=>p.url()==='chrome-extension://'+id+'/popup.html')
      if(!popup){
        const created=context.waitForEvent('page')
        await worker.evaluate(async()=>{
          const api=(globalThis as any).chrome
          await api.tabs.create({url:api.runtime.getURL('popup.html'),active:false})
        })
        popup=await created
      }
      await expect(popup.locator('h1')).not.toHaveText('')
      console.log('Popup',await popup.locator('h1').innerText())
      return popup
    }
    await exercise({web,context,worker,open})
    expect(errors).toEqual([])
  }catch(e){
    console.log('DIAG',errors,await web.locator('body').innerText({timeout:2000}).then(t=>t.slice(-1500)).catch(()=>null))
    const worker=context.serviceWorkers()[0]
    if(worker)console.log('Stage',await worker.evaluate(async()=>{
      const s=(await (globalThis as any).chrome.storage.session.get('task')).task
      return {phase:s?.phase,step:s?.flow?.stage,sequence:s?.flow?.seq,last:s?.flow?.last,status:s?.outcome?.receipt?.status}
    }).catch(()=>null))
    await shot(web,'exec-error').catch(()=>{})
    for(const p of context.pages()){
      if(p.url().endsWith('popup.html'))console.log('Popup error',await p.locator('body').innerText().catch(()=>null))
    }
    throw e
  }finally{await context.close()}
}

async function submit(p:Page,text:string){
  const input=p.locator('#lr-message')
  if((p.viewportSize()?.width||0)<600){
    await p.locator('body').waitFor()
    await shot(p,'exec-mobile-start')
  }
  await input.fill(text)
  const response=p.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:180000})
  await input.press('Enter')
  const res=await response
  expect(res.status()).toBe(200)
  return res.json()
}

async function create(p:Page,text:string){
  await p.goto(pip)
  const answer=await submit(p,text)
  expect(answer.discovery?.stage).toBe('ready')
  await expect(button(p,'Lưu agent')).toBeVisible({timeout:40000})
  await shot(p,'exec-review')
  await tap(p,'Lưu agent')
  await expect(panel(p)).toBeVisible()
  return panel(p)
}

async function state(p:Page,name:string,timeout=20000){
  const badge=panel(p).locator('.exec-state')
  if(name==='review')await expect(badge).toHaveAttribute('data-state',/^(?!working$|source$|target$).+/,{timeout})
  await expect(badge).toHaveAttribute('data-state',name,{timeout:name==='review'?3000:timeout})
}

async function grant(env:Env,p:Page,role:'source'|'target'){
  const question=await env.open(p)
  const close=question.waitForEvent('close')
  await tap(question,role==='source'?'Cho phép tab nguồn':'Cho phép tab đích')
  await close
}

async function approve(env:Env,dest:Page,values:string[]){
  await state(env.web,'review',145000)
  const modal=await env.open(dest)
  for(const value of values)await expect(modal.locator('ol')).toContainText(value)
  await modal.locator('body').screenshot({path:'/evidence/exec-confirm.png'})
  await tap(modal,'Duyệt và áp dụng')
  await state(env.web,'verified',40000)
}

test('Pip execution • publish a recording, bind two REST rows and revoke the skill',async()=>setup(async env=>{
  const {web,context}=env
  const practice=base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=dispatch&lang=vi'
  const source=await context.newPage()
  await source.goto(practice)
  await web.bringToFront()
  await tap(web,'Ghi thao tác mới')
  await tap(await env.open(source),'Ghi trên tab này')
  await expect(web.getByText(/Đang ghi thao tác/)).toBeVisible()
  for(const [field,value] of [['reference','FICTITIOUS-ONLY'],['amount','13']]){
    await source.locator('#'+field).fill(value)
    await source.locator('#'+field).press('Tab')
  }
  await tap(source,'Xem trước phiếu')
  await web.bringToFront()
  await expect(web.locator('.br-steps li')).toHaveCount(3)
  await tap(web,'Dừng')
  await web.getByRole('combobox',{name:'Nguồn dữ liệu',exact:true}).selectOption('rest')
  await expect(web.locator('.br-feed')).toContainText('API mô phỏng')
  await web.getByLabel('Tên agent').fill('Điền mã và số phút vào phiếu sự cố')
  await web.getByLabel('Nguồn cho Mã tham chiếu').selectOption('code')
  await web.getByLabel('Nguồn cho Giá trị').selectOption('acknowledged')
  await web.locator('.br-workspace').getByRole('button',{name:'Tạo agent',exact:true}).click()
  await tap(web,'Dùng với Factory')
  await expect(button(web,'Ngừng chia sẻ')).toBeVisible()
  await shot(web,'exec-publish')
  const card=await create(web,'Tạo agent dùng lại kỹ năng trình duyệt đã chia sẻ “Điền mã và số phút vào phiếu sự cố”. Tra API REST mẫu theo code INC-004 rồi điền code và acknowledged vào phiếu trên tab đích theo bản ghi. Chạy thủ công, dừng nếu thiếu mã và đợi tôi duyệt trước khi điền.')
  await expect(card.locator('[data-skill="browser.recorded"]')).toContainText('Điền mã')
  await expect(card).not.toContainText('FICTITIOUS-ONLY')
  const dest=await context.newPage()
  for(const [i,code,minutes] of [[0,'INC-004','25'],[1,'INC-002','6']] as const){
    await dest.goto(practice)
    await web.bringToFront()
    if(i)await card.locator('input').fill(code)
    await tap(web,i?'Chạy lại':'Chạy agent')
    await state(web,'target')
    await grant(env,dest,'target')
    await expect(dest.locator('#reference')).toHaveValue('')
    await approve(env,dest,[code,minutes])
    await expect(dest.locator('output')).toContainText(code+' · '+minutes)
  }
  await web.goto(browser)
  await tap(web,'Ngừng chia sẻ')
  await expect(button(web,'Dùng với Factory')).toBeVisible()
  await web.goto(base+'/?view=pa&lang=vi')
  await tap(web,'Chạy lại')
  await expect(panel(web).locator('.exec-state')).toHaveAttribute('data-state',/stale|lost|422|changed/)
  await expect(dest.locator('output')).toContainText('INC-002 · 6')
}))

test('Pip execution • API only without an extension, save and run with another key',async({page})=>{
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>console.log('Mobile UI error',e.message.slice(0,160)))
  page.on('response',r=>{if(r.url().includes('/api/pa/learn/'))console.log('Mobile',r.url().split('/learn/')[1],r.status())})
  await page.setViewportSize({width:390,height:844})
  const card=await create(page,'Tạo agent chạy thủ công tra API REST mẫu của ATOMS theo mã sự cố code INC-004. Trả về service và số phút acknowledged trong Pip. Nếu không có đúng một dòng thì dừng. Chỉ đọc, không sửa gì.')
  await expect(card.locator('[data-skill="connector.rest"]')).toBeVisible()
  await expect(card.locator('[data-skill="browser.edit"]')).toHaveCount(0)
  await tap(page,'Chạy agent')
  await state(page,'reported')
  await expect(card.locator('.exec-state')).toContainText('25')
  await card.locator('input').fill('INC-002')
  await tap(page,'Chạy lại')
  await expect(card.locator('.exec-state')).toContainText('acknowledged · 6')
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy()
  await shot(page,'exec-mobile')
})

const task='Tạo agent chạy thủ công. Đọc tin nhắn mới nhất trong tab Zalo Web tôi cấp quyền, tìm đúng dòng theo tên mặt hàng trong tab Excel Web tôi chọn. Điền tiến độ vào cột F và người phụ trách vào cột G theo tin nhắn. Không đổi các ô khác. Nếu trùng tên thì dừng. Tôi duyệt trước khi ghi. Chỉ dùng dữ liệu mô phỏng.'

test('Pip execution • Zalo to Excel, save and rerun on changed data',async()=>setup(async env=>{
  const {web,context,worker}=env
  const card=await create(web,task)
  await expect(card.locator('[data-skill="browser.observe"]')).toBeVisible()
  await expect(card.locator('[data-skill="browser.edit"]')).toBeVisible()
  await expect(card.locator('[data-skill="hitl"]')).toBeVisible()
  await tap(web,'Chạy agent')
  await state(web,'source')
  const chat=await context.newPage(), sheet=await context.newPage()
  await chat.goto(base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=chat&lang=vi')
  await sheet.goto(base+'/?view=recorder&demo=grid&lang=vi')
  const values=()=>sheet.locator('tbody input').evaluateAll(els=>els.map(e=>(e as HTMLInputElement).value))
  const before=['Đã đặt','Huy','Mới','','Đã nhận','An']
  await expect(sheet.locator('tbody input')).toHaveCount(6)
  expect(await values()).toEqual(before)
  await grant(env,chat,'source')
  await state(web,'target')
  await grant(env,sheet,'target')
  await state(web,'review',95000)
  expect(await values()).toEqual(before)
  await approve(env,sheet,['Lan','Đang chờ báo giá'])
  const first=['Đã đặt','Huy','Đang chờ báo giá','Lan','Đã nhận','An']
  expect(await values()).toEqual(first)
  await shot(sheet,'exec-first')
  await web.bringToFront()
  await shot(web,'exec-receipt')
  await web.goto(base+'/?view=agents&mode=2d&lang=vi')
  await expect(web.locator('.exec-library')).toBeVisible()
  await web.locator('.exec-library>summary').click()
  await web.locator('.exec-library>details>summary').first().click()
  await shot(web,'exec-library')
  await chat.getByLabel('Tin nhắn mẫu').fill('Màn hình chuyển cho Mai phụ trách. Đang kiểm tra.')
  await tap(chat,'Thêm tin')
  await expect(chat.locator('article p')).toHaveCount(2)
  await shot(chat,'exec-new-source')
  await web.goto(pip)
  const answer=await submit(web,'Chạy lại agent web vừa lưu cho tôi.')
  expect(answer.resume).toBeTruthy()
  await expect(panel(web)).toBeVisible()
  await tap(web,'Chạy lại')
  await state(web,'source')
  await grant(env,chat,'source')
  await state(web,'target')
  await grant(env,sheet,'target')
  await approve(env,sheet,['Mai','Đang kiểm tra'])
  expect(await values()).toEqual(['Đang kiểm tra','Mai',...first.slice(2)])
  await shot(sheet,'exec-second')
  expect(await worker.evaluate(async()=>Object.keys(await (globalThis as any).chrome.storage.local.get(null)))).toEqual([])
  expect(await web.evaluate(()=>JSON.stringify(localStorage))).not.toContain('Màn hình chuyển cho Mai')
}))

test('Pip execution • opens unseen panels, scrolls, switches and computes from a sample API',async()=>setup(async env=>{
  const {context,web}=env
  await context.route('https://*.example.test/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:
    r.request().url().includes('queue.')?
      '<main><details><summary>Incoming</summary><div style="height:1060px">Scroll down to the latest update</div>'+
      '<p>INC-004 · Elapsed time 65 minutes</p><p hidden>DO-NOT-COLLECT</p><p>OTP DO-NOT-COLLECT</p></details></main>':
      '<main><button aria-controls="tab2" aria-selected="false" role="tab" onclick="document.getElementById(\'tab2\').hidden=false;this.setAttribute(\'aria-selected\',\'true\')">Metrics</button>'+
      '<section hidden id="tab2"><label>Extra minutes <input></label><label>Token <input value="DO-NOT-COLLECT"></label></section></main>'}))
  const text='Tạo agent chạy từng lượt. Trên tab nguồn mở mục Incoming, cuộn xuống đọc mã sự cố và số phút Elapsed time từ dòng mới nhất. Dùng API REST mẫu của ATOMS tra code, lấy acknowledged. Tính số phút thêm bằng Elapsed time trừ acknowledged. Trên tab đích mở mục Metrics rồi điền kết quả duy nhất vào ô Extra minutes. Nếu không tìm được đúng một mã thì dừng. Chờ tôi duyệt trước khi ghi.'
  const card=await create(web,text)
  for(const skill of ['connector.rest','lookup','sheet.compute','browser.edit'])
    await expect(card.locator('[data-skill="'+skill+'"]')).toBeVisible()
  await tap(web,'Chạy agent')
  const from=await context.newPage(),to=await context.newPage()
  await from.goto('https://queue.example.test/updates')
  await to.goto('https://review.example.test/tracker')
  await grant(env,from,'source')
  await state(web,'target')
  await grant(env,to,'target')
  await state(web,'review',180000)
  expect(await from.locator('details').evaluate(el=>el.hasAttribute('open'))).toBe(true)
  expect(await from.evaluate(()=>scrollY)).toBeGreaterThan(0)
  await expect(to.getByLabel('Extra minutes')).toHaveValue('')
  await approve(env,to,['40'])
  await expect(to.getByLabel('Extra minutes')).toHaveValue('40')
  await expect(to.getByLabel('Token')).toHaveValue('DO-NOT-COLLECT')
  await web.bringToFront()
  await shot(web,'exec-mixed')
}))
