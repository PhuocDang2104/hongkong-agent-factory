// Per-document, isolated world. Only extension code may call this function. No page listeners.
(() => {
  const route=location.href
  const clean=s=>String(s??'').replace(/\s+/gu,' ').trim()
  const privateText=/@|(?:https?|data|javascript|file):|www\.|:\/\/|(?:\d[ .()-]?){9,}|[a-z0-9+/=_-]{32,}|\b(?:bearer|sk-|password|passwd|secret|cookie|token|passcode|otp|pin|api.?key|cvv|cvc|credit card|bank account)\b|mật khẩu|mã xác thực|tài khoản|thanh toán|đăng nhập/iu
  const protectedField=/pass(word|code)?|secret|otp|token|login|user.?name|pin\b|cc-|card|cvv|cvc|credit|bank|pay(ment)?\b|email|phone|address|auth|submit|send|delete|publish|confirm|transfer|approve|điện thoại|địa chỉ|gửi|chuyển tiền|phê duyệt|xác nhận|xóa/iu
  const safe=(v,n)=>v.length<=n&&!privateText.test(v)&&!/[\p{C}]/u.test(v)
  const visible=el=>el&&el.getClientRects().length&&
    !el.closest('[hidden],[inert],[aria-hidden=true]')&&
    el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
  const controls='input,textarea,select,[contenteditable=true],[contenteditable=""]'
  const locked=()=>location.href!==route||[...document.querySelectorAll('input[type=password],input[autocomplete=one-time-code]')].some(visible)
  function excerpts(){
    const blocks=[]
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      const p=node.parentElement
      if(!p||!clean(node.nodeValue)||p.closest(controls+',script,style,button,nav,svg,noscript,form,[role=textbox]')||!visible(p))continue
      const block=p.closest('p,li,[role=listitem],[role=article],td,div,article')||p
      if(block===blocks.at(-1)||block.querySelector(controls))continue
      blocks.push(block)
    }
    return blocks.slice(-100).map(el=>clean(el.innerText)).filter(v=>v&&safe(v,400)).slice(-24)
  }
  function table(el){
    const tr=el.closest('tr,[role=row]')
    if(!tr)return {line:0,row:[],column:''}
    const grid=tr.closest('table,[role=grid],[role=table]')
    const cell=el.closest('td,th,[role=cell],[role=gridcell]')
    if(!grid||!cell)return
    const rows=[...document.querySelectorAll('tr,[role=row]')]
    const cells=[...tr.querySelectorAll('td,th,[role=rowheader],[role=cell],[role=gridcell]')]
    const headings=grid.querySelectorAll('thead tr:last-child th,[role=columnheader]')
    const column=clean(headings[cells.indexOf(cell)]?.innerText)
    const row=cells.filter(c=>c!==cell&&!c.querySelector(controls)&&visible(c))
      .map(c=>clean(c.innerText)).filter(v=>v&&safe(v,80)).slice(0,8)
    if(row.length)return {line:rows.indexOf(tr)+1,row,column}
  }
  function inspect(el){
    if(!visible(el)||el.matches(':disabled,[aria-disabled=true],[aria-readonly=true]')||el.readOnly||
       el.closest('nav,header,[role=search],[role=navigation],[role=banner]')||
       el.closest('a,button,[role=button],fieldset:disabled')||el.form?.querySelector('input[type=password]'))return
    const editable=el.isContentEditable
    const select=el instanceof HTMLSelectElement
    if(editable?(!el.closest('td,[role=gridcell],[role=cell]')||el.childElementCount):
      select?el.multiple:!['text','textarea','number','date','time','search'].includes(el.type))return
    const cell=table(el)
    if(!cell)return
    const {line,row,column}=cell
    const label=clean(el.getAttribute('aria-label')||column||
      el.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>document.getElementById(id)?.innerText).join(' ')||
      el.labels?.[0]?.innerText||el.placeholder||el.name)
    const meta=[label,column,el.name,el.id,el.autocomplete,el.title,el.placeholder,el.dataset.testid].join(' ')
    if(!label||!safe(label,100)||protectedField.test(meta)||privateText.test(meta))return
    const current=editable?el.innerText:select?el.selectedOptions[0]?.label||'':el.value
    const options=select?[...el.options].filter(o=>!o.matches(':disabled')&&o.value).map(o=>o.label):[]
    if(!safe(current,160)||clean(current)!==current||select&&(!options.length||options.length>20||
      new Set(options).size!==options.length||options.some(v=>!safe(v,100)||!v||v!==clean(v))))return
    return {label,line,row,current,options}
  }
  const snapshot=source=>{
    if(locked())throw Error('restricted')
    if(source)return {data:excerpts(),elements:[]}
    const data=[],elements=[]
    for(const el of document.querySelectorAll(controls)){
      const field=inspect(el)
      if(!field)continue
      data.push(field)
      elements.push(el)
      if(data.length>64)throw Error('limit')
    }
    return {data,elements}
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  function set(el,value){
    if(el.isContentEditable)el.textContent=value
    else{
      const proto=Object.getPrototypeOf(el)
      if(el instanceof HTMLSelectElement){
        const option=[...el.options].find(o=>o.label===value&&!o.matches(':disabled')&&o.value)
        Object.getOwnPropertyDescriptor(proto,'selectedIndex').set.call(el,option.index)
      }else Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value)
    }
    el.dispatchEvent(new Event('input',{bubbles:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  let job
  globalThis.atomsDirect=async({op,id,source,until,edits})=>{
    if(op==='forget'){if(job?.id===id)job=null;return}
    if(op==='read'){
      const {data,elements}=snapshot(source)
      job={id,source,until,data,elements}
      setTimeout(()=>{if(job?.id===id)job=null},Math.max(0,until-Date.now()))
      return data
    }
    if(job?.id!==id||Date.now()>=job.until)return false
    const session=job
    const matches=()=>{
      const now=snapshot(session.source)
      return Date.now()<session.until&&same(now.data,session.data)&&now.elements.every((el,i)=>session.elements[i]===el)
    }
    if(op==='check')return matches()
    if(op!=='apply'||session.source)return false
    job=null
    let done=0
    try{
      for(const {field,value} of edits){
        if(document.visibilityState!=='visible'||!matches())break
        const el=session.elements[field]
        set(el,value)
        session.data[field].current=value
        await new Promise(r=>setTimeout(r,140))
        if(!matches())break
        done++
      }
      return {done,verified:done===edits.length&&matches()}
    }catch{return {done,verified:false}}
  }
})()
