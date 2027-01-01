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
  expect(messages).toHaveLength(2)
  expect(previews).toEqual([brief])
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
