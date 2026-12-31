import {chromium,expect,test,type Page} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync} from 'node:fs'

const evidence=process.env.ATOMIX_EVIDENCE!
const live=process.env.P1_LIVE==='1'
const rounds=Number(process.env.P0_ROUNDS||5)
const goal='Copy Team and Status from the source record to their matching fields exactly. Leave Notes unchanged.'
const tap=(page:Page,name:string)=>page.getByRole('button',{name,exact:true}).click()
const layouts=['plain','iframe','shadow','nested','nested-cdp','external'] as const
type Layout=typeof layouts[number]

async function setup(build:'baseline'|'candidate',baseURL:string|undefined){
  if(!baseURL)throw new Error('P1 requires a configured Playwright baseURL')
  const url=new URL(baseURL)
  const base=url.origin
  // Keep the external frame cross-origin even with Playwright's localhost default.
  url.hostname=url.hostname==='127.0.0.1'?'localhost':'127.0.0.1'
  const external=url.origin
  const folder=mkdtempSync('/tmp/atoms-p1-')
  execFileSync('unzip',['-q',evidence+'/'+build+'.zip','-d',folder])
  const context=await chromium.launchPersistentContext('',{
    executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1280,height:800},
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage']})
  context.setDefaultTimeout(12000)
  const chrome=await context.browser()!.newBrowserCDPSession()
  await chrome.send('Extensions.loadUnpacked',{path:folder})
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker')
  await worker.evaluate(()=>{
    const g=globalThis as any
    let started=0
    g.chrome.storage.onChanged.addListener((changes:any,area:string)=>{
      const s=changes.task?.newValue
      if(!s||area!=='session')return
      if(s.direct?.stage==='running'&&!started)started=performance.now()
      if(started&&['finished','error'].includes(s.phase)){
        g.result={ms:Math.round(performance.now()-started),phase:s.phase,done:s.done,reason:s.reason}
        started=0
      }
    })
  })
  const web=await context.newPage()
  await web.goto(base+'/?view=recorder&tool=browser&lang=vi')
  await expect(web.locator('.br-status')).toHaveText('Đã kết nối tiện ích')
  await web.getByLabel('Việc cần làm').fill(goal)
  async function popup(target:Page){
    await target.bringToFront()
    const next=context.waitForEvent('page')
    await worker.evaluate(async()=>{
      const api=(globalThis as any).chrome
      await api.tabs.create({url:api.runtime.getURL('popup.html'),active:false})
    })
    const p=await next
    await expect(p.locator('h1')).not.toHaveText('')
    return p
  }
  let calls=0,leak=false
  const endpoint='**/api/pa/learn/browser/plan'
  web.on('request',request=>{
    if(!request.url().endsWith('/browser/plan'))return
    calls++
    if(/DO-NOT-COLLECT|https?:|frameId|shadowRoot|selector/.test(request.postData()||''))leak=true
  })
  let beforePlan:undefined|(()=>Promise<void>)
  if(!live)await web.route(endpoint,async route=>{
    const {fields,excerpts}=route.request().postDataJSON()
    if(beforePlan)await beforePlan()
    const key=excerpts[0].match(/^Item: (\w+) · /)?.[1]||''
    const edits=['Team','Status'].map(label=>({
      field:fields.findIndex((f:any)=>f.label===label&&(!key||f.row.includes(key))),key,evidence:1,
      value:excerpts[0].split(' · ').find((s:string)=>s.startsWith(label+': '))?.slice(label.length+2)}))
    const valid=edits.every(e=>e.field>=0&&e.value)
    await route.fulfill({json:{reason:valid?'ready':'missing',edits:valid?edits:[]}})
  })

  async function sample(layout:Layout,count:number,guard=false){
    const source=await context.newPage(),target=await context.newPage()
    const framed=['iframe','nested','nested-cdp','external'].includes(layout)
    const shadow=['shadow','nested','nested-cdp'].includes(layout)
    const child=(layout==='external'?external:base)+'/p1-inner'
    const controls='<label>Team <input id="team"></label><label>Status <input id="status"></label>'+
      '<input aria-label="Notes" value="Keep"><input aria-label="Token" value="DO-NOT-COLLECT">'
    const inner=shadow?`<div id="host"></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML=${JSON.stringify(controls)}</script>`:controls
    await target.route(child,r=>r.fulfill({contentType:'text/html',body:inner}))
    await target.route(base+'/p1-target',r=>r.fulfill({contentType:'text/html',body:
      framed?`<iframe width="820" height="240" src="${child}"></iframe>`:inner}))
    const nestedSource=layout.startsWith('nested')&&build==='candidate'&&guard
    await source.route(base+'/p1-source',r=>r.fulfill({contentType:'text/html',body:
      nestedSource?'<iframe srcdoc="<div id=host></div>"></iframe>':'<p id="record"></p>'}))
    await source.goto(base+'/p1-source')
    await target.goto(base+'/p1-target')
    if(nestedSource)await source.frameLocator('iframe').locator('#host').evaluate(el=>{
      el.attachShadow({mode:'open'}).innerHTML='<p id="record"></p>'
    })
    const record=(nestedSource?source.frameLocator('iframe'):source).locator('#record')
    const form=framed?target.frameLocator('iframe'):target
    const team=form.locator('#team'),status=form.locator('#status')
    await expect(team).toBeVisible()
    await team.evaluate(el=>el.addEventListener('input',event=>el.setAttribute('data-trusted',String(event.isTrusted))))
    const samples=[]
    for(let i=0;i<count;i++){
      const owner='Ops'+(i+1),stage='Ready'+(i+1)
      await record.evaluate((el,text)=>el.textContent=text,'Team: '+owner+' · Status: '+stage)
      const prior=calls
      const fresh=i===0||build==='baseline'&&layout!=='plain'
      if(guard&&i===2)await team.evaluate(el=>{
        const label=el.closest('label')!
        label.parentNode!.appendChild(label)
      })
      if(guard&&i===3)beforePlan=async()=>{
        await target.locator('iframe').evaluate((el:HTMLIFrameElement)=>{el.src=el.src})
        await expect(team).toHaveValue('')
      }
      if(guard&&i===3)await record.evaluate(el=>el.textContent='Team: Ops4 · Status: Ready4 · Revision: Latest')
      await web.bringToFront()
      await worker.evaluate(()=>{(globalThis as any).result=null})
      await tap(web,'Bắt đầu phiên')
      if(fresh){
        await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','source')
        await tap(await popup(source),'Đọc tab nguồn')
        await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','target')
        const p=await popup(target)
        if(layout==='external'&&build==='candidate'){
          await expect(p.locator('#frame')).toBeVisible()
          await p.locator('#frame').selectOption('1')
          if(i===0)await p.locator('body').screenshot({path:evidence+'/frame.png'})
        }
        if(layout==='nested-cdp')await p.locator('#ax').check()
        await p.locator('#session').click()
      }
      await expect.poll(()=>worker.evaluate(()=>(globalThis as any).result),{timeout:live?48000:12000}).toBeTruthy()
      const result=await worker.evaluate(()=>(globalThis as any).result)
      const ok=result.phase==='finished'&&result.done===2
      if(ok){
        await expect(team).toHaveValue(owner)
        await expect(status).toHaveValue(stage)
        if(layout==='nested-cdp')await expect(team).toHaveAttribute('data-trusted','true')
      }else{
        await expect(team).toHaveValue('')
        await expect(status).toHaveValue('')
      }
      await expect(form.getByLabel('Notes')).toHaveValue('Keep')
      expect(leak).toBeFalsy()
      const sample={build,layout,i,calls:calls-prior,...result,ok}
      console.log('P1',JSON.stringify(sample))
      samples.push(sample)
      if(build==='candidate'){
        const grants=await worker.evaluate(async()=>((await (globalThis as any).chrome.storage.session.get('permissions')).permissions||[]))
        expect(JSON.stringify(grants)).not.toMatch(/Ops\d|Ready\d|DO-NOT-COLLECT|record|Status|Notes/)
        if(guard&&i===3){
          expect(ok).toBeFalsy()
          expect(grants).toHaveLength(0)
        }else{
          expect(ok,JSON.stringify(sample)).toBeTruthy()
          expect(sample.calls).toBe(i===0||guard&&i===2?1:0)
        }
      }else expect(ok).toBe(layout==='plain')
      await web.bringToFront()
      await expect(web.locator('.br-direct')).not.toHaveAttribute('data-stage','running')
    }
    beforePlan=undefined
    await source.close()
    await target.close()
    return samples
  }
  return {base,sample,context,web,popup,worker,countCalls:()=>calls}
}

test('P1 frames, shadow controls, mapping and invalidation on 8104',async({baseURL})=>{
  test.skip(process.env.P1_BENCH!=='1')
  test.setTimeout(600000)
  const data=[]
  const order=['baseline','candidate'] as const
  for(const build of process.env.P0_REVERSE==='1'?[...order].reverse():order){
    const {sample,context}=await setup(build,baseURL)
    try{
      const activeLayouts=live?['plain' as const]:layouts
      for(const layout of activeLayouts)data.push(...await sample(layout,rounds))
      if(!live&&build==='candidate')await sample('nested',4,true)
    }finally{await context.close()}
  }
  writeFileSync(evidence+'/samples.json',JSON.stringify(data,null,2))
})

test('P1 live nested forms read new values without a second plan',async({baseURL})=>{
  test.skip(process.env.P1_BENCH!=='1'||!live)
  test.setTimeout(240000)
  const {context,sample}=await setup('candidate',baseURL)
  try{
    const samples=[]
    for(const layout of ['iframe','shadow','nested','nested-cdp','external'] as const){
      samples.push(...await sample(layout,2))
    }
    writeFileSync(evidence+'/nested.json',JSON.stringify(samples,null,2))
  }finally{await context.close()}
})

test('P1 keyed mapping reselects the row when the item changes',async({baseURL})=>{
  test.skip(process.env.P1_BENCH!=='1'||live)
  const {base,context,web,popup,countCalls,worker}=await setup('candidate',baseURL)
  try{
    const source=await context.newPage(),target=await context.newPage()
    const row=(item:string)=>'<tr><td>'+item+'</td><td><input></td><td><input></td></tr>'
    await source.route(base+'/records',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<p>Item: Printer · Team: East · Status: Ready</p>'}))
    await target.route(base+'/grid',r=>r.fulfill({contentType:'text/html',body:
      '<table><thead><tr><th>Item</th><th>Team</th><th>Status</th></tr></thead><tbody>'+row('Printer')+row('Tablet')+'</tbody></table>'}))
    await source.goto(base+'/records')
    await expect(source.locator('p')).toHaveText('Item: Printer · Team: East · Status: Ready')
    await target.goto(base+'/grid')
    await web.bringToFront()
    await web.getByLabel('Việc cần làm').fill('Match by Item. '+goal)
    await tap(web,'Bắt đầu phiên')
    await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','source')
    await tap(await popup(source),'Đọc tab nguồn')
    await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','target')
    await (await popup(target)).locator('#session').click()
    const values=()=>target.locator('input').evaluateAll(els=>els.map(el=>(el as HTMLInputElement).value))
    await expect.poll(()=>worker.evaluate(()=>(globalThis as any).result)).toMatchObject({phase:'finished',done:2})
    await expect.poll(values).toEqual(['East','Ready','',''])
    await expect(web.locator('.br-output')).toContainText('2/2')
    await source.locator('p').evaluate(el=>el.textContent='Item: Tablet · Team: West · Status: Pending')
    await web.bringToFront()
    await tap(web,'Bắt đầu phiên')
    await expect.poll(values).toEqual(['East','Ready','West','Pending'])
    expect(countCalls()).toBe(1)
    const grant=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.session.get('permissions')).permissions)
    expect(JSON.stringify(grant)).not.toMatch(/Printer|Tablet|East|West|Pending/)
  }finally{await context.close()}
})

