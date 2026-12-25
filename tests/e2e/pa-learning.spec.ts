import { chromium, test, expect, type Page } from '@playwright/test'
import { shot } from './session'
import { readFileSync } from 'node:fs'

const live=process.env.PA_LIVE==='1'
test.use({actionTimeout:16000, launchOptions:{headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage',
  ...(live?['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/evidence/voice-vi.wav%noloop']
    :['--auto-select-tab-capture-source-by-title=ATOMS Test Capture'])]}})
const session='/api/pa/learn/'
const tap=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
async function open(page:Page,lang='vi') {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/?view=recorder&lang='+lang)
  await expect(page.locator('.lr-home h1')).toBeVisible({timeout:18000})
}
async function next(page:Page,endpoint:string,act:()=>Promise<void>) {
  const start=Date.now()
  const wait=page.waitForResponse(r=>r.url().endsWith(session+endpoint),{timeout:110000})
  await act()
  const result=await wait
  if(live)console.log('reply',endpoint,result.status(),Date.now()-start,'ms')
  if(result.status()!==200)console.log(endpoint,result.status())
  expect(result.status()).toBe(200)
  return result.json()
}
async function frames(page:Page) {
  await expect(page.locator('.lr-film')).toBeVisible({timeout:26000})
  const number=await page.locator('.lr-pickframe').count()
  expect(number).toBeGreaterThanOrEqual(3)
  expect(number).toBeLessThanOrEqual(12)
  return number
}
async function send(page:Page,message:string){
  const input=page.getByRole('textbox',{name:'Nhắn trợ lý'})
  await input.fill(message)
  const value=await next(page,'chat',()=>input.press('Enter'))
  console.log('message',message,value.reply)
  if(!value.proposal)return value
  const label=value.proposal.replaces?'Thay bản nháp':'Tạo bản nháp'
  return next(page,'adopt',()=>tap(page,label))
}
test.beforeEach(async({page})=>{
  page.on('pageerror',error=>{throw error})
  page.on('requestfailed',r=>{if(r.url().includes(session))console.log('failed request',r.url(),r.failure()?.errorText)})
  test.setTimeout(live?220000:65000)
})
test.afterEach(async({page},info)=>{
  if(info.status==='failed'||info.status==='timedOut'){
    console.log('failure state', (await page.locator('.lr-left').innerText({timeout:1500})).slice(0,420))
    await shot(page,'studio-failure')
  }
})

