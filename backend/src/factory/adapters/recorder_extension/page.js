// Isolated world of the selected tab. Bind each step to its original document or shadow host.
(() => {
  if(globalThis.atomsActions)return
  globalThis.atomsActions=true
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim()
  const sensitive=/pass(word|code)?|secret|otp|token|key|login|user.?name|pin\b|cc-|card|cvv|cvc|credit|bank|payment|email|phone|address|mật khẩu|mã xác|tài khoản|thẻ|điện thoại|địa chỉ/i
  const blocked=/delete|remove|pay\b|sign.?in|send|transfer|order now|purchase|buy\b|charge|publish|approve|submit|confirm|xóa|xoá|gửi|chuyển tiền|mua|đăng nhập|thanh toán|phê duyệt|đặt hàng|xác nhận giao dịch/i
  const selector='input,select,textarea,button,[role="button"]'
  const publicText=s=>s.length<=160&&!atomsSurfaces.privateValue(s)&&!/[\x00-\x1f]|@|https?:|bearer\s|sk-|[a-z0-9+/=_-]{32,}/i.test(s)
  // Guard in-memory navigation without retaining query parameters in the saved target.
  const route=()=>location.href
  let job,closeObserver
  function inspectControl(el){
    if(!el||!atomsSurfaces.visible(el)||el.isContentEditable||el.closest('a,[contenteditable=true]')||
       el.closest('form')?.querySelector('input[type=password]')||el.hidden||el.closest('[inert]'))return
    const tag=el.localName
    const type=el.type||''
    const button=tag==='button'||el.getAttribute('role')==='button'
    const check=['checkbox','radio'].includes(type)
    if(button){
      const practice=chrome.runtime.getManifest().host_permissions.includes(location.protocol+'//'+location.hostname+'/*')&&
        (location.protocol==='https:' ? !location.port : ['8104','8080'].includes(location.port))&&
        new URL(location.href).searchParams.get('view')==='recorder'&&el.form?.classList.contains('lr-config')
      if((el.form&&type==='submit'&&!practice)||type==='reset'||el.hasAttribute('formaction'))return
    }else if(!(tag==='select'&&!el.multiple)&&tag!=='textarea'&&
      !(tag==='input'&&(check||['text','number','search','date','time'].includes(type))))return
    const caption=el.labels?.[0]
    const label=clean(el.getAttribute('aria-label')||(button?el.innerText:'')||
      (caption?[...caption.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' '):'')||
      el.placeholder||el.name||el.id)
    if(!label||label.length>100||!publicText(label))return
    const meta=[label,el.id,el.name,el.autocomplete,el.placeholder,el.title,el.dataset.testid,el.dataset.tool].join(' ')
    if(sensitive.test(meta)||atomsSurfaces.privateField(meta)||atomsSurfaces.privateCell(el)||button&&blocked.test(meta))return
    return {tag,type,label,kind:button?'click':check?'check':tag==='select'?'select':'fill'}
  }
  function inspect(el){
    const control=inspectControl(el)
    if(!control)return
    const scope=job?.scopes.find(s=>s.root===el.getRootNode())
    if(!scope)return
    const identity={...control,scope:scope.key}
    for(const name of ['data-testid','data-tool','id','name']){
      const value=el.getAttribute(name)
      if(value&&value.length<=90&&publicText(value)){
        identity.key=[name,value]
        break
      }
    }
    return identity
  }
  function category(el,{kind,label}){
    const tool=el.dataset.tool
    if(kind==='click'&&['filter','compute','group','sort','take','unique','join','select'].includes(tool))return tool
    if(kind==='click'&&/^(apply|áp dụng)$/i.test(label))return 'apply'
    if(kind==='click'&&/^(undo|hoàn tác)$/i.test(label))return 'undo'
    if(kind==='select'){
      if(/^(choose table|chọn bảng)$/i.test(label))return 'table'
      if(/^(column|cột|group by|nhóm theo|lookup key|khóa tra cứu|giá trị|value column|giữ dòng đầu theo|keep first by)$/i.test(label))return 'column'
      if(/^(comparison|điều kiện|operator|phép tính)$/i.test(label))return 'operator'
      if(/^(order|thứ tự)$/i.test(label))return 'order'
    }
    if(kind==='fill'&&el.dataset.literal==='true')return 'value'
    return {fill:'field',click:'button',check:'checkbox',select:'option'}[kind]
  }

  // This observer emits typed evidence only. Replay steps stay in the separate job below.
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='atoms.live.target')return
    if(port.sender?.id!==chrome.runtime.id||job||closeObserver||window!==top||
        !navigator.mediaDevices?.setCaptureHandleConfig){port.disconnect();return}
    const current=route()
    const lifecycle=new AbortController()
    let timer,offer,listeners,banner,count=0
    function detach(){
      listeners?.abort()
      listeners=undefined
      banner?.remove()
    }
    function end(){
      if(lifecycle.signal.aborted)return
      lifecycle.abort()
      detach()
      clearTimeout(timer)
      if(offer){
        try{navigator.mediaDevices.setCaptureHandleConfig({})}catch{ /* Document is closing. */ }
      }
      closeObserver=undefined
      port.disconnect()
    }
    function observe(event){
      if(!event.isTrusted||!listeners||document.hidden||banner.contains(event.target))return
      if(job||current!==route()||Date.now()>=offer.until||!banner.isConnected)return end()
      const origin=event.composedPath()[0]
      if(origin?.getRootNode?.()!==event.currentTarget)return
      const el=origin.closest?.(selector)
      const target=inspectControl(el)
      if(!target||(event.type==='click')!==(target.kind==='click')||el.matches('[aria-disabled=true]'))return
      const fields=globalThis.atomsLiveFields
      if(count>=80||!fields||fields.blocked(el,target.label))return
      const control=category(el,target)
      const detail=offer.values?fields.detail(el,target,control):undefined
      const approved=detail&&!atomsSurfaces.privateValue(detail.value,false)?detail:undefined
      count++
      port.postMessage({type:'action',kind:target.kind,control,...(approved?{detail:approved}:{}),
        at:performance.timeOrigin+event.timeStamp})
    }
    function attach(){
      if(listeners)return
      const scopes=atomsSurfaces.roots()
      listeners=new AbortController()
      const options={capture:true,signal:listeners.signal}
      banner=document.createElement('div')
      banner.dataset.recorderDomIndicator=''
      banner.style.cssText='position:fixed;z-index:2147483647;right:12px;bottom:12px'
      const button=document.createElement('button')
      button.type='button'
      button.style.cssText='background:#202124;color:white;font:600 13px sans-serif;border:1px solid #fff6;border-radius:16px;padding:8px 12px;cursor:pointer'
      button.textContent=offer.vi?'ATOMS · Dừng ghi DOM':'ATOMS · Stop recording DOM'
      button.onclick=e=>{if(e.isTrusted)end()}
      banner.attachShadow({mode:'closed'}).append(button)
      document.documentElement.append(banner)
      for(const {root} of scopes){
        root.addEventListener('click',observe,options)
        root.addEventListener('change',observe,options)
      }
      port.postMessage({type:'linked'})
    }
    closeObserver=end
    port.onDisconnect.addListener(end)
    const options={signal:lifecycle.signal}
    addEventListener('pagehide',end,options)
    window.navigation?.addEventListener('navigate',end,options)
    addEventListener('popstate',end,options)
    addEventListener('hashchange',end,options)
    port.onMessage.addListener(msg=>{
      if(job||current!==route())return end()
      if(msg.type==='offer'&&!offer){
        if(msg.current!==current||Date.now()>=msg.until)return end()
        try {
          navigator.mediaDevices.setCaptureHandleConfig({handle:msg.handle,permittedOrigins:[msg.origin]})
          offer=msg
          timer=setTimeout(end,Math.max(0,msg.until-Date.now()))
        }catch{end()}
      }else if(msg.type==='detach')detach()
      else if(msg.type==='attach'&&offer&&Date.now()<offer.until){
        try{attach()}catch{end()}
      }
    })
  })
  function find(target){
    // Chrome storage can reorder object keys. Compare the observed fields, including the optional identifier.
    const scope=job.scopes.find(s=>s.key===(target.scope||''))
    if(!scope)return []
    return [...scope.root.querySelectorAll(selector)].filter(el=>{
      if(!el.getClientRects().length||getComputedStyle(el).visibility!=='visible')return false
      const now=inspect(el)
      return now&&now.kind===target.kind&&now.tag===target.tag&&now.type===target.type&&
        now.label===target.label&&now.key?.[0]===target.key?.[0]&&now.key?.[1]===target.key?.[1]
    })
  }
  const notify=(state,body)=>chrome.runtime.sendMessage({from:'page',id:state.id,...body})
  function end(state){
    if(state!==job)return
    state.cancel.abort()
    state.banner.remove()
    clearTimeout(state.timer)
    job=null
  }
  function stop(state,reason){
    if(state!==job)return
    end(state)
    void notify(state,{type:'stop',reason}).catch(()=>{})
  }
  async function start(data){
    const scopes=atomsSurfaces.roots()
    // Store an opaque route and root fingerprint, never frame URLs or query data.
    for(const scope of scopes){
      scope.key=''
      if(!scope.path)continue
      const doc=scope.root.ownerDocument||scope.root
      const url=new URL(doc.URL)
      const identity=JSON.stringify([scope.path,url.origin,url.pathname,scope.root.host?.id])
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity))
      scope.key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
    }
    if(job||route()!==data.current||!atomsSurfaces.same(scopes,atomsSurfaces.roots()))throw Error('navigation')
    closeObserver?.()
    const banner=document.createElement('div')
    banner.style.cssText='position:fixed;z-index:2147483647;right:18px;bottom:16px;max-width:95vw'
    const shadow=banner.attachShadow({mode:'closed'})
    const button=document.createElement('button')
    button.style.cssText='background:#16325a;color:white;font:600 14px sans-serif;padding:12px 16px;border:none;border-radius:10px;box-shadow:0 2px 14px #1233;cursor:pointer'
    shadow.append(button)
    document.documentElement.append(banner)
    const state=job={id:data.id,steps:data.steps,until:data.until,cancel:new AbortController(),banner,button,
      route:route(),count:0,scopes}
    button.textContent=data.type==='record'?'● ATOMS · Ghi thao tác · Dừng':'▶ ATOMS · Đang chạy · Dừng'
    button.onclick=e=>{if(e.isTrusted)stop(state,'stopped')}
    const options={capture:true,signal:state.cancel.signal}
    state.timer=setTimeout(()=>stop(state,'expired'),Math.max(0,state.until-Date.now()))
    addEventListener('pagehide',()=>stop(state,'navigation'),options)
    if(data.type==='run'){void replay(state);return}
    function record(event){
      if(!event.isTrusted||job!==state||state.count>=40||state.banner.contains(event.target))return
      if(route()!==state.route||Date.now()>=state.until||!atomsSurfaces.same(state.scopes,atomsSurfaces.roots())){
        stop(state,'navigation');return
      }
      const original=event.composedPath()[0]
      if(original.getRootNode()!==event.currentTarget)return
      const el=original.closest?.(selector)
      const target=inspect(el)
      if(!target||(event.type==='click')!==(target.kind==='click'))return
      if(find(target).length!==1){
        button.textContent='ATOMS · Bỏ qua ô trùng tên · Dừng'
        return
      }
      const value=target.kind==='click'?'':target.kind==='check'?String(el.checked):el.value
      if(!publicText(value)){button.textContent='ATOMS · Bỏ qua dữ liệu riêng tư · Dừng';return}
      const step={kind:target.kind,label:target.label,value,target}
      button.textContent='● ATOMS · '+(++state.count)+'/40 · Dừng'
      notify(state,{type:'step',step}).then(ack=>{if(!ack?.ok)end(state)}).catch(()=>end(state))
    }
    for(const {root} of state.scopes){
      root.addEventListener('change',record,options)
      root.addEventListener('click',record,options)
    }
  }
  function guard(state){
    if(state!==job||state.cancel.signal.aborted||Date.now()>=state.until||state.route!==route()||
        !atomsSurfaces.same(state.scopes,atomsSurfaces.roots()))throw Error('navigation')
  }
  async function apply(state,step){
    const settle=options=>atomsSettle({until:state.until,signal:state.cancel.signal,...options})
    let el
    await settle({cap:4200,quiet:0,ready:()=>{
      guard(state)
      const candidates=find(step.target)
      if(candidates.length>1)throw Error('ambiguous')
      el=candidates[0]
      return el&&!el.matches(':disabled,[aria-disabled=true],[readonly]')
    }}).catch(error=>{
      if(error.message==='changed')throw Error(el?'disabled':'missing')
      throw error
    })
    guard(state)
    const {kind,value}=step
    if(!publicText(value)||inspect(el)?.kind!==kind)throw Error('invalid')
    el.scrollIntoView({block:'nearest'})
    if(kind==='click'){
      const content=()=>el.ownerDocument.body.innerText
      const before=step.verifyPreview?content():null
      el.click()
      await settle({ready:()=>before===null||content()!==before})
    }else{
      if(kind==='check'){
        if(el.checked!==(value==='true'))el.click()
      }else{
        if(kind==='select'&&![...el.options].some(o=>!o.disabled&&o.value===value))throw Error('invalid')
        if(el.maxLength>=0&&value.length>el.maxLength)throw Error('invalid')
        const proto=Object.getPrototypeOf(el)
        Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value)
        el.dispatchEvent(new Event('input',{bubbles:true,composed:true}))
        el.dispatchEvent(new Event('change',{bubbles:true}))
      }
      await settle()
      guard(state)
      const [after,...others]=find(step.target)
      if(others.length||!after||(kind==='check'?String(after.checked):after.value)!==value||
         after.validity?.valid===false)throw Error('rejected')
    }
    guard(state)
  }
  async function replay(state){
    let index=0
    try{
      for(const step of state.steps){
        state.button.textContent='▶ ATOMS · '+(index+1)+'/'+state.steps.length+' · Dừng'
        await apply(state,step)
        const ack=await notify(state,{type:'progress',index})
        if(!ack?.ok)return
        index++
      }
    }catch(e){
      const reason=['ambiguous','missing','disabled','navigation','invalid','rejected','changed'].includes(e.message)?e.message:'failed'
      if(job===state)await notify(state,{type:'progress',index,reason}).catch(()=>{})
    }finally{end(state)}
  }
  chrome.runtime.onMessage.addListener((msg,sender,answer)=>{
    if(sender.id!==chrome.runtime.id)return
    if(msg.type==='stop'){
      if(job?.id===msg.id)end(job)
      answer({ok:true});return
    }
    if(!job&&['record','run'].includes(msg.type)&&msg.origin===location.origin&&msg.path===location.pathname&&msg.current===location.href){
      start(msg).then(()=>answer({ok:true}),()=>answer({ok:false}))
      return true
    }else answer({ok:false})
  })
})()