test('P1 record and replay inside a shadow host in an iframe',async({baseURL})=>{
  test.skip(process.env.P1_BENCH!=='1'||live)
  const {base,context,web,popup}=await setup('candidate',baseURL)
  try{
    const source=await context.newPage(),dest=await context.newPage()
    for(const page of [source,dest]){
      await page.route(base+'/entry',r=>r.fulfill({contentType:'text/html',body:
        '<input id="outer" aria-label="Team"><iframe srcdoc="<div id=host></div>"></iframe>'}))
      await page.goto(base+'/entry')
      await page.frameLocator('iframe').locator('#host').evaluate(el=>{
        el.attachShadow({mode:'open'}).innerHTML='<input aria-label="Team"><input type="checkbox" aria-label="Priority">'
      })
    }
    await web.bringToFront()
    await tap(web,'Ghi thao tác mới')
    await expect(web.getByText('Chọn tab để làm mẫu')).toBeVisible()
    await tap(await popup(source),'Ghi trên tab này')
    await expect(web.getByText(/Đang ghi thao tác/)).toBeVisible()
    const inner=source.frameLocator('iframe')
    await inner.getByLabel('Team').fill('Ops')
    await inner.getByLabel('Priority').check()
    await web.bringToFront()
    await expect(web.locator('.br-steps li')).toHaveCount(2)
    await tap(web,'Dừng')
    await web.getByLabel('Tên agent').fill('Nested controls')
    await web.locator('.br-workspace').getByRole('button',{name:'Tạo agent',exact:true}).click()
    await tap(web,'Chạy ở tab khác')
    await expect(web.getByText('Chờ xác nhận ở tab đích')).toBeVisible()
    await tap(await popup(dest),'Chạy trên tab này')
    await expect(dest.frameLocator('iframe').getByLabel('Team')).toHaveValue('Ops')
    await expect(dest.frameLocator('iframe').getByLabel('Priority')).toBeChecked()
    await expect(dest.locator('#outer')).toHaveValue('')
    await expect(web.getByText(/Đã thực hiện 2\/2/)).toBeVisible()
  }finally{await context.close()}
})
