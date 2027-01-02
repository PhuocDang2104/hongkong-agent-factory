import {randomUUID} from 'node:crypto'
import {expect,test} from '@playwright/test'
import {assessedBrief,shot} from './session'

test.use({viewport:{width:1280,height:720},actionTimeout:12000,
  launchOptions:{headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']}})

for(const vi of [false,true])test('Pip compares source choices before preview '+(vi?'vi':'en'),async({page:p})=>{
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  if(vi)await p.setViewportSize({width:390,height:844})
  const unit=vi?'ngày':'days'
  const labels=['21 '+unit,'14 '+unit]
  const choices=[...labels,vi?'Hủy':'Cancel']
  const conflictId='b'.repeat(64),evidenceDigest='c'.repeat(64)
  const options=labels.map((label,i)=>({source:i?'file':'user',sourceId:i?'file.0':'user.0',label,quote:label}))
  const messages:string[]=[],previews:string[]=[]
  const brief=vi?'Nhắc từ 14 ngày':'Remind from 14 days'
  await p.route('**/learn/attachment',r=>r.fulfill({json:{text:brief,clipped:false}}))
  await p.route('**/learn/project/preview',r=>{
    previews.push(r.request().postDataJSON().brief)
    return r.fulfill({json:{ticket:randomUUID()}})
  })
  await p.route('**/learn/chat',r=>{
    const body=r.request().postDataJSON()
    expect(body.decision_version).toBe(2)
    expect(body.references[0].text).toBe(brief)
    messages.push(body.message)
    const assessment=assessedBrief()
    if(messages.length===1){
      expect(body.resolution).toBeUndefined()
      return r.fulfill({json:{reply:vi?'Bạn chọn mốc nào?':'Which value should I use?',tools:[],memory:null,
        proposal:null,discovery:{stage:'clarify',brief:'',choices},assessment:{blockers:['logic'],
          decisions:{...assessment.decisions,logic:{status:'conflict',detail:labels.join(' · ')}},
          conflict:{schemaVersion:1,conflictId,evidenceDigest,field:'reminderDays',anchor:'gmail',options}}}})
    }
    expect(body.resolution).toEqual({conflictId,evidenceDigest})
    expect(body.message).toBe(labels[1])
    return r.fulfill({json:{reply:brief,tools:[],memory:null,proposal:null,assessment,
      discovery:{stage:'ready',brief,choices:[]}}})
  })
  await p.goto('/?view=pa&lang='+(vi?'vi':'en'))
  const compose=p.locator('.pip-chat-compose')
  await compose.locator('input[type=file]').setInputFiles({name:'rules.txt',mimeType:'text/plain',buffer:Buffer.from(brief)})
  await expect(compose.locator('.pip-file')).toBeVisible()
  await compose.locator('textarea').fill(vi?'Nhắc từ 21 ngày':'Remind from 21 days')
  await compose.locator('textarea').press('Enter')
  const select=p.locator('.pa-answers button')
  await expect(select).toHaveCount(3)
  const attached=p.locator('.pip-chat-feed .pip-turn-files .pip-file')
  await expect(attached).toHaveCount(1)
  await expect(attached).toContainText('rules.txt')
  await expect(compose.locator('.pip-file')).toHaveCount(0)
  await expect(compose.locator('button[type=submit]')).toBeDisabled()
  await attached.locator('button').first().press('Enter')
  await expect(attached.locator('dialog[open] pre')).toHaveText(brief)
  await p.keyboard.press('Escape')
  await expect(select.nth(1)).toContainText(vi?'Tệp':'File')
  await expect(p.locator('.pa-continue')).toHaveCount(0)
  await select.first().focus()
  await p.keyboard.press('Tab')
  await expect(select.nth(1)).toBeFocused()
  await expect(select.nth(1)).toBeInViewport()
  expect(previews).toEqual([])
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  await shot(p,'pip-source-choice-'+(vi?'vi':'en'))
  await p.keyboard.press('Enter')
  await expect(p.locator('.pa-brief textarea')).toHaveValue(brief)
  await expect(attached).toHaveCount(1)
  await expect(p.locator('.pip-chat-turn').last().locator('.pip-file')).toHaveCount(0)
  expect(messages).toHaveLength(2)
  expect(previews).toEqual([brief])
})

test('Pip keeps unsent files on failure and binds sent files only to their original turn', async({page:p})=>{
  await p.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  const excerpt='unique synthetic tab-only reference'
  const calls:string[][]=[]
  await p.route('**/learn/attachment',r=>r.fulfill({json:{text:excerpt,clipped:false}}))
  await p.route('**/learn/chat',r=>{
    calls.push(r.request().postDataJSON().references.map((file:{name:string})=>file.name))
    if(calls.length===1)return r.fulfill({status:503,json:{detail:'BUSY'}})
    return r.fulfill({json:{reply:'Reviewed',tools:[],proposal:null,memory:null}})
  })
  await p.goto('/?view=pa&lang=en&new=1')
  const compose=p.locator('.pip-chat-compose')
  const box=compose.locator('textarea')
  const pending=compose.locator('.pip-file')
  const turns=p.locator('.pip-chat-feed .pip-chat-turn')
  const attach=(name:string)=>compose.locator('input[type=file]').setInputFiles({
    name,mimeType:'text/plain',buffer:Buffer.from(excerpt),
  })
  await attach('one.txt')
  await expect(pending).toContainText('one.txt')
  await box.fill('Please check the file')
  await box.press('Enter')
  await expect(p.locator('.pip-chat-feed [role=alert]')).toBeVisible()
  await expect(pending).toContainText('one.txt')
  await expect(box).toHaveValue('Please check the file')
  await box.press('Enter')
  await expect(turns.first().locator('.pip-chat-answer')).toContainText('Reviewed')
  await expect(pending).toHaveCount(0)
  await attach('two.txt')
  await expect(pending).toContainText('two.txt')
  await box.press('Enter')
  await expect(turns.nth(1).locator('.pip-chat-answer')).toContainText('Reviewed')
  await expect(turns.nth(1).locator('.pip-file')).toHaveCount(1)
  await expect(turns.nth(1).locator('.pip-file')).toContainText('two.txt')
  await turns.first().getByRole('button',{name:'Remove from future context one.txt'}).click()
  await expect(turns.first()).toContainText('Out of context')
  await box.fill('What remains?')
  await box.press('Enter')
  await expect(turns.nth(2).locator('.pip-chat-answer')).toContainText('Reviewed')
  expect(calls).toEqual([['one.txt'],['one.txt'],['one.txt','two.txt'],['two.txt']])
  expect(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain(excerpt)
  await p.reload()
  await expect(turns.first()).toContainText('one.txt')
  await expect(turns.nth(1)).toContainText('Out of context')
  await expect(pending).toHaveCount(0)
})

test('Pip restores a cancelled upload and keeps its contents out of other sessions',async({page:p})=>{
  await p.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await p.route('**/learn/attachment',r=>r.fulfill({json:{text:'Synthetic notes',clipped:false}}))
  const calls:number[]=[]
  let resume!:()=>void
  const hold=new Promise<void>(resolve=>{resume=resolve})
  await p.route('**/learn/chat',async r=>{
    calls.push(r.request().postDataJSON().references.length)
    if(calls.length===1)await hold
    return r.fulfill({json:{reply:'Reviewed',tools:[],proposal:null,memory:null}})
  })
  await p.goto('/?view=pa&lang=en&new=1')
  const compose=p.locator('.pip-chat-compose')
  const sent=p.locator('.pip-chat-feed .pip-turn-files')
  const box=compose.locator('textarea')
  await compose.locator('input[type=file]').setInputFiles({name:'brief.txt',mimeType:'text/plain',buffer:Buffer.from('Sample')})
  await expect(compose.locator('.pip-file')).toBeVisible()
  await box.fill('Review this attachment')
  await box.press('Enter')
  await expect.poll(()=>calls.length).toBe(1)
  await expect(sent).toContainText('brief.txt')
  await expect(compose.locator('.pip-file')).toHaveCount(0)
  await p.getByRole('button',{name:'Stop response'}).click()
  await expect(compose.locator('.pip-file')).toBeVisible()
  resume()
  await expect(sent).toHaveCount(0)
  await expect(box).toHaveValue('Review this attachment')
  await box.press('Enter')
  await expect(p.locator('.pip-chat-answer')).toContainText('Reviewed')
  await p.getByRole('button',{name:'New session',exact:true}).click()
  await expect(sent).toHaveCount(0)
  await box.fill('Another session')
  await box.press('Enter')
  await expect(p.locator('.pip-chat-answer')).toContainText('Reviewed')
  expect(calls).toEqual([1,1,0])
})

test('Dark Workspace restores the human notice on restart before either agent appears',async({page:p})=>{
  await p.emulateMedia({reducedMotion:'reduce'})
  const errors:string[]=[]
  const plans:string[]=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.url().endsWith('/workspace/plan'))plans.push(r.method())})
  await p.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await p.addInitScript(()=>localStorage.setItem('atomix.theme','dark'))
  await p.goto('/?view=workspace&lang=vi')
  const button=(name:string)=>p.getByRole('button',{name,exact:true})
  const notice=p.getByRole('dialog',{name:'Người dùng làm mẫu'})
  const hold=async()=>{
    await expect(notice).toBeVisible({timeout:25000})
    await button('Dừng đếm ngược').click()
    await expect(notice).toContainText('Đã dừng tự phát')
    await expect(notice).toContainText('HD-001')
    await expect(notice).toHaveCSS('background-color','rgb(18, 18, 20)')
    await expect(p.locator('.wk-pip,.wk-nep,.wk-pointer')).toHaveCount(0)
    await expect(button('Xem thao tác mẫu')).toBeInViewport({ratio:.98})
  }
  await hold()
  await shot(p,'pip-studio-dark-intro')
  await button('Xem thao tác mẫu').press('Enter')
  await expect(p.locator('.wk-stage')).toHaveJSProperty('inert',true)
  await expect(p.locator('.wk-demo')).toHaveAttribute('data-agent','false')
  await expect(p.locator('.wk-caption')).toContainText('Người dùng')
  await expect(p.locator('.guide-bubble')).toHaveCSS('background-color','rgb(18, 18, 20)')
  await expect(p.locator('.wk-pip,.wk-nep')).toHaveCount(0)
  await shot(p,'pip-studio-dark-caption')
  await p.setViewportSize({width:390,height:844})
  await p.reload()
  await hold()
  await shot(p,'pip-studio-dark-restart')
  await button('Xem thao tác mẫu').click()
  await expect(p.locator('.wk-pointer')).toHaveCSS('color','rgb(29, 29, 31)')
  await expect(p.locator('.wk-pointer')).toHaveCSS('transition-duration','0s')
  const feedback=await p.evaluateHandle(()=>{
    const events:string[]=[]
    new MutationObserver(records=>{
      for(const r of records)if(r.attributeName==='data-pressed'||[...r.addedNodes].some(n=>n instanceof Element&&n.matches('.wk-click-ring')))events.push(r.type)
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-pressed']})
    return events
  })
  await p.locator('[data-work=database][data-cue]').waitFor({state:'attached',timeout:8000})
  expect(await feedback.jsonValue()).toEqual([])
  await expect(p.locator('.wk-stage')).toHaveJSProperty('inert',true)
  await expect(p.locator('.wk-nav')).toBeInViewport({ratio:.98})
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  expect(plans).toEqual([])
  expect(errors).toEqual([])
})
