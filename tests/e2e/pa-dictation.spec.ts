import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium, test, expect } from '@playwright/test'
import { shot } from './session'

test.skip(process.env.PA_LIVE!=='1','Synthetic microphone qualification requires the isolated test server.')
const cases=[
  {name:'vi',locale:'vi',terms:[/lọc/,/sự cố/,/hơn (15|mười lăm) phút/,/xác nhận/]},
  {name:'vi-order',locale:'vi',terms:[/dịch vụ/,/độ trễ/,/tăng dần/]},
  {name:'vi-limit',locale:'vi',terms:[/không lấy/,/số tiền/,/bằng (0|không)/]},
  {name:'en',locale:'en',terms:[/services/,/recovery/,/highest/]}]
if(existsSync('/evidence/voice-repro.wav'))cases.push({...cases[0],name:'repro'})

for(const {name,locale,terms} of cases)test('PCM microphone '+name,async({baseURL})=>{
  const browser=await chromium.launch({headless:false,args:['--disable-dev-shm-usage',
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
    '--use-file-for-fake-audio-capture=/evidence/voice-'+name+'.wav%noloop']})
  try {
    const page=await browser.newPage({baseURL})
    page.setDefaultTimeout(18000)
    let submitted=0
    page.on('request',r=>{if(r.url().endsWith('/learn/interpret')||r.url().endsWith('/learn/chat'))submitted++})
    page.on('pageerror',error=>{throw error})
    await page.goto('/?view=recorder&lang='+locale)
    const lang=(vi:string,en:string)=>locale==='vi'?vi:en
    const tap=(label:string)=>page.getByRole('button',{name:label,exact:true}).click()
    const box=page.getByRole('textbox',{name:lang('Nhắn trợ lý','Message assistant')})
    await tap(lang('Ghi âm câu trả lời','Record a voice note'))
    await expect(page.getByRole('button',{name:lang('Dừng ghi âm','Stop microphone')})).toBeVisible()
    const source=readFileSync('/evidence/voice-'+name+'.wav')
    const duration=Math.ceil(1000*source.readUInt32LE(40)/source.readUInt32LE(28))
    await page.waitForTimeout(duration+950)
    const wait=page.waitForResponse(r=>r.url().endsWith('/learn/listen'),{timeout:35000})
    await tap(lang('Dừng ghi âm','Stop microphone'))
    const result=await wait
    expect(result.status()).toBe(200)
    const json=await result.json()
    const data=result.request().postDataJSON()
    console.log(name,data.format,json)
    expect(data.format).toBe('wav')
    const wav=Buffer.from(data.audio,'base64')
    // Only these known synthetic loopback inputs are written as regression evidence.
    writeFileSync('/evidence/mic-'+name+'.wav',wav)
    expect(wav.readUInt32LE(24)).toBe(24000)
    expect(wav.readUInt32LE(40)).toBe(wav.length-44)
    if(name==='vi'||name==='repro')expect(json.model).toBe('qwen/qwen-audio-3.1-asr-flash')
    let expected=json.text
    if(json.alternative){
      await expect(box).toHaveValue('')
      expected=[json.text,json.alternative].find(text=>terms.every(term=>term.test(text.toLowerCase())))
      expect(expected).toBeTruthy()
      await tap(expected)
    }
    await expect(box).toHaveValue(expected.trim())
    await expect(box).toBeFocused()
    await expect(page.locator('.lr-mic-review')).toHaveCount(0)
    await shot(page,'dictation-'+name)
    const recognized=await box.inputValue()
    for(const term of terms)expect(recognized.toLowerCase()).toMatch(term)
    if(locale==='vi'&&/15/.test(recognized)){
      await box.fill(recognized.replace('15','18'))
      await expect(box).toHaveValue(recognized.replace('15','18'))
    }
    expect(submitted).toBe(0)
  } finally {await browser.close()}
})
