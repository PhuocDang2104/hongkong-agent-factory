import { expect,test,type Page } from '@playwright/test'
import { openPageChat, shot } from './session'

test.use({actionTimeout:16000,launchOptions:{headless:false,args:['--disable-dev-shm-usage',
  '--auto-accept-this-tab-capture','--use-fake-ui-for-media-stream']}})
test.skip(process.env.PA_LIVE!=='1','paid media evaluation on the VM only')
test.setTimeout(190000)

async function open(page:Page) {
  await page.goto('/?view=recorder&lang=en')
  await expect(page.locator('.lr-home h1')).toBeVisible({timeout:16000})
}
async function tap(page:Page,name:string|RegExp) {
  await page.getByRole('button',{name,exact:typeof name==='string'}).click()
}
async function chatPlan(page:Page){
  const response=page.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:96000})
  await page.locator('.sol-compose button[type=submit]').click()
  const answer=await (await response).json()
  expect(answer.proposal,answer.reply).toBeTruthy()
  const adopted=page.waitForResponse(r=>r.url().endsWith('/learn/adopt'))
  await tap(page,answer.proposal.replaces?'Replace draft':'Create draft')
  return {data:await (await adopted).json(),answer}
}
async function interpret(page:Page,button:string) {
  const wait=page.waitForResponse(r=>r.url().endsWith('/learn/interpret'),{timeout:110000})
  await tap(page,button)
  const result=await wait
  if(result.status()!==200)console.log('provider',result.status(), await page.getByRole('alert').innerText({timeout:3000}))
  expect(result.status()).toBe(200)
  const data=await result.json()
  console.log('PA',JSON.stringify({plan:data.suggestion,findings:data.findings,usage:data.usage}))
  return {data,keys:Object.keys(result.request().postDataJSON()).sort()}
}

// Independent synthetic worksheet. No ATOMS components, application trace or action history.
// Only the actual tab video is allowed to reach the teaching screen.
const sheet='<!doctype html><html lang="en"><meta charset="utf-8"><title>Sheet</title><style>'+
  'body{font:22px Arial;margin:40px;color:#182b46}h1{font-size:30px}'+
  'select,button{font:inherit;border:1px solid #667083;background:white;padding:9px;margin:10px}'+
  'table{border-collapse:collapse;width:100%;margin-top:24px}th,td{padding:12px;border:1px solid #cbd3dc;text-align:left}'+
  'th{background:#e7f0ea}td:nth-child(6){background:#e8f3ff}</style>'+
  '<h1>Services</h1><label>Filter tier <select id="tier"><option>All</option><option>1</option><option>2</option></select></label>'+
  '<button id="sort">Sort lag high to low</button>'+
  '<table><thead><tr><th>code<th>title<th>owner<th>tier<th>recovery<th id="lag">lag<th>platform</thead><tbody></tbody></table>'+
  '<script>const values=[["VPC","Private network","Network",1,32,6],["S3","Object storage","Storage",1,58,18],'+
  '["DB","PostgreSQL cluster","DBA",1,72,12],["DR","Recovery vault","Continuity",1,60,15],'+
  '["MON","Observability","SRE",2,85,25],["IAM","Access gateway","IAM",1,36,8],'+
  '["BATCH","Batch reconciliation","Operations",2,95,30],["AI","Model evaluation","AI Platform",3,135,40]];'+
  'let desc=false; function draw(){const q=document.querySelector("select").value;'+
  'const list=values.filter(r=>q==="All"||+q===r[3]);if(desc)list.sort((a,b)=>b[5]-a[5]);'+
  'document.querySelector("tbody").innerHTML=list.map(row=>"<tr>"+[...row,"VNPT Cloud"].map(c=>"<td>"+c+"</td>").join("")+"</tr>").join("")}'+
  'document.querySelector("select").onchange=draw;document.querySelector("button").onclick=()=>{desc=true;document.getElementById("lag").textContent="lag ↓";draw()};draw()</script></html>'

