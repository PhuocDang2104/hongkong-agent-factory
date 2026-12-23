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
    await tap(lang('Dừng ghi âm','Stop microphone'))
    const wait=page.waitForResponse(r=>r.url().endsWith('/learn/listen'),{timeout:35000})
    await tap(lang('Gửi OpenAI để chép lời','Transcribe with OpenAI'))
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
    await expect(box).toHaveValue('')
    const review=page.getByRole('textbox',{name:lang('Sửa lời nhận dạng','Edit transcript')})
    await shot(page,'dictation-'+name)
    if(name==='vi'||name==='repro')expect(json.verified_by).toBe('gpt-realtime-2.1')
    if(json.alternative){
      await expect(review).toHaveValue('')
      await expect(page.getByRole('button',{name:lang('Dùng lời đã kiểm tra','Use reviewed transcript')})).toBeDisabled()
      const correct=[json.text,json.alternative].find(text=>terms.every(term=>term.test(text.toLowerCase())))
      expect(correct).toBeTruthy()
      await tap(correct)
      await expect(review).toHaveValue(correct)
    }else await expect(review).toHaveValue(json.text)
    const recognized=await review.inputValue()
    for(const term of terms)expect(recognized.toLowerCase()).toMatch(term)
    if(locale==='vi'&&/15/.test(recognized)){
      await expect(page.getByText('Kiểm tra số · 15')).toBeVisible()
      await review.fill(recognized.replace('15','18'))
      await expect(page.getByText('Kiểm tra số · 18')).toBeVisible()
    }
    const approved=await review.inputValue()
    await tap(lang('Dùng lời đã kiểm tra','Use reviewed transcript'))
    await expect(box).toHaveValue(approved)
    expect(submitted).toBe(0)
  } finally {await browser.close()}
})