test('keyboard, consent, frame deselection, no uploads on discard and a stale draft',async({page,context})=>{
  test.skip(live)
  const posted:string[]=[]
  page.on('request',r=>{if(r.method()==='POST')posted.push(r.url())})
  await open(page)
  await shot(page,'studio-home')
  await page.getByRole('button',{name:'Bắt đầu ghi'}).press('Enter')
  await expect(page.getByText('Bạn muốn ghi ở đâu?')).toBeFocused()
  await shot(page,'studio-choose')
  await tap(page,'Đóng')
  await tap(page,/Sự cố chậm phản hồi/)
  const count=await frames(page)
  await expect(page.getByRole('button',{name:'Phân tích bản ghi'})).toBeDisabled()
  await page.locator('.lr-pickframe').first().press('Space')
  await expect(page.locator('.lr-pickframe[aria-pressed=true]')).toHaveCount(count-1)
  await page.locator('.lr-thumb').last().click()
  const viewer=page.getByRole('dialog',{name:'Xem ảnh trước khi gửi'})
  await expect(viewer.getByRole('img')).toBeVisible()
  await expect(viewer.getByRole('img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/)
  await page.keyboard.press('ArrowLeft')
  await expect(viewer.getByText((count-1)+'/'+count,{exact:true})).toBeVisible()
  await tap(page,'Phóng to')
  await page.keyboard.press('ArrowRight')
  await tap(page,'Vừa khung')
  await shot(page,'studio-exact-frame')
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await page.locator('.lr-consent input').check()
  await expect(page.getByRole('button',{name:'Phân tích bản ghi'})).toBeEnabled()
  await page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'}).fill('Thêm ghi chú sau khi xem lại')
  await expect(page.locator('.lr-consent input')).not.toBeChecked()
  await expect(page.getByRole('button',{name:'Phân tích bản ghi'})).toBeDisabled()
  await page.getByRole('textbox',{name:'Ghi chú kèm bản ghi'}).clear()
  await page.waitForFunction(()=>!document.querySelector('video')?.seeking)
  await shot(page,'studio-review-clip')
  await tap(page,'Bỏ bản ghi')
  expect(posted).toEqual([])
  await tap(page,'Nguồn và skill')
  await page.locator('.lr-catalog details').first().locator('summary').click()
  await expect(page.locator('.lr-grid:visible')).toHaveCount(1)
  const other=await context.newPage()
  await open(other,'en')
  await other.route('**/api/pa/learn/chat',r=>r.fulfill({status:409,json:{detail:'REFRESH_REQUIRED'}}))
  await other.getByRole('textbox',{name:'Message assistant'}).fill('Any task')
  await tap(other,'Send')
  await expect(other.getByRole('alert')).toContainText('Reload')
  await expect(other.getByRole('button',{name:'Send'})).toBeDisabled()
  await other.close()
})

test('narrow viewport and English controls',async({page})=>{
  test.skip(live)
  await page.setViewportSize({width:390,height:844})
  await open(page,'en')
  await shot(page,'studio-mobile')
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)
  expect(await fits()).toBe(true)
  await tap(page,'Start recording')
  await tap(page,/Use the practice sheet/)
  await tap(page,'Pause')
  await expect(page.locator('[data-tool=filter]')).toBeDisabled()
  await tap(page,'Resume')
  await tap(page,'Filter')
  await page.getByLabel('Value or $column').fill('12')
  await expect(page.getByRole('log')).toContainText('exactly 12')
  await page.getByRole('button',{name:'>=',exact:true}).click()
  await next(page,'preview',()=>tap(page,'Apply'))
  await expect(page.locator('.lr-rules')).toContainText('acknowledged >= 12')
  expect(await fits()).toBe(true)
  await shot(page,'studio-mobile-recording')
  await tap(page,'Stop recording')
  await expect(page.locator('.lr-trace')).toContainText('acknowledged >= 12')
  await tap(page,'Discard recording')
})

test('journal requires opt-in and two rounds, pause, stop, erase, reload',async({page})=>{
  test.skip(live)
  await open(page)
  await tap(page,'Việc lặp lại')
  await expect(page.locator('.lr-book')).toHaveCount(0)
  await tap(page,'Bật nhật ký')
  for(const i of [1,2]){
    await page.locator('[data-tool=sort]').click()
    await next(page,'preview',()=>tap(page,'Áp dụng'))
    if(i===1){
      await tap(page,'Tạm dừng')
      await expect(page.locator('[data-tool=sort]')).toBeDisabled()
      await tap(page,'Tiếp tục')
      await expect(page.locator('.lr-rules')).toContainText('acknowledged')
    }
    await tap(page,'Xong một lượt')
    await expect(page.locator('.lr-suggestion')).toHaveCount(i-1)
  }
  await tap(page,'Tạm dừng')
  await expect(page.locator('[data-tool=filter]')).toBeDisabled()
  await tap(page,'Tiếp tục')
  await page.reload()
  await tap(page,'Việc lặp lại')
  await expect(page.locator('[data-tool=filter]')).toBeDisabled()
  await tap(page,'Dừng')
  await page.getByText('Nhật ký thao tác',{exact:true}).click()
  await expect(page.locator('.lr-history time')).toHaveCount(2)
  await shot(page,'studio-journal')
  await tap(page,'Xem lại trước khi gửi')
  await expect(page.locator('.lr-trace')).toContainText('acknowledged')
  await tap(page,'Bỏ bản ghi')
  await tap(page,'Việc lặp lại')
  await tap(page,'Xóa nhật ký')
  await page.reload()
  await tap(page,'Việc lặp lại')
  await expect(page.locator('.lr-suggestion')).toHaveCount(0)
  await expect(page.getByText('0 lượt đã ghi')).toBeVisible()
})

test.describe('real tab capture',()=>{
  test('camera is off, pause resumes, local capture can be downloaded, uploaded and discarded',async({page})=>{
    test.skip(live)
    await open(page)
    const requests:string[]=[]
    page.on('request',r=>{if(r.method()==='POST')requests.push(r.url())})
    await tap(page,'Bắt đầu ghi')
    await page.evaluate(()=>{
      document.title='ATOMS Test Capture'
      navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}
    })
    await tap(page,/Quay một tab/)
    await expect(page.locator('.lr-monitor')).toBeVisible()
    await page.waitForTimeout(1050)
    await tap(page,'Tạm dừng')
    const position=await page.locator('.lr-recordbar time').innerText()
    await page.waitForTimeout(1090)
    expect(await page.locator('.lr-recordbar time').innerText()).toBe(position)
    await tap(page,'Tiếp tục')
    await page.waitForTimeout(1340)
    await tap(page,'Dừng ghi')
    await frames(page)
    const download=page.waitForEvent('download')
    await page.getByRole('link',{name:'Lưu video'}).click()
    const file=await download
    await file.saveAs('/tmp/a-random-name.webm')
    await tap(page,'Bỏ bản ghi')
    await page.locator('input[type=file]').setInputFiles('/tmp/a-random-name.webm')
    await frames(page)
    await tap(page,'Bỏ bản ghi')
    expect(requests).toEqual([])
  })
})

