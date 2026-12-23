import { chromium, expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { shot } from './session'
import { otherApp } from './pa-screen-fixtures'

test.skip(process.env.PA_LIVE!=='1','Only the isolated test deployment with synthetic media.')
const base=process.env.VNPT_FACTORY_PUBLIC_URL!
test.beforeAll(()=>{
  expect(process.env.PA_CHROME,'Use the QA display image with Chrome for Testing').toBeTruthy()
})
type Mode='rtc'|'sample'|'hybrid'
type Size={width:number;height:number}
function jpegSize(jpeg:string):Size {
  const b=Buffer.from(jpeg,'base64')
  expect(b.readUInt16BE(0)).toBe(0xffd8)
  expect(b.readUInt16BE(b.length-2)).toBe(0xffd9)
  for(let i=2;i<b.length-9;){
    if(b[i]!==255)break
    const marker=b[i+1],length=b.readUInt16BE(i+2)
    if([192,193,194].includes(marker))return {width:b.readUInt16BE(i+7),height:b.readUInt16BE(i+5)}
    if(length<2||marker===218)break
    i+=2+length
  }
  throw Error('Missing JPEG dimensions')
}
function compatible(source:Size,output:Size){
  expect(output.width).toBeGreaterThan(0)
  expect(output.height).toBeGreaterThan(0)
  expect(Math.abs(output.width/output.height-source.width/source.height)).toBeLessThan(.006)
}
type Check={time:number;seq:number;value:string;question:string;draft?:{source:string;steps:{skill:string;args:string[]}[]};complete:boolean;correction?:string}
type Action='boundary'|'formula'|'clear'
type Scenario={action:Action;value:number;label:string}
type Lab=Window & {
  mic:MediaStreamTrack; videos:MediaStreamTrack[]; peers:RTCPeerConnection[]; channel:RTCDataChannel
  recorder:MediaRecorder;recordedBlob:Blob; audible:number[]; errors:string[]; speech:(wav:string)=>Promise<void>; phase:string[]
}

// Use the same Web Audio detector for both methods. Do not mistake packets of silence for speech.
async function probes(page:Page){
  const control:string[]=[]
  const shots:Size[]=[]
  const checks:Check[]=[]
  const failures:number[]=[]
  const posts:string[]=[]
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname.split('/').at(-1)!)})
  page.on('websocket',ws=>{
    ws.on('framereceived',({payload})=>{
      if(typeof payload!=='string')return
      const e=JSON.parse(payload)
      if(e.type==='observation')checks.push({...e,time:Date.now()})
      if(e.type==='vision_error')failures.push(e.seq)
    })
    ws.on('framesent',({payload})=>{
      if(typeof payload==='string'){
        const item=JSON.parse(payload)
        control.push(item.type??'hello')
        if(item.type==='frame')shots.push(jpegSize(item.jpeg))
      }
      else if(control.at(-1)!=='pcm')control.push('pcm')
    })
  })
  await page.addInitScript(()=>{
    const lab=window as unknown as Lab
    lab.audible=[];lab.errors=[];lab.peers=[];lab.videos=[];lab.phase=[]
    const Recorder=window.MediaRecorder
    window.MediaRecorder=class extends Recorder{
      constructor(stream:MediaStream,config?:MediaRecorderOptions){
        super(stream,config)
        lab.recorder=this
        const chunks:Blob[]=[]
        this.addEventListener('dataavailable',e=>chunks.push(e.data))
        this.addEventListener('stop',()=>{lab.recordedBlob=new Blob(chunks,{type:this.mimeType})})
      }
    }
    const PC=window.RTCPeerConnection
    window.RTCPeerConnection=class extends PC{
      constructor(config?:RTCConfiguration){
        super(config)
        lab.peers.push(this)
        this.oniceconnectionstatechange=()=>lab.phase.push(this.iceConnectionState)
      }
      createDataChannel(label:string,settings?:RTCDataChannelInit){
        const channel=super.createDataChannel(label,settings)
        lab.channel=channel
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
  return {control,posts,errors,shots,checks,failures}
}

// Decode actual MediaRecorder chunks in a second video element, including on discard. Retain no bytes.
async function recordingSize(page:Page,tag:string,source:Size){
  await page.waitForFunction(()=>(window as unknown as Lab).recordedBlob?.size)
  const meta=await page.evaluate(async()=>{
    const blob=(window as unknown as Lab).recordedBlob
    const header=new Uint8Array(await blob.slice(0,4096).arrayBuffer())
    const magic=Array.from(header.slice(0,4)).map(v=>v.toString(16).padStart(2,'0')).join('')
    const codec=new TextDecoder('latin1').decode(header).includes('V_VP8')?'VP8':'unknown'
    const video=document.createElement('video')
    video.muted=true
    video.preload='metadata'
    const url=URL.createObjectURL(blob)
    try{
      await new Promise<void>((resolve,reject)=>{
        video.onloadedmetadata=()=>resolve()
        video.onerror=()=>reject(Error('Cannot decode recording'))
        video.src=url
      })
      return {width:video.videoWidth,height:video.videoHeight,magic,codec,bytes:blob.size}
    }finally{URL.revokeObjectURL(url)}
  })
  console.log('OUTPUT',tag,JSON.stringify(meta))
  expect(meta).toMatchObject({magic:'1a45dfa3',codec:'VP8',width:source.width,height:source.height})
}

async function metrics(page:Page){
  return page.evaluate(async()=>{
    const lab=window as unknown as Lab
    const pc=lab.peers[0]
    let videoPackets=0,frames=0,codec='',audioCodec='',videoReceived=0,width=0,height=0,incoming=0,micPackets=0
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
        if(row.type==='inbound-rtp'&&row.kind==='video')videoReceived+=row.packetsReceived||0
        if(row.type==='inbound-rtp'&&row.kind==='audio'){
          incoming+=row.packetsReceived||0
          audioCodec=stats.get(row.codecId)?.mimeType
        }
      })
    }
    const settings=lab.videos[0]?.getSettings()
    const source={width:settings?.width||0,height:settings?.height||0,rate:settings?.frameRate}
    return {source,videoReceived,audioCodec,recorded:lab.recorder?.mimeType,state:pc?.connectionState,peers:lab.peers.length,trace:lab.phase,errors:lab.errors,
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
    if(mode==='hybrid'){
      await expect(page.locator('#lr-share-notice')).toContainText('OpenAI')
      await expect(page.locator('body')).not.toContainText(/GPT Live|WebRTC|\bSol\b|gpt-\d/i)
      expect(log.posts).toEqual([])
    }else{
      // Historical comparison builds have explicit choices for the legacy transports.
      await page.getByRole('checkbox',{name:mode==='rtc'?/GPT Live · WebRTC/:/Cho PA xem và hỏi trực tiếp/}).press('Space')
    }
    if(pilot)await shot(page,'rtc-picker')
    const activated=Date.now()
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-monitor')).toHaveAttribute('data-surface',windowMode?'window':'browser',{timeout:14000})
    await expect.poll(async()=>page.locator('.lr-voice').getAttribute('data-phase'),{timeout:32000})
      .toMatch(/^(listening|speech|talking)$/)
    const connectionMs=Date.now()-activated
    const first=await metrics(page)
    if(mode!=='sample')expect(first.state).toBe('connected')
    if(mode==='hybrid'){
      await expect(page.locator('.lr-combined[data-direct=active]')).toBeVisible()
      await expect(page.locator('body')).not.toContainText(/GPT Live|WebRTC|\bSol\b|gpt-\d/i)
    }
    await demo.bringToFront()
    if(label==='small')await demo.addStyleTag({content:'.lr-standalone .lr-config input{font-size:16px!important;font-weight:400!important}'})
    // Matched fixed quiet baseline. The chosen screen has no outstanding decision.
    await pause(5500)
    const before=(await captions()).join(' ')
    const started=await action(demo,scenario)
    // Fault injection only in the separate correction check. No comparable trial injects any speech.
    const fault=label==='conflict'||label==='corrected'
    if(fault)await page.evaluate(()=>{
      const {channel}=window as unknown as Lab
      channel.send(JSON.stringify({type:'session.instructions.append',event_id:crypto.randomUUID(),
        delegation_id:null,content:'Once now read this question exactly, without introduction: <say>Bạn muốn giữ thời gian xác nhận trên hay dưới 10 phút, và có tính đúng 10 phút không?</say> Then continue as usual.'}))
    })
    const samples=()=>page.evaluate(()=>(window as unknown as Lab).audible)
    if(kind==='boundary')await expect(demo.locator('.lr-config input')).toHaveValue(String(scenario.value))
    const font=kind==='boundary'?await demo.locator('.lr-config input').evaluate(el=>getComputedStyle(el).fontSize):''
    if(kind==='boundary')expect(font).toBe(label==='small'?'16px':'32px')
    if(pilot||label.startsWith('n')||label.startsWith('value'))await shot(demo,'rtc-source-'+mode+'-'+label)
    // Fixed observation window, including slow and missed responses in the denominator.
    const deadline=started+(fault?20000:15000)
    let verifiedWordsMs:number|null=null,noticeMs:number|null=null
    while(Date.now()<deadline){
      const onsets=(await samples()).filter(n=>n>=started)
      const words=(await captions()).join(' ').slice(before.length)
      if(kind==='boundary'&&verifiedWordsMs===null&&words.includes(String(scenario.value)))verifiedWordsMs=Date.now()-started
      if(noticeMs===null&&await page.locator('.lr-fix').count())noticeMs=Date.now()-started
      const done=mode!=='hybrid'||(log.checks.some(c=>c.time>=started&&c.seq>1)&&
        (noticeMs===null||Date.now()-started-noticeMs>4600))
      if(!fault&&done&&kind!=='clear'&&onsets.length&&words.includes('?')&&Date.now()-onsets.at(-1)!>1250)break
      await pause(300)
    }
    const points=(await samples()).filter(n=>n>=started&&n<=deadline)
    const spoken=(await captions()).join(' ').slice(before.length).trim()
    const media=await metrics(page)
    const correction=await page.locator('.lr-fix').allTextContents()
    const readings=log.checks.filter(c=>c.time>started&&c.seq>1).map(c=>({...c,time:c.time-started}))
    const result={mode,label,action:kind,value:scenario.value,connectionMs,font,correction,noticeMs,
      verifiedWordsMs,readings,images:log.shots,failures:log.failures,
      firstMs:points.length?points[0]-started:null,before,spoken,sent:log.control.filter(e=>e==='frame').length,media}
    console.log('MEASURE',JSON.stringify(result))
    writeFileSync('/evidence/'+tag+'.json',JSON.stringify(result))
    expect(log.posts).toEqual(['voice-ticket'])
    expect(log.errors).toEqual([])
    expect(media.errors).toEqual([])
    expect(media.display).toBe('live')
    expect(media.mic).toBe('live')
    expect(media.recorded).toMatch(/^video\/webm.*vp8/i)
    for(const size of log.shots)compatible(media.source,size)
    expect(log.failures).toEqual([])
    if(mode!=='sample'){
      if(mode==='rtc')expect(log.control).toEqual(['hello','offer'])
      else{
        expect(log.control).not.toContain('pcm')
        expect(log.shots.length).toBeGreaterThan(1)
        expect(log.control.slice(0,2)).toEqual(['hello','offer'])
      }
      compatible(media.source,media)
      expect(media.codec).toMatch(/H264/i)
      expect(media.audioCodec).toMatch(/opus/i)
      expect(media.videoReceived).toBe(0)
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
    if(pilot||label.startsWith('n')||label.endsWith('1')||label.startsWith('value')){
      await page.locator('.lr-monitor summary').click()
      await page.waitForTimeout(600)
      await shot(page,tag)
    }
    if(fault){
      expect(spoken).toMatch(new RegExp('10.*\\?.*'+scenario.value,'s'))
      expect(correction.join(' ')).toContain(String(scenario.value))
      expect(verifiedWordsMs).toBeGreaterThan(noticeMs!)
      expect(points.some(time=>time>started+noticeMs!+350)).toBe(true)
    }
    if(label==='review'||label==='corrected'){
      expect.soft(before).toBe('')
      expect.soft(result.firstMs).not.toBeNull()
      if(!fault)expect.soft(spoken).toMatch(/(15|mười lăm).*\?/i)
      await answerAndReview(page,demo,mode,log.posts,fault)
      await recordingSize(page,tag,media.source)
      return result
    }
    const pauseTrial=mode!=='sample'&&label==='formula1'
    await tap(page,pauseTrial?'Tạm dừng':'Tắt xem và thoại')
    await expect.poll(()=>page.locator('.lr-voice').getAttribute('data-phase'),{timeout:8000}).toBe('off')
    const ended=await metrics(page)
    expect(ended.mic).toBe('ended')
    expect(ended.display).toBe('live')
    if(mode!=='sample')expect(ended.state).toBe('closed')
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
    await recordingSize(page,tag,media.source)
    return result
  }catch(e){
    console.log('DIAG',tag,await metrics(page).catch(()=>null),log.control,log.errors,
      await page.locator('.lr-voice-warning').allTextContents().catch(()=>null))
    await shot(page,'error-'+tag).catch(()=>{})
    throw e
  }finally{await browser.close()}
}

async function answerAndReview(page:Page,demo:Page,mode:Mode,posts:string[],corrected:boolean){
  const wav=readFileSync('/evidence/voice-answer.wav').toString('base64')
  await demo.bringToFront()
  await page.evaluate(speech=>(window as unknown as Lab).speech(speech),wav)
  const user=page.locator('[data-speaker=user]')
  await expect.poll(async()=>(await user.allTextContents()).join(' '),{timeout:16000}).toMatch(/15|mười lăm/i)
  await pause(4300)
  await demo.locator('.lr-config select').nth(1).selectOption('>')
  await demo.locator('.lr-config .lr-primary').click()
  await expect(demo.locator('.lr-grid tbody tr')).toHaveCount(2)
  if(mode==='hybrid'){
    const progress=page.locator('.lr-progress')
    await expect(progress).toHaveAttribute('data-complete','true',{timeout:21000})
    await expect(progress).toContainText('> 15')
    await shot(page,'parallel-first-rule')
    await demo.locator('[data-tool=sort]').click()
    await demo.locator('.lr-config .lr-primary').click()
    await expect(demo.locator('.lr-rules')).toContainText('DESC')
    await expect(progress).toHaveAttribute('data-steps','2',{timeout:23000})
    await expect(progress).toHaveAttribute('data-complete','true',{timeout:18000})
    await expect(progress).toContainText('DESC')
  }else await pause(3400)
  await page.bringToFront()
  await expect(page.locator('body')).not.toContainText(/GPT Live|WebRTC|\bSol\b|gpt-\d/i)
  await shot(page,'rtc-answer-'+mode)
  await tap(page,'Dừng ghi')
  await expect(page.locator('.lr-film')).toBeVisible({timeout:27000})
  await expect(page.locator('.lr-consent input')).not.toBeChecked()
  const note=page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'})
  await expect(note).toHaveValue(/15|mười lăm/i)
  console.log('NOTE',mode,await note.inputValue())
  if(corrected)await expect(note).toHaveValue(/PA: .*10.*\?\s*Đính chính: .*15.*\s*Tôi: .+/)
  await expect.soft(note).toHaveValue(/PA: .+\?[\s\S]*Tôi: .+/)
  expect(posts).toEqual(['voice-ticket'])
  const ended=await metrics(page)
  expect(ended.mic).toBe('ended')
  expect(ended.display).toBe('ended')
  if(mode!=='sample')expect(ended.state).toBe('closed')
  if(mode==='hybrid'){
    const hint=page.getByRole('checkbox',{name:/Gửi kèm nháp/})
    await expect(hint).not.toBeChecked()
    await hint.check()
    await shot(page,'parallel-review')
  }
  await page.locator('.lr-consent input').check()
  const clip=await page.locator('.lr-evidence>video').evaluate((v:HTMLVideoElement)=>({width:v.videoWidth,height:v.videoHeight}))
  const sent=page.waitForResponse(r=>r.url().endsWith('/learn/interpret'),{timeout:85000})
  await tap(page,'Phân tích bản ghi')
  const response=await sent
  const payload=response.request().postDataJSON()
  expect(payload.actions).toBeUndefined()
  expect(payload.frames.length).toBeGreaterThan(1)
  const output=payload.frames.map((item:{jpeg:string})=>jpegSize(item.jpeg))
  console.log('SIZES',mode,clip,output[0])
  for(const image of output)compatible(clip,image)
  if(mode==='hybrid')expect(payload.live_draft.steps).toEqual([
    {skill:'filter',args:['acknowledged','>','15']},{skill:'sort',args:['acknowledged','desc']},
  ])
  else expect(payload.live_draft).toBeUndefined()
  expect(response.ok()).toBe(true)
  const draft=await response.json()
  const ids=draft.preview?.rows.map((r:{code:string})=>r.code).sort()
  console.log('DRAFT',mode,JSON.stringify(draft.suggestion?.steps),ids)
  expect(draft.suggestion.state).toBe('ready')
  expect(draft.suggestion.steps).toEqual([expect.objectContaining({skill:'filter',args:['acknowledged','>','15']}),
    ...(mode==='hybrid'?[expect.objectContaining({skill:'sort',args:['acknowledged','desc']})]:[])])
  if(mode==='hybrid')expect(draft.preview.rows.map((r:{code:string})=>r.code)).toEqual(['INC-004','INC-001'])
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
  if(mode==='hybrid')expect(tested.report.changed.map((r:{code:string})=>r.code)).toEqual(['INC-004','INC-001','INC-006'])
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

// Same source and detector, new browser and session for each mode. Rotate the starting mode.
const groups:Scenario[]=[
  {action:'boundary',label:'n23',value:23},
  {action:'formula',label:'formula1',value:0},
  {action:'clear',label:'sort1',value:0},
  {action:'boundary',label:'n42',value:42},
  {action:'boundary',label:'n68',value:68},
  {action:'boundary',label:'n15',value:15},
]
const rotation:Mode[]=['hybrid','rtc','sample']
for(const [i,scenario] of groups.entries())test('triad '+scenario.label,async()=>{
  test.setTimeout(225000)
  for(let j=0;j<3;j++)await trial(rotation[(i+j)%3],scenario)
})

test('default window uses parallel assistance and requires a click after pause',async()=>{
  test.setTimeout(100000)
  await trial('hybrid',{action:'formula',label:'formula1',value:0})
})

test('parallel review with spoken answer and two incremental skills',async()=>{
  test.setTimeout(200000)
  await trial('hybrid',{action:'boundary',label:'review',value:15},true)
})

test('corrected voice turn keeps the correction with the answer through Factory',async()=>{
  test.setTimeout(190000)
  await trial('hybrid',{action:'boundary',label:'corrected',value:15},true)
})

test('parallel controlled conflict readback outside the timed comparison',async()=>{
  test.setTimeout(90000)
  await trial('hybrid',{action:'boundary',label:'conflict',value:23},true)
})

test('parallel original size number stress',async()=>{
  test.setTimeout(90000)
  await trial('hybrid',{action:'boundary',label:'small',value:23},true)
})

for(const mode of ['rtc','sample'] as const)test('pilot spoken answer and Sol review '+mode,async()=>{
  test.setTimeout(190000)
  await trial(mode,{action:'boundary',label:'review',value:15},true)
})

test('default parallel opt-in releases media on denial and browser stop without fallback',async()=>{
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
    await expect(page.locator('#lr-share-notice')).toBeVisible()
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
    await expect(page.locator('body')).not.toContainText(/GPT Live|WebRTC|\bSol\b|gpt-\d/i)
    await tap(page,'Bật trợ lý')
    await expect(page.locator('[data-direct=active]')).toBeVisible({timeout:30000})
    await demo.bringToFront()
    await pause(1800)
    await demo.close({runBeforeUnload:true})
    await expect(page.locator('.lr-film')).toBeVisible({timeout:24000})
    await expect.poll(()=>metrics(page)).toMatchObject({state:'closed',mic:'ended',display:'ended'})
    expect(log.posts).toEqual(['voice-ticket'])
    const allowed=['hello','offer','finish','frame','speech']
    expect(log.control.filter(e=>!allowed.includes(e))).toEqual([])
    expect(log.errors).toEqual([])
    await expect(page.locator('.lr-consent input')).not.toBeChecked()
  }finally{await browser.close()}
})

for(const locale of ['vi','en'])test('default parallel keyboard and consent '+locale,async()=>{
  const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']})
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
    const log=await probes(page)
    await page.goto(base+'/?view=recorder&lang='+locale)
    const vi=locale==='vi'
    const open=()=>page.getByRole('button',{name:vi?'Bắt đầu ghi':'Start recording'}).press('Enter')
    const capture=page.getByRole('button',{name:vi?/Quay một tab/:/Record a tab/})
    const practice=page.getByRole('button',{name:vi?/Làm trên bảng mẫu/:/Use the practice sheet/})
    for(const [width,height] of [[1440,900],[390,844]]){
      await page.setViewportSize({width,height})
      await open()
      await expect(capture).toBeEnabled()
      await expect(practice).toBeEnabled()
      await expect(capture).toHaveAccessibleDescription(/OpenAI/)
      await expect(page.locator('.lr-pick input[type=checkbox]')).toHaveCount(1)
      await expect(page.getByRole('checkbox',{name:vi?/Quay thêm video/:/Also capture video/})).not.toBeChecked()
      await expect(page.locator('body')).not.toContainText(/GPT Live|WebRTC|\bSol\b|gpt-\d|chỉ mic|mic only/i)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      await capture.focus()
      await shot(page,'recorder-picker-'+locale+'-'+width)
      await page.getByRole('button',{name:vi?'Đóng':'Close'}).press('Enter')
    }
    expect(log.posts).toEqual([])
    expect(log.control).toEqual([])
    expect(await page.evaluate(()=>(window as unknown as Lab).mic)).toBeUndefined()
    await open()
    await practice.press('Enter')
    await expect(page.locator('.lr-voice')).toHaveAttribute('data-phase','off')
    expect(log.posts).toEqual([])
    await tap(page,vi?'Bỏ bản ghi':'Discard recording')
  }finally{await browser.close()}
})
