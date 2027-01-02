import {chromium,expect,test,type BrowserContext,type Page} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {shot} from './session'

const title='ATOMS DOM recording QA'
const fixture=(name:string)=>`<!doctype html><title>${name}</title>
<style>body{font:24px sans-serif;margin:32px}label{display:block;margin:12px 0}input,button{font:inherit}</style>
<h1>Sample work order</h1><p>Training data for one workflow</p>
<label>Amount <input id="amount" type="number" value="10"></label>
<label>Verification code <input id="challenge" autocomplete="one-time-code"></label>
<button id="preview" onclick="document.querySelector('output').textContent='Sample is ready to review'">Preview sample</button>
<output></output>`

async function install(context:BrowserContext,page:Page,origin:string,folder:string){
  await page.goto(origin+'/?view=recorder&tool=browser&lang=en')
  const downloading=page.waitForEvent('download')
  await page.locator('a.br-file[href="/downloads/atoms-recorder.zip"]').click()
  const file=join(folder,'extension.zip')
  await (await downloading).saveAs(file)
  execFileSync('unzip',['-q',file,'-d',folder])
  const chrome=await context.browser()!.newBrowserCDPSession()
  const {id}=await chrome.send('Extensions.loadUnpacked',{path:folder})
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker')
  await page.reload()
  await expect(page.locator('.br-status')).toHaveAttribute('data-connected','true')
  return async (source:Page)=>{
    await source.bringToFront()
    const {targetInfos}=await chrome.send('Target.getTargets',{filter:[{type:'tab'}]})
    const target=targetInfos.find(tab=>tab.url===source.url())
    expect(target).toBeDefined()
    await chrome.send('Extensions.triggerAction' as never,{id,targetId:target!.targetId} as never)
    const url='chrome-extension://'+id+'/popup.html'
    let popup=context.pages().find(candidate=>candidate.url()===url)
    if(!popup){
      const created=context.waitForEvent('page')
      await worker.evaluate(async url=>{
        const extension=(globalThis as typeof globalThis & {
          chrome:{tabs:{create(options:{url:string;active:boolean}):Promise<unknown>}}
        }).chrome
        await extension.tabs.create({url,active:false})
      },url)
      popup=await created
      await popup.waitForURL(url)
    }
    const closed=popup.waitForEvent('close')
    await popup.getByRole('button',{name:/^(Connect this tab|Kết nối tab này)$/}).click()
    await closed
  }
}

async function enter(page:Page,selector:string,value:string){
  await page.bringToFront()
  await page.locator(selector).fill(value)
  await page.locator(selector).press('Tab')
}