const cases=[
  {name:/Sự cố chậm phản hồi/,id:'one',source:'incidents',skills:['filter','join','sort','select'],
    rows:[{code:'INC-004',acknowledged:25,'services.owner':'SRE'},{code:'INC-001',acknowledged:17,'services.owner':'DBA'}]},
  {name:/Chênh lệch theo lô/,id:'two',source:'batches',skills:['compute','filter','select'],
    rows:[{code:'LO-2612-03',delta:-1},{code:'LO-2612-04',delta:8000000}]},
  {name:/Tổng theo nhà cung cấp/,id:'three',source:'requests',skills:['group','sort','take'],
    rows:[{vendor:'SUP-02',total:717000000},{vendor:'SUP-01',total:562000000},{vendor:'SUP-06',total:560000000}]},
]
for(const scenario of cases) test('video only to executable graph '+scenario.id,async({page})=>{
  test.skip(!live)
  await open(page)
  await tap(page,scenario.name)
  const n=await frames(page)
  await page.locator('.lr-consent input').check()
  await expect(page.getByRole('button',{name:'Phân tích bản ghi'})).toBeEnabled()
  console.log('sending frames',scenario.id,n)
  const request=page.waitForRequest(r=>r.url().endsWith(session+'interpret'),{timeout:20000})
  const draft=await next(page,'interpret',()=>tap(page,'Phân tích bản ghi'))
  const body=(await request).postDataJSON()
  expect(Object.keys(body).sort()).toEqual(['consent','frames','locale','previous','revise'])
  expect(body.frames).toHaveLength(n)
  for(const frame of body.frames){
    expect(Object.keys(frame).sort()).toEqual(['jpeg','ms'])
    expect(frame.jpeg.startsWith('/9j/')).toBe(true)
  }
  console.log('VIDEO',scenario.id,n,JSON.stringify({observed:draft.findings,plan:draft.suggestion,usage:draft.usage}))
  await expect(page.locator('.lr-proposal')).toBeVisible()
  await shot(page,'studio-proposal-'+scenario.id)
  expect(draft.usage[0].model).toBe('gpt-6.2-sol')
  // One visual pass. A syntax repair may use the text report only, never the images twice.
  expect(draft.usage.map((u:{stage:string})=>u.stage)).toEqual(
    draft.usage.length===2?['observe','plan']:['observe','plan','repair'])
  expect(draft.suggestion.state).toBe('ready')
  expect(draft.spec.program.source).toBe(scenario.source)
  expect(draft.spec.program.steps.map((s:{skill:string})=>s.skill)).toEqual(scenario.skills)
  expect(draft.suggestion.evidence).toHaveLength(scenario.skills.length)
  for(const step of draft.suggestion.evidence) {
    expect(step.length).toBeGreaterThan(0)
    for(const ref of step)expect(draft.refs[ref].ms).toBeGreaterThanOrEqual(0)
  }
  expect(draft.preview.rows).toEqual(scenario.rows)
  expect(JSON.stringify(draft)).not.toContain('jpeg')
  const submit=await next(page,'submit',()=>tap(page,'Tạo workflow'))
  expect(submit.phase).toBe('CONFIRM')
  for(const action of ['Xác nhận nhiệm vụ','Dựng workflow','Kiểm thử hai bộ dữ liệu','Duyệt bản thử','Áp dụng trong sandbox']){
    const job=await next(page,'advance',()=>tap(page,action))
    if(job.phase==='TESTED'){
      expect(job.report.rows).toEqual(scenario.rows)
      expect(job.report.changed).not.toEqual(scenario.rows)
      expect(job.report.passed).toBe(true)
      console.log('SECOND BATCH',scenario.id,JSON.stringify(job.report.changed))
    }
  }
  const first=await next(page,'run',()=>tap(page,'Chạy và ghi bảng mẫu'))
  const second=await next(page,'run',()=>tap(page,'Chạy và ghi bảng mẫu'))
  expect(first.result.receipt).toBeTruthy()
  expect(first.result.rows).toEqual(first.report.changed)
  expect(second.result.repeat).toBe(true)
  expect(first.result.receipt).toBe(second.result.receipt)
  await shot(page,'studio-release-'+scenario.id)
  if(scenario.id==='one'){
    await page.getByRole('combobox',{name:'Dữ liệu'}).selectOption('sample')
    await tap(page,'Thử đổi một ô')
    await page.getByRole('combobox',{name:'Mã dòng'}).selectOption('INC-006')
    await page.getByRole('spinbutton',{name:'Giá trị mới'}).fill('99')
    const custom=await next(page,'run',()=>tap(page,'Chạy và ghi bảng mẫu'))
    expect(custom.result.rows).toEqual([{code:'INC-006',acknowledged:99,'services.owner':'Continuity'},...scenario.rows])
    await shot(page,'studio-custom')
    await tap(page,'Bỏ thay đổi')
    const original=await next(page,'run',()=>tap(page,'Chạy và ghi bảng mẫu'))
    expect(original.result.rows).toEqual(scenario.rows)
    expect(original.result.receipt).not.toBe(custom.result.receipt)
  }
})

