const field=selector=>document.querySelector(selector)
const action=field('#action')
let vi=true
const t=(a,b)=>vi?a:b
const api=async(op,tab,id,stage)=>{
  const response=await chrome.runtime.sendMessage({from:'popup',op,tab,id,stage})
  if(!response?.ok)throw Error(response?.reason||'unavailable')
  return response.value
}
const label=kind=>({
  fill:t('Điền','Fill'),check:t('Đánh dấu','Check'),select:t('Chọn','Select'),click:t('Bấm','Click')
})[kind]
function problem(){
  action.hidden=true
  field('#info').textContent=t('Không thực hiện được. Mở lại tiện ích trên tab bạn muốn dùng.',
    'Could not continue. Reopen the extension on the intended tab.')
}
function workflow(state,tab){
  const source=state.stage==='source',review=state.stage==='review'
  const ready=source||state.stage==='target'||review
  field('h1').textContent=review?t('Duyệt các thay đổi','Review changes'):source?
    t('Cho phép đọc tab nguồn?','Allow this source tab?'):ready?
    t('Cho phép kiểm tra tab đích?','Allow this destination tab?'):t('Agent đang làm việc','Agent is working')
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
    t('Chỉ dùng dữ liệu mẫu. Trong phiên này, cho phép agent chuyển tab, cuộn, mở mục và gửi phần văn bản hoặc ô hiển thị tới OpenAI. Bạn duyệt trước khi ghi.',
      'Synthetic pages only. Allow tab switching, scrolling, opening panels and sharing visible excerpts or fields with OpenAI for this run. You review before edits.')
  action.hidden=!ready||!!state.reason
  action.textContent=review?t('Duyệt và áp dụng','Approve and apply'):source?
    t('Cho phép tab nguồn','Allow source tab'):t('Cho phép tab đích','Allow destination tab')
  action.onclick=async()=>{
    action.disabled=true
    try{await api(review?'apply':'grant',tab.id,state.id,state.stage);window.close()}
    catch{problem()}
  }
}
function direct(state,tab){
  const source=state.stage==='source'
  const approve=state.stage==='approve'
  const review=state.stage==='review'||state.stage==='running'
  field('h1').textContent=review?t('Trở về ATOMS','Return to ATOMS'):approve?t('Duyệt thay đổi','Review edits'):
    source?t('Đọc nội dung tab này?','Read this page?'):t('Tìm ô có thể sửa?','Find editable fields?')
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
  action.hidden=!!state.reason||review
  action.textContent=approve?t('Áp dụng trên tab này','Apply in this tab'):source?t('Đọc tab nguồn','Read source tab'):t('Đọc tab đích','Read destination tab')
  action.onclick=async()=>{
    action.disabled=true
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
  const waiting=state.phase==='armed', run=state.phase==='queued'
  const active=['recording','running'].includes(state.phase)
  field('html').lang=vi?'vi':'en'
  field('#lang').textContent=vi?'EN':'VI'
  if(state.phase==='execution')return workflow(state,tab)
  if(state.phase==='direct')return direct(state,tab)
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
