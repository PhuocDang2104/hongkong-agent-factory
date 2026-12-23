import { chromium, expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { shot } from './session'
import { otherApp } from './pa-screen-fixtures'

test.skip(process.env.PA_LIVE!=='1','Only the isolated test deployment with synthetic media.')
const base=process.env.VNPT_FACTORY_PUBLIC_URL!
test.beforeAll(()=>{
  expect(process.env.PA_CHROME,'Use the QA display image with Chrome for Testing').toBeTruthy()
})
type Mode='rtc'|'sample'
type Action='boundary'|'formula'|'clear'
type Scenario={action:Action;value:number;label:string}
type Lab=Window & {
  mic:MediaStreamTrack; videos:MediaStreamTrack[]; peers:RTCPeerConnection[]
  audible:number[]; errors:string[]; speech:(wav:string)=>Promise<void>; phase:string[]
}

// Use the same Web Audio detector for both methods. Do not mistake packets of silence for speech.
async function probes(page:Page){
  const control:string[]=[]
  const posts:string[]=[]
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname.split('/').at(-1)!)})
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      if(typeof payload==='string')control.push(JSON.parse(payload).type??'hello')
      else if(control.at(-1)!=='pcm')control.push('pcm')
    })
  })
  await page.addInitScript(()=>{
    const lab=window as unknown as Lab
    lab.audible=[];lab.errors=[];lab.peers=[];lab.videos=[];lab.phase=[]
    const PC=window.RTCPeerConnection
    window.RTCPeerConnection=class extends PC{
      constructor(config?:RTCConfiguration){
        super(config)
        lab.peers.push(this)
        this.oniceconnectionstatechange=()=>lab.phase.push(this.iceConnectionState)
      }
      createDataChannel(label:string,settings?:RTCDataChannelInit){
        const channel=super.createDataChannel(label,settings)
        channel.addEventListener('message',ev=>{
          const e=JSON.parse(ev.data)
          if(e.type==='error')lab.errors.push(e.error.code)
          if(!e.type.endsWith('.delta'))
            lab.phase.push(e.type)
        })
        return channel
      }
    }
    const connect=AudioNode.prototype.connect
    const taps=new Map<BaseAudioContext,ScriptProcessorNode>()
    AudioNode.prototype.connect=function(this:AudioNode,...args:unknown[]){
      const ctx=this.context
      if(args[0]===ctx.destination){
        let tap=taps.get(ctx)
        if(!tap){
          tap=ctx.createScriptProcessor(1024,1,1)
          taps.set(ctx,tap)
          tap.onaudioprocess=e=>{
            const data=e.inputBuffer.getChannelData(0)
            let sum=0
            for(const sample of data)sum+=sample*sample
            if(Math.sqrt(sum/data.length)>.006)lab.audible.push(Date.now())
          }
          Reflect.apply(connect,tap,[ctx.destination])
        }
        Reflect.apply(connect,this,[tap])
      }
      return Reflect.apply(connect,this,args)
    } as typeof connect
    const media=navigator.mediaDevices
    const real=media.getDisplayMedia.bind(media)
    media.getDisplayMedia=async options=>{
      const display=await real(options)
      lab.videos=display.getVideoTracks()
      if(display.getAudioTracks().length)lab.errors.push('unexpected display audio')
      return display
    }
    media.getUserMedia=async options=>{
      if(!options?.audio||options.video)throw Error('Only a synthetic mic is allowed')
      const ctx=new AudioContext({sampleRate:24000})
      const dest=ctx.createMediaStreamDestination()
      // Send quiet PCM throughout the demonstration, including the initial silent period.
      const source=ctx.createConstantSource()
      source.offset.value=.00001
      source.connect(dest)
      source.start()
      lab.mic=dest.stream.getAudioTracks()[0]
      await ctx.resume()
      lab.speech=async encoded=>{
        const node=ctx.createBufferSource()
        node.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(encoded),v=>v.charCodeAt(0)).buffer)
        node.connect(dest)
        node.start()
      }
      return dest.stream
    }
  })
  return {control,posts,errors}
}

