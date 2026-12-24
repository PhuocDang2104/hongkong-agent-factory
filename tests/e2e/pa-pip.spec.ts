import {randomUUID} from 'node:crypto'
import {expect,test} from '@playwright/test'
import {shot} from './session'

test.use({viewport:{width:1280,height:720},actionTimeout:12000,
  launchOptions:{headless:false,executablePath:process.env.PA_CHROME,args:['--disable-dev-shm-usage']}})

test('Dark Workspace restores the human notice on restart without showing Pip early',async({page:p})=>{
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
    await expect(p.locator('.wk-pip,.wk-pointer')).toHaveCount(0)
    await expect(button('Xem thao tác mẫu')).toBeInViewport({ratio:.98})
  }
  await hold()
  await shot(p,'pip-studio-dark-intro')
  await button('Xem thao tác mẫu').press('Enter')
  await button('Tạm dừng').click()
  await expect(p.locator('.wk-player')).toHaveAttribute('data-agent','false')
  await expect(p.locator('.wk-caption')).toContainText('Người dùng')
  await expect(p.locator('.guide-bubble')).toHaveCSS('background-color','rgb(18, 18, 20)')
  await expect(p.locator('.wk-pip')).toHaveCount(0)
  await shot(p,'pip-studio-dark-caption')
  await p.locator('.guide-settings summary').click()
  await button('Xem lại từ đầu').click()
  await button('Xem lại').click()
  await p.setViewportSize({width:390,height:844})
  await hold()
  await shot(p,'pip-studio-dark-restart')
  await button('Xem thao tác mẫu').click()
  await expect(p.locator('.wk-pointer')).toHaveCSS('color','rgb(29, 29, 31)')
  await expect(p.locator('.wk-pointer')).toHaveCSS('transition-duration','0s')
  await button('Tạm dừng').click()
  await expect(p.locator('.wk-nav')).toBeInViewport({ratio:.98})
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
  expect(plans).toEqual([])
  expect(errors).toEqual([])
})