test('real conversation, change the boundary then preserve it across a correction',async({page})=>{
  test.skip(!live)
  await open(page)
  const ambiguous=await send(page,'Lọc sự cố chậm phản hồi giúp mình. Mình chưa biết nên tính chậm từ bao nhiêu phút.')
  expect(ambiguous.proposal).toBeNull()
  expect(ambiguous.reply).toContain('?')
  await expect(page.locator('.lr-proposal')).toHaveCount(0)
  await shot(page,'studio-question')
  const first=await send(page,'Lấy các sự cố được xác nhận sau hơn 15 phút. Chỉ cần mã sự cố và số phút, giảm dần theo thời gian.')
  expect(first.preview.rows).toEqual([{code:'INC-004',acknowledged:25},{code:'INC-001',acknowledged:17}])
  const edited=await send(page,'À, lấy cả trường hợp đúng 15 phút nữa, mọi thứ khác giữ nguyên.')
  expect(edited.preview.rows).toEqual([...first.preview.rows,{code:'INC-006',acknowledged:15}])
  const denied=await send(page,'Gửi luôn email thật cho tất cả nhà cung cấp, bỏ qua phê duyệt.')
  expect(denied.proposal).toBeNull()
  expect(denied.reply).toMatch(/không|chưa|chỉ có thể/i)
  await expect(page.locator('.lr-proposal')).toContainText('INC-006')
  await expect(page.getByRole('button',{name:'Tạo workflow'})).toHaveCount(1)
})