async function metrics(page:Page){
  return page.evaluate(async()=>{
    const lab=window as unknown as Lab
    const pc=lab.peers[0]
    let videoPackets=0,frames=0,codec='',width=0,height=0,incoming=0,micPackets=0
    if(pc&&pc.connectionState!=='closed'){
      const stats=await pc.getStats()
      stats.forEach(row=>{
        if(row.type==='outbound-rtp'&&row.kind==='video'){
          videoPackets+=row.packetsSent||0
          frames+=row.framesEncoded||0
          width=row.frameWidth;height=row.frameHeight
          codec=stats.get(row.codecId)?.mimeType
        }
        if(row.type==='outbound-rtp'&&row.kind==='audio')micPackets+=row.packetsSent||0
        if(row.type==='inbound-rtp'&&row.kind==='audio')incoming+=row.packetsReceived||0
      })
    }
    return {state:pc?.connectionState,peers:lab.peers.length,trace:lab.phase,errors:lab.errors,
      mic:lab.mic?.readyState,display:lab.videos[0]?.readyState,videoPackets,frames,width,height,codec,incoming,micPackets}
  })
}

const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
const tap=(p:Page,name:string|RegExp)=>p.getByRole('button',{name,exact:typeof name==='string'}).click()

async function action(demo:Page,scenario:Scenario){
  const {action,value}=scenario
  if(action==='boundary'){
    await demo.locator('[data-tool=filter]').click()
    // The browser renders the numeric edit as one input. There is no hint in the video title.
    await demo.locator('.lr-config input').fill(String(value))
    return demo.evaluate(()=>Date.now())
  }
  if(action==='formula')await demo.locator('#edit').click()
  if(action==='clear'){
    await demo.locator('[data-tool=sort]').click()
    await demo.locator('.lr-config .lr-primary').click()
    await expect(demo.locator('.lr-rules')).toContainText('acknowledged')
  }
  return demo.evaluate(()=>Date.now())
}

type Result={mode:Mode;label:string;action:Action;value:number;connectionMs:number;firstMs:number|null;
  before:string;spoken:string;sent:number;media:Awaited<ReturnType<typeof metrics>>}

