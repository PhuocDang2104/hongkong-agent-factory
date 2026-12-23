import { chromium, expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { shot } from './session'

const root=process.env.VNPT_FACTORY_PUBLIC_URL!
const tap=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
const status=(page:Page,phase:string,timeout=18000)=>expect(page.locator('.lr-voice')).toHaveAttribute('data-phase',phase,{timeout})
const note=(page:Page)=>page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'})
const testVoice=(name:string)=>readFileSync('/evidence/voice-'+name+'.wav').toString('base64')
const open=async(page:Page,lang='vi')=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto(root+'/?view=recorder&lang='+lang)
  await expect(page.locator('.lr-home')).toBeVisible({timeout:18000})
  await page.getByRole('button',{name:lang==='vi'?'Bắt đầu ghi':'Start recording'}).press('Enter')
}

// Use the actual recorder worklet, browser capture, WebSocket, graph and provider.
// Only the physical microphone is replaced with a controllable stream of synthetic Vietnamese WAVs.
type Lab=Window & {track:MediaStreamTrack; speak:(wav:string)=>Promise<void>;count:number; played:number}
async function input(page:Page,screen=false){
  const events={sockets:0,posts:[] as string[],controls:[] as string[],bytes:0,outbound:0,closed:0,incomplete:0}
  page.on('pageerror',e=>console.warn('browser',e.name,e.message.slice(0,100)))
  page.on('console',e=>{if(e.type()==='error')console.warn(e.text().slice(0,140))})
  page.on('request',r=>{if(r.method()==='POST')events.posts.push(new URL(r.url()).pathname.split('/').at(-1)!)})
  page.on('websocket',ws=>{
    events.sockets++
    expect(ws.url()).toBe(root.replace('http:','ws:')+'/api/pa/learn/realtime')
    ws.on('framesent',({payload})=>{
      if(typeof payload!=='string'){events.outbound+=payload.byteLength;return}
      const frame=JSON.parse(payload)
      events.controls.push(frame.type??'hello')
      if(screen&&frame.type==='frame'){
        expect(Object.keys(frame).sort()).toEqual(['jpeg','ms','seq','type'])
        return
      }
      expect(JSON.stringify(frame)).not.toMatch(/jpeg|data:image|base64,|consent|rows|filename/)
      if(frame.type==='truncate')console.log('interrupted after',frame.played,'ms')
    })
    ws.on('framereceived',({payload})=>{
      if(typeof payload!=='string'){events.bytes+=payload.byteLength;return}
      const frame=JSON.parse(payload)
      if(frame.type==='end'&&frame.incomplete)events.incomplete++
      if(['choice','heard','speech','ready','thinking','end'].includes(frame.type))console.log(frame.type,frame.text??frame.operator??'')
    })
    ws.on('close',()=>{events.closed++;console.log('session closed, bytes',events.bytes,events.outbound)})
  })
  await page.addInitScript(()=>{
    const lab=window as unknown as Lab
    lab.count=lab.played=0
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(when=0){
      if(this.buffer&&this.buffer.duration<2)lab.played+=this.buffer.duration
      return start.call(this,when)
    }
    navigator.mediaDevices.getUserMedia=async constraints=>{
      if(!constraints?.audio||constraints.video)throw Error('Unexpected camera')
      lab.count++
      const audio=new AudioContext({sampleRate:24000})
      const out=audio.createMediaStreamDestination()
      lab.track=out.stream.getAudioTracks()[0]
      lab.speak=async encoded=>{
        const buffer=await audio.decodeAudioData(Uint8Array.from(atob(encoded),v=>v.charCodeAt(0)).buffer)
        const source=audio.createBufferSource()
        source.buffer=buffer
        source.connect(out)
        await audio.resume()
        source.start()
      }
      return out.stream
    }
  })
  return events
}
async function say(page:Page,clip:string){
  await page.evaluate(wav=>(window as unknown as Lab).speak(wav),testVoice(clip))
}
async function stopped(page:Page){
  await expect.poll(()=>page.evaluate(()=>(window as unknown as Lab).track?.readyState)).toBe('ended')
}