for(const mode of ['external','practice','no extension'] as const){
  test(mode==='no extension'?'Record still captures video without the extension':
    'Record captures video and the matching DOM for '+mode,async({baseURL})=>{
    test.setTimeout(160000)
    const origin=new URL(baseURL!).origin
    const folder=mkdtempSync(join(tmpdir(),'recorder-dom-'))
    const context=await chromium.launchPersistentContext('',{
      executablePath:process.env.PA_CHROME,headless:false,viewport:{width:1000,height:720},
      ignoreDefaultArgs:['--disable-extensions'],
      args:['--enable-unsafe-extension-debugging','--disable-dev-shm-usage','--auto-select-tab-capture-source-by-title='+title],
    })
    context.setDefaultTimeout(14000)
    const studio=await context.newPage()
    try{
      // Decline live voice. Video and DOM remain available locally.
      await studio.addInitScript(()=>{
        navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
      })
      const allow=mode!=='no extension'?await install(context,studio,origin,folder):undefined
      await studio.goto(origin+'/?view=recorder&lang=en')
      const source=await context.newPage()
      if(mode==='practice'){
        await source.goto(origin+'/?view=recorder&demo=dispatch&lang=en')
        await expect(source.locator('#amount')).toBeVisible()
        await source.evaluate(name=>{document.title=name},title)
      }else{
        const url='https://source.example.test/demo'
        await source.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fixture(title)}))
        await source.goto(url)
      }
      await studio.bringToFront()
      // A fabricated bridge request must not arm observation before a real start click.
      await studio.evaluate(()=>window.postMessage({channel:'atoms.live.web.1',type:'watch',id:crypto.randomUUID()},location.origin))
      await studio.getByRole('button',{name:'Start recording',exact:true}).click()
      await expect(studio.locator('.lr-monitor')).toHaveAttribute('data-surface','browser',{timeout:18000})
      const status=studio.locator('.lr-dom-status')
      const monitor=studio.locator('.lr-monitor')
      if(mode==='practice'){
        await expect(status).toHaveAttribute('data-status','values')
        await expect(monitor).toContainText('Video and DOM actions')
        await enter(source,'#amount','47')
        await expect(status).toContainText('1')
        await studio.bringToFront()
        await studio.getByRole('button',{name:'Discard recording',exact:true}).click()
        await expect(studio.locator('.lr-home')).toBeVisible()
        await expect(source.locator('[data-recorder-dom-indicator]')).toHaveCount(0)
        return
      }
      if(allow){
        await expect(status).toHaveAttribute('data-status','available')
        const other=await context.newPage()
        const url='https://other.example.test/demo'
        await other.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fixture('Other tab')}))
        await other.goto(url)
        await allow(other)
        await enter(other,'#amount','765')
        await expect(status).toHaveAttribute('data-status','available')
        await allow(source)
        await expect(status).toHaveAttribute('data-status','values')
        await expect(monitor).toContainText('Video and DOM actions')
      }else{
        await expect(status).toHaveCount(0)
        await expect(monitor).toContainText('Video only')
      }

      await enter(source,'#amount','47')
      if(allow){
        await expect(status).toContainText('1')
        await studio.bringToFront()
        await studio.getByRole('button',{name:'Pause',exact:true}).click()
        await expect(source.locator('[data-recorder-dom-indicator]')).toHaveCount(0)
        await enter(source,'#amount','875')
        await studio.bringToFront()
        await studio.getByRole('button',{name:'Resume',exact:true}).click()
        await expect(source.locator('[data-recorder-dom-indicator]')).toBeVisible()
        await enter(source,'#challenge','236519')
        await enter(source,'#amount','31')
      }
      await source.locator('#preview').click()
      await studio.bringToFront()
      const timer=studio.locator('.lr-recordbar time')
      await expect.poll(async()=>{
        const text=await timer.innerText()
        const [minutes,seconds]=text.match(/\d+/g)!.map(Number)
        return minutes*60+seconds
      },{timeout:14000}).toBeGreaterThanOrEqual(4)
      await studio.getByRole('button',{name:'Stop recording',exact:true}).click()
      await expect(source.locator('[data-recorder-dom-indicator]')).toHaveCount(0)
      const review=studio.locator('.lr-evidence')
      await expect(review.locator('video')).toBeVisible({timeout:90000})
      await expect(review.locator('.lr-thumb').first()).toBeVisible()
      const include=review.getByRole('checkbox',{name:'Include DOM actions',exact:true})
      if(allow){
        await expect(include).toBeChecked()
        await review.getByText('3 actions recorded from the shared tab',{exact:true}).click()
        await expect(review.locator('.lr-trace ol li')).toHaveCount(3)
      }else await expect(include).toHaveCount(0)
      await shot(studio,allow?'recorder-video-with-dom':'recorder-video-without-extension')
      await studio.route('**/api/pa/learn/interpret',route=>route.fulfill({status:503,json:{detail:'QA_ONLY'}}))
      await review.locator('.lr-consent input').check()
      const submitted=studio.waitForRequest(request=>request.url().endsWith('/learn/interpret')&&request.method()==='POST')
      await review.getByRole('button',{name:'Analyze recording',exact:true}).click()
      const body=(await submitted).postDataJSON()
      expect(body.frames.length).toBeGreaterThan(0)
      if(allow){
        expect(body.dom).toEqual([
          {type:'dom',seq:1,ms:expect.any(Number),kind:'fill',control:'field',detail:{field:'amount',value:'47'}},
          {type:'dom',seq:2,ms:expect.any(Number),kind:'fill',control:'field',detail:{field:'amount',value:'31'}},
          {type:'dom',seq:3,ms:expect.any(Number),kind:'click',control:'button'},
        ])
        expect(body.dom[0].ms).toBeLessThanOrEqual(body.dom[2].ms)
      }else expect(body).not.toHaveProperty('dom')
    }catch(error){
      console.log('Recorder status',await studio.locator('.lr-live,.lr-empty,.lr-evidence .lr-bar').allTextContents())
      await shot(studio,'recorder-dom-error-'+mode.replace(' ','-')).catch(()=>{})
      throw error
    }finally{
      await context.close()
      rmSync(folder,{recursive:true,force:true})
    }
  })
}