async function recordSheet(page:Page,html:string,gesture:()=>Promise<void>,label:string) {
  await page.route('**/qa/sheet',r=>r.fulfill({contentType:'text/html',body:html}))
  await page.goto('/qa/sheet')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  const recording=page.evaluate(async()=>{
    const stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser'},audio:false,
      preferCurrentTab:true,selfBrowserSurface:'include',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'} as DisplayMediaStreamOptions)
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'})
    const data:Blob[]=[]
    recorder.ondataavailable=event=>data.push(event.data)
    const finished=new Promise<string>(resolve=>{
      recorder.onstop=()=>{
        stream.getTracks().forEach(t=>t.stop())
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result).split(',')[1])
        reader.readAsDataURL(new Blob(data))
      }
    })
    recorder.start(400)
    document.body.setAttribute('data-running','true')
    document.addEventListener('end-example',()=>recorder.stop(),{once:true})
    return finished
  })
  await expect(page.locator('body')).toHaveAttribute('data-running','true',{timeout:15000})
  await page.waitForTimeout(1450)
  await gesture()
  await page.waitForTimeout(2100)
  await page.evaluate(()=>document.dispatchEvent(new Event('end-example')))
  const bytes=Buffer.from(await recording,'base64')
  await shot(page,label)
  await open(page)
  await page.locator('input[type=file]').setInputFiles({name:'untitled.webm',mimeType:'video/webm',buffer:bytes})
  await expect(page.locator('.lr-film')).toBeVisible({timeout:25000})
  await page.locator('.lr-consent input').check()
  return interpret(page,'Analyze recording')
}

test('unfamiliar native sheet, neutral filename, no recorder UI, action trace or text hints',async({page})=>{
  const {data,keys}=await recordSheet(page,sheet,async()=>{
    await expect(page.locator('tbody tr')).toHaveCount(8)
    await page.locator('#tier').selectOption('1')
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await page.waitForTimeout(1650)
    await tap(page,'Sort lag high to low')
  },'unfamiliar-sheet')
  expect(keys).toEqual(['consent','frames','locale','previous','revise'])
  expect(data.suggestion.state).toBe('ready')
  expect(data.spec.program.source).toBe('services')
  expect(data.preview.rows.map((row:{code:string})=>row.code)).toEqual(['S3','DR','DB','IAM','VPC'])
  expect(data.spec.program.steps).toEqual([{skill:'filter',args:['tier','=','1']},{skill:'sort',args:['lag','desc']}])
  await shot(page,'unfamiliar-plan')
  await page.getByRole('textbox',{name:'Message assistant'}).fill('Use tier 2 instead, keep the same sort order.')
  const revised=(await chatPlan(page)).data
  expect(revised.preview.rows.map((row:{code:string})=>row.code)).toEqual(['BATCH','MON'])
  expect(revised.version).toBe(2)
  expect(revised.findings).toEqual(data.findings)
  expect(revised.usage).toHaveLength(0)
})

test('video with equal operands prompts clarification before any workflow is built',async({page})=>{
  const ambiguous=sheet.split('<h1>')[0]+'<h1>Batches</h1><table><thead><tr><th>code<th>amount<th>declared<th>difference</thead>'+
    '<tbody><tr><td>LO-2612-01<td>320000000<td>320000000<td><input aria-label="difference" style="font:inherit;width:145px"></tbody></table></html>'
  const {data,keys}=await recordSheet(page,ambiguous,async()=>{
    await page.getByLabel('difference').fill('0')
    await page.keyboard.press('Tab')
  },'zero-sheet')
  expect(keys).toEqual(['consent','frames','locale','previous','revise'])
  expect(data.suggestion.state).toBe('clarify')
  expect(data.spec).toBeNull()
  await expect(page.getByRole('button',{name:'Create workflow'})).toHaveCount(0)
  await shot(page,'studio-clarify-video')
  await page.getByRole('textbox',{name:'Message assistant'}).fill(
    'For every row calculate amount minus declared, alias difference. Show only code and difference in original order.')
  const result=(await chatPlan(page)).data
  expect(result.usage.map((v:{stage:string})=>v.stage)).not.toContain('observe')
  expect(result.preview.rows).toEqual([
    {code:'LO-2612-01',difference:0},{code:'LO-2612-02',difference:0},
    {code:'LO-2612-03',difference:-1},{code:'LO-2612-04',difference:8000000},
  ])
})