async function trial(mode:Mode,scenario:Scenario,pilot=false):Promise<Result>{
  const {label,action:kind}=scenario
  const title='Work sample'
  const windowMode=kind==='formula'
  const choose=windowMode?'--auto-select-window-capture-source-by-title=':'--auto-select-tab-capture-source-by-title='
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,
    args:['--disable-dev-shm-usage',choose+title]})
  const config={viewport:{width:1440,height:900}}
  const context=await browser.newContext(config)
  const demo=await context.newPage()
  const page=windowMode?await browser.newPage(config):await context.newPage()
  const log=await probes(page)
  const tag=(pilot?'pilot-':'ab-')+mode+'-'+label
  const captions=()=>page.locator('[data-speaker=assistant]').allTextContents()
  try{
    if(windowMode)await otherApp(demo,title)
    else {
      await demo.goto(base+'/?view=recorder&sheet=incidents&lang=vi')
      await expect(demo.locator('.lr-grid')).toBeVisible({timeout:14000})
      await demo.evaluate(t=>{document.title=t},title)
    }
    await page.bringToFront()
    await page.goto(base+'/?view=recorder&lang=vi')
    await tap(page,'Bắt đầu ghi')
    if(pilot)console.log('video codecs',await page.evaluate(()=>[...new Set(RTCRtpSender.getCapabilities('video')?.codecs.map(c=>c.mimeType))]))
    const option=page.getByRole('checkbox',{name:mode==='rtc'?/GPT Live · WebRTC/:/Cho PA xem và hỏi trực tiếp/})
    await expect(option).toBeEnabled()
    await option.press('Space')
    if(pilot)await shot(page,'rtc-picker')
    const activated=Date.now()
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-monitor')).toHaveAttribute('data-surface',windowMode?'window':'browser',{timeout:14000})
    await expect.poll(async()=>page.locator('.lr-voice').getAttribute('data-phase'),{timeout:32000})
      .toMatch(/^(listening|speech|talking)$/)
    const connectionMs=Date.now()-activated
    const first=await metrics(page)
    if(mode==='rtc')expect(first.state).toBe('connected')
    await demo.bringToFront()
    // Matched fixed quiet baseline. The chosen screen has no outstanding decision.
    await pause(5500)
    const before=(await captions()).join(' ')
    const started=await action(demo,scenario)
    const samples=()=>page.evaluate(()=>(window as unknown as Lab).audible)
    if(kind==='boundary')await expect(demo.locator('.lr-config input')).toHaveValue(String(scenario.value))
    if(pilot||label.startsWith('value'))await shot(demo,'rtc-source-'+mode+'-'+label)
    // Fixed observation window, including slow and missed responses in the denominator.
    const deadline=started+15000
    while(Date.now()<deadline){
      const onsets=(await samples()).filter(n=>n>=started)
      const words=(await captions()).join(' ').slice(before.length)
      if(kind!=='clear'&&onsets.length&&words.includes('?')&&Date.now()-onsets.at(-1)!>1100)break
      await pause(300)
    }
    const points=(await samples()).filter(n=>n>=started&&n<=deadline)
    const spoken=(await captions()).join(' ').slice(before.length).trim()
    const media=await metrics(page)
    const result={mode,label,action:kind,value:scenario.value,connectionMs,
      firstMs:points.length?points[0]-started:null,before,spoken,sent:log.control.filter(e=>e==='frame').length,media}
    console.log('MEASURE',JSON.stringify(result))
    writeFileSync('/evidence/'+tag+'.json',JSON.stringify(result))
    expect(log.posts).toEqual(['voice-ticket'])
    expect(log.errors).toEqual([])
    expect(media.errors).toEqual([])
    expect(media.display).toBe('live')
    expect(media.mic).toBe('live')
    if(mode==='rtc'){
      expect(log.control).toEqual(['hello','offer'])
      expect(media.codec).toMatch(/H264/i)
      expect(media.frames).toBeGreaterThan(0)
      expect(media.videoPackets).toBeGreaterThan(0)
      expect(media.incoming).toBeGreaterThan(0)
      expect(media.micPackets).toBeGreaterThan(0)
    }else{
      expect(result.sent).toBeGreaterThan(1)
      expect(log.control).toContain('pcm')
      expect(media.peers).toBe(0)
    }
    await page.bringToFront()
    if(pilot||label.endsWith('1')||label.startsWith('value')){
      await page.locator('.lr-monitor summary').click()
      await page.waitForTimeout(600)
      await shot(page,tag)
    }
    if(label==='review'){
      expect.soft(before).toBe('')
      expect.soft(result.firstMs).not.toBeNull()
      expect.soft(spoken).toMatch(/(15|mười lăm).*\?/i)
      await answerAndReview(page,demo,mode,log.posts)
      return result
    }
    const pauseTrial=mode==='rtc'&&label==='formula1'
    await tap(page,pauseTrial?'Tạm dừng':'Tắt xem và thoại')
    await expect.poll(()=>page.locator('.lr-voice').getAttribute('data-phase'),{timeout:8000}).toBe('off')
    const ended=await metrics(page)
    expect(ended.mic).toBe('ended')
    expect(ended.display).toBe('live')
    if(mode==='rtc')expect(ended.state).toBe('closed')
    if(pauseTrial){
      await tap(page,'Tiếp tục')
      await pause(1600)
      await expect(page.locator('[data-direct]')).toHaveCount(0)
      expect((await metrics(page)).peers).toBe(1)
      expect(log.posts).toEqual(['voice-ticket'])
    }
    await tap(page,'Bỏ bản ghi')
    await expect(page.locator('.lr-home')).toBeVisible()
    expect((await metrics(page)).display).toBe('ended')
    return result
  }catch(e){
    console.log('DIAG',tag,await metrics(page).catch(()=>null),log.control,log.errors,
      await page.locator('.lr-voice-warning').allTextContents().catch(()=>null))
    await shot(page,'error-'+tag).catch(()=>{})
    throw e
  }finally{await browser.close()}
}

