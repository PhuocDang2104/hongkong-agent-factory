const assert = require('node:assert/strict')
const fs = require('node:fs')
const {chromium} = require('@playwright/test')
const hash = data => require('node:crypto').createHash('sha256').update(data).digest('hex')
const build = process.env.BUILD
const engine = JSON.parse(fs.readFileSync('/evidence/engine.json'))
const origin = 'http://127.0.0.1:8080'
async function qualify() {
  const rows = [['Red', String(22 + parseInt(build.slice(0,2),16)%18)],
                ['Blue', String(62 + parseInt(build.slice(2,4),16)%18)]]
  const expected = rows.map(([color,count]) => 'Color: '+color+' Count: '+count).join('\n')
  for (const [file,digest] of Object.entries(engine.assets)) {
    const response = await fetch(origin+'/ocr/'+file, {redirect:'error'})
    assert.equal(response.status,200)
    assert.equal(hash(Buffer.from(await response.arrayBuffer())), digest, file)
  }
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.route('**/*',route=>{
      const url=route.request().url()
      if (url===origin+'/probe') return route.fulfill({contentType:'text/html',body:'<script src="/probe.js"></script>'})
      if (url===origin+'/probe.js') return route.fulfill({contentType:'text/javascript',path:'/evidence/readSource.js'})
      return url.startsWith(origin+'/ocr/') ? route.continue() : route.abort()
    })
    await page.goto(origin+'/probe')
    const {text,png,progress}=await page.evaluate(async expected=>{
      const canvas=document.createElement('canvas')
      canvas.width=860
      canvas.height=220
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.fillStyle='black'
      ctx.font='56px Arial'
      expected.split('\n').forEach((line,i)=>ctx.fillText(line,40,86+80*i))
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      let progress=0
      const text=await probe.readSource(new File([blob],'sample.png',{type:'image/png'}),true,
        new AbortController().signal,n=>{progress=Math.max(progress,n)})
      return {text,progress,png:canvas.toDataURL().split(',')[1]}
    },expected)
    assert.equal(text,expected)
    assert.equal(progress,100)
    const image=Buffer.from(png,'base64')
    fs.writeFileSync('/evidence/synthetic.png',image)
    const proof={build,engine:hash(JSON.stringify(engine)),png:hash(image),expected,text}
    fs.writeFileSync('/evidence/probe.tmp',JSON.stringify(proof))
    console.log(proof)
  } finally { await browser.close() }
}
qualify().catch(error=>{console.error(error);process.exitCode=1})
