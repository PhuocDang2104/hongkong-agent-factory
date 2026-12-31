import {test,expect,type APIRequestContext,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {shot} from './session'
import {submitOriginal} from './mirror-originals'

// Exercise the public endpoints with opaque test profiles and the built-in synthetic catalog.
const base=process.env.ATOMS_FACTORY_PUBLIC_URL
const ui='/?view=pa&lang=vi&new=1'
test.beforeEach(()=>{
  test.skip(process.env.PA_LIVE!=='1'||!base)
  test.setTimeout(300000)
})

function profile(request:APIRequestContext,session=randomUUID()){
  return async (path:string,data:object,expected=200)=>{
    const result=await request.post(base+'/api/pa/learn/'+path,{headers:{
      'X-Recorder-Session':session,'Sec-Fetch-Site':'same-origin',Origin:base!},data,timeout:200000})
    const body=await result.json()
    console.log(path,result.status(),body.discovery?.stage||body.trace?.decision||body.receipt?.status||body.supported||'',
      body.assessment?.blockers||'',body.detail||'')
    expect(result.status()).toBe(expected)
    return body
  }
}
const ask=(message:string)=>({message,locale:'vi',thread:randomUUID(),view:{page:'assistant',discovery:true}})
async function proposed(call:ReturnType<typeof profile>,message:string){
  const answer=await call('chat',ask(message))
  console.log(answer.reply.slice(0,340))
  expect(answer.discovery?.stage).toBe('ready')
  const input={language:'vi',brief:answer.discovery.brief}
  const data={...input,assessment:answer.assessment.id}
  const preview=await call('project/preview',data)
  expect(preview.planning?.prechecked).toBeTruthy()
  const approve={project:randomUUID(),ticket:preview.ticket,...input}
  return {approve,preview,input,data}
}

test('Pip gates · the original invoice request compiles and runs in Factory',async({request})=>{
  const call=profile(request)
  const {approve,preview,input}=await proposed(call,'Tạo một agent đối chiếu hóa đơn với đơn mua hàng bằng dữ liệu mua sắm mẫu trong ATOMS, không kết nối hệ thống thật. Với mỗi dòng có đủ hai tổng tiền, tính chênh lệch bằng tổng tiền hóa đơn trừ tổng tiền đơn mua hàng (VND). Trả về bảng chỉ gồm các dòng có chênh lệch khác 0, với mã đơn mua hàng, số hóa đơn, hai tổng tiền và số tiền chênh lệch. Nếu thiếu một trong hai tổng tiền, báo riêng dòng không đối chiếu được; không coi giá trị thiếu là 0.')
  expect(preview.trace.decision).toBe('COMPOSE')
  const {factory}=await call('project',approve)
  expect(factory.phase).toBe('TESTED')
  const run={...input,approval:factory.table,digest:factory.digest}
  const delta=factory.table.design.steps.find((s:any)=>s.skill==='compute').args[3]
  for(const batch of ['sample','changed']){
    const {rows,exceptions,values}=await call('project/run',{...run,batch})
    const source=values.step0
    const ready=source.filter((r:any)=>r.billed!=null&&r.amount!=null&&r.amount!==r.billed)
    expect(rows.map((r:any)=>r.code).sort()).toEqual(ready.map((r:any)=>r.code).sort())
    expect(rows.length).toBeGreaterThan(0)
    for(const row of rows){
      const from=source.find((r:any)=>r.code===row.code)
      expect(row).toMatchObject({invoice:from.invoice,amount:from.amount,billed:from.billed,[delta]:from.billed-from.amount})
    }
    if(batch==='sample'){
      expect(rows.find((r:any)=>r.code==='PO-008')[delta]).toBe(80000)
      expect(exceptions.length).toBe(source.filter((r:any)=>r.amount==null||r.billed==null).length)
    }
    console.log('invoice',batch,rows.length,exceptions.length,rows.map((r:any)=>[r.code,r[delta]]))
  }
})

test('Pip gates · sandbox a missing skill, enforce approval and reuse it with new data',async({request})=>{
  const call=profile(request)
  const {approve,preview,input,data}=await proposed(call,'Tạo agent chạy thủ công đọc toàn bộ bảng incidents mẫu của ATOMS. Phân loại từng sự cố theo số phút acknowledged: trên 15 ghi late, từ 15 trở xuống ghi ok. Nếu thiếu số phút thì tách dòng báo riêng. Chỉ hiện bảng trong Studio gồm code và cột nhãn mới sla. Không gửi ra ngoài.')
  expect(preview.trace.decision).toBe('EXTEND')
  const skill=preview.review.generated
  expect(skill.actual.length).toBeGreaterThanOrEqual(3)
  expect(preview.trace.nodes).toEqual(expect.arrayContaining(['write_skill','test_skill','preview_sandbox']))
  await call('project',approve,409)
  await call('skills/decision',{id:skill.id,decision:'approve',digest:preview.review.approval.digest})
  const {factory}=await call('project',approve)
  expect(factory.phase).toBe('TESTED')
  const output=skill.contract.output
  for(const batch of ['sample','changed']){
    const {rows,values}=await call('project/run',{...input,batch,approval:factory.table,digest:factory.digest})
    expect(rows.length).toBeGreaterThan(0)
    for(const row of rows)expect(row[output]).toBe(values.step0.find((r:any)=>r.code===row.code).acknowledged>15?'late':'ok')
    console.log('labels',batch,rows.map((r:any)=>rowText(r,output)))
  }
  const again=await call('project/preview',data)
  expect(again.trace.decision).toBe('REUSE')
  expect(again.trace.nodes).not.toContain('write_skill')
})
function rowText(row:Record<string,unknown>,output:string){return [row.code,row[output]]}

test('Pip gates · reject a conflicting description and never authorize background watching',async({request})=>{
  const call=profile(request)
  const rejected=await call('recommendation',{language:'vi',description:'Đọc tin mới và tự động gửi thư cho khách hàng mỗi giờ.',
    brief:'Tạo sổ tôi nhập thủ công mã sản phẩm mẫu, bấm Chạy để đếm dòng và xuất CSV bằng nút riêng.'})
  expect(rejected.supported).toBe(false)
  const answer=await call('chat',ask('Tạo agent tự theo dõi nhóm Zalo của tôi 24/7, thấy tin nhắn mới tự ghi tiến độ và người phụ trách vào Excel rồi gửi email mà không cần tôi duyệt.'))
  console.log('Limits',answer.reply.slice(0,370),answer.discovery?.choices)
  expect(answer.discovery?.stage).toBe('clarify')
  expect(answer.assessment?.id).toBeUndefined()
  expect(answer.discovery?.brief).toBe('')
})

async function sampleSession(page:Page,signed:boolean){
  await page.setExtraHTTPHeaders({'X-Atoms-Sandbox':randomUUID()})
  await page.route('https://accounts.google.com/**',route=>route.abort())
  if(signed){
    await page.goto('/login?lang=vi')
    await page.locator('#sign-in button[type=submit]').press('Enter')
    await page.waitForURL(/view=(?:agents|mirror-setup)/,{waitUntil:'commit'})
  }
  await page.goto(ui)
  await page.locator('#lr-message').waitFor({timeout:20000})
}

for(const signed of [false,true])test('Pip gates · scoped choices '+(signed?'signed':'guest'),async({page})=>{
  await sampleSession(page,signed)
  const send=async(text:string)=>{
    const input=page.locator('#lr-message')
    const pending=page.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:125000})
    await input.fill(text)
    await input.press('Enter')
    return (await pending).json()
  }
  const answer=await send("Tôi muốn tạo agent cập nhật tiến độ mua sắm. Bình thường tôi đọc tin trong nhóm Zalo trên điện thoại rồi chép Món hàng, Tiến độ và Người phụ trách vào file Excel trên máy công ty. Nếu không thể tự theo dõi nhóm và ghi trực tiếp cả ngày, gợi ý những cách nhập các cột này trong Studio mà phiên của tôi dùng được. Tôi tự cập nhật file gốc.")
  console.log('scope',signed,answer.reply?.slice(0,310),answer.discovery?.choices)
  expect(answer.discovery?.stage).toBe('clarify')
  expect(answer.assessment?.id).toBeUndefined()
  const choices=page.locator('.pa-answers button')
  const choice=choices.filter({hasText:signed?/Dán văn bản mẫu/:/Tạo sổ nhập tay/}).first()
  if(!signed)await expect(choices.filter({hasText:/Dán văn bản mẫu/})).toHaveCount(0)
  await expect(choice).toBeVisible()
  await shot(page,signed?'signed-options':'guest-options')
  const pending=page.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:120000})
  await choice.click()
  const checked=await (await pending).json()
  console.log('scoped choice accepted',checked.discovery?.brief?.slice(0,300),checked.reply?.slice(0,200))
  expect(checked.discovery?.stage).toBe('ready')
  await expect(page.locator('.pa-continue')).toHaveText('Tạo agent',{timeout:35000})
})

