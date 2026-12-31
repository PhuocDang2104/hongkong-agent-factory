import {chromium,expect,test,type Page,type Worker} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync} from 'node:fs'

// Run on 8104 with both real ZIPs. Keep inference identical for a browser-only measurement.
const evidence=process.env.ATOMIX_EVIDENCE!
const rounds=Number(process.env.P0_ROUNDS||10)
const modes=['baseline','candidate','enhanced'] as const
type Mode=typeof modes[number]
type Scenario='plain'|'busy'|'accessible'|'stale'|'duplicate'|'hidden'|'blocked'|'redirect'
const click=(p:Page,name:string)=>p.getByRole('button',{name,exact:true}).click()
const path='/api/pa/learn/browser/plan'

function fixture(scenario:Scenario){
  const advanced=scenario==='accessible'
  const fields=advanced?
    '<input title="Team" id="team"><div id="status" role="textbox" contenteditable="plaintext-only" aria-label="Status"></div>':
    '<input aria-label="Team" id="team"><input aria-label="Status" id="status">'
  return `<main>${fields}
    <input aria-label="Notes" value="Keep">
    <input title="Password" value="DO-NOT-COLLECT">
    <input hidden title="Hidden" value="DO-NOT-COLLECT">
    ${scenario==='duplicate'?'<input aria-label="Team">':''}
    <script>
      const statusField=document.getElementById('status')
      if('${scenario}'==='redirect')document.getElementById('team').onfocus=()=>{
        document.querySelector('[aria-label=Notes]').focus()
      }
      window.writes=[]
      document.addEventListener('input',event=>{
        window.writes.push([event.target.id,event.isTrusted])
        if('${scenario}'==='busy'&&event.target.id==='team'){
          const group=document.querySelector('main')
          group.setAttribute('aria-busy','true')
          statusField.disabled=true
          setTimeout(()=>{statusField.disabled=false;group.removeAttribute('aria-busy')},350)
        }
      })
    </script></main>`
}

async function timing(worker:Worker){
  await worker.evaluate(()=>{
    const g=globalThis as any
    let started=0
    g.chrome.storage.onChanged.addListener((changes:any,area:string)=>{
      const s=changes.task?.newValue
      if(!s||area!=='session')return
      if(s.direct?.stage==='running'&&!started)started=performance.now()
      if(started&&['finished','error'].includes(s.phase)){
        g.measure={ms:Math.round(performance.now()-started),done:s.done,phase:s.phase,reason:s.reason}
        started=0
      }
    })
  })
}

