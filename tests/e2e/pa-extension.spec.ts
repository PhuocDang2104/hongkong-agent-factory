import { chromium,expect,test,type BrowserContext,type Page,type Worker } from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync} from 'node:fs'
import {shot} from './session'

const base=process.env.ATOMS_FACTORY_PUBLIC_URL!
const studio=base+'/?view=recorder&tool=browser&lang=vi'
const demo=base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=dispatch&lang=vi'
const tap=(p:Page,name:string)=>p.getByRole('button',{name,exact:true}).click()
const status=(p:Page)=>p.locator('.br-status')

async function download(){
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']})
  const folder=mkdtempSync('/tmp/atoms-addon-')
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}})
    await page.goto(studio)
    await expect(status(page)).toHaveText('Chưa kết nối tiện ích',{timeout:16000})
    await expect(page.locator('.br-example')).toHaveCount(0)
    await expect(page.getByRole('img',{name:'Developer mode'})).toHaveAttribute('src',/developer-mode-en/)
    await expect(page.getByRole('img',{name:'Load unpacked'})).toHaveAttribute('src',/load-unpacked-en/)
    await shot(page,'extension-install')
    const pending=page.waitForEvent('download')
    await page.getByRole('link',{name:'Tải tệp ZIP'}).click()
    const file=await pending
    expect(file.suggestedFilename()).toBe('atoms-recorder.zip')
    await file.saveAs('/evidence/atoms-recorder.zip')
    const archive='/evidence/atoms-recorder.zip'
    const names=execFileSync('unzip',['-Z1',archive],{encoding:'utf-8'}).trim().split('\n')
    expect(names.sort()).toEqual(['accessibility.js','bridge.js','consent.js','direct-worker.js','direct.js','execution.js',
      'frames.js','manifest.json','mapping.js','page.js','popup.css','popup.html','popup.js','settle.js','surfaces.js','worker.js'])
    execFileSync('unzip',['-q',archive,'-d',folder])
    for(const name of names.filter(x=>x.endsWith('.js')))execFileSync('node',['--check',folder+'/'+name])
    expect(JSON.parse(readFileSync(folder+'/manifest.json','utf8')).manifest_version).toBe(3)
    await page.setViewportSize({width:390,height:844})
    await tap(page,'English')
    await expect(status(page)).toHaveText('Extension not connected')
    await expect(page.getByRole('img',{name:'Developer mode'})).toHaveAttribute('src',/developer-mode-en/)
    await expect(page.getByRole('img',{name:'Load unpacked'})).toHaveAttribute('src',/load-unpacked-en/)
    expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy()
    await shot(page,'extension-install-mobile')
    return folder
  }finally{await browser.close()}
}

// Load the real popup document in a background extension tab, keeping the selected target active.
// Its buttons and worker use the same chrome.* APIs as a toolbar click, without a mocked bridge.
async function popup(context:BrowserContext,worker:Worker,target:Page){
  await target.bringToFront()
  const next=context.waitForEvent('page',{timeout:12000})
  await worker.evaluate(async()=>{
    const api=(globalThis as any).chrome
    await api.tabs.create({url:api.runtime.getURL('popup.html'),active:false})
  })
  const page=await next
  await page.waitForLoadState()
  await expect(page.locator('h1')).not.toHaveText('')
  return page
}
async function enter(page:Page,field:string,s:string){
  await page.locator(field).pressSequentially(s,{delay:24})
  await page.locator(field).press('Tab')
}

// The chat bridge returns a coarse availability hint and cannot read or actuate a recipe.
async function checkPipBridge(context:BrowserContext,expected:'connected'|'recorded'|'busy'){
  const page=await context.newPage()
  try{
    await page.goto(base+'/?view=pa&lang=vi')
    const result=await page.evaluate(async()=>{
      const query=(op:string)=>new Promise<unknown>(resolve=>{
        const id=crypto.randomUUID()
        const receive=(event:MessageEvent)=>{
          if(event.source===window&&event.origin===location.origin&&event.data?.id===id&&
             event.data?.channel==='atoms.extension.1')resolve(event.data.reply)
        }
        window.addEventListener('message',receive)
        window.setTimeout(()=>{window.removeEventListener('message',receive);resolve(null)},1800)
        window.postMessage({channel:'atoms.web.1',id,request:{op}},location.origin)
      })
      return Promise.all(['capabilities','status','arm'].map(query))
    })
    expect(result).toEqual([{ok:true,value:expected},null,null])
  }finally{await page.close()}
}