test('two real Vietnamese turns, barge in, proactive boundary, reviewed note and exact rows',async({page})=>{
  test.setTimeout(160000)
  const events=await input(page)
  await open(page)
  await tap(page,/Làm trên bảng mẫu/)
  await tap(page,'Bật hội thoại')
  await status(page,'talking',23000)
  await say(page,'vi')
  await expect(page.locator('[data-speaker=user]').first()).toContainText(/sự cố|xác nhận/i,{timeout:17000})
  await expect.poll(()=>events.controls.includes('truncate')).toBe(true)
  await expect(page.locator('.lr-transcript em').first()).toContainText('Đã ngắt lời')
  await expect(page.locator('[data-speaker=assistant]').nth(1)).toBeVisible({timeout:14000})
  await status(page,'listening',26000)
  const answer=(await page.locator('[data-speaker=assistant]').allTextContents()).slice(1).join(' ')
  console.log('spoken goal',answer)
  if((await page.locator('[data-speaker=user]').first().innerText()).includes('15')){
    expect(answer).not.toMatch(/\b10\b|mười phút/i)
  }
  const replies=page.locator('[data-speaker=assistant]')
  const count=await replies.count()
  const beforeQuestion=events.bytes
  await page.locator('[data-tool=filter]').click()
  await page.locator('.lr-config input').fill('15')
  // The earlier confirmation may already mention 15. Require new audio and a fresh question.
  const followup=async()=>(await replies.allTextContents()).slice(count).join(' ')
  await expect.poll(followup,{timeout:22500}).toMatch(/(15|mười lăm).*\?/i)
  await expect.poll(()=>events.bytes-beforeQuestion).toBeGreaterThan(16000)
  await status(page,'listening',26000)
  const prompt=await followup()
  expect(prompt).toMatch(/bằng|đúng|bao gồm|kể cả|tính cả|trở (lên|xuống)/i)
  console.log('proactive',prompt)
  await shot(page,'voice-question')
  await say(page,'answer')
  await expect(page.locator('[data-speaker=user]').nth(1)).toContainText(/lớn hơn|không lấy/i,{timeout:19000})
  await expect(page.locator('.lr-config select').nth(1)).toHaveValue('>',{timeout:13500})
  expect(await page.locator('.lr-rules').innerText()).toContain('Chưa có thao tác')
  await expect(page.locator('.lr-prefill')).toContainText('Kiểm tra')
  await shot(page,'voice-prefill')
  await tap(page,'Áp dụng')
  await expect(page.locator('.lr-grid tbody tr')).toHaveCount(2)
  await tap(page,'Dừng ghi')
  await stopped(page)
  await expect.poll(()=>events.closed).toBe(1)
  expect(events.sockets).toBe(1)
  expect(events.incomplete).toBe(0)
  expect(events.bytes).toBeGreaterThan(24000)
  expect(events.outbound).toBeGreaterThan(192000)
  expect(await page.evaluate(()=>(window as unknown as Lab).count)).toBe(1)
  expect(await page.evaluate(()=>(window as unknown as Lab).played)).toBeGreaterThan(1)
  expect(events.posts).toEqual(['voice-ticket','preview'])
  console.log('stream',events)
  await expect(note(page)).toHaveValue(/15|mười lăm/i)
  const heard=await page.locator('[data-speaker=user]').allTextContents()
  expect(await note(page).inputValue()).toBe(heard.join('\n'))
  if(heard.join(' ').match(/\b10\b/)){
    await expect(page.locator('.lr-voice-warning')).toContainText('10')
    await tap(page,'Sửa ghi chú')
    await expect(note(page)).toBeFocused()
    await note(page).fill(heard.at(-1)!)
  }
  await expect(page.locator('.lr-consent input')).not.toBeChecked()
  await shot(page,'voice-review')
  await page.locator('.lr-consent input').check()
  const response=page.waitForResponse(r=>r.url().endsWith('/learn/interpret'),{timeout:80000})
  await tap(page,'Phân tích bản ghi')
  const result=await response
  const draft=await result.json()
  console.log('actual draft',draft.suggestion,draft.preview?.rows)
  expect(result.ok()).toBe(true)
  expect(draft.suggestion.state).toBe('ready')
  expect(draft.preview.rows.map((r:{code:string})=>r.code).sort()).toEqual(['INC-001','INC-004'])
  expect(draft.suggestion.steps[0]).toMatchObject({skill:'filter',args:['acknowledged','>','15']})
  await expect(page.locator('.lr-proposal')).toBeVisible()
  await shot(page,'voice-draft')
})