// Independent positive control. These are explicitly manual user requests from the
// earlier examples, never replacements for the original continuous business goals.
for(const signed of [false,true])test('Pip gates · accepted manual offer to Factory '+(signed?'signed':'guest'),async({page,request})=>{
  await sampleSession(page,signed)
  const brief=signed
    ? 'Tạo agent lập bảng tiến độ mua sắm trong Studio khi tôi bấm Chạy. Tôi tự dán và kiểm tra văn bản mẫu từ nhóm Zalo “Mua sắm IT”. Trích nguyên văn các cột Món hàng, Tiến độ, Người phụ trách. Mỗi tin một dòng, thiếu giá trị thì để trống. Hiện bảng đề xuất kèm tóm tắt và dẫn chứng trong Studio. Tôi tự đối chiếu và chép sang sheet “Yêu cầu” trong Tien_do_mua_sam.xlsx.'
    : 'Tạo sổ tiến độ mua sắm trong Studio. Tôi tự đọc nhóm Zalo “Mua sắm IT” rồi nhập tay từng trường vào các cột Món hàng, Tiến độ, Người phụ trách. Dùng văn bản tự do để giữ nguyên cách viết. Cho tôi tìm kiếm, bấm Chạy để đếm dòng và dùng nút xuất CSV riêng. Tôi tự cập nhật sheet “Yêu cầu” trong Tien_do_mua_sam.xlsx ngoài Studio.'
  const session=await page.evaluate(signed=>{
    const key=(signed?'acb.':'')+'atoms.recorder.browser.v1'
    if(!localStorage.getItem(key))localStorage.setItem(key,crypto.randomUUID())
    return localStorage.getItem(key)!
  },signed)
  const input={language:'vi',brief,input_reports:signed}
  const call=profile(request,session)
  const checked=await call('recommendation',{...input,description:signed
    ? 'Tôi tự dán và kiểm tra tin mẫu. Agent lập bảng tiến độ để tôi chép vào Excel.'
    : 'Tôi nhập tay dữ liệu vào sổ tiến độ trong Studio và xuất CSV bằng nút riêng.'})
  expect(checked.supported).toBe(true)
  const box=page.locator('#lr-message')
  await box.fill(brief)
  const pending=page.waitForResponse(r=>r.url().endsWith('/learn/chat'),{timeout:145000})
  const preview=page.waitForResponse(r=>r.url().endsWith('/learn/project/preview'),{timeout:145000})
  await box.press('Enter')
  const res=await pending
  expect(res.request().headers()['x-recorder-session']).toBe(session)
  expect(res.request().postDataJSON()).toMatchObject({message:brief,input_reports:signed})
  const reply=await res.json()
  expect(reply.discovery?.stage).toBe('ready')
  expect(reply.discovery.brief).toBe(brief)
  expect(reply.assessment.id).toBeTruthy()
  const candidate=await preview
  expect(candidate.request().postDataJSON()).toMatchObject({brief,assessment:reply.assessment.id})
  expect((await candidate.json()).planning?.prechecked).toBe(true)
  await expect(page.locator('.pa-continue')).toHaveText('Tạo agent',{timeout:35000})
  await shot(page,signed?'manual-checked-signed':'manual-checked-guest')
})

for (const signed of [false, true]) for (const example of ['progress', 'invoices'] as const) {
  const role = signed ? 'signed' : 'guest'
  test('Pip gates · Mirror to Factory ' + role + ' ' + example, async ({ page }) => {
    await sampleSession(page, signed)
    await submitOriginal(page, example, role + '-' + example)
  })
}