test('install actual ZIP, record the source and execute approved mappings on a different tab',async()=>{
  test.setTimeout(175000)
  const folder=await download()
  const context=await chromium.launchPersistentContext('',{executablePath:process.env.PA_CHROME,
    headless:false,args:['--disable-dev-shm-usage','--disable-extensions-except='+folder,'--load-extension='+folder],
    viewport:{width:1440,height:900}})
  context.setDefaultTimeout(10500)
  const web=await context.newPage()
  const source=await context.newPage()
  const dest=await context.newPage()
  const errors:string[]=[]
  const requests:unknown[]=[]
  web.on('request',r=>{if(r.method()==='POST')requests.push(r.postDataJSON())})
  for(const p of [web,source,dest])p.on('pageerror',e=>errors.push(e.message.slice(0,130)))
  try{
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:14000})
    await web.goto(studio)
    await expect(status(web)).toHaveText('Đã kết nối tiện ích',{timeout:15000})
    await expect(web.locator('.br-install')).toHaveCount(0)
    await expect(web.getByRole('link',{name:'Mở phiếu mẫu ở tab mới'})).toHaveAttribute('href','/?view=recorder&demo=dispatch&lang=vi')
    await checkPipBridge(context,'connected')
    await source.goto(demo)
    await dest.goto(demo)
    await web.bringToFront()
    await tap(web,'Ghi thao tác mới')
    await expect(web.getByText('Chọn tab để làm mẫu')).toBeVisible()
    const from=await popup(context,worker,source)
    await tap(from,'Ghi trên tab này')
    await expect(web.getByText(/Đang ghi thao tác/)).toBeVisible()
    await source.bringToFront()
    // A credential-like control must be ignored. Inputs in other tabs must not be collected.
    await source.evaluate(()=>{
      const input=document.createElement('input')
      input.type='password';input.id='credential';input.placeholder='Passcode'
      document.body.prepend(input)
    })
    await enter(source,'#credential','FAKE-DO-NOT-LOG')
    await enter(source,'#reference','MANUAL-01')
    await enter(source,'#amount','15')
    await source.locator('#team').press('ArrowDown')
    await source.locator('#team').press('Tab')
    await source.locator('#urgent').check()
    await tap(source,'Xem trước phiếu')
    await expect(source.locator('output')).toContainText('MANUAL-01 · 15 · Dữ liệu · Ưu tiên')
    await source.locator('#credential').evaluate(el=>el.remove())
    await shot(source,'extension-record')
    await web.bringToFront()
    await expect(web.locator('.br-steps li')).toHaveCount(5,{timeout:9000})
    await shot(web,'extension-active')
    await checkPipBridge(context,'busy')
    await tap(web,'Dừng')
    await expect(web.locator('.br-steps')).not.toContainText('Passcode')
    const feeds=web.getByRole('combobox',{name:'Nguồn dữ liệu',exact:true})
    await expect(feeds).toBeVisible({timeout:7500})
    console.log('Recorded fields',await web.locator('.br-steps').innerText())
    for(const name of ['sheets','excel','rest']){
      await feeds.selectOption(name)
      await expect(web.locator('.br-feed')).toContainText('API mô phỏng',{timeout:17500})
      if(name!=='rest'){
        const index=name==='sheets'?1:2
        await web.getByLabel('Dòng dữ liệu').selectOption({index})
        await expect(web.locator('.br-feed')).toContainText(name==='sheets'?'240080':'319999.999')
      }
      console.log('API',name,await web.locator('.br-feed').innerText())
    }
    await web.getByLabel('Tên agent').fill('Điền phiếu sự cố')
    await web.getByLabel('Nguồn cho Mã tham chiếu').selectOption('code')
    await web.getByLabel('Nguồn cho Giá trị').selectOption('acknowledged')
    await shot(web,'extension-bindings')
    await web.locator('.br-workspace').getByRole('button',{name:'Tạo agent',exact:true}).click()
    await expect(web.getByText('Chạy ở tab khác')).toBeVisible({timeout:17000})
    await web.reload()
    await expect(web.getByText('Điền phiếu sự cố',{exact:true})).toBeVisible({timeout:14000})
    await checkPipBridge(context,'recorded')
    await web.getByLabel('Dòng dữ liệu').selectOption({index:3})
    await expect(web.locator('.br-feed')).toContainText('INC-004')
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible({timeout:16500})
    await expect(dest.locator('#reference')).toHaveValue('')
    const same=await popup(context,worker,source)
    await expect(same.locator('#description')).toContainText('Chọn một tab khác')
    await expect(same.locator('#action')).toBeHidden()
    await same.close()
    // On HTTPS, test a different view on the same origin. Loopback also covers a different host.
    await dest.goto(base+(base.startsWith('https:')?'/?view=recorder&sheet=incidents&lang=vi':'/?view=recorder&demo=dispatch&lang=vi'))
    const wrong=await popup(context,worker,dest)
    await expect(wrong.locator('#description')).toContainText('Cần cùng trang')
    await expect(wrong.locator('#action')).toBeHidden()
    await wrong.close()
    await dest.goto(demo)
    const to=await popup(context,worker,dest)
    await expect(to.locator('ol')).toContainText('INC-004')
    await expect(to.locator('ol')).toContainText('25')
    await tap(to,'Chạy trên tab này')
    await expect(dest.locator('output')).toHaveText('INC-004 · 25 · Dữ liệu · Ưu tiên',{timeout:12500})
    await expect(web.getByText(/Đã thực hiện 5\/5/)).toBeVisible({timeout:9000})
    expect(JSON.stringify(requests)).not.toMatch(/FAKE-DO-NOT-LOG|MANUAL-01|password|selector|localhost/i)
    expect(errors).toEqual([])
    await shot(dest,'extension-target')
    await web.bringToFront()
    await expect(web.locator('.br-feed')).toContainText('INC-004')
    await shot(web,'extension-done')
    console.log('RUN',await dest.locator('output').textContent())
    await dest.reload()
    await web.getByLabel('Dòng dữ liệu').selectOption({index:1})
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible({timeout:16500})
    const repeat=await popup(context,worker,dest)
    await expect(repeat.locator('ol')).toContainText('INC-002')
    await tap(repeat,'Chạy trên tab này')
    await expect(dest.locator('output')).toHaveText('INC-002 · 6 · Dữ liệu · Ưu tiên',{timeout:12500})
    await expect(web.getByText(/Đã thực hiện 5\/5/)).toBeVisible({timeout:9000})
    console.log('REPEAT',await dest.locator('output').textContent())
    // Changing the target field to a password after approval must fail before writing anything.
    await dest.reload()
    // The Studio clock renders every second and restores the demo input's default type.
    // Keep the simulated site change in force for the entire run, including retry delays.
    await dest.locator('#reference').evaluate(e=>{
      const protect=()=>{if(e.getAttribute('type')!=='password')e.setAttribute('type','password')}
      protect()
      new MutationObserver(protect).observe(e,{attributes:true,attributeFilter:['type']})
    })
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible({timeout:16500})
    const denied=await popup(context,worker,dest)
    await expect(dest.locator('#reference')).toHaveAttribute('type','password')
    await tap(denied,'Chạy trên tab này')
    await expect(web.getByText(/Đã dừng sau 0\/5/)).toBeVisible({timeout:13000})
    await expect(dest.locator('#reference')).toHaveAttribute('type','password')
    await expect(dest.locator('#reference')).toHaveValue('')
    await expect(dest.locator('output')).toHaveCount(0)
    // Non-unique locators are unsafe even if either candidate alone would accept the edit.
    await dest.reload()
    await dest.locator('#reference').evaluate(el=>el.parentElement?.after(el.parentElement.cloneNode(true)))
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible({timeout:16500})
    await tap(await popup(context,worker,dest),'Chạy trên tab này')
    await expect(web.getByText(/Có nhiều ô trùng tên/)).toBeVisible({timeout:8000})
    expect(await dest.locator('#reference').evaluateAll(fields=>fields.map(el=>(el as HTMLInputElement).value))).toEqual(['',''])
    expect(errors).toEqual([])
  }catch(e){
    console.log('WORKER',await context.serviceWorkers()[0].evaluate(async()=>{
      const task=(await (globalThis as any).chrome.storage.session.get('task')).task
      return {phase:task?.phase,reason:task?.reason,done:task?.done,firstTarget:JSON.stringify(task?.steps[0]?.target)}
    }).catch(()=>null))
    console.log('DIAG',errors,await web.locator('.br-workspace').innerText({timeout:1000}).catch(()=>null))
    for(const [index,p] of context.pages().entries()){
      if(p.url().endsWith('popup.html'))console.log('POPUP',await p.locator('body').innerText().catch(()=>null))
      if(p===web||p===source||p===dest)await shot(p,'extension-error-'+index).catch(()=>{})
    }
    throw e
  }finally{await context.close()}
})