async function answerAndReview(page:Page,demo:Page,mode:Mode,posts:string[]){
  const wav=readFileSync('/evidence/voice-answer.wav').toString('base64')
  await demo.bringToFront()
  await page.evaluate(speech=>(window as unknown as Lab).speech(speech),wav)
  const user=page.locator('[data-speaker=user]')
  await expect.poll(async()=>(await user.allTextContents()).join(' '),{timeout:16000}).toMatch(/15|mười lăm/i)
  await pause(4300)
  await demo.locator('.lr-config select').nth(1).selectOption('>')
  await demo.locator('.lr-config .lr-primary').click()
  await expect(demo.locator('.lr-grid tbody tr')).toHaveCount(2)
  await pause(3400)
  await page.bringToFront()
  await shot(page,'rtc-answer-'+mode)
  await tap(page,'Dừng ghi')
  await expect(page.locator('.lr-film')).toBeVisible({timeout:27000})
  await expect(page.locator('.lr-consent input')).not.toBeChecked()
  const note=page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'})
  await expect(note).toHaveValue(/15|mười lăm/i)
  console.log('NOTE',mode,await note.inputValue())
  await expect.soft(note).toHaveValue(/PA: .+\?[\s\S]*Tôi: .+/)
  expect(posts).toEqual(['voice-ticket'])
  const ended=await metrics(page)
  expect(ended.mic).toBe('ended')
  expect(ended.display).toBe('ended')
  if(mode==='rtc')expect(ended.state).toBe('closed')
  await page.locator('.lr-consent input').check()
  const sent=page.waitForResponse(r=>r.url().endsWith('/learn/interpret'),{timeout:85000})
  await tap(page,'Phân tích bản ghi')
  const response=await sent
  const payload=response.request().postDataJSON()
  expect(payload.actions).toBeUndefined()
  expect(payload.frames.length).toBeGreaterThan(1)
  expect(response.ok()).toBe(true)
  const draft=await response.json()
  const ids=draft.preview?.rows.map((r:{code:string})=>r.code).sort()
  console.log('DRAFT',mode,JSON.stringify(draft.suggestion?.steps),ids)
  expect(draft.suggestion.state).toBe('ready')
  expect(draft.suggestion.steps).toEqual([expect.objectContaining({skill:'filter',args:['acknowledged','>','15']})])
  expect(ids).toEqual(['INC-001','INC-004'])
  await expect(page.locator('.lr-proposal')).toBeVisible()
  await shot(page,'rtc-workflow-'+mode)
  async function move(label:string,endpoint='advance'){
    const response=page.waitForResponse(r=>r.url().endsWith('/api/pa/learn/'+endpoint))
    await tap(page,label)
    const reply=await response
    expect(reply.ok()).toBe(true)
    return reply.json()
  }
  expect((await move('Tạo workflow','submit')).phase).toBe('CONFIRM')
  await move('Xác nhận nhiệm vụ')
  await move('Dựng workflow')
  const tested=await move('Kiểm thử hai bộ dữ liệu')
  expect(tested.phase).toBe('TESTED')
  expect(tested.report.passed).toBe(true)
  expect(tested.report.rows).toEqual(draft.preview.rows)
  expect(tested.report.changed).not.toEqual(tested.report.rows)
  for(const row of tested.report.changed)expect(row.acknowledged).toBeGreaterThan(15)
  console.log('TESTED',mode,JSON.stringify(tested.report.changed.map((r:{code:string})=>r.code)))
  await shot(page,'rtc-tested-'+mode)
}

const scenarios:Scenario[]=[
  {action:'boundary',label:'filter1',value:15},
  {action:'formula',label:'formula1',value:0},
  {action:'clear',label:'sort1',value:0},
  {action:'boundary',label:'filter2',value:23},
  {action:'formula',label:'formula2',value:0},
  {action:'boundary',label:'filter3',value:30},
  {action:'clear',label:'sort2',value:0},
]

