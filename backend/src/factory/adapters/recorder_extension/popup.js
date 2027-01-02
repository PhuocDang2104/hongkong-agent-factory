const field=selector=>document.querySelector(selector)
const action=field('#action')
let vi=true
const t=(a,b)=>vi?a:b
let framesAvailable=[]
const api=async(op,tab,id,stage)=>{
  const enhanced=!field('#advanced').hidden&&field('#ax').checked
  const frame=framesAvailable[field('#frame').value-1]
  if(frame&&['grant','read','allowSession'].includes(op)&&frame.origin.startsWith('https://')){
    const origins=[frame.origin+'/*']
    if(!await chrome.permissions.request({origins}))throw Error('restricted')
  }
  const response=await chrome.runtime.sendMessage({from:'popup',op,tab,id,stage,enhanced,frame})
  if(!response?.ok)throw Error(response?.reason||'unavailable')
  return response.value
}
const label=kind=>({
  fill:t('Điền','Fill'),check:t('Đánh dấu','Check'),select:t('Chọn','Select'),click:t('Bấm','Click')
})[kind]
function problem(){
  field('#session').hidden=true
  action.hidden=true
  field('#info').textContent=t('Không thực hiện được. Mở lại tiện ích trên tab bạn muốn dùng.',
    'Could not continue. Reopen the extension on the intended tab.')
}
function sessionButton(state,tab,source){
  const allow=field('#session')
  field('#advanced').hidden=state.stage!=='target'||!!state.reason||state.recorded
  field('#advanced span').textContent=t(
    'Dùng trình gỡ lỗi Chrome (CDP) để nhận diện và điền ô nâng cao trên tab này.',
    'Use the Chrome debugger (CDP) to identify and fill advanced fields on this tab.')
  if((state.finalTab||state.phase==='direct'&&state.stage==='target')&&!state.reason){
    field('#info').textContent=t(
      'Chỉ dùng dữ liệu mẫu. Agent có thể chuyển tab, cuộn, mở mục và gửi dữ liệu trên trang tới nhà cung cấp AI. Quyền áp dụng cho cùng tác vụ trên các tab này trong phiên.',
      'Synthetic data only. This agent may switch tabs, scroll, open panels and send page data to the configured AI provider. Permission covers this task on these tabs for this session.')
    if(!source)field('#info').textContent+=t(' Agent tự điền các ô theo yêu cầu. Trang có thể tự lưu.',
      ' The agent fills the requested fields automatically. The site may auto-save.')
    allow.textContent=t('Cho phép và chạy trong phiên này','Allow and run for this session')
    allow.hidden=false
    field('#once').hidden=false
    field('#once').textContent=source?t('Hoặc chỉ đọc lần này','Or read just once'):
      t('Hoặc chỉ lần này, duyệt từng thay đổi','Or review edits just this once')
    allow.onclick=async()=>{
      action.disabled=allow.disabled=true
      try{await api('allowSession',tab.id,state.id,state.stage);window.close()}
      catch{problem()}
    }
  }
  return allow
}
async function chooseFrame(state,tab){
  if(state.recorded||state.reason||!['source','target'].includes(state.stage))return
  const select=field('#frame')
  const previous=select.value
  framesAvailable=await api('frames',tab.id,state.id,state.stage).catch(()=>[])
  field('#embedded').hidden=!framesAvailable.length
  field('#embedded span').textContent=t('Chọn khung khác nguồn để cấp quyền riêng cho trang đó.',
    'Choosing a cross-origin frame requests separate site access.')
  select.replaceChildren(new Option(t('Trang và khung cùng nguồn','Page and same-origin frames'),'0'))
  framesAvailable.forEach((frame,i)=>select.add(new Option('Frame '+(frame.slot+1)+' · '+frame.origin,String(i+1))))
  if(previous)select.value=previous
  select.onchange=()=>{
    field('#advanced').hidden=state.stage!=='target'||select.value!=='0'
    if(select.value!=='0')field('#ax').checked=false
  }
  select.onchange()
}
function workflow(state,tab){
  const source=state.stage==='source',review=state.stage==='review'
  const ready=source||state.stage==='target'||review
  field('h1').textContent=review?t('Duyệt các thay đổi','Review changes'):source?
    t('Cho phép đọc tab nguồn?','Allow this source tab?'):ready?
    t('Cho phép agent điền vào tab này?','Allow the agent to fill this tab?'):t('Agent đang làm việc','Agent is working')
  field('#site').textContent=[state.source,state.current].filter(Boolean).join(' → ')
  field('#description').textContent=state.name+' · '+state.goal
  const list=field('ol')
  list.replaceChildren()
  for(const edit of state.changes){
    const line=document.createElement('li')
    line.textContent=edit.kind?label(edit.kind)+' · '+edit.label+(edit.kind==='click'?'':' → '+edit.value):
      [edit.key,edit.label].filter(Boolean).join(' · ')+' | '+(edit.current||'∅')+' → '+edit.value
    list.append(line)
  }
  field('#info').textContent=!ready?t('Quay lại Pip để theo dõi.','Return to Pip for progress.'):
    state.reason==='source'?t('Chọn tab khác với tab nguồn.','Choose another tab.'):
    state.reason==='route'?t('Cần đúng trang đã chọn hoặc đã ghi.','Return to the selected or recorded page.'):
    state.reason?t('Không thể dùng tab này.','This tab is not available.'):
    review?t('Trang có thể tự lưu khi điền. Kiểm tra tất cả thay đổi trước khi duyệt.',
      'This page may auto-save. Check every change before you approve.'):
    t('Chọn tab nguồn rồi mở tiện ích trên tab đích để cấp quyền. Chỉ dùng dữ liệu mẫu.',
      'Select the source, then open the extension on the destination to authorize the task. Synthetic data only.')
  const allow=sessionButton(state,tab,source)
  action.hidden=!ready||!!state.reason
  action.textContent=review?t('Duyệt và áp dụng','Approve and apply'):source?
    t('Cho phép tab nguồn','Allow source tab'):t('Cho phép tab đích','Allow destination tab')
  action.onclick=async()=>{
    action.disabled=allow.disabled=true
    try{await api(review?'apply':'grant',tab.id,state.id,state.stage);window.close()}
    catch{problem()}
  }
}
function direct(state,tab){
  const source=state.stage==='source'
  const approve=state.stage==='approve'
  const review=state.stage==='review'||state.stage==='running'
  field('h1').textContent=review?t('Trở về ATOMS','Return to ATOMS'):approve?t('Duyệt thay đổi','Review edits'):
    source?t('Đọc nội dung tab này?','Read this page?'):t('Cho phép điền vào tab này?','Allow edits on this tab?')
  field('#site').textContent=[state.source,state.current].filter(Boolean).join(' → ')
  field('#description').textContent=state.goal
  const list=field('ol')
  list.replaceChildren()
  if(!state.reason)for(const edit of state.changes){
    const item=document.createElement('li')
    item.textContent=[edit.key,edit.label].filter(Boolean).join(' · ')+' | '+(edit.current||'∅')+' → '+edit.value
    list.append(item)
  }
  field('#info').textContent=review?t('Kiểm tra phiên trong Agent web.','Check your session in Browser agents.'):
    state.reason==='route'?t('Hãy mở đúng tab đích đã chọn.','Return to the selected destination tab.'):
    state.reason==='source'?t('Mở tab khác để ghi dữ liệu.','Choose a different tab for edits.'):
    state.reason?t('Tab này không được hỗ trợ.','Unsupported tab.'):
    approve?t('Trang có thể tự lưu ngay. Hãy kiểm tra từng ô.','This site may auto-save. Check every edit.'):
    source?t('Tối đa 24 đoạn văn bản hiện trên trang sẽ chuyển về ATOMS để bạn kiểm tra. Chỉ dùng dữ liệu mẫu.',
      'Send up to 24 visible excerpts to ATOMS for review. Synthetic data only.'):
    t('Chuyển nhãn, thông tin dòng và giá trị ô về ATOMS để bạn kiểm tra. Chỉ dùng dữ liệu mẫu.',
      'Send field labels, row context and cell values to ATOMS for review. Synthetic data only.')
  const allow=sessionButton(state,tab,source)
  action.hidden=!!state.reason||review
  action.textContent=approve?t('Áp dụng trên tab này','Apply in this tab'):source?t('Đọc tab nguồn','Read source tab'):t('Đọc tab đích','Read destination tab')
  action.onclick=async()=>{
    action.disabled=allow.disabled=true
    try{
      await api(approve?'apply':'read',tab.id,state.id,state.stage)
      window.close()
    }catch(error){
      problem()
      if(error.message==='unsupported')field('#info').textContent=t(
        'Không có dữ liệu phù hợp hoặc trang quá lớn. Hãy chọn trang đơn giản có văn bản hoặc ô nhập hiển thị.',
        'No suitable data or page too large. Choose a simpler page with visible text or editable fields.')
    }
  }
}
async function show(){
  const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true})
  const state=await api('state',tab.id)
  if(state.phase==='live'){
    field('html').lang=vi?'vi':'en'
    field('#lang').textContent=vi?'EN':'VI'
    field('h1').textContent=t('Ghi thao tác cùng video?','Record actions with video?')
    field('#site').textContent=state.current
    field('#description').textContent=t(
      'Chọn khi đây là tab đang chia sẻ trong Skill Recorder. ATOMS ghi thao tác và giá trị đã lọc vào bản ghi để bạn xem lại.',
      'Connect when this is the tab shared in Skill Recorder. ATOMS adds actions and filtered values to the recording for review.')
    field('#info').textContent=t('Chỉ dùng dữ liệu giả lập.','Synthetic data only.')
    action.hidden=false
    action.textContent=t('Kết nối tab này','Connect this tab')
    action.onclick=async()=>{
      action.disabled=true
      try{await api('connectLive',tab.id,state.id);window.close()}catch{problem()}
    }
    return
  }
  const waiting=state.phase==='armed', run=state.phase==='queued'
  const active=['recording','running'].includes(state.phase)
  field('html').lang=vi?'vi':'en'
  field('#lang').textContent=vi?'EN':'VI'
  const revoke=field('#revoke')
  revoke.hidden=!(await api('permissions',tab.id))
  revoke.textContent=t('Thu hồi quyền đã cấp cho tab này','Revoke session access for this tab')
  revoke.onclick=async()=>{
    revoke.disabled=true
    try{await api('revoke',tab.id);window.close()}catch{problem()}
  }
  if(state.phase==='execution'||state.phase==='direct'){
    if(state.phase==='execution')workflow(state,tab)
    else direct(state,tab)
    return chooseFrame(state,tab)
  }
  if(!revoke.hidden&&['idle','finished','error'].includes(state.phase)){
    field('h1').textContent=t('Đang có quyền trong phiên','Session access is active')
    field('#description').textContent=t('Agent có thể dùng lại tab này khi bạn bấm Chạy lại trong Studio.',
      'The agent can reuse this tab when you select Run again in Studio.')
    return
  }
  field('h1').textContent=waiting?t('Ghi thao tác trên tab này?','Record actions in this tab?'):
    run?state.name:active?t('Phiên đang hoạt động','Active session'):t('Mở Skill Recorder','Open Skill Recorder')
  field('#site').textContent=run||waiting?state.current||'':state.origin||''
  const reason=state.reason==='source'?t('Chọn một tab khác với tab đã ghi.','Choose a different tab from the recorded one.'):
    state.reason==='route'?t('Cần cùng trang trên ','Open the same page on ')+state.origin:
    state.reason?t('Tab này không được hỗ trợ.','This tab is not supported.'):''
  field('#description').textContent=run||waiting?reason||(waiting?
    t('Chỉ ghi các ô đã chỉnh xong, lựa chọn và nút đã bấm trong hai phút. Dừng bằng nút nổi trên trang.',
      'Record completed field edits, selections and button clicks for two minutes. Stop from the floating control.'):
    t('Kiểm tra từng bước. Agent sẽ thực hiện ngay trên tab này.','Review each step. The agent will act on this tab immediately.')):
    active?t('Bạn có thể dừng tại đây hoặc trên trang.','You can stop here or on the page.'):
      t('Vào mục Agent trình duyệt trên web để ghi hoặc chạy một tác vụ.','Use Browser agents in the web app to prepare a recording or a run.')
  const steps=field('ol')
  steps.replaceChildren()
  if(run&&!reason)for(const step of state.steps){
    const li=document.createElement('li')
    li.textContent=label(step.kind)+' · '+step.label+(step.kind==='click'?'':' → '+step.value)
    steps.append(li)
  }
  field('#info').textContent=waiting||run?t('Chỉ dùng dữ liệu giả lập. Không mở trang nhạy cảm.','Synthetic data only. Avoid sensitive pages.'):''
  action.hidden=!(active||((waiting||run)&&!reason))
  action.textContent=active?t('Dừng','Stop'):run?t('Chạy trên tab này','Run on this tab'):t('Ghi trên tab này','Record this tab')
  action.onclick=async()=>{
    action.disabled=true
    try{
      await api(active?'stop':'start',tab.id,state.id)
      window.close()
    }catch{problem()}
  }
}
field('#lang').onclick=()=>{vi=!vi;show().catch(problem)}
show().catch(problem)