test('practice action log and live prompt for a novel task',async({page})=>{
  await open(page)
  await tap(page,'Start recording')
  await tap(page,/Use the practice sheet/)
  await page.getByLabel('Choose table').selectOption('feeds')
  await tap(page,'Filter')
  await page.locator('.lr-config select').nth(0).selectOption('channel')
  await page.locator('.lr-config select').nth(1).selectOption('=')
  await page.getByLabel('Value or $column').fill('RSS')
  await tap(page,'Apply')
  await expect(page.locator('.lr-rules')).toContainText('channel = RSS')
  await tap(page,'Deduplicate')
  await page.locator('.lr-config select').selectOption('title')
  await tap(page,'Apply')
  await expect(page.locator('.lr-rules')).toContainText('title')
  await tap(page,'Stop recording')
  await page.locator('.lr-consent input').check()
  const {data,keys}=await interpret(page,'Analyze recording')
  expect(keys).toEqual(['actions','consent','locale','previous','revise'])
  expect(data.suggestion.state).toBe('ready')
  const titles=data.preview.rows.map((r:{title:string})=>r.title)
  expect(new Set(titles).size).toBe(titles.length)
  expect(titles).toHaveLength(13)
  expect(data.preview.rows.every((r:{channel:string})=>r.channel==='RSS')).toBe(true)
})

test('a graph-linked recovery policy supplies the threshold on explicit request',async({page})=>{
  await page.goto('/?view=canvas&lang=en')
  await openPageChat(page)
  const box=page.locator('.pa-input')
  await box.fill('Build a workflow. Use policy HT-05. List tier one services whose replica delay exceeds its allowed RPO. Return code and lag only.')
  const {data,answer}=await chatPlan(page)
  expect(data.suggestion.state).toBe('ready')
  expect(answer.tools.map((tool:{name:string})=>tool.name)).toContain('graph_details')
  expect(answer.reply).toContain('HT-05')
  expect(data.preview.rows).toEqual([{code:'S3',lag:18}])
  expect(data.spec.bindings.services.policies).toContain('HT-05')
  await expect(page.locator('.lr-proposal')).toBeVisible({timeout:18000})
  await shot(page,'studio-policy')
})

test('record a real demonstration and attach a correction. Only the requested direction changes',async({page})=>{
  await open(page)
  await tap(page,'Start recording')
  await page.getByRole('checkbox',{name:'Also capture video when using the practice sheet'}).check()
  await tap(page,/Use the practice sheet/)
  await expect(page.locator('.lr-recordbar')).toContainText('Recording video')
  await page.waitForTimeout(950)
  await page.locator('[data-tool=sort]').click()
  await page.waitForTimeout(600)
  await tap(page,'Apply')
  await expect(page.locator('.lr-rules')).toContainText('acknowledged ↓ DESC')
  await page.waitForTimeout(1500)
  await tap(page,'Stop recording')
  await expect(page.locator('.lr-film')).toBeVisible({timeout:24000})
  await expect(page.locator('.lr-trace input')).toBeChecked()
  await page.getByRole('textbox',{name:'Recording note'}).fill('Change the sort direction to ascending and keep all columns.')
  await page.locator('.lr-consent input').check()
  const {data,keys}=await interpret(page,'Analyze recording')
  expect(keys).toEqual(['actions','consent','frames','locale','message','previous','revise'])
  expect(data.suggestion.state).toBe('ready')
  expect(data.spec.program).toEqual({source:'incidents',steps:[{skill:'sort',args:['acknowledged','asc']}]})
  expect(data.preview.rows.map((r:{acknowledged:number})=>r.acknowledged)).toEqual([6,10,12,15,17,25])
  expect(data.suggestion.evidence[0]).toContain('U1')
  await shot(page,'studio-combined')
})