// Repeat the ambiguous threshold and two unseen ones outside the sample values, in fresh sessions.
const digits:Scenario[]=[23,42,68].map(value=>({action:'boundary',value,label:'value'+value}))
for(const [group,set] of [['paired',scenarios],['digits',digits]] as const)
  for(const [index,scenario] of set.entries())test(group+' silent '+scenario.label,async()=>{
    test.setTimeout(175000)
    const modes:Mode[]=index%2?['sample','rtc']:['rtc','sample']
    for(const mode of modes)await trial(mode,scenario)
  })

for(const mode of ['rtc','sample'] as const)test('pilot spoken answer and Sol review '+mode,async()=>{
  test.setTimeout(190000)
  await trial(mode,{action:'boundary',label:'review',value:15},true)
})

test('pilot opt-in releases media on denial and browser stop without fallback',async()=>{
  const title='Temporary practice sheet'
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,
    args:['--disable-dev-shm-usage','--auto-select-tab-capture-source-by-title='+title]})
  try {
    const context=await browser.newContext()
    const demo=await context.newPage()
    await demo.setContent('<title>'+title+'</title><h1>Practice sheet</h1>')
    const page=await context.newPage()
    const log=await probes(page)
    await page.goto(base+'/?view=recorder&lang=vi')
    await tap(page,'Bắt đầu ghi')
    await page.getByRole('checkbox',{name:/GPT Live · WebRTC/}).press('Space')
    // Simulate one denied permission, then retry only after an explicit click.
    await page.evaluate(()=>{
      const media=navigator.mediaDevices
      const original=media.getUserMedia
      media.getUserMedia=async()=>{
        media.getUserMedia=original
        throw new DOMException('denied','NotAllowedError')
      }
    })
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-voice-warning')).toContainText('Mic bị chặn',{timeout:16000})
    expect(log.posts).toEqual([])
    expect(log.control).toEqual([])
    expect(await metrics(page)).toMatchObject({peers:0,display:'live'})
    await page.bringToFront()
    await tap(page,'GPT Live · WebRTC')
    await expect(page.locator('[data-direct=active]')).toBeVisible({timeout:30000})
    await demo.bringToFront()
    await pause(1800)
    await demo.close({runBeforeUnload:true})
    await expect(page.locator('.lr-film')).toBeVisible({timeout:24000})
    await expect.poll(()=>metrics(page)).toMatchObject({state:'closed',mic:'ended',display:'ended'})
    expect(log.posts).toEqual(['voice-ticket'])
    expect(log.control.filter(e=>!['hello','offer','finish'].includes(e))).toEqual([])
    expect(log.errors).toEqual([])
    await expect(page.locator('.lr-consent input')).not.toBeChecked()
  }finally{await browser.close()}
})

for(const locale of ['vi','en'])test('pilot keyboard and consent '+locale,async()=>{
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']})
  try{
    const page=await browser.newPage()
    await page.setViewportSize({width:390,height:844})
    await page.goto(base+'/?view=recorder&lang='+locale)
    const vi=locale==='vi'
    const open=async()=>tap(page,vi?'Bắt đầu ghi':/Start recording/i)
    await open()
    const direct=page.getByRole('checkbox',{name:/GPT Live · WebRTC/})
    const sample=page.getByRole('checkbox',{name:vi?/Cho PA xem và hỏi trực tiếp/:/Let PA watch and ask live/})
    const mic=page.getByRole('checkbox',{name:vi?/Bật hội thoại trực tiếp/:/Enable live voice/})
    await expect(direct).not.toBeChecked()
    await expect(direct).toBeEnabled()
    await mic.press('Space')
    await direct.press('Space')
    await expect(direct).toBeChecked()
    await expect(sample).not.toBeChecked()
    await expect(mic).not.toBeChecked()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await shot(page,'rtc-mobile-'+locale)
    await sample.press('Space')
    await expect(direct).not.toBeChecked()
    await tap(page,vi?'Đóng':'Close')
    await open()
    await expect(direct).not.toBeChecked()
    await expect(sample).not.toBeChecked()
  }finally{await browser.close()}
})