test('direct browser: fresh extension, cross-tab DOM edits, stale approval and a new unseen form',async()=>{
  test.skip(process.env.PA_LIVE!=='1')
  test.setTimeout(240000)
  const folder=await download()
  const context=await chromium.launchPersistentContext('',{
    executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1440,height:900},
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage']})
  context.setDefaultTimeout(12000)
  const web=await context.newPage(),source=await context.newPage(),dest=await context.newPage()
  const errors:string[]=[]
  for(const p of [web,source,dest])p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
  try{
    const chrome=await context.browser()!.newBrowserCDPSession()
    const {id}=await chrome.send('Extensions.loadUnpacked',{path:folder})
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000})
    const library=()=>worker.evaluate(async()=>Object.keys(await (globalThis as any).chrome.storage.local.get(null)))
    expect(await library()).toEqual([])
    await web.goto(studio)
    await web.bringToFront()
    await expect(status(web)).toHaveText('Đã kết nối tiện ích',{timeout:14000})
    const stage=(name:string)=>expect(web.locator('.br-direct')).toHaveAttribute('data-stage',name,{timeout:47000})
    async function analyze(){
      await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','review',{timeout:7000})
      await web.bringToFront()
      const pending=web.waitForResponse(r=>r.url().endsWith('/learn/browser/plan'),{timeout:50000})
      await tap(web,'Đề xuất thay đổi')
      const res=await pending
      expect(res.status()).toBe(200)
      console.log('live DOM plan',await res.json())
      expect(res.request().postData()).not.toMatch(/DO-NOT-SEND|https?:|selector|innerHTML/)
      await stage('approve')
    }
    async function apply(p:Page){
      const ask=await popup(context,worker,p)
      await expect(ask.locator('#action')).toBeVisible()
      await tap(ask,'Áp dụng trên tab này')
    }
    await tap(web,'Dùng yêu cầu mẫu')
    await tap(web,'Bắt đầu phiên')
    await stage('source')
    await source.goto(base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=chat&lang=vi')
    await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
    await expect(source.locator('.br-practice p')).toContainText('Máy in')
    await expect(dest.locator('tbody input')).toHaveCount(6)
    for(const sample of [source,dest]){
      const bar=await sample.locator('.br-bar').boundingBox()
      const body=await sample.locator('.br-practice > :nth-child(2)').boundingBox()
      expect(body!.y).toBeGreaterThanOrEqual(bar!.y+bar!.height-1)
    }
    await shot(source,'direct-source')
    const cells=()=>dest.locator('tbody input').evaluateAll(els=>els.map(e=>(e as HTMLInputElement).value))
    const before=await cells()
    expect(before).toEqual(['Đã đặt','Huy','Mới','','Đã nhận','An'])
    await tap(await popup(context,worker,source),'Đọc tab nguồn')
    await stage('target')
    const denied=await popup(context,worker,source)
    await expect(denied.locator('#action')).toBeHidden()
    await denied.close()
    await tap(await popup(context,worker,dest),'Đọc tab đích')
    await analyze()
    expect(await cells()).toEqual(before)
    await shot(web,'direct-review')
    const wrong=await popup(context,worker,source)
    await expect(wrong.locator('#action')).toBeHidden()
    await wrong.close()
    await apply(dest)
    await expect(web.getByText(/Đã kiểm tra lại 2\/2/)).toBeVisible()
    const expected=['Đã đặt','Huy','Đang chờ báo giá','Lan','Đã nhận','An']
    expect(await cells()).toEqual(expected)
    console.log('sample Zalo to Excel',before,await cells())
    await shot(dest,'direct-result')
    // An edit to the source invalidates the whole approval.
    await dest.reload()
    await web.bringToFront()
    await tap(web,'Bắt đầu phiên')
    await tap(await popup(context,worker,source),'Đọc tab nguồn')
    await stage('target')
    await tap(await popup(context,worker,dest),'Đọc tab đích')
    await analyze()
    await source.locator('.br-practice p').evaluate(el=>el.textContent='Máy in chuyển cho Hà.')
    await apply(dest)
    await expect(web.getByText(/Số ô đã kiểm tra 0\/2/)).toBeVisible()
    expect(await cells()).toEqual(before)
    // Unrelated HTTPS origins, served by the fixture only. No special IDs or host permissions.
    await context.route('https://*.example.test/**',r=>r.fulfill({contentType:'text/html',body:
      r.request().url().includes('dispatch.')?
        '<article><p hidden>DO-NOT-SEND</p><p>OTP DO-NOT-SEND</p><p>Parcel KG-42 goes to Atlas at Gate 9.</p></article>':
        '<main><label>Loading bay <select><option>Gate 2</option><option>Gate 9</option></select></label>'+
        '<label>Courier <input></label><label>Token <input value="DO-NOT-SEND"></label><button>Submit</button></main>'}))
    await source.goto('https://dispatch.example.test/orders')
    await dest.goto('https://supply.example.test/logistics')
    async function grant(p:Page){
      await p.bringToFront()
      const read=()=>worker.evaluate(async()=>{
        const [tab]=await (globalThis as any).chrome.tabs.query({active:true,lastFocusedWindow:true})
        return tab.url||''
      })
      expect(await read()).toBe('')
      const tabs=await chrome.send('Target.getTargets',{filter:[{type:'tab'}]})
      const tab=tabs.targetInfos.find(t=>t.url===p.url())!
      await chrome.send('Extensions.triggerAction' as any,{id,targetId:tab.targetId})
      await expect.poll(read).toBe(p.url())
      return context.pages().find(q=>q.url()==='chrome-extension://'+id+'/popup.html')??await popup(context,worker,p)
    }
    await web.bringToFront()
    await web.getByLabel('Việc cần làm').fill('For parcel KG-42 set Courier to the carrier name and Loading bay to the gate from the source message.')
    await tap(web,'Bắt đầu phiên')
    await tap(await grant(source),'Đọc tab nguồn')
    await stage('target')
    await tap(await grant(dest),'Đọc tab đích')
    await analyze()
    await apply(dest)
    await expect(web.getByText(/Đã kiểm tra lại 2\/2/)).toBeVisible()
    await expect(dest.getByLabel('Courier')).toHaveValue('Atlas')
    await expect(dest.locator('select')).toHaveValue('Gate 9')
    await expect(dest.getByLabel('Token')).toHaveValue('DO-NOT-SEND')
    expect(await library()).toEqual([])
    await web.bringToFront()
    await web.setViewportSize({width:390,height:844})
    await tap(web,'English')
    await expect(web.getByText('Use browser directly',{exact:true})).toBeVisible()
    expect(await web.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy()
    await shot(web,'direct-mobile')
    expect(errors).toEqual([])
  }catch(e){
    console.log('direct diagnostics',errors,await web.locator('.br-workspace').innerText({timeout:1000}).catch(()=>null))
    for(const p of context.pages())if(p.url().endsWith('popup.html'))console.log('popup',await p.locator('body').innerText().catch(()=>null))
    await shot(web,'direct-error').catch(()=>{})
    throw e
  }finally{await context.close()}
})

test('Pip direct handoff for guest and sample sign-in, then literal single-tab edit',async()=>{
  test.skip(process.env.PA_LIVE!=='1')
  test.setTimeout(260000)
  const folder=await download()
  const context=await chromium.launchPersistentContext('',{executablePath:process.env.PA_CHROME,
    headless:false,args:['--disable-dev-shm-usage','--disable-extensions-except='+folder,'--load-extension='+folder],
    viewport:{width:1440,height:900}})
  try{
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:14000})
    const page=await context.newPage()
    page.setDefaultTimeout(18000)
    const goal='Tạo agent đọc tin nhắn mới nhất trên tab Zalo Web, tìm đúng dòng theo tên hàng rồi điền tiến độ cột F và người phụ trách cột G vào tab Excel Web. Tôi chọn hai tab, kiểm tra thay đổi và xác nhận trước khi ghi. Chỉ dùng dữ liệu mẫu.'
    for(const login of [false,true]){
      if(login){
        await page.goto(base+'/login?lang=vi',{waitUntil:'domcontentloaded'})
        await page.locator('#sign-in button[type=submit]').press('Enter')
        await page.waitForURL(/view=(?:agents|mirror-setup)/,{waitUntil:'commit'})
        await page.goto(base+'/?view=agents&mode=2d&lang=vi')
        await tap(page,'Tạo agent')
      }
      console.log('opened PA',login)
      if(!login)await page.goto(base+'/?view=pa&lang=vi&new=1')
      await page.locator('#lr-message').fill(goal)
      const pending=page.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:115000})
      await page.locator('#lr-message').press('Enter')
      const res=await pending
      const answer=await res.json()
      console.log('Pip route',{login,mode:res.request().postDataJSON().browser,route:answer.assessment?.recorder,reply:answer.reply})
      expect(res.request().postDataJSON().device?.protocol).toBe(2)
      expect(answer.discovery?.stage).toBe('ready')
      await expect(page.locator('.pa-brief [data-skill="browser.observe"]')).toBeVisible({timeout:35000})
      await expect(page.locator('.pa-brief [data-skill="browser.edit"]')).toBeVisible()
      await expect(page.getByRole('button',{name:'Lưu agent',exact:true})).toBeVisible()
      expect(page.url()).not.toContain('Zalo')
      console.log('Factory proposed an approved-tab workflow',login)
    }
    await page.goto(studio)
    await tap(page,'Dùng lời nhắn')
    await page.getByLabel('Việc cần làm').fill('Điền Lan vào ô phụ trách của dòng Màn hình. Giữ nguyên tiến độ.')
    await tap(page,'Bắt đầu phiên')
    const dest=await context.newPage()
    await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
    const field=dest.locator('tbody input').nth(1)
    await expect(field).toHaveValue('Huy')
    await tap(await popup(context,worker,dest),'Đọc tab đích')
    await expect(page.locator('.br-direct')).toHaveAttribute('data-stage','review')
    await page.bringToFront()
    await tap(page,'Đề xuất thay đổi')
    await expect(page.locator('.br-direct')).toHaveAttribute('data-stage','approve',{timeout:47000})
    await expect(field).toHaveValue('Huy')
    await tap(await popup(context,worker,dest),'Áp dụng trên tab này')
    await expect(page.getByText(/Đã kiểm tra lại 1\/1/)).toBeVisible()
    await expect(field).toHaveValue('Lan')
  }finally{await context.close().catch(()=>{})}
})