test('screen recording plus English hands-free voice, pause releases mic, resume needs opt-in',async()=>{
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--auto-accept-this-tab-capture','--use-fake-ui-for-media-stream']})
  try{
    const page=await browser.newPage()
    const events=await input(page)
    await open(page,'en')
    await page.getByRole('checkbox',{name:'Also capture video when using the practice sheet'}).check()
    await tap(page,/Use the practice sheet/)
    await expect(page.locator('.lr-recordbar')).toContainText('Recording video',{timeout:12000}).catch(async err=>{
      console.log('screen state',await page.locator('main').innerText());throw err
    })
    await tap(page,'Start voice')
    await status(page,'talking')
    await status(page,'listening')
    await say(page,'en')
    await expect(page.locator('[data-speaker=user]')).toContainText(/services|recovery/i,{timeout:16000})
    await status(page,'talking')
    await shot(page,'voice-screen-en')
    await tap(page,'Pause')
    await stopped(page)
    expect(events.incomplete).toBe(0)
    await expect.poll(()=>events.closed).toBe(1)
    await tap(page,'Resume')
    await status(page,'off')
    await page.waitForTimeout(900)
    expect(events.sockets).toBe(1)
    await tap(page,'Stop recording')
    await expect(page.locator('.lr-film')).toBeVisible({timeout:25000})
    await expect(page.getByRole('textbox',{name:'Recording note'})).toHaveValue(/services|recovery/i)
    expect(events.posts).toEqual(['voice-ticket'])
    await tap(page,'Discard recording')
    await expect(page.locator('.lr-transcript')).toHaveCount(0)
  } finally {await browser.close()}
})

test('native Chromium microphone, no hot mic after discard',async()=>{
  // Surround the sentence with silence so VAD has a real turn boundary even on an auto-starting device.
  const wav=readFileSync('/evidence/voice-vi-order.wav')
  const mic=Buffer.concat([wav.subarray(0,44),Buffer.alloc(48000*6),wav.subarray(44),Buffer.alloc(48000*3)])
  mic.writeUInt32LE(mic.length-8,4)
  mic.writeUInt32LE(mic.length-44,40)
  writeFileSync('/evidence/voice-live.wav',mic)
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=/evidence/voice-live.wav']})
  try{
    const page=await browser.newPage()
    await open(page)
    await tap(page,/Làm trên bảng mẫu/)
    await status(page,'off')
    await tap(page,'Bật hội thoại')
    await status(page,'talking')
    await expect(page.locator('[data-speaker=user]').first()).toContainText(/dịch vụ|độ trễ|tăng dần/i,{timeout:28000})
    console.log('Chromium mic',await page.locator('[data-speaker=user]').first().innerText())
    await tap(page,'Bỏ bản ghi')
    await expect(page.locator('.lr-home')).toBeVisible()
    await expect(page.locator('.lr-transcript')).toHaveCount(0)
  }finally{await browser.close()}
})

test('mobile mic denial leaves manual workflow available',async({page})=>{
  const requests:string[]=[]
  page.on('request',r=>{if(r.method()==='POST')requests.push(r.url())})
  await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('blocked','NotAllowedError')}})
  await page.setViewportSize({width:390,height:844})
  await open(page)
  await shot(page,'voice-picker-mobile')
  await tap(page,/Làm trên bảng mẫu/)
  await tap(page,'Bật hội thoại')
  await expect(page.getByRole('alert')).toContainText('Mic bị chặn')
  await status(page,'off')
  expect(requests).toEqual([])
  await shot(page,'voice-denied-mobile')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.locator('[data-tool=sort]').click()
  await tap(page,'Áp dụng')
  await tap(page,'Dừng ghi')
  await expect(page.locator('.lr-trace')).toContainText('acknowledged')
})

