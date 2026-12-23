import { test, expect, type Page } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { shot } from './session'

test.use({launchOptions:{headless:false,args:['--disable-dev-shm-usage',
  '--auto-accept-this-tab-capture','--use-fake-ui-for-media-stream']}})
test.skip(process.env.PA_EXAMPLES!=='1','Only the isolated VM can produce training clips.')

type DemoPage=Window & {finishClip?:()=>Promise<string>}
async function capture(page:Page,source:string){
  await page.setViewportSize({width:1360,height:820})
  await page.goto('/?view=recorder&sheet='+source+'&lang=vi')
  await expect(page.locator('.lr-book')).toBeVisible()
  await page.evaluate(async()=>{
    await document.fonts.ready
    const options={video:{displaySurface:'browser',frameRate:12},audio:false,preferCurrentTab:true,
      selfBrowserSurface:'include',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'} as const
    const stream=await navigator.mediaDevices.getDisplayMedia(options)
    if(stream.getVideoTracks()[0].getSettings().displaySurface!=='browser')throw Error('Expected a browser surface')
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2800000})
    const chunks:Blob[]=[]
    recorder.ondataavailable=e=>chunks.push(e.data)
    ;(window as DemoPage).finishClip=()=>new Promise(resolve=>{
      recorder.onstop=()=>{
        stream.getTracks().forEach(t=>t.stop())
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result).split(',')[1])
        reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}))
      }
      recorder.stop()
    })
    recorder.start(500)
  })
  await page.waitForTimeout(1250)
}
async function finish(page:Page,id:string){
  await page.mouse.move(100,25)
  await page.waitForTimeout(1800)
  const raw=await page.evaluate(()=>(window as DemoPage).finishClip!())
  const data=Buffer.from(raw,'base64')
  expect(data.subarray(0,4).toString('hex')).toBe('1a45dfa3')
  expect(data.byteLength).toBeGreaterThan(20000)
  await writeFile('/evidence/'+id+'.webm',data)
  console.log('captured synthetic WebM',id,data.byteLength)
  await shot(page,'sample-'+id)
}
async function step(page:Page,skill:string,args:string[]) {
  const button=page.locator('[data-tool="'+skill+'"]')
  await button.click()
  const form=page.locator('.lr-config')
  if(skill==='select'){
    for(const name of args)await form.getByRole('checkbox',{name,exact:true}).check()
  } else {
    const fields=form.locator('select,input')
    for(const [i,arg] of args.entries()){
      const field=fields.nth(i)
      if(await field.evaluate(el=>el.tagName)==='SELECT')await field.selectOption(arg)
      else await field.fill(arg)
    }
  }
  await page.waitForTimeout(570)
  const response=page.waitForResponse(r=>r.url().endsWith('/learn/preview'))
  await form.getByRole('button',{name:'Áp dụng'}).click()
  expect((await response).status()).toBe(200)
  await expect(form).toHaveCount(0)
  await page.waitForTimeout(840)
}
test('record an incident lookup, threshold, descending order and projected columns',async({page})=>{
  await capture(page,'incidents')
  await step(page,'filter',['acknowledged','>','15'])
  await step(page,'join',['service'])
  await step(page,'sort',['acknowledged','desc'])
  await step(page,'select',['code','acknowledged','services.owner'])
  await finish(page,'one')
})
test('compute a signed batch difference and filter nonzero rows',async({page})=>{
  await capture(page,'batches')
  await step(page,'compute',['amount','-','$declared','delta'])
  await step(page,'filter',['delta','!=','0'])
  await step(page,'select',['code','delta'])
  await finish(page,'two')
})
test('group purchase requests and keep the top three totals',async({page})=>{
  await capture(page,'requests')
  await step(page,'group',['vendor','sum','amount','total'])
  await step(page,'sort',['total','desc'])
  await step(page,'take',['3'])
  await finish(page,'three')
})
