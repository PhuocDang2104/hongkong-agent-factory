import { chromium, expect, test } from '@playwright/test'
import { shot } from './session'

const root=process.env.VNPT_FACTORY_PUBLIC_URL!
const title='ATOMS Training Workbook'
for(const [surface,selector] of [
  ['monitor','--auto-select-desktop-capture-source=Entire screen'],
  ['window','--auto-select-window-capture-source-by-title='+title],
  ['browser','--auto-select-tab-capture-source-by-title='+title],
]){
  test('native display picker · '+surface,async()=>{
    const browser=await chromium.launch({headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage',selector]})
    try{
      console.log('Browser version',browser.version())
      const context=await browser.newContext({viewport:{width:1440,height:890}})
      const demo=await context.newPage()
      await demo.goto(root+'/?view=recorder&sheet=incidents&lang=vi')
      await expect(demo.locator('.lr-grid')).toBeVisible({timeout:14000})
      await demo.evaluate(name=>{document.title=name},title)
      const page=surface==='browser'?await context.newPage():await browser.newPage({viewport:{width:1440,height:890}})
      page.on('crash',()=>console.log('Recorder crashed',surface))
      page.on('pageerror',e=>console.log('page error',e.message))
      const posted:string[]=[]
      page.on('request',r=>{if(r.method()==='POST')posted.push(r.url())})
      await page.goto(root+'/?view=recorder&lang=vi')
      await page.getByRole('button',{name:'Bắt đầu ghi'}).click()
      await expect(page.locator('#lr-share-notice')).toBeVisible()
      await page.evaluate(()=>{
        navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}
      })
      if(surface==='monitor')await shot(page,'voice-picker')
      await page.getByRole('button',{name:/Quay một tab/}).click()
      const video=page.locator('.lr-monitor video')
      await expect(page.locator('.lr-monitor')).toHaveAttribute('data-surface',surface,{timeout:10000}).catch(async err=>{
        console.log('picker',await page.locator('main').innerText()); throw err
      })
      if(surface==='monitor')await expect(page.locator('.lr-voice')).toHaveCount(0)
      else await expect(page.locator('.lr-voice-warning')).toContainText('Mic bị chặn')
      await page.locator('.lr-monitor summary').click()
      await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.videoWidth)).toBeGreaterThan(400)
      expect(await video.evaluate((v:HTMLVideoElement)=>(v.srcObject as MediaStream).getAudioTracks().length)).toBe(0)
      await demo.bringToFront()
      await demo.locator('[data-tool=sort]').click()
      await demo.locator('.lr-config button.lr-primary').click()
      await expect(demo.locator('.lr-rules')).toContainText('acknowledged')
      await page.waitForTimeout(1500)
      await page.bringToFront()
      await shot(page,'capture-'+surface)
      if(surface==='browser'){
        // Closing the actual shared source gives the browser's track-ended event.
        await demo.bringToFront()
        await demo.close({runBeforeUnload:true})
        await expect.poll(()=>demo.isClosed()).toBe(true)
        expect(page.isClosed()).toBe(false)
        expect(browser.isConnected()).toBe(true)
      } else {
        await page.getByRole('button',{name:'Dừng ghi'}).click()
      }
      await expect(page.locator('.lr-film')).toBeVisible({timeout:25000})
      const count=await page.locator('.lr-thumb').count()
      expect(count).toBeGreaterThan(1)
      expect(posted).toEqual([])
      await expect(page.locator('.lr-consent input')).not.toBeChecked()
      await shot(page,'review-'+surface)
      console.log('native',surface,'frames',count)
    } finally {await browser.close()}
  })
}
