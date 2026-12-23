import { chromium, expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { shot } from './session'

const root=process.env.VNPT_FACTORY_PUBLIC_URL!
const base={headless:false,executablePath:process.env.PA_CHROME}
test.skip(process.env.PA_LIVE!=='1','Runs only in isolated recorder QA with synthetic audio.')
const tap=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
type Lab=Window&{speech:(input:string)=>Promise<void>;mic:MediaStreamTrack;starts:number;played:number}

async function instrument(page:Page){
  const frames:number[]=[],bad:string[]=[],posts:string[]=[],audio:number[]=[]
  const observations:{seq:number;text:string;question:string;skill:string}[]=[]
  let model='',observer='',user='',pa='',spoken='',connections=0,closed=0,answered=false
  page.on('pageerror',err=>bad.push(err.message.slice(0,100)))
  page.on('request',r=>{
    if(r.method()==='POST'){
      const name=new URL(r.url()).pathname.split('/').at(-1)!
      posts.push(name)
      if(name==='voice-ticket')console.log('consent',r.postDataJSON())
    }
  })
  page.on('websocket',ws=>{
    connections++
    ws.on('close',()=>closed++)
    ws.on('framesent',({payload})=>{
      if(typeof payload!=='string')return
      const data=JSON.parse(payload)
      if(data.type==='frame'){
        if(!data.jpeg.startsWith('/9j/')||data.jpeg.length>330000||
          Object.keys(data).sort().join()!=='jpeg,ms,seq,type')bad.push('frame shape')
        frames.push(data.ms)
        console.log('image',data.seq,data.ms,data.jpeg.length)
      }else if(!data.ticket&&data.type!=='finish')bad.push('forbidden '+data.type)
    })
    ws.on('framereceived',({payload})=>{
      if(typeof payload!=='string'){
        if(observations.some(e=>e.question)&&!answered){
          let volume=0
          for(let i=0;i+1<payload.length;i+=8)volume=Math.max(volume,Math.abs(payload.readInt16LE(i)))
          if(volume>100)audio.push(Date.now())
        }
        return
      }
      const e=JSON.parse(payload)
      if(e.type==='ready'){model=e.model;observer=e.observer;console.log(model,observer)}
      if(e.type==='observation'){
        observations.push(e)
        console.log('read',e.seq,e.table,e.skill,e.text,e.question,'elapsed',frames.length)
      }
      if(e.type==='vision_error')console.log('observer failed',e.seq)
      if(e.type==='words'){
        if(e.speaker==='user')user=e.text
        else {pa=e.text;if(!answered)spoken=e.text}
      }
    })
  })
  // Replace only mic input. Preserve the native picker, MediaRecorder, WebSocket and audio graph.
  await page.addInitScript(()=>{
    const win=window as unknown as Lab
    win.starts=win.played=0
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(when=0){
      if(this.buffer&&this.buffer.duration<1){
        const signal=this.buffer.getChannelData(0)
        if(signal.some(value=>Math.abs(value)>.005))win.played+=this.buffer.duration
      }
      return start.call(this,when)
    }
    navigator.mediaDevices.getUserMedia=async constraints=>{
      if(!constraints?.audio||constraints.video)throw Error('unexpected media')
      win.starts++
      const audio=new AudioContext({sampleRate:24000})
      const speaker=audio.createMediaStreamDestination()
      win.mic=speaker.stream.getAudioTracks()[0]
      win.speech=async clip=>{
        const src=audio.createBufferSource()
        src.buffer=await audio.decodeAudioData(Uint8Array.from(atob(clip),c=>c.charCodeAt(0)).buffer)
        src.connect(speaker)
        await audio.resume()
        src.start()
      }
      return speaker.stream
    }
  })
  return {frames,bad,posts,audio,observations,answer:async()=>{
    answered=true
    await page.evaluate(wav=>(window as unknown as Lab).speech(wav),readFileSync('/evidence/voice-answer.wav').toString('base64'))
  },snapshot:()=>({model,observer,user,pa,spoken,connections,closed})}
}

const picker=(page:Page)=>page.getByRole('checkbox',{name:/Cho PA xem và hỏi trực tiếp/})
async function open(page:Page){
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto(root+'/?view=recorder&lang=vi')
  await page.getByRole('button',{name:'Bắt đầu ghi'}).press('Enter')
  await expect(picker(page)).not.toBeChecked()
}

// This stand-alone page has no recorder code, URL parameters, graph client or action log.
async function otherApp(page:Page,title:string){
  await page.setContent('<html lang="vi"><title>'+title+'</title><style>'+
    'body{font:22px sans-serif;color:#162d46;margin:64px}section{display:flex;align-items:end;gap:25px;background:#ebf1f6;padding:32px}'+
    'input,select,button{font:22px sans-serif;padding:12px;display:block;margin-top:10px}'+
    'table{border-collapse:collapse}td,th{border:1px solid #abc;padding:14px 32px;text-align:left}</style>'+
    '<h1>Đối chiếu lượng hàng nhập kho</h1><button id="edit">Tạo cột tính</button>'+
    '<div hidden id="formula"><h2>Tạo cột tính</h2><section><label>Vế trái<select><option>Số lượng nhận</option></select></label>'+
    '<label>Phép tính<select><option>Chưa chọn</option><option>+</option><option>−</option><option>×</option></select></label>'+
    '<label>Vế phải<select><option>Số lượng đặt</option></select></label><label>Tên cột<input value="Sai lệch" size="9"></label>'+
    '<button disabled>Áp dụng</button></section></div><h2>Phiếu giao hàng</h2>'+
    '<table><tr><th>Lô hàng</th><th>Số lượng nhận</th><th>Số lượng đặt</th></tr>'+
    '<tr><td>A</td><td>44</td><td>45</td></tr><tr><td>B</td><td>60</td><td>57</td></tr></table>'+
    '<script>document.getElementById("edit").onclick=function(){this.hidden=true;document.getElementById("formula").hidden=false}</script></html>')
}

for(const kind of ['browser','window'])test('silent '+kind+' produces a spoken visual question without metadata',async()=>{
  test.setTimeout(180000)
  const title='Training surface'
  const select=kind==='browser'?'--auto-select-tab-capture-source-by-title=':'--auto-select-window-capture-source-by-title='
  const browser=await chromium.launch({...base,args:['--disable-dev-shm-usage',select+title]})
  const context=await browser.newContext({viewport:{width:1440,height:900}})
  const demo=await context.newPage()
  const page=kind==='browser'?await context.newPage():await browser.newPage({viewport:{width:1440,height:900}})
  const state=await instrument(page)
  try{
    if(kind==='browser'){
      await demo.goto(root+'/?view=recorder&sheet=incidents&lang=vi')
      await expect(demo.locator('.lr-grid')).toBeVisible({timeout:15000})
      await demo.evaluate(t=>{document.title=t},title)
    } else await otherApp(demo,title)
    await page.bringToFront()
    await open(page)
    await picker(page).press('Space')
    await shot(page,'sight-permission')
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-monitor')).toHaveAttribute('data-surface',kind,{timeout:18000})
    await expect.poll(()=>state.snapshot().model,{timeout:20000}).toBe('gpt-live-1.2')
    expect(state.snapshot().observer).toBe('gpt-6.2-sol')
    await demo.bringToFront()
    await expect.poll(()=>state.observations.length,{timeout:25000}).toBeGreaterThan(0)
    expect(state.observations.filter(e=>e.question)).toHaveLength(0)
    expect(state.snapshot().spoken).toBe('')
    const started=Date.now()
    if(kind==='browser'){
      await demo.locator('[data-tool=filter]').click()
      await demo.locator('.lr-config input').fill('15')
    }else await demo.locator('#edit').click()
    await shot(demo,'sight-task-'+kind)
    await expect.poll(()=>state.observations.find(e=>e.question)?.question??'',{timeout:36000})
      .toMatch(kind==='browser'?/15|mười lăm/i:/nhận|đặt|hàng|lượng|phép|trừ/i)
    console.log('observation latency',Date.now()-started)
    await expect.poll(()=>state.snapshot().spoken,{timeout:24000}).toMatch(
      kind==='browser'?/15|mười lăm/i:/nhận|đặt|hàng|lượng|phép|trừ/i)
    await expect.poll(()=>state.audio.length,{timeout:8000}).toBeGreaterThan(0)
    await expect.poll(()=>page.evaluate(()=>(window as unknown as Lab).played)).toBeGreaterThan(.15)
    await expect.poll(()=>state.snapshot().spoken,{timeout:17000}).toContain('?')
    console.log('first audible packet ms',state.audio[0]-started,'question complete ms',Date.now()-started,state.snapshot().spoken)
    expect(state.snapshot().user).toBe('')
    await page.bringToFront()
    await page.locator('.lr-monitor summary').click()
    await expect.poll(()=>page.locator('.lr-monitor video').evaluate((v:HTMLVideoElement)=>v.readyState)).toBeGreaterThan(1)
    await page.waitForTimeout(500)
    await shot(page,'sight-question-'+kind)
    await expect(page.locator('.lr-recordbar')).toBeVisible()
    const previous=state.frames.length
    await page.waitForTimeout(2800)
    expect(state.frames.length-previous).toBeLessThanOrEqual(1)
    expect(state.observations.filter(e=>e.question)).toHaveLength(1)
    if(kind==='browser'){
      await demo.bringToFront()
      await state.answer()
      await expect.poll(()=>state.snapshot().user,{timeout:19000}).toMatch(/15|mười lăm|lớn hơn/i)
      await expect.poll(()=>state.snapshot().pa!==state.snapshot().spoken,{timeout:18000}).toBeTruthy()
      console.log('spoken answer',state.snapshot().user)
      await demo.locator('.lr-config select').nth(1).selectOption('>')
      await demo.locator('.lr-config .lr-primary').click()
      await expect(demo.locator('.lr-grid tbody tr')).toHaveCount(2)
      await expect.poll(()=>state.observations.some(o=>o.seq>previous&&o.skill==='filter'&&o.text&&!o.question),{timeout:28000}).toBeTruthy()
      await page.waitForTimeout(1500)
      await page.bringToFront()
      await shot(page,'sight-answered')
      await tap(page,'Dừng ghi')
      await expect(page.locator('.lr-film')).toBeVisible({timeout:26000})
      await expect(page.locator('.lr-sent-note')).toBeVisible()
      await expect(page.locator('.lr-consent input')).not.toBeChecked()
      const note=page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'})
      await expect(note).toHaveValue(/PA: .+\?[\s\S]*Tôi: .+/)
      expect(await page.locator('[data-speaker=user]').allTextContents()).not.toContain('.')
      expect(state.posts).toEqual(['voice-ticket'])
      await page.waitForFunction(()=>{const player=document.querySelector('video');return player&&player.readyState>=2})
      await shot(page,'sight-review')
      await page.locator('.lr-consent input').check()
      const res=page.waitForResponse(r=>r.url().endsWith('/learn/interpret'),{timeout:85000})
      await tap(page,'Phân tích bản ghi')
      const response=await res
      const sent=response.request().postDataJSON()
      expect(sent.actions).toBeUndefined()
      expect(sent.frames.length).toBeGreaterThan(1)
      expect(response.ok()).toBe(true)
      const draft=await response.json()
      console.log('final review',sent.message,draft.suggestion.reply,JSON.stringify(draft.suggestion.steps),draft.preview?.rows)
      expect(draft.suggestion.state).toBe('ready')
      expect(draft.suggestion.steps[0]).toMatchObject({skill:'filter',args:['acknowledged','>','15']})
      expect(draft.preview.rows.map((r:{code:string})=>r.code).sort()).toEqual(['INC-001','INC-004'])
      await expect(page.locator('.lr-proposal')).toBeVisible()
      await shot(page,'sight-workflow')
    }else{
      await tap(page,'Tạm dừng')
      await expect.poll(()=>state.snapshot().closed).toBe(1)
      const n=state.frames.length
      await demo.locator('select').nth(1).selectOption({index:1})
      await tap(page,'Tiếp tục')
      await page.waitForTimeout(2400)
      expect(state.frames).toHaveLength(n)
      await expect(page.locator('.lr-watch-panel')).toHaveCount(0)
      await tap(page,'Bỏ bản ghi')
    }
    expect(await page.evaluate(()=>(window as unknown as Lab).mic.readyState)).toBe('ended')
    expect(await page.evaluate(()=>(window as unknown as Lab).starts)).toBe(1)
    expect(state.posts).toEqual(kind==='browser'?['voice-ticket','interpret']:['voice-ticket'])
    expect(state.snapshot().connections).toBe(1)
    expect(state.snapshot().closed).toBe(1)
    expect(state.bad).toEqual([])
    expect(state.observations.filter(e=>e.question)).toHaveLength(1)
  }catch(error){
    console.log('state',state.snapshot(),state.frames,state.bad)
    await shot(page,'sight-failed-'+kind).catch(()=>{})
    throw error
  }finally{await browser.close()}
})

test('opt-in is separate, keyboard accessible, and off after closing the picker',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await open(page)
  await picker(page).press('Space')
  await expect(picker(page)).toBeChecked()
  await expect(page.getByRole('checkbox',{name:'Bật hội thoại trực tiếp'})).not.toBeChecked()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await shot(page,'sight-mobile')
  await tap(page,'Đóng')
  await tap(page,'Bắt đầu ghi')
  await expect(picker(page)).not.toBeChecked()
})