// Synthetic HTTPS page is fulfilled entirely inside Playwright. No host grant in the manifest.
// Chrome's extension debugging API is enabled only in this fresh, isolated QA profile.
test('outside Studio: grant activeTab through Chrome and reuse a verified Factory run',async()=>{
  test.skip(process.env.PA_LIVE!=='1')
  test.setTimeout(140000)
  const form='https://forms.example.test/operations'
  const folder=await download()
  const context=await chromium.launchPersistentContext('',{
    executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1440,height:900},
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage']})
  context.setDefaultTimeout(9500)
  try{
    const chrome=await context.browser()!.newBrowserCDPSession()
    const web=await context.newPage()
    await web.goto(studio)
    await expect(status(web)).toHaveText('Chưa kết nối tiện ích')
    const {id}=await chrome.send('Extensions.loadUnpacked',{path:folder})
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000})
    await expect(status(web)).toHaveText('Đã kết nối tiện ích')
    await context.route(form+'*',r=>r.fulfill({contentType:'text/html',body:
      '<main><h1>Service desk</h1><label>Case ID <input id="ticket"></label>'+
      '<button type="button" onclick="document.querySelector(\'output\').textContent=document.querySelector(\'input\').value">Preview</button><output></output></main>'}))
    const source=await context.newPage(),dest=await context.newPage()
    await source.goto(form)
    await dest.goto(form+'?copy=1')
    async function activate(target:Page){
      await target.bringToFront()
      const readURL=()=>worker.evaluate(async()=>{
        const [tab]=await (globalThis as any).chrome.tabs.query({active:true,lastFocusedWindow:true})
        return tab.url||''
      })
      expect(await readURL()).toBe('')
      const tabs=await chrome.send('Target.getTargets',{filter:[{type:'tab'}]})
      const tab=tabs.targetInfos.find(t=>t.url===target.url())
      if(!tab)throw Error('Missing tab '+JSON.stringify(tabs.targetInfos.map(({type,url})=>({type,url}))))
      await chrome.send('Extensions.triggerAction' as any,{id,targetId:tab.targetId})
      await expect.poll(readURL).toBe(target.url())
      console.log('Chrome action granted temporary access',target===source?'source':'destination')
      // Toolbar popups are not exposed as pages by all versions of Playwright.
      const actual=context.pages().find(p=>p.url()==='chrome-extension://'+id+'/popup.html')
      console.log('Toolbar document',actual?'direct':'extension page')
      return actual??await popup(context,worker,target)
    }
    await web.bringToFront()
    await tap(web,'Ghi thao tác mới')
    await tap(await activate(source),'Ghi trên tab này')
    await source.bringToFront()
    await enter(source,'#ticket','TEST-01')
    await tap(source,'Preview')
    await expect(web.locator('.br-steps li')).toHaveCount(2)
    await web.bringToFront()
    await tap(web,'Dừng')
    const feeds=web.getByRole('combobox',{name:'Nguồn dữ liệu',exact:true})
    await feeds.selectOption('factory')
    await expect(web.getByRole('alert')).toContainText('biên nhận')
    const factory=await web.evaluate(async()=>{
      async function call(endpoint:string,payload:object){
        const reply=await fetch('/api/pa/learn/'+endpoint,{method:'POST',headers:{
          'Content-Type':'application/json','X-Recorder-Session':localStorage.getItem('atoms.recorder.browser.v1')!
        },body:JSON.stringify(payload)})
        if(!reply.ok)throw Error(endpoint+' '+reply.status)
        return reply.json()
      }
      const empty={version:0}
      const draft=await call('interpret',{locale:'vi',consent:true,previous:empty,
        actions:{source:'incidents',steps:[{skill:'filter',args:['acknowledged','>','15']},{skill:'sort',args:['acknowledged','desc']}]},
        message:'Dùng bảng sự cố incidents, chỉ giữ các dòng có acknowledged lớn hơn 15 phút, sắp xếp giảm dần theo acknowledged. Giữ các cột gốc, ghi vào bảng mẫu.'})
      const ref=({id,version}:{id:string;version:number})=>({id,version})
      let job=await call('submit',{draft:ref(draft),job:empty})
      for(const action of ['CONFIRM','PROPOSE','TEST','APPROVE','APPLY']){
        if(action==='APPROVE'&&!job.report.passed)throw Error('Failed sandbox checks')
        job=await call('advance',{job:ref(job),action})
      }
      const run=await call('run',{job:ref(job),batch:'sample'})
      return {model:draft.usage[0].model,phase:run.phase,receipt:!!run.result.receipt,
        rows:run.result.rows.map((row:{code:string})=>row.code)}
    })
    console.log('Factory returned',factory)
    expect(factory).toMatchObject({phase:'APPLIED',receipt:true,rows:['INC-004','INC-001']})
    await tap(web,'Đọc lại nguồn')
    await expect(web.locator('.br-feed')).toContainText('Đã có biên nhận',{timeout:14000})
    await web.getByLabel('Nguồn cho Case ID').selectOption('code')
    await web.locator('.br-workspace').getByRole('button',{name:'Tạo agent',exact:true}).click()
    await expect(web.getByText('Chạy ở tab khác')).toBeEnabled({timeout:14000})
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible({timeout:15000})
    const pending=await activate(dest)
    await expect(dest.locator('input')).toHaveValue('')
    await expect(pending.locator('ol')).toContainText('INC-004')
    await tap(pending,'Chạy trên tab này')
    await expect(dest.locator('output')).toHaveText('INC-004')
    await expect(web.getByText(/Đã thực hiện 2\/2/)).toBeVisible()
    await web.bringToFront()
    await expect(web.locator('.br-feed')).toContainText('Đã có biên nhận')
    await shot(web,'extension-factory')
    await chrome.send('Extensions.uninstall',{id})
    await expect(status(web)).toHaveText('Chưa kết nối tiện ích')
  }finally{await context.close()}
})