async function launch(mode:Mode,baseURL:string|undefined,live=false){
  if(!baseURL)throw new Error('P0 requires a configured Playwright baseURL')
  const base=new URL(baseURL).origin
  const folder=mkdtempSync('/tmp/atoms-p0-')
  const zip=mode==='baseline'?'baseline':'candidate'
  execFileSync('unzip',['-q',evidence+'/'+zip+'.zip','-d',folder])
  const context=await chromium.launchPersistentContext('',{
    executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1280,height:800},
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage']})
  context.setDefaultTimeout(11000)
  const chrome=await context.browser()!.newBrowserCDPSession()
  await chrome.send('Extensions.loadUnpacked',{path:folder})
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker')
  await timing(worker)
  const web=await context.newPage()
  await web.goto(base+'/?view=recorder&tool=browser&lang=vi')
  await expect(web.locator('.br-status')).toHaveText('Đã kết nối tiện ích')
  await click(web,'Dùng lời nhắn')
  async function trial(scenario:Scenario,round:number){
    const dest=await context.newPage()
    const url=base+'/p0-fixture/'+scenario
    await dest.route(url,r=>r.fulfill({contentType:'text/html',body:fixture(scenario)}))
    await dest.goto(url)
    let leak=false
    if(!live)await web.route('**'+path,async route=>{
      const payload=route.request().postDataJSON()
      leak=JSON.stringify(payload).includes('DO-NOT-COLLECT')
      const edits=['Team','Status'].map((label,i)=>({
        field:payload.fields.findIndex((f:any)=>f.label===label),
        value:i?'Ready':'Ops',key:'',evidence:0}))
      if(scenario==='stale')await dest.locator('#team').evaluate((el:HTMLInputElement)=>{el.value='Changed'})
      if(scenario==='hidden')await dest.locator('#status').evaluate((el:HTMLElement)=>{el.hidden=true})
      if(scenario==='blocked')await dest.locator('#status').evaluate((el:HTMLInputElement)=>{el.type='password'})
      const ready=edits.every(e=>e.field>=0)
      await route.fulfill({json:{reason:ready?'ready':'missing',edits:ready?edits:[]}})
    })
    await web.bringToFront()
    await web.getByLabel('Việc cần làm').fill('Fill Team with "Ops" and Status with "Ready". Leave Notes unchanged.')
    await click(web,'Bắt đầu phiên')
    await expect(web.locator('.br-direct')).toHaveAttribute('data-stage','target')
    await dest.bringToFront()
    const next=context.waitForEvent('page')
    await worker.evaluate(async()=>{
      const g=globalThis as any
      g.measure=null
      await g.chrome.tabs.create({url:g.chrome.runtime.getURL('popup.html'),active:false})
    })
    const popup=await next
    await expect(popup.locator('#session')).toBeVisible()
    if(mode==='enhanced'){
      await popup.locator('#ax').check()
      if(round===0&&scenario==='accessible'){
        await popup.locator('#lang').click()
        await expect(popup.locator('#advanced')).toContainText('Chrome debugger')
        await popup.screenshot({path:evidence+'/cdp-popup.png'})
      }
    }
    await popup.locator('#session').click()
    await expect.poll(()=>worker.evaluate(()=>(globalThis as any).measure),{timeout:live?45000:9000}).toBeTruthy()
    const result=await worker.evaluate(()=>(globalThis as any).measure)
    const output=await dest.evaluate(()=>({
      team:document.querySelector<HTMLInputElement>('#team')!.value,
      status:(document.querySelector('#status') as HTMLInputElement).value??document.querySelector('#status')!.textContent,
      notes:document.querySelector<HTMLInputElement>('[aria-label=Notes]')!.value,
      writes:(window as any).writes,
    }))
    expect(leak).toBeFalsy()
    expect(output.notes).toBe('Keep')
    const success=result.phase==='finished'&&result.done===2&&output.team==='Ops'&&output.status==='Ready'
    if(success){
      expect(output.writes.map((w:any)=>w[0]).sort()).toEqual(['status','team'])
      if(mode==='enhanced')expect(output.writes.every((w:any)=>w[1])).toBeTruthy()
    }
    if(['stale','duplicate','hidden','blocked','redirect'].includes(scenario)){
      expect(result.phase).toBe('error')
      expect(output.writes).toEqual([])
    }
    const sample={mode,scenario,round,...result,success,writes:output.writes.length}
    console.log('P0',JSON.stringify(sample))
    if(!live)await web.unroute('**'+path)
    await dest.close()
    await web.bringToFront()
    await expect(web.locator('.br-direct')).not.toHaveAttribute('data-stage','running')
    return sample
  }
  return {context,trial}
}

test('P0 comparison on 8104 with controlled plans and real Chrome permissions',async({baseURL})=>{
  test.skip(process.env.P0_BENCH!=='1')
  test.setTimeout(600000)
  const samples=[]
  for(const mode of modes){
    const {context,trial}=await launch(mode,baseURL)
    try{
      for(let i=0;i<rounds;i++){
        for(const scenario of ['plain','busy','accessible'] as const)samples.push(await trial(scenario,i))
      }
      for(const scenario of ['stale','duplicate','hidden','blocked'] as const)samples.push(await trial(scenario,rounds))
      if(mode==='enhanced')samples.push(await trial('redirect',rounds))
    }finally{await context.close()}
  }
  writeFileSync(evidence+'/samples.json',JSON.stringify(samples,null,2))
  for(const sample of samples){
    if(sample.mode==='baseline'||sample.round===rounds)continue
    if(sample.scenario==='accessible'&&sample.mode!=='enhanced')continue
    expect(sample.success,JSON.stringify(sample)).toBe(true)
  }
})

test('P0 live plan comparison on 8104',async({baseURL})=>{
  test.skip(process.env.P0_BENCH!=='1'||process.env.PA_LIVE!=='1')
  test.setTimeout(600000)
  const samples=[]
  // Repeat in the opposite order to balance cold starts and provider latency.
  const order=process.env.P0_REVERSE==='1'?[...modes].reverse():modes
  for(const mode of order){
    const {context,trial}=await launch(mode,baseURL,true)
    try{
      for(let i=0;i<rounds;i++)samples.push(await trial('plain',i))
      if(mode==='enhanced')samples.push(await trial('accessible',rounds))
    }finally{await context.close()}
  }
  writeFileSync(evidence+'/live.json',JSON.stringify(samples,null,2))
  for(const sample of samples)expect(sample.success,JSON.stringify(sample)).toBe(true)
})