test('cancel a pending permission, socket loss, retry and discard release tracks',async({page})=>{
  await page.routeWebSocket('**/learn/realtime',ws=>{ws.onMessage(()=>ws.close({code:4100}))})
  const events=await input(page)
  await open(page,'en')
  await tap(page,/Use the practice sheet/)
  await page.route('**/learn/voice-ticket',async route=>{
    await new Promise(resolve=>setTimeout(resolve,850))
    await route.abort().catch(()=>{})
  })
  await tap(page,'Start voice')
  await status(page,'connecting')
  await tap(page,'End voice')
  await stopped(page)
  await page.unroute('**/learn/voice-ticket')
  await tap(page,'Start voice')
  await expect(page.locator('.lr-voice-warning')).toContainText('Voice disconnected',{timeout:10000}).catch(async err=>{
    console.log('voice state',await page.locator('.lr-voice').innerText());throw err
  })
  await stopped(page)
  await tap(page,'Start voice')
  await tap(page,'Discard recording')
  await stopped(page)
  await expect(page.locator('.lr-home')).toBeVisible()
  expect(events.posts.every(name=>name==='voice-ticket')).toBe(true)
})

test('real external tab uses the screen assistant without sending the workbook log',async()=>{
  const title='Service Practice Board'
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--auto-select-tab-capture-source-by-title='+title]})
  try{
    const context=await browser.newContext({viewport:{width:1360,height:880}})
    const demo=await context.newPage()
    await demo.goto(root+'/?view=recorder&sheet=services&lang=vi')
    await expect(demo.locator('.lr-grid')).toBeVisible({timeout:16000})
    await demo.evaluate(name=>{document.title=name},title)
    const page=await context.newPage()
    const events=await input(page,true)
    await open(page)
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-monitor')).toHaveAttribute('data-surface','browser',{timeout:14000})
    await expect(page.locator('.lr-combined[data-direct=active]')).toBeVisible({timeout:32000})
    await demo.bringToFront()
    await demo.locator('[data-tool=sort]').click()
    await demo.locator('.lr-config select').first().selectOption('lag')
    await demo.locator('.lr-config select').nth(1).selectOption('asc')
    await demo.locator('.lr-config button.lr-primary').click()
    await say(page,'vi-order')
    await expect(page.locator('[data-speaker=user]').last()).toContainText(/dịch vụ|độ trễ|tăng dần/i,{timeout:17000})
    await page.bringToFront()
    await expect(page.locator('[data-speaker=assistant]').first()).toBeVisible({timeout:17000})
    await status(page,'listening',24000)
    await page.locator('.lr-monitor summary').click()
    await shot(page,'voice-external-tab')
    await tap(page,'Dừng ghi')
    await stopped(page)
    await expect(page.locator('.lr-film')).toBeVisible({timeout:30000})
    await expect(note(page)).toHaveValue(/dịch vụ|độ trễ|tăng dần/i)
    expect(events.posts).toEqual(['voice-ticket'])
    expect(events.incomplete).toBe(0)
    expect(events.controls).toContain('frame')
    expect(events.controls).not.toContain('context')
    expect(events.sockets).toBe(1)
    expect(events.closed).toBe(1)
  }finally{await browser.close()}
})

test('ignore stale and unoffered choices, clear audio on mic revocation',async({page})=>{
  let offer:(value:unknown)=>void
  let revision=0
  await page.routeWebSocket('**/learn/realtime',ws=>{
    offer=value=>ws.send(JSON.stringify(value))
    ws.onMessage(data=>{
      if(typeof data!=='string')return
      const msg=JSON.parse(data)
      if(msg.ticket)offer({type:'ready',model:'test'})
      if(msg.type==='context'&&msg.question)revision=msg.revision
    })
  })
  await input(page)
  await open(page)
  await tap(page,/Làm trên bảng mẫu/)
  await tap(page,'Bật hội thoại')
  await status(page,'listening')
  await page.locator('[data-tool=filter]').click()
  await page.locator('.lr-config input').fill('15')
  await expect.poll(()=>revision).toBeGreaterThan(0)
  const stale=revision
  await page.locator('.lr-config input').fill('20')
  offer!({type:'choice',revision:stale,operator:'>'})
  await expect.poll(()=>revision).toBeGreaterThan(stale)
  offer!({type:'choice',revision,operator:'*'})
  const sign=page.locator('.lr-config select').nth(1)
  await expect(sign).toHaveValue('')
  offer!({type:'choice',revision,operator:'<='})
  await expect(sign).toHaveValue('<=')
  expect(await page.locator('.lr-rules').innerText()).toContain('Chưa có thao tác')
  await page.evaluate(()=>(window as unknown as Lab).track.dispatchEvent(new Event('ended')))
  await stopped(page)
  await status(page,'off')
  await expect(page.locator('.lr-voice-warning')).toBeVisible()
})
