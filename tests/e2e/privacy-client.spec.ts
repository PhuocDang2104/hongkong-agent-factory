import {randomUUID} from 'node:crypto'
import {expect,test} from '@playwright/test'

test.use({viewport:{width:1200,height:760},actionTimeout:12000,
  launchOptions:{headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']}})

test('Pip keeps aliases through reload, choices and the attachment scope',async({page})=>{
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  const alias='[HKID_ABCDEFGHIJKL]'
  const input='HKID is ZD7149820'
  let thread=''
  let turns=0
  await page.route('**/learn/attachment',r=>{
    thread=r.request().postDataJSON().thread
    return r.fulfill({json:{text:alias,clipped:false}})
  })
  await page.route('**/learn/chat',r=>{
    const body=r.request().postDataJSON()
    expect(body.thread).toBe(thread)
    turns++
    if(turns===1){
      expect(body.message).toBe(input)
      expect(body.references[0].text).toBe(alias)
      return r.fulfill({json:{protected_message:'HKID is '+alias,reply:'How should I treat Value?',tools:[],
        memory:null,proposal:null,discovery:{stage:'clarify',brief:'',choices:['Amount','Private ID']}}})
    }
    expect(body.history[0].user).toBe('HKID is '+alias)
    expect(body.message).toBe('Amount')
    return r.fulfill({json:{reply:'Confirmed amount.',tools:[],proposal:null,memory:null}})
  })
  await page.goto('/?view=pa&lang=en')
  const compose=page.locator('.pip-chat-compose')
  await compose.locator('input[type=file]').setInputFiles({name:'data.txt',mimeType:'text/plain',buffer:Buffer.from(input)})
  await expect(compose.locator('.pip-file')).toBeVisible()
  expect(thread).toMatch(/^[0-9a-f-]{36}$/)
  await compose.locator('textarea').fill(input)
  await compose.locator('textarea').press('Enter')
  await expect(page.locator('.pip-chat-turn').first()).toContainText(alias)
  await page.getByRole('button',{name:'Amount',exact:true}).press('Enter')
  await expect(page.locator('.pip-chat-answer').last()).toContainText('Confirmed amount.')
  await page.reload()
  await expect(page.locator('.pip-chat-turn').first()).toContainText(alias)
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain('ZD7149820')
})

test('on-device OCR removes private regions before any provider upload',async({page})=>{
  test.setTimeout(80000)
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await page.route('**/learn/document-tools',r=>r.fulfill({json:{'scnet.general':{version:1,status:'configured'}}}))
  // Only the receiver is stubbed. Exercise browser rendering, real Tesseract and encoding.
  let delivered=''
  await page.route('**/learn/document',r=>{
    delivered=r.request().postDataJSON().data
    return r.fulfill({json:{text:'Order status',clipped:false}})
  })
  await page.goto('/?view=pa&lang=en')
  const original=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=800;c.height=310
    const ctx=c.getContext('2d')!
    ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
    ctx.font='46px sans-serif'
    ctx.fillStyle='black';ctx.fillText('Order status',40,80)
    ctx.fillStyle='#b00000';ctx.fillText('HKID: XP392182(4)',40,220)
    // An unclassified patch must not survive even outside OCR boxes.
    ctx.fillStyle='blue';ctx.fillRect(740,0,60,60)
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button',{name:'Document tools'}).click()
  const dialog=page.locator('.pip-readers[open]')
  await expect(dialog.locator('option[value=general]')).toBeEnabled()
  await dialog.locator('select').selectOption('general')
  page.once('dialog',d=>d.accept())
  await dialog.locator('input[type=file]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from(original,'base64')})
  await expect(page.locator('.pip-chat-compose .pip-file')).toBeVisible({timeout:50000})
  expect(delivered).not.toBe(original)
  const pixels=await page.evaluate(async data=>{
    const img=new Image()
    img.src='data:image/png;base64,'+data
    await img.decode()
    const c=document.createElement('canvas')
    c.width=img.width;c.height=img.height
    const ctx=c.getContext('2d')!
    ctx.drawImage(img,0,0)
    const pix=ctx.getImageData(0,0,img.width,img.height).data
    let colored=0,visible=0
    for(let i=0;i<pix.length;i+=4){
      if(Math.abs(pix[i]-pix[i+2])>25)colored++
      if(i<4*img.width*100&&pix[i]<30)visible++
    }
    return {colored,visible}
  },delivered)
  expect(pixels.colored).toBe(0)
  expect(pixels.visible).toBeGreaterThan(150)
})