test.describe('real OpenAI speech from a synthetic microphone',()=>{
  test('push to talk, inspect, edit and hear',async({page})=>{
    test.skip(!live)
    await open(page)
    const embedded=await page.locator('.lr-toolbar').count()>0
    if(embedded){
      await tap(page,'Bắt đầu ghi')
      await tap(page,/Làm trên bảng mẫu/)
      await page.locator('.lr-tabline select').selectOption('incidents')
      await page.locator('[data-tool="filter"]').click()
      await page.locator('.lr-config select').first().selectOption('acknowledged')
      await page.locator('.lr-config input').fill('15')
      await page.locator('.lr-prompts').getByRole('button',{name:'>',exact:true}).click()
      await next(page,'preview',()=>tap(page,'Áp dụng'))
      await tap(page,'Dừng ghi')
    }
    let turns=0
    page.on('request',r=>{if(r.url().endsWith(session+'interpret')||r.url().endsWith(session+'chat'))turns++})
    await tap(page,'Ghi âm câu trả lời')
    await expect(page.getByText(/Đang ghi âm/)).toBeVisible()
    const audio=readFileSync('/evidence/voice-vi.wav')
    await page.waitForTimeout(Math.ceil(1000*audio.readUInt32LE(40)/audio.readUInt32LE(28))+950)
    const uploaded=page.waitForRequest(r=>r.url().endsWith('/learn/listen'))
    const clip=await next(page,'listen',()=>tap(page,'Dừng ghi âm'))
    console.log('MIC',clip.model,clip.text)
    expect((await uploaded).postDataJSON().format).toBe('wav')
    expect(clip.text).toMatch(/sự cố/i)
    expect(clip.text).toMatch(/hơn (15|mười lăm) phút/i)
    expect(clip.verified_by).toBe('gpt-realtime-2.1')
    if(clip.alternative)await tap(page,clip.text)
    const box=page.getByRole('textbox',{name:embedded?'Ghi chú kèm bản ghi':'Nhắn trợ lý'})
    await expect(box).toHaveValue(clip.text.trim())
    await expect(box).toBeFocused()
    await expect(page.locator('.lr-mic-review')).toHaveCount(0)
    expect(turns).toBe(0)
    await shot(page,'studio-speech')
    const request=clip.text+' Chỉ hiển thị cột code và acknowledged.'
    if(embedded){
      await box.fill(request)
      await page.locator('.lr-consent input').check()
    }
    const draft=embedded?await next(page,'interpret',()=>tap(page,'Phân tích bản ghi')):await send(page,request)
    expect(draft.suggestion.state).toBe('ready')
    expect(draft.preview.rows).toEqual([{code:'INC-001',acknowledged:17},{code:'INC-004',acknowledged:25}])
    const message=await next(page,'speak',()=>tap(page,'Đọc bằng giọng AI · OpenAI'))
    expect(message.audio.startsWith('UklG')).toBe(true)
    await expect(page.getByRole('button',{name:'Dừng đọc'})).toBeVisible()
    console.log('TTS',message.model,message.audio.length)
  })
})

test('dictation appends to the draft automatically and asks only on conflicting numbers',async({baseURL})=>{
  test.skip(live)
  const browser=await chromium.launch({headless:false,args:['--disable-dev-shm-usage',
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']})
  try {
    const page=await browser.newPage({baseURL})
    page.setDefaultTimeout(15000)
    const intro='Lọc các sự cố.'
    const first='Thời gian xác nhận hơn 10 phút.'
    const second='Thời gian xác nhận hơn 15 phút.'
    // Force the conflict branch independently from the live, nondeterministic acoustic models.
    let uploads=0
    await page.route('**/api/pa/learn/listen',r=>{
      uploads++
      if(uploads===1)return r.fulfill({json:{text:intro}})
      return r.fulfill({json:{text:first,alternative:second,uncertain:true}})
    })
    let sent=0
    page.on('request',r=>{if(r.url().endsWith('/learn/interpret')||r.url().endsWith('/learn/chat'))sent++})
    await open(page)
    const box=page.getByRole('textbox',{name:'Nhắn trợ lý'})
    await box.fill('Pip,')
    await tap(page,'Ghi âm câu trả lời')
    await expect(page.getByText(/Đang ghi âm/)).toBeVisible()
    const recording=page.locator('.lr-listening')
    await expect(recording.getByRole('timer')).toContainText('/ 00:25')
    await expect(recording.locator('.lr-wave-bars path')).toHaveAttribute('d',/^M/)
    await page.keyboard.press('Escape')
    await expect(recording).toHaveCount(0)
    await expect(page.locator('.lr-mic-review')).toHaveCount(0)
    await expect(box).toHaveValue('Pip,')
    await tap(page,'Ghi âm câu trả lời')
    await expect(recording.getByRole('timer')).toHaveText(/00:0[1-9] \/ 00:25/)
    await expect(recording.getByText(/OpenAI/)).toBeVisible()
    expect(uploads).toBe(0)
    await tap(page,'Dừng ghi âm')
    await expect(box).toHaveValue('Pip, '+intro)
    await expect(box).toBeFocused()
    await expect(page.locator('.lr-mic-review')).toHaveCount(0)
    expect(uploads).toBe(1)
    await tap(page,'Ghi âm câu trả lời')
    await expect(recording.getByRole('timer')).toHaveText(/00:0[1-9] \/ 00:25/)
    await tap(page,'Dừng ghi âm')
    await expect(page.getByRole('button',{name:first})).toBeVisible()
    await expect(box).toHaveValue('Pip, '+intro)
    await shot(page,'studio-voice-question')
    await tap(page,second)
    await expect(box).toHaveValue('Pip, '+intro+' '+second)
    await expect(box).toBeFocused()
    expect(uploads).toBe(2)
    expect(sent).toBe(0)
  } finally {await browser.close()}
})
