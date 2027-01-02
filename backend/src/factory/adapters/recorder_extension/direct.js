// Per-document, isolated world. Only extension code may call this function. No page listeners.
(() => {
  const route=location.href
  const clean=s=>String(s??'').replace(/\s+/gu,' ').trim()
  const privateText=/@|(?:https?|data|javascript|file):|www\.|:\/\/|(?:\d[ .()-]?){9,}|[a-z0-9+/=_-]{32,}|\b(?:bearer|sk-|password|passwd|secret|cookie|token|passcode|otp|pin|api.?key|cvv|cvc|credit card|bank account)\b|mật khẩu|mã xác thực|tài khoản|thanh toán|đăng nhập/iu
  const protectedField=/pass(word|code)?|secret|otp|token|login|user.?name|pin\b|cc-|card|cvv|cvc|credit|bank|pay(ment)?\b|email|phone|address|auth|submit|send|delete|publish|confirm|transfer|approve|điện thoại|địa chỉ|gửi|chuyển tiền|phê duyệt|xác nhận|xóa/iu
  const safe=(v,n)=>v.length<=n&&!privateText.test(v)&&!atomsSurfaces.privateValue(v)&&!/[\p{C}]/u.test(v)
  const tree=atomsSurfaces
  const {visible,focused}=tree
  const scopes=tree.roots()
  const all=selector=>tree.all(scopes,selector)
  const controls='input,textarea,select,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]'
  let names=new WeakMap(),candidates
  const locked=()=>location.href!==route||!tree.same(scopes,tree.roots())||
    all('input[type=password],input[autocomplete=one-time-code]').some(visible)
  const onScreen=el=>!!tree.point(el)
  function collectBlocks(root,blocks,viewport){
    const walker=document.createTreeWalker(root.body||root,NodeFilter.SHOW_TEXT)
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      const p=node.parentElement
      if(!p||!clean(node.nodeValue)||p.closest(controls+',script,style,button,nav,svg,noscript,form,[role=textbox]')||!visible(p))continue
      const block=p.closest('p,li,[role=listitem],[role=article],td,div,article')||p
      if(block===blocks.at(-1)||block.querySelector(controls)||tree.privateCell(block))continue
      if(viewport&&(!onScreen(block)||block.querySelector('[aria-hidden=true],button,script,style')))continue
      blocks.push(block)
    }
  }
  function excerpts(viewport=false){
    const blocks=[]
    for(const {root} of scopes)collectBlocks(root,blocks,viewport)
    return blocks.slice(-100).map(el=>clean(el.innerText)).filter(v=>v&&safe(v,400)).slice(-24)
  }
  function table(el){
    const tr=el.closest('tr,[role=row]')
    if(!tr)return {line:0,row:[],column:''}
    const grid=tr.closest('table,[role=grid],[role=table]')
    const cell=el.closest('td,th,[role=cell],[role=gridcell]')
    if(!grid||!cell)return
    const rows=all('tr,[role=row]')
    const cells=[...tr.querySelectorAll('td,th,[role=rowheader],[role=cell],[role=gridcell]')]
    const headings=grid.querySelectorAll('thead tr:last-child th,[role=columnheader]')
    const column=clean(headings[cells.indexOf(cell)]?.innerText)
    const row=cells.filter(c=>c!==cell&&!c.querySelector(controls)&&visible(c)&&!tree.privateCell(c))
      .map(c=>clean(c.innerText)).filter(v=>v&&safe(v,80)).slice(0,8)
    if(row.length)return {line:rows.indexOf(tr)+1,row,column}
  }
  function inspect(el,probe=false){
    if(!visible(el)||el.matches(':disabled,[aria-disabled=true],[aria-readonly=true]')||el.readOnly||
       el.closest('nav,header,[role=search],[role=navigation],[role=banner]')||
       el.closest('a,button,[role=button],fieldset:disabled')||el.form?.querySelector('input[type=password]'))return
    const editable=el.isContentEditable
    const select=el.localName==='select'
    const accessible=probe?undefined:names.get(el)
    const editor=editable&&el.matches('[role=textbox]')&&!el.parentElement?.isContentEditable
    if(editable){
      const grid=el.closest('td,[role=gridcell],[role=cell]')
      if(el.childElementCount||!grid&&!(editor&&(probe||accessible)))return
    }else if(select?el.multiple:!['text','textarea','number','date','time','search'].includes(el.type))return
    const cell=table(el)
    if(!cell)return
    const {line,row,column}=cell
    const refs=el.getAttribute('aria-labelledby')?.trim().split(/\s+/).map(id=>el.getRootNode().getElementById(id))
    if(refs?.some(node=>!visible(node)))return
    // An AX name can originate in hidden text. Extend the DOM labels only
    // when Chrome independently confirms the current title on this element.
    const title=probe||accessible===clean(el.title)?el.title:''
    const label=clean(el.getAttribute('aria-label')||column||refs?.map(node=>node.innerText).join(' ')||
      el.labels?.[0]?.innerText||el.placeholder||el.name||title)
    const meta=[label,column,el.name,el.id,el.autocomplete,el.title,el.placeholder,el.dataset.testid].join(' ')
    if(!label||!safe(label,100)||protectedField.test(meta)||privateText.test(meta)||tree.privateField(meta))return
    if(accessible&&(!safe(accessible,100)||protectedField.test(accessible)))return
    const current=editable?el.innerText:select?el.selectedOptions[0]?.label||'':el.value
    const options=select?[...el.options].filter(o=>!o.matches(':disabled')&&o.value).map(o=>o.label):[]
    if(!safe(current,160)||clean(current)!==current||select&&(!options.length||options.length>20||
      new Set(options).size!==options.length||options.some(v=>!safe(v,100)||!v||v!==clean(v))))return
    return {label,line,row,current,options}
  }
  function navigation(){
    const links=[]
    const selector='details:not([open])>summary,button[aria-expanded=false],[role=tab][aria-selected=false]'
    for(const el of all(selector)){
      if(!onScreen(el)||el.matches(':disabled,[aria-disabled=true]')||el.closest('a,form,[contenteditable]')||
          el.form||el.hasAttribute('formaction'))continue
      // Only disclosures and inactive tabs controlling existing panels. No arbitrary buttons or URLs.
      const panel=el.getRootNode().getElementById(el.getAttribute('aria-controls')||'')
      if(el.localName!=='summary'&&(!panel||visible(panel)))continue
      const label=clean(el.getAttribute('aria-label')||el.innerText)
      const meta=[label,el.id,el.name,el.title].join(' ')
      if(!label||!safe(label,100)||privateText.test(meta)||protectedField.test(meta)||tree.privateField(meta)||
        /archive|delete|remove|purchase|order now|reset|charge|logout|save|download|subscription|unsubscribe|mua ngay|đặt hàng|tải xuống|lưu thay đổi/iu.test(meta))continue
      links.push({label,el})
      if(links.length>=24)break
    }
    const root=document.scrollingElement
    const panes=all('main,article,section,div,tbody,[role=grid],[role=list]')
      .filter(el=>el.clientHeight>100&&el.scrollHeight>el.clientHeight+4&&
        /auto|scroll/.test(getComputedStyle(el).overflowY)&&onScreen(el))
      .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)
    const frame=scopes.map(s=>s.root.scrollingElement).find(el=>el&&el!==root&&el.scrollHeight>el.clientHeight+4&&
      onScreen(el.ownerDocument.defaultView.frameElement))
    return {links,pane:panes[0]||frame||root}
  }
  // Include the accessible group name only for one visible, labelled form.
  // A collection of unrelated fields must never look like one selected row.
  function formGroup(elements){
    const parent=el=>el.closest('[role=group],fieldset,form')
    const group=elements.length&&parent(elements[0])
    if(!group||!visible(group)||!elements.every(el=>parent(el)===group))return ''
    const name=clean(group.getAttribute('aria-label'))
    return name&&safe(name,80)&&!protectedField.test(name)?name:''
  }
  const snapshot=(source,viewport=false)=>{
    if(locked())throw Error('restricted')
    if(source)return {data:excerpts(viewport),elements:[]}
    const data=[],elements=[]
    for(const el of all(controls)){
      if(viewport&&!onScreen(el))continue
      const field=inspect(el)
      if(!field)continue
      data.push(field)
      elements.push(el)
      if(data.length>64)throw Error('limit')
    }
    return {data,elements,group:viewport?formGroup(elements):''}
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  function set(el,value){
    if(el.isContentEditable)el.textContent=value
    else{
      const proto=Object.getPrototypeOf(el)
      if(el.localName==='select'){
        const option=[...el.options].find(o=>o.label===value&&!o.matches(':disabled')&&o.value)
        Object.getOwnPropertyDescriptor(proto,'selectedIndex').set.call(el,option.index)
      }else Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value)
    }
    el.dispatchEvent(new Event('input',{bubbles:true,composed:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  let job,notice
  function hide(id){
    if(notice?.id===id){
      clearTimeout(notice.timer)
      notice.host.remove()
      notice=null
    }
  }
  function status(id,until,stage,vi){
    if(notice)hide(notice.id)
    if(stage==='hide')return
    const t=(vn,en)=>vi?vn:en
    const copy={
      working:t('Đang đọc trang mẫu…','Inspecting the sample page…'),
      target:t('Mở tab đích rồi bấm tiện ích ATOMS','Open the destination tab and select ATOMS'),
      review:t('Bấm tiện ích ATOMS trên thanh công cụ để duyệt','Select ATOMS in the toolbar to review'),
      done:t('Đã kiểm tra các ô trên trang','Fields verified on this page'),
      stopped:t('Đã dừng. Xem chi tiết trong Pip.','Stopped. See Pip for details.'),
    }[stage]
    if(!copy)return
    // A passive extension status only. Page clicks can never approve the change.
    const host=document.createElement('aside')
    host.style.cssText='position:fixed!important;inset:auto 18px 18px auto!important;z-index:2147483647!important;pointer-events:none!important'
    const pill=document.createElement('div')
    pill.setAttribute('role','status')
    pill.style.cssText='all:initial;display:flex;align-items:center;gap:9px;max-width:min(400px,82vw);padding:11px 15px;border-radius:13px;font:500 14px/1.45 system-ui,sans-serif;background:white;color:#232328;box-shadow:0 3px 18px #0002;border:1px solid #d2d6dc;pointer-events:none'
    const mark=document.createElement('strong')
    mark.textContent='ATOMS'
    mark.style.cssText='font:700 12px system-ui;color:#2454da'
    pill.append(mark,copy)
    host.attachShadow({mode:'closed'}).append(pill)
    document.documentElement.append(host)
    const ms=stage==='done'||stage==='stopped'?4000:Math.max(0,until-Date.now())
    notice={host,id,timer:setTimeout(()=>hide(id),ms)}
  }
  async function settleView(until,wait){
    const previous=job
    const start=Date.now()
    await atomsSettle({until,ready:()=>{
      if(!wait||!previous||Date.now()-start>=1000)return true
      return !same(snapshot(previous.source,previous.viewport).data,previous.data)
    }})
  }
  function prepareInput(el){
    if(!onScreen(el))return false
    el.focus({preventScroll:true})
    if(!focused(el))return false
    if(el.isContentEditable){
      const range=el.ownerDocument.createRange()
      range.selectNodeContents(el)
      const selection=el.ownerDocument.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
    }else el.select()
    return true
  }
  globalThis.atomsDirect=async({op,id,source,until,edits,control,label,stage,vi,wait,enhanced,applying,labels,edit})=>{
    if(op==='bound')return !locked()
    if(op==='focused'){
      await atomsSettle({until:Date.now()+1500,quiet:0,ready:()=>document.visibilityState==='visible'})
      return !locked()
    }
    if(op==='notice'){status(id,until,stage,vi);return true}
    if(op==='forget'){
      hide(id)
      if(job?.id===id)job=null
      if(candidates?.id===id)candidates=null
      names=new WeakMap()
      return
    }
    if(op==='candidates'){
      if(applying){
        if(job?.id!==id||job.source||Date.now()>=job.until)return false
      }else await settleView(until,wait)
      if(locked()||document.visibilityState!=='visible')return false
      const elements=all(controls)
      const indices=[],points={}
      for(const [index,el] of elements.entries()){
        if(!inspect(el,true))continue
        if(el.getRootNode()!==document){
          const point=tree.point(el)
          if(!point)continue
          points[index]=point
        }
        indices.push(index)
        if(indices.length>64)return false
      }
      candidates={id,elements}
      return {selector:controls,count:document.querySelectorAll(controls).length,indices,points}
    }
    if(op==='names'){
      const current=all(controls)
      if(candidates?.id!==id||current.length!==candidates.elements.length||
         current.some((el,i)=>el!==candidates.elements[i]))return false
      candidates=null
      names=new WeakMap()
      for(const item of labels){
        if(item?.name)names.set(current[item.index],clean(item.name))
      }
      return true
    }
    if(op==='read'||op==='observe'){
      if(!enhanced)await settleView(until,wait)
      const viewport=op==='observe'
      if(viewport&&document.visibilityState!=='visible')return false
      const {data,elements,group}=snapshot(source,viewport)
      job={id,source,until,data,elements,viewport,group,enhanced}
      setTimeout(()=>{if(job?.id===id)job=null},Math.max(0,until-Date.now()))
      if(!viewport)return data
      const {links,pane}=navigation()
      Object.assign(job,{links,pane,top:pane.scrollTop})
      return {pane:source?'source':'target',excerpts:source?data:[],fields:source?[]:data,...(group?{group}:{}),
        controls:links.map(x=>x.label),up:pane.scrollTop>2,down:pane.scrollTop+pane.clientHeight+2<pane.scrollHeight}
    }
    if(job?.id!==id||Date.now()>=job.until)return false
    const session=job
    const matches=()=>{
      const now=snapshot(session.source,session.viewport)
      return Date.now()<session.until&&now.group===session.group&&same(now.data,session.data)&&now.elements.every((el,i)=>session.elements[i]===el)
    }
    // Check every rendered row locally, including rows outside the current viewport.
    // Only the visible subset is ever sent to the planner.
    const unique=()=>edits.every(({field,key})=>{
      const el=session.elements[field], info=session.data[field]
      if(!el||!info)return false
      if(key){
        const row=el.closest('tr,[role=row]')
        if(!row||!info.row.includes(key))return false
        for(const cell of all('td,th,[role=cell],[role=gridcell],[role=rowheader]')){
          if(cell.closest('tr,[role=row]')!==row&&visible(cell)&&!cell.querySelector(controls)&&
             clean(cell.innerText).toLowerCase()===key.toLowerCase())return false
        }
      }
      for(const other of all(controls)){
        if(other===el)continue
        const candidate=inspect(other)
        if(candidate&&candidate.line===info.line&&candidate.label===info.label)return false
      }
      return true
    })
    if(op==='check')return matches()
    if(op==='shape'&&!session.source&&matches()){
      return session.elements.map(el=>[
        scopes.find(s=>s.root===el.getRootNode())?.path,el.localName,el.type,el.getAttribute('role'),
        el.id,el.name,el.closest('form,fieldset,[role=group]')?.getAttribute('aria-label'),
      ])
    }
    if(op==='unique')return !session.source&&matches()&&unique()
    if(session.viewport&&['reveal','up','down'].includes(op)){
      if(document.visibilityState!=='visible'||!matches())return false
      const {links,pane}=navigation()
      if(op==='reveal'){
        const selected=links[control]
        if(!selected||selected.el!==session.links[control]?.el||selected.label!==label||
           links.filter(x=>x.label===label).length!==1)return false
        const panel=selected.el.getRootNode().getElementById(selected.el.getAttribute('aria-controls'))
        selected.el.click()
        await atomsSettle({until:session.until,ready:()=>panel?visible(panel):selected.el.closest('details')?.open})
      }else{
        if(pane!==session.pane||Math.abs(pane.scrollTop-session.top)>2)return false
        pane.scrollBy({top:Math.max(100,pane.clientHeight*.8)*(op==='down'?1:-1),behavior:'instant'})
      }
      job=null
      return !locked()
    }
    if(session.enhanced&&!session.source&&edit){
      const el=session.elements[edit.field]
      if(!el||document.visibilityState!=='visible'||locked()||!onScreen(el))return false
      if(op==='prepare'){
        if(!matches()||!unique()||session.pending)return false
        session.pending=edit
        if(el.isContentEditable||['text','search','textarea'].includes(el.type)){
          return prepareInput(el)?'input':false
        }
        set(el,edit.value)
        return 'dom'
      }
      if(!same(session.pending,edit))return false
      if(op==='focusedInput'){
        if(!focused(el)||!matches()||!unique())return false
        if(!el.isContentEditable)return el.selectionStart===0&&el.selectionEnd===el.value.length
        const selection=el.ownerDocument.getSelection()
        return el.contains(selection.anchorNode)&&el.contains(selection.focusNode)&&selection.toString()===el.innerText
      }
      if(op==='confirm'){
        session.pending=null
        session.data[edit.field].current=edit.value
        await atomsSettle({until:session.until})
        return matches()&&unique()&&el.validity?.valid!==false
      }
    }
    if(op!=='apply'||session.source)return false
    job=null
    let done=0
    try{
      for(const {field,value} of edits){
        if(document.visibilityState!=='visible'||!matches()||!unique())break
        const el=session.elements[field]
        set(el,value)
        session.data[field].current=value
        await atomsSettle({until:session.until})
        if(!matches()||el.validity?.valid===false)break
        done++
      }
      return {done,verified:done===edits.length&&matches()}
    }catch{return {done,verified:false}}
  }
})()
