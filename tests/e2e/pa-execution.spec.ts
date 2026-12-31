import {chromium,expect,test,type BrowserContext,type Page,type Worker} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {shot} from './session'
import {submitOriginal} from './mirror-originals'

const base=process.env.ATOMS_FACTORY_PUBLIC_URL!
const pip=base+'/?view=pa&lang=vi&new=1'
const browser=base+'/?view=recorder&tool=browser&lang=vi'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const tap=(p:Page,name:string)=>button(p,name).click()
const panel=(p:Page)=>p.locator('.pip-chat-turn .exec-agent').last()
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
  await web.goto(pip)
  const disabled=await submit(web,'Chạy lại agent vừa lưu với cùng bản ghi.')
  expect(disabled.resume).toBeUndefined()
  expect(disabled.reply).toContain('ngừng chia sẻ')
}))

test('Pip execution • combine a sandboxed and approved skill with a new destination',async()=>setup(async env=>{
  const {web,context}=env
  await web.goto(pip)
  const tested=web.waitForResponse(r=>r.url().endsWith('/learn/project/preview'),{timeout:130000})
  const answer=await submit(web,'Tạo agent chạy thủ công đọc toàn bộ bảng incidents mẫu của ATOMS. Phân loại từng sự cố theo số phút acknowledged: trên 15 ghi late, từ 15 trở xuống ghi ok. Nếu thiếu số phút thì tách dòng báo riêng. Chỉ hiện bảng trong Studio gồm code và cột nhãn mới sla. Không gửi ra ngoài.')
  expect(answer.discovery?.stage).toBe('ready')
  const preview=await (await tested).json()
  expect(preview.trace.decision).toBe('EXTEND')
  await expect(web.locator('.skill-review')).toContainText('ca đạt')
  await shot(web,'exec-new-skill')
  const passed=web.waitForResponse(r=>r.url().endsWith('/learn/skills/decision'))
  const created=web.waitForResponse(r=>r.url().endsWith('/learn/project'),{timeout:60000})
  await tap(web,'Duyệt kỹ năng và tạo agent')
  expect((await passed).status()).toBe(200)
  await web.waitForURL(/view=canvas/,{waitUntil:'commit'})
  expect((await created).status()).toBe(200)
  const name=preview.review.generated.contract.name
  await context.route('https://form.example.test/**',route=>route.fulfill({contentType:'text/html; charset=utf-8',
    body:'<label>SLA label <input></label>'}))
  const card=await create(web,'Tạo agent mới chạy thủ công. Tìm đúng một sự cố có code INC-004 trong bảng incidents mẫu ATOMS. '+
    'Dùng lại kỹ năng đã duyệt “'+name+'” để tính nhãn sla. Chép đúng nhãn vào ô SLA label trong biểu mẫu trên tab đích tôi cấp quyền. '+
    'Thiếu hoặc trùng mã thì dừng, chỉ ghi sau khi tôi duyệt. Không bấm gửi.')
  await expect(card.locator('[data-skill="sheet.derive"]')).toContainText(name)
  await expect(card.locator('[data-skill="browser.edit"]')).toBeVisible()
  const dest=await context.newPage()
  await dest.goto('https://form.example.test/')
  await web.bringToFront()
  await tap(web,'Chạy agent')
  await state(web,'target')
  await grant(env,dest,'target')
  await approve(env,dest,['late'])
  await expect(dest.getByLabel('SLA label')).toHaveValue('late')
  await web.bringToFront()
  await shot(web,'exec-reuse-approved')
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
  await page.goto(pip)
  const rerun=await submit(page,'Chạy lại agent tra cứu vừa lưu với mã INC-003.')
  expect(rerun.resume).toBeTruthy()
  await expect(panel(page).locator('input')).toHaveValue('INC-003')
  await tap(page,'Chạy lại')
  await state(page,'reported')
  const bad=await submit(page,'Chạy lại cùng agent cho mã INC-999.')
  expect(bad.resume).toBeUndefined()
  expect(bad.discovery?.stage).not.toBe('ready')
})

const task='Tạo agent chạy thủ công. Đọc tin nhắn mới nhất trong tab Zalo Web tôi cấp quyền, tìm đúng dòng theo tên mặt hàng trong tab Excel Web tôi chọn. Điền tiến độ vào cột F và người phụ trách vào cột G theo tin nhắn. Không đổi các ô khác. Nếu trùng tên thì dừng. Tôi duyệt trước khi ghi. Chỉ dùng dữ liệu mô phỏng.'

async function openSampleChat(source:Page){
  await source.goto(base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=chat&lang=vi')
  // An unconfigured origin can open the office instead. Verify the source before granting access.
  const firstMessage=source.locator('.br-practice article p').first()
  await expect(firstMessage).toBeVisible()
  await expect(firstMessage).toContainText('Máy in để Lan phụ trách nhé. Đang chờ báo giá.')
}

async function allowSession(env:Env,tab:Page,label:string){
  const popup=await env.open(tab)
  await expect(popup.locator('#session')).toBeVisible()
  const notice=popup.locator('#info')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('Chỉ dùng dữ liệu mẫu')
  await expect(notice).toContainText('gửi dữ liệu trên trang tới nhà cung cấp AI')
  await expect(notice).toContainText('cùng tác vụ trên các tab này trong phiên')
  await expect(notice).toContainText('Trang có thể tự lưu')
  const closing=popup.waitForEvent('close')
  await popup.locator('body').screenshot({path:'/evidence/'+label+'.png'})
  await tap(popup,'Cho phép và chạy trong phiên này')
  await closing
}

test('Session consent • one decision for two runs, reject spoofing, duplicate rows and revoke',async()=>setup(async env=>{
  const {web,context,worker}=env
  const card=await create(web,task.replace('Tôi duyệt trước khi ghi.', 'Tôi cấp quyền một lần cho phiên này trong tiện ích.'))
  const source=await context.newPage(),dest=await context.newPage()
  await openSampleChat(source)
  await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
  const values=()=>dest.locator('tbody input').evaluateAll(els=>els.map(e=>(e as HTMLInputElement).value))
  const permissions=()=>worker.evaluate(async()=>(await (globalThis as any).chrome.storage.session.get('permissions')).permissions||[])
  await web.bringToFront()
  const launches:string[]=[]
  web.on('request',r=>{if(r.url().endsWith('/execution/begin'))launches.push(r.postDataJSON().request)})
  await tap(web,'Chạy agent')
  await state(web,'source')
  await grant(env,source,'source')
  await state(web,'target')
  expect(await permissions()).toHaveLength(0)
  await allowSession(env,dest,'session-consent')
  await state(web,'verified',105000)
  const first=['Đã đặt','Huy','Đang chờ báo giá','Lan','Đã nhận','An']
  expect(await values()).toEqual(first)
  const saved=await permissions()
  expect(saved).toHaveLength(1)
  expect(JSON.stringify(saved)).not.toMatch(/Lan|Máy in|\?view|Đang chờ|status|atomix.demo/)
  expect(saved[0].fields).toHaveLength(2)
  await web.bringToFront()
  const blocked=await card.locator('.exec-primary').evaluate(button=>new Promise(resolve=>{
    const id=crypto.randomUUID()
    const onReply=(e:MessageEvent)=>{
      if(e.data?.channel!=='atoms.extension.1'||e.data?.id!==id)return
      window.removeEventListener('message',onReply)
      resolve(e.data.reply)
    }
    window.addEventListener('message',onReply)
    const {runAgent,runDigest}=(button as HTMLButtonElement).dataset
    window.postMessage({channel:'atoms.web.1',id,request:{op:'launch',id:runAgent,digest:runDigest,lookup:'',
      session:localStorage.getItem('atoms.recorder.browser.v1'),nonce:crypto.randomUUID()}},location.origin)
  }))
  expect(blocked).toEqual({ok:false,reason:'restricted'})
  expect(launches).toHaveLength(1)
  await source.getByLabel('Tin nhắn mẫu').fill('Màn hình chuyển cho Mai phụ trách. Đang kiểm tra.')
  await tap(source,'Thêm tin')
  await web.bringToFront()
  await web.setViewportSize({width:390,height:844})
  await web.emulateMedia({reducedMotion:'reduce'})
  const result=web.waitForResponse(r=>r.url().endsWith('/execution/step')&&r.request().postDataJSON().action==='complete',{timeout:110000})
  await tap(web,'Chạy lại')
  expect((await (await result).json()).receipt).toMatchObject({status:'verified',authorization:'session',done:2})
  await state(web,'verified')
  const second=['Đang kiểm tra','Mai',...first.slice(2)]
  expect(await values()).toEqual(second)
  expect(launches).toHaveLength(2)
  expect(await permissions()).toEqual(saved)
  expect(await worker.evaluate(async()=>Object.keys(await (globalThis as any).chrome.storage.local.get(null)))).toEqual([])
  await shot(dest,'session-second-result')
  await web.bringToFront()
  expect(await web.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy()
  await shot(web,'session-mobile')
  await source.getByLabel('Tin nhắn mẫu').fill('Máy in chuyển cho Bình phụ trách. Đang chờ giao.')
  await tap(source,'Thêm tin')
  await dest.evaluate(()=>{
    const extra=document.querySelector('tbody tr:nth-child(2)')!.cloneNode(true) as HTMLElement
    extra.style.position='absolute'
    extra.style.top='2000px'
    document.querySelector('tbody')!.append(extra)
  })
  await web.bringToFront()
  await tap(web,'Chạy lại')
  await state(web,'ambiguous',105000)
  expect((await values()).slice(0,6)).toEqual(second)
  await expect(dest.locator('tbody input').last()).not.toHaveValue('Bình')
  const popup=await env.open(dest)
  await popup.locator('body').screenshot({path:'/evidence/session-revoke.png'})
  await tap(popup,'Thu hồi quyền đã cấp cho tab này')
  await expect.poll(permissions).toHaveLength(0)
  await web.bringToFront()
  await tap(web,'Chạy lại')
  await state(web,'source')
  await tap(web,'Dừng phiên')
  await state(web,'cancelled')
  expect((await values()).slice(0,6)).toEqual(second)
}))

test('Session authorization • native activeTab, keyboard, new REST key, navigation and account boundaries',async()=>setup(async env=>{
  const {web,context,worker}=env
  const card=await create(web,'Tạo agent chạy thủ công tra API REST mẫu theo mã sự cố code INC-004. Điền duy nhất số phút acknowledged vào ô Acknowledged minutes trên tab biểu mẫu tôi cấp quyền. Thiếu mã hoặc trùng mã thì dừng. Không gửi biểu mẫu. Tôi cấp quyền khi bắt đầu.')
  await expect(card.locator('[data-skill="connector.rest"]')).toBeVisible()
  const form='https://form.example.test/acknowledgement'
  await context.route(form+'*',r=>r.fulfill({contentType:'text/html',body:
    '<main><label>Acknowledged minutes<input></label><label>Notes<input value="KEEP"></label></main>'}))
  const dest=await context.newPage()
  await dest.goto(form)
  const minutes=dest.getByLabel('Acknowledged minutes')
  const perms=()=>worker.evaluate(async()=>(await (globalThis as any).chrome.storage.session.get('permissions')).permissions||[])
  await web.bringToFront()
  await tap(web,'Chạy agent')
  await state(web,'target')
  const popup=await env.open(dest)
  await tap(popup,'EN')
  const allow=button(popup,'Allow and run for this session')
  await expect(allow).toBeVisible()
  const notice=popup.locator('#info')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('Synthetic data only')
  await expect(notice).toContainText('send page data to the configured AI provider')
  await expect(notice).toContainText('this task on these tabs for this session')
  await expect(notice).toContainText('The site may auto-save')
  await expect(popup.locator('#site')).toContainText('https://form.example.test')
  await popup.locator('body').screenshot({path:'/evidence/session-en.png'})
  await allow.press('Enter')
  await state(web,'verified',95000)
  await expect(minutes).toHaveValue('25')
  await expect(dest.getByLabel('Notes')).toHaveValue('KEEP')
  await web.bringToFront()
  await card.locator('input').fill('INC-002')
  const rerun=web.waitForResponse(r=>r.url().endsWith('/execution/begin'))
  await button(web,'Chạy lại').press('Enter')
  const started=await rerun
  expect(started.request().postDataJSON().lookup).toBe('INC-002')
  expect((await started.json()).goal).toContain('INC-002')
  await expect(minutes).toHaveValue('6',{timeout:95000})
  await state(web,'verified')
  await expect(dest.getByLabel('Notes')).toHaveValue('KEEP')
  expect(await perms()).toHaveLength(1)
  await expect(card.locator('.exec-state')).toContainText('Đã dùng quyền trong phiên')
  await expect(card.locator('details p')).toContainText('INC-004')
  await dest.reload()
  await expect.poll(perms).toHaveLength(0)
  await web.bringToFront()
  await tap(web,'Chạy lại')
  await state(web,'target')
  await expect(minutes).toHaveValue('')
  await allowSession(env,dest,'session-reloaded')
  await state(web,'verified',95000)
  await expect(minutes).toHaveValue('6')
  expect(await perms()).toHaveLength(1)
  await web.bringToFront()
  // Same Studio tab, same profile ID in a message. A role change must invalidate the old grant.
  await web.evaluate(()=>{
    sessionStorage.setItem('atomix.demo.session','linh.nn@acb.example')
    window.postMessage({channel:'atoms.web.1',id:crypto.randomUUID(),request:{op:'inventory',
      session:localStorage.getItem('atoms.recorder.browser.v1')}},location.origin)
  })
  await expect.poll(perms).toHaveLength(0)
  await web.evaluate(()=>sessionStorage.removeItem('atomix.demo.session'))
  await tap(web,'Chạy lại')
  await state(web,'target')
  await tap(web,'Dừng phiên')
  await state(web,'cancelled')
  await expect(minutes).toHaveValue('6')
}))

test('Factory CDP • title-only field on a granted HTTPS tab, review and trusted input',async()=>setup(async env=>{
  const {web,context}=env
  await create(web,'Tạo agent chạy thủ công tra API REST mẫu theo mã sự cố code INC-004. Điền duy nhất số phút acknowledged vào ô Acknowledged minutes trên tab biểu mẫu tôi cấp quyền. Thiếu mã hoặc trùng mã thì dừng. Không gửi biểu mẫu. Tôi duyệt từng lượt trước khi ghi.')
  const form='https://form.example.test/advanced'
  await context.route(form,r=>r.fulfill({contentType:'text/html',body:
    '<main><input title="Acknowledged minutes"><input aria-label="Notes" value="KEEP">'+
    '<input title="Password" value="DO-NOT-COLLECT"></main>'}))
  const dest=await context.newPage()
  await dest.goto(form)
  const minutes=dest.getByTitle('Acknowledged minutes')
  await minutes.evaluate(el=>el.addEventListener('input',event=>{
    el.setAttribute('data-trusted',String(event.isTrusted))
  }))
  await web.bringToFront()
  await tap(web,'Chạy agent')
  await state(web,'target')
  const popup=await env.open(dest)
  await expect(popup.locator('#ax')).not.toBeChecked()
  await popup.locator('#ax').press('Space')
  await expect(popup.locator('#ax')).toBeChecked()
  await tap(popup,'Cho phép tab đích')
  await state(web,'review',95000)
  await expect(minutes).toHaveValue('')
  await approve(env,dest,['25'])
  await expect(minutes).toHaveValue('25')
  await expect(minutes).toHaveAttribute('data-trusted','true')
  await expect(dest.getByLabel('Notes')).toHaveValue('KEEP')
  await expect(dest.getByTitle('Password')).toHaveValue('DO-NOT-COLLECT')
}))

test('Session consent • direct browser instruction across tabs, changed data and changed task',async()=>setup(async env=>{
  const {web,context,worker}=env
  await tap(web,'Dùng yêu cầu mẫu')
  await tap(web,'Bắt đầu phiên')
  await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','source')
  const chat=await context.newPage(),dest=await context.newPage()
  await openSampleChat(chat)
  await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
  const inputs=dest.locator('tbody input')
  await expect(inputs).toHaveCount(6)
  await tap(await env.open(chat),'Đọc tab nguồn')
  await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','target')
  await allowSession(env,dest,'session-direct')
  await expect(inputs.nth(3)).toHaveValue('Lan',{timeout:65000})
  await expect(web.locator('.br-output')).toContainText('2/2')
  await chat.getByLabel('Tin nhắn mẫu').fill('Màn hình chuyển cho Mai phụ trách. Đang kiểm tra.')
  await tap(chat,'Thêm tin')
  await web.bringToFront()
  await tap(web,'Bắt đầu phiên')
  await expect(inputs.nth(1)).toHaveValue('Mai',{timeout:65000})
  await expect(web.locator('.br-output')).toContainText('2/2')
  const afterwards=()=>inputs.evaluateAll(els=>els.map(e=>(e as HTMLInputElement).value))
  expect(await afterwards()).toEqual(['Đang kiểm tra','Mai','Đang chờ báo giá','Lan','Đã nhận','An'])
  await web.bringToFront()
  await web.getByLabel('Việc cần làm').fill('Chỉ đọc người phụ trách và điền vào cột G.')
  await tap(web,'Bắt đầu phiên')
  await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','source')
  expect(await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.session.get('permissions')).permissions)).toEqual([])
  await tap(web,'Hủy phiên')
  expect(await afterwards()).toEqual(['Đang kiểm tra','Mai','Đang chờ báo giá','Lan','Đã nhận','An'])
}))

test('Pip execution • Zalo to Excel, save and rerun on changed data',async()=>setup(async env=>{
  const {web,context,worker}=env
  const card=await create(web,task)
  await expect(card.locator('[data-skill="browser.observe"]')).toBeVisible()
  await expect(card.locator('[data-skill="browser.edit"]')).toBeVisible()
  await expect(card.locator('[data-skill="hitl"]')).toBeVisible()
  await tap(web,'Chạy agent')
  await state(web,'source')
  const chat=await context.newPage(), sheet=await context.newPage()
  await openSampleChat(chat)
  await sheet.goto(base+'/?view=recorder&demo=grid&lang=vi')
  const values=()=>sheet.locator('tbody input').evaluateAll(els=>els.map(e=>(e as HTMLInputElement).value))
  const before=['Đã đặt','Huy','Mới','','Đã nhận','An']
  await expect(sheet.locator('tbody input')).toHaveCount(6)
  expect(await values()).toEqual(before)
  await grant(env,chat,'source')
  await state(web,'target')
  await grant(env,sheet,'target')
  await state(web,'review',95000)
  await shot(sheet,'exec-ready-to-review')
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

test('Pip execution • offer a verified manual alternative and open teaching for an unknown routine',async()=>setup(async env=>{
  const {web}=env
  await web.goto(pip)
  const answer=await submit(web,"Tạo agent theo dõi liên tục nhóm chat trên tab web mẫu. Mỗi khi có một tin mới, đối chiếu tên hàng duy nhất ở bảng tính trên tab khác. Chép trạng thái vào cột F, người phụ trách vào cột G, thiếu thì giữ nguyên. Nếu trùng tên thì dừng, chờ tôi duyệt mọi thay đổi. Nếu không hỗ trợ theo dõi nền thì đề xuất phương án khả thi cho đúng các bước trên.")
  console.log('Scope options',answer.discovery?.choices)
  expect(answer.discovery.stage).toBe('clarify')
  expect(answer.assessment.id).toBeUndefined()
  const select=web.locator('.pa-answers button').filter({hasText:'Chạy từng lượt'})
  await expect(select).toBeVisible()
  await shot(web,'exec-alternative')
  await select.click()
  await expect(button(web,'Lưu agent')).toBeVisible({timeout:140000})
  await expect(web.locator('.pa-brief [data-skill="browser.edit"]')).toBeVisible()
  await web.goto(pip)
  const teach=await submit(web,"Tạo một agent tự động làm theo quy trình nội bộ ở giao diện đặc thù chưa có trường hiển thị, tôi muốn chỉ bạn từng thao tác. Làm sao dạy được?")
  expect(teach.discovery?.stage).toBe('clarify')
  expect(['screen','record']).toContain(teach.assessment?.recorder)
  await expect(web.locator('.pa-answers a')).toHaveAttribute('href',/view=recorder/)
}))

test('Pip execution • stop on cancel, stale source and an off-screen duplicate',async()=>setup(async env=>{
  const {web,context}=env
  await create(web,task)
  await tap(web,'Chạy agent')
  await state(web,'source')
  await tap(web,'Dừng phiên')
  await state(web,'cancelled')
  const source=await context.newPage(),dest=await context.newPage()
  await openSampleChat(source)
  await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
  const target=dest.locator('tbody input').nth(2)
  for(const scenario of ['changed','duplicate']){
    await web.bringToFront()
    await tap(web,'Chạy lại')
    await state(web,'source')
    await grant(env,source,'source')
    await state(web,'target')
    if(scenario==='duplicate')await dest.evaluate(()=>{
      const extra=document.querySelector('tbody tr:nth-child(2)')!.cloneNode(true) as HTMLElement
      extra.style.position='absolute'
      extra.style.top='2000px'
      document.querySelector('tbody')!.append(extra)
    })
    await grant(env,dest,'target')
    if(scenario==='changed'){
      await state(web,'review',75000)
      await source.getByLabel('Tin nhắn mẫu').fill('Máy in để Nam phụ trách. Đang kiểm tra.')
      await tap(source,'Thêm tin')
      await tap(await env.open(dest),'Duyệt và áp dụng')
      await state(web,'changed',30000)
    }else{
      await state(web,'ambiguous',65000)
    }
    await expect(target).toHaveValue('Mới')
  }
  const history=web.waitForResponse(r=>r.url().endsWith('/learn/execution'))
  await web.goto(base+'/?view=agents&mode=2d&lang=vi')
  const saved=await (await history).json()
  expect(saved.agents[0].last).toMatchObject({status:'ambiguous',done:0})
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

// These are separate, explicitly supervised trials. Neither is a background subscription.
// Only the two browser surfaces are synthetic. Pip, Factory, the extension and approvals are real.
for (const example of ['progress', 'invoices'] as const) {
  test('Mirror original to supervised trial · ' + example, async () => setup(async env => {
    const { web, context } = env
    if (process.env.PA_SIGNED_MIRROR === '1') {
      await web.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
      await web.route('https://accounts.google.com/**', route => route.abort())
      await web.goto(base+'/login?lang=vi')
      await web.locator('#sign-in button[type=submit]').press('Enter')
      await web.waitForURL(/view=(?:agents|mirror-setup)/, {waitUntil:'commit'})
    }
    await web.goto(pip)
    const initial = await submitOriginal(web, example, 'extension-' + example)
    const progress = example === 'progress'
    const singlePass = initial.discovery.choices.find((s:string) => s.startsWith('Chạy từng lượt'))
    expect(singlePass, 'Factory must check the supervised alternative before Pip offers it').toBeTruthy()
    const preview = web.waitForResponse(r => r.url().endsWith('/learn/project/preview'), {timeout:185000})
    console.log('Explicitly selecting the verified one-pass alternative')
    await web.locator('.pa-answers button').filter({ hasText: singlePass }).first().click()
    const result = await (await preview).json()
    expect(result.planning?.prechecked).toBeTruthy()
    await expect(button(web,'Lưu agent')).toBeVisible({timeout:30000})
    await shot(web,example+'-proposal')
    const saving = web.waitForResponse(r => r.url().endsWith('/learn/project'), {timeout:120000})
    await tap(web,'Lưu agent')
    const saved = await (await saving).json()
    expect(saved.factory?.phase).toBe('TESTED')
    console.log('Factory saved',example,saved.factory.phase,saved.execution.nodes)
    await expect(panel(web).locator('[data-skill="browser.observe"]')).toBeVisible()
    await expect(panel(web).locator('[data-skill="browser.edit"]')).toBeVisible()
    await expect(panel(web).locator('[data-skill="hitl"]')).toBeVisible()
    await tap(web,'Chạy agent')
    await state(web,'source')
    const source=await context.newPage(), dest=await context.newPage()
    if (progress) {
      await openSampleChat(source)
      await dest.goto(base+'/?view=recorder&demo=grid&lang=vi')
      await expect(dest.locator('tbody input')).toHaveCount(6)
    } else {
      await source.goto(base.replace('127.0.0.1','localhost')+'/?view=recorder&demo=incoming&lang=vi')
      await dest.goto(base+'/?view=recorder&demo=pending&lang=vi')
      await expect(source.locator('.br-cells')).toContainText('An Phát')
      await expect(dest.locator('.br-cells input')).toHaveCount(5)
    }
    const readValues=(selector:string)=>dest.locator(selector).evaluateAll(els=>els.map(el=>(el as HTMLInputElement).value))
    const groups:string[]=[]
    web.on('request',req=>{
      if(req.url().endsWith('/execution/step')){
        const view=req.postDataJSON().view
        if(view?.pane==='target')groups.push(view.group||'')
      }
    })
    const values=()=>readValues(progress?'tbody input':'.br-cells input')
    const untouched=await readValues(progress?'input:not(tbody input)':'input:not(.br-cells input)')
    const before=progress?['Đã đặt','Huy','Mới','','Đã nhận','An']:['','','','','Giữ nguyên']
    expect(await values()).toEqual(before)
    await grant(env,source,'source')
    await state(web,'target')
    await grant(env,dest,'target')
    await state(web,'review',110000)
    if(!progress)expect(groups).toContain('Dòng mới')
    expect(await values()).toEqual(before)
    await approve(env,dest,progress?['Lan','Đang chờ báo giá']:['HD-102','An Phát','2.500.000','28/12'])
    const after=await values()
    console.log('Verified DOM',example,after)
    expect(await readValues(progress?'input:not(tbody input)':'input:not(.br-cells input)')).toEqual(untouched)
    expect(after).toEqual(progress?['Đã đặt','Huy','Đang chờ báo giá','Lan','Đã nhận','An']
      :['HD-102','An Phát','2.500.000 đồng','28/12','Giữ nguyên'])
    await shot(dest,example+'-result')
    await web.bringToFront()
    await shot(web,example+'-receipt')
    if (!progress) {
      await dest.reload()
      await expect(dest.locator('.br-cells input')).toHaveCount(5)
      await source.getByRole('combobox', {name:'Hóa đơn hiện tại'}).selectOption({label:'HD-305'})
      await expect(source.locator('.br-cells')).toContainText('Minh Long')
      await web.bringToFront()
      await tap(web,'Chạy lại')
      await state(web,'source')
      await grant(env,source,'source')
      await state(web,'target')
      await grant(env,dest,'target')
      await state(web,'review',95000)
      expect(await values()).toEqual(before)
      await approve(env,dest,['HD-305','Minh Long','3.740.000','15/01'])
      expect(await values()).toEqual(['HD-305','Minh Long','3.740.000 đồng','15/01','Giữ nguyên'])
      console.log('Verified second invoice',await values())
      await shot(dest,'invoices-rerun')
    }
  }))
}
