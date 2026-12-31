import {test,expect} from '@playwright/test'
import {shot} from './session'

test.use({viewport:{width:1440,height:900},launchOptions:{executablePath:process.env.PA_CHROME,headless:false,args:['--disable-dev-shm-usage']}})
for(const demo of ['invoice','supplier']){
  test('Workspace walkthrough '+demo,async({page:p})=>{
    test.setTimeout(200000)
    p.on('pageerror',err=>{throw err})
    const capture=(label:string)=>shot(p,demo+'-'+label)
    const button=(name:string)=>p.getByRole('button',{name,exact:true})
    await p.goto('/?view=workspace&lang=vi'+(demo==='invoice'?'':'&demo=supplier'))
    await expect(p.getByRole('dialog')).toBeVisible({timeout:18000})
    await capture('welcome')
    await button('Dừng đếm ngược').click()
    // Inspect the real, short-lived mouse presses without delaying the replay.
    const log=await p.evaluateHandle(()=>{
      const taps:{op:string;actor:string;hit:boolean;released:boolean}[]=[]
      const colors:string[]=[]
      const travel:{offset:number;textVisible:boolean}[]=[]
      const rows:{op:string;gap:number}[]=[]
      const observer=new MutationObserver(records=>{
        for(const record of records){
          const marker=record.target
          if(record.attributeName==='data-follow'&&marker instanceof HTMLElement&&marker.dataset.follow==='moving'){
            const tip=document.querySelector('.wk-pointer')?.getBoundingClientRect()
            if(tip)travel.push({offset:Math.abs(Math.min(tip.left+16,innerWidth-42)-marker.getBoundingClientRect().left),
              textVisible:getComputedStyle(marker.querySelector('.wk-caption')!).visibility==='visible'})
          }
          if(record.type==='attributes'&&marker instanceof HTMLElement&&marker.matches('.wk-pointer[data-pressed]')){
            const cue=document.querySelector<HTMLElement>('[data-work][data-cue=true]')
            const tip=marker.getBoundingClientRect(),target=cue?.getBoundingClientRect()
            const board=document.querySelector('.wk-current')
            const bubble=document.querySelector('.wk-demo[data-agent=false] .wk-coach[data-follow=ready]')
            if(board&&bubble)rows.push({op:cue?.dataset.work??'',
              gap:bubble.getBoundingClientRect().top-board.getBoundingClientRect().bottom})
            taps.push({op:cue?.dataset.work??'',actor:marker.querySelector('.wk-nep')?'nep':'user',
              hit:!!target&&tip.x>=target.left&&tip.x<=target.right&&tip.y>=target.top&&tip.y<=target.bottom,
              released:false})
          }
          for(const node of record.addedNodes)if(node instanceof HTMLElement&&node.matches('.wk-click-ring')){
            colors.push(node.style.color)
            const last=taps.at(-1)
            if(last&&!last.released)last.released=true
          }
        }
      })
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-pressed','data-follow']})
      return {taps,colors,travel,rows}
    })
    await button('Xem thao tác mẫu').click()
    const pointer=p.locator('.wk-pointer')
    await expect(pointer).toBeVisible()
    await expect(p.locator('.wk-stage')).toHaveJSProperty('inert',true)
    await expect(p.locator('.wk-nep,.wk-pip,.wk-ask,.wk-pointer span')).toHaveCount(0)
    await expect(p.locator('.wk-caption')).toBeVisible()
    expect(await pointer.evaluate(el=>getComputedStyle(el).transitionTimingFunction)).toBe('cubic-bezier(0.28, 0, 0.25, 1)')
    // Read the instruction before the click and its result while resting.
    await expect(pointer).not.toHaveAttribute('data-resting','true')
    await expect(pointer).toHaveAttribute('data-resting','true',{timeout:3200})
    const rest=await pointer.boundingBox()
    const caption=await p.locator('.wk-coach[data-follow=ready]').boundingBox()
    expect(caption!.x).toBeCloseTo(Math.min(rest!.x+16,p.viewportSize()!.width-caption!.width-12),0)
    if(demo==='supplier')await expect(p.locator('[data-work=read]')).toContainText('Đã sao chép')
    await capture('lesson')
    await expect(pointer).toHaveAttribute('data-resting','true')
    expect(await pointer.boundingBox()).toEqual(rest)
    const reference=demo==='invoice'?'price':'assessment'
    await p.locator('[data-work="'+reference+'"][data-cue]').waitFor({state:'visible',timeout:48000})
    await capture('lookup')
    await expect(p.locator('.wk-current')).toBeVisible({timeout:48000})
    const field=demo==='invoice'?'po':'record'
    await p.locator('[data-work="'+field+'"][data-cue]').waitFor({state:'visible'})
    await p.locator('.wk-coach[data-follow=ready]').waitFor({state:'visible'})
    await capture('sheet')
    await expect(p.locator('dialog.wk-handoff')).toBeVisible({timeout:45000})
    await expect(p.locator('dialog.wk-handoff .wk-nep')).toBeVisible()
    await expect(p.locator('#agent-title')).toHaveText('Đến lượt Nếp')
    await capture('handoff')
    await p.keyboard.press('Escape')
    await expect(p.locator('dialog.wk-handoff')).toBeVisible()
    await button('Bắt đầu').click()
    await expect(pointer.locator('.wk-nep')).toBeVisible({timeout:35000})
    await expect(pointer.locator('.wk-nep')).toHaveAttribute('data-motion','working')
    await expect(p.locator('.wk-coach')).toBeHidden()
    await expect(pointer.locator('span')).toHaveText('Nếp')
    await expect(p.locator('.demo-phase .wk-nep')).toBeVisible()
    await expect(p.locator('.wk-pip')).toHaveCount(0)
    await capture('nep')
    await expect(p.locator('.wk-coach')).toBeVisible({timeout:28000})
    await expect(p.locator('.wk-coach .demo-speaker')).toHaveText('Nếp')
    await capture('decision')
    await expect(p.locator('dialog.wk-complete')).toBeVisible({timeout:55000})
    await expect(p.locator('dialog.wk-complete .wk-nep')).toBeVisible()
    if(demo==='supplier')await expect(p.locator('#complete-note')).toContainText('Pip')
    const {taps,colors,travel,rows}=await log.jsonValue()
    console.log('Caption samples',travel.length,'sheet clearances',JSON.stringify(rows))
    expect(travel.length).toBeGreaterThan(5)
    expect(travel.filter(frame=>frame.textVisible||frame.offset>2)).toEqual([])
    expect(rows.map(row=>row.op)).toContain(field)
    expect(rows.filter(row=>row.gap<10)).toEqual([])
    const count=demo==='invoice'?12:14
    console.log(demo,'presses',taps.map(t=>t.actor+'/'+t.op).join(', '),'rings',colors.length)
    expect(taps.filter(t=>!t.hit||!t.released)).toEqual([])
    expect(taps.filter(t=>t.actor==='user')).toHaveLength(count)
    expect(taps.filter(t=>t.actor==='nep')).toHaveLength(count)
    expect(colors.filter(color=>color==='rgb(29, 29, 31)')).toHaveLength(count)
    expect(colors.filter(color=>color==='rgb(2, 115, 97)')).toHaveLength(count)
    await capture('done')
    await button('Tiếp tục khám phá').click()
    await expect(p.locator('.wk-stage')).toHaveJSProperty('inert',false)
    await expect(p.locator('.wk-ask .wk-pip')).toBeVisible()
    await capture('free')
    if(demo==='supplier'){
      await p.locator('.wk-sheetbar button').filter({hasText:'Canvas'}).click()
      const canvas=p.locator('.sc-demo')
      await expect(canvas.locator('[data-node]')).toHaveCount(9)
      await capture('recorder-graph')
      await canvas.locator('[data-work=assistant][data-cue]').waitFor({state:'visible',timeout:7000})
      await expect(p.getByLabel('Nhắn cho Query')).toHaveValue(/duyệt từng thư trước khi gửi/,{timeout:16000})
      await expect(canvas.locator('.wk-nep')).toHaveCount(0)
      await capture('user-prompt')
      for(const [target,ghost,name] of [['gmail','Nháp Gmail','add-gmail'],['sheet','HITL','sheet-gate'],['gmail','HITL','mail-gate'],['send','Gửi','add-send']]){
        const drag=canvas.locator('.canvas-pointer[data-state=drag][data-target="'+target+'"]')
        await drag.locator('.cursor-ghost').filter({hasText:ghost}).waitFor({state:'visible',timeout:6500})
        await expect(canvas.locator('.supplier-primary')).toHaveCount(0)
        // Sample the actual moving pointer. The normal screenshot helper
        // finishes CSS transitions immediately and cannot verify a drag.
        if(name==='add-gmail'){
          const movement=await drag.locator('.cursor-anchor').evaluate(async anchor=>{
            const start=anchor.getBoundingClientRect()
            await new Promise(resolve=>setTimeout(resolve,190))
            const end=anchor.getBoundingClientRect()
            return Math.hypot(end.x-start.x,end.y-start.y)
          })
          expect(movement).toBeGreaterThan(5)
          await expect(drag.locator('.cursor-anchor')).toHaveAttribute('data-pressed','')
          await expect(drag.locator('.cursor-pip')).toBeVisible()
          await expect(drag.locator('.cursor-id strong')).toHaveText('Pip')
        }
        await p.screenshot({path:(process.env.ATOMIX_EVIDENCE??'/evidence')+'/supplier-'+name+'.png',animations:'allow'})
      }
      await canvas.locator('.cursor-wire[d]').waitFor({state:'attached'})
      await expect(canvas.locator('.cursor-wire')).toHaveAttribute('d',/^M.+ L/)
      await capture('connecting')
      await expect(canvas.locator('[data-node]')).toHaveCount(13,{timeout:18000})
      await expect(canvas.locator('[data-node^="hitl-"]')).toHaveCount(2)
      await expect(canvas.locator('.sc-receipt')).toContainText('v2')
      await expect(canvas.locator('.supplier-primary')).toHaveText('Duyệt và chạy')
      await expect(canvas.locator('.bubble.query')).toContainText('6 hồ sơ')
      await expect(canvas.locator('.bubble.query')).toContainText('Chưa có thư nào được gửi')
      await expect(canvas.locator('.bubble.query .chat-speaker')).toHaveText('Pip')
      const finished=await log.jsonValue()
      expect(finished.taps.slice(count*2).map(t=>[t.actor,t.op,t.hit,t.released])).toEqual([
        ['user','assistant',true,true],['user','compose',true,true],['user','prompt',true,true],
      ])
      expect(finished.colors.slice(count*2+3)).toEqual(Array(5).fill('rgb(36, 85, 250)'))
      await capture('assistant-graph')
      await button('Chế độ tối').click()
      await expect(canvas).toHaveClass(/evening/)
      await capture('assistant-dark')
      await button('Xem bảng').click()
      await expect(p.locator('[data-row]')).toHaveCount(10)
      await p.locator('.wk-sheetbar button').filter({hasText:'Canvas'}).click()
      await expect(canvas).toHaveAttribute('data-step','manual')
      await expect(canvas.locator('.bubble.you')).toHaveCount(1)
    }
  })
}
