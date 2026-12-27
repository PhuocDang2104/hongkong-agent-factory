// Only the packaged Studio may prepare a task. Only the extension popup can start it.
(() => {
  const here = new URL(location.href)
  if ((here.protocol==='https:' ? here.port!=='' : !['8104','8080'].includes(here.port)) || here.pathname !== '/' ||
      here.searchParams.has('sheet') ||
      here.searchParams.has('demo') || here.searchParams.has('recipe') || globalThis.atomsBridge) return
  globalThis.atomsBridge = true
  const allowedView=()=>{
    const u=new URL(location.href)
    return u.pathname==='/'&&['assistant','pa','agents','recorder'].includes(u.searchParams.get('view'))&&
      !['demo','sheet','recipe'].some(k=>u.searchParams.has(k))
  }
  // Only consume a real Run click once. Background messages must never reuse
  // permission, even if they know the public ID and digest of a saved workflow.
  let click,directClick
  addEventListener('click',event=>{
    const start=event.target.closest?.('button[data-direct-mode]')
    if(event.isTrusted&&start&&!start.disabled&&allowedView()){
      directClick={goal:start.closest('.br-direct')?.querySelector('textarea')?.value.trim().replace(/\s+/g,' '),
        single:start.dataset.directMode==='single',until:performance.now()+5000}
    }
    const button=event.target.closest?.('button[data-run-agent]')
    if(!event.isTrusted||!button||button.disabled||!allowedView())return
    click={id:button.dataset.runAgent,digest:button.dataset.runDigest,until:performance.now()+5000,
      lookup:button.closest('.exec-agent')?.querySelector('input')?.value.trim()||''}
  },true)
  async function identity(){
    const role=sessionStorage.getItem('atomix.demo.session')||''
    const key=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(role))
    return [...new Uint8Array(key)].map(v=>v.toString(16).padStart(2,'0')).join('')
  }
  // No tab content traverses window.postMessage. Only the worker can ask this isolated
  // script to call either of these fixed, same-origin endpoints for a bound session.
  chrome.runtime.onMessage.addListener((msg,sender,answer)=>{
    if(sender.id!==chrome.runtime.id||sender.tab||msg?.from!=='execution'||!allowedView()||
       !['begin','step','plan'].includes(msg.endpoint)||msg.origin!==location.origin)return
    identity().then(current=>{
      if(current!==msg.account)throw Error('changed')
      const path=msg.endpoint==='plan'?'browser/plan':'execution/'+msg.endpoint
      return fetch('/api/pa/learn/'+path,{
        method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json','X-Recorder-Session':msg.session},
        body:JSON.stringify(msg.body),signal:AbortSignal.timeout(82000),
      })
    }).then(async res=>answer(res.ok&&msg.account===await identity()?{ok:true,value:await res.json()}:{ok:false,status:res.status}))
      .catch(()=>answer({ok:false}))
    return true
  })
  addEventListener('message', async event => {
    const msg = event.data
    if (event.source !== window || event.origin !== location.origin ||
        msg?.channel !== 'atoms.web.1' || typeof msg.id !== 'string' || msg.id.length > 64) return
    const view = new URL(location.href).searchParams.get('view')
    const execution=['inventory','launch','watch','cancelRun'].includes(msg.request?.op)
    if (!allowedView() || (view !== 'recorder' && !execution &&
        (!['assistant','pa'].includes(view) || msg.request?.op !== 'capabilities'))) return
    try {
      if(msg.request.op==='launch'){
        if(!click||click.until<performance.now()||click.id!==msg.request.id||click.digest!==msg.request.digest||
            click.lookup!==msg.request.lookup){
          window.postMessage({channel:'atoms.extension.1',id:msg.id,reply:{ok:false,reason:'restricted'}},location.origin)
          return
        }
        click=undefined
      }
      if(msg.request.op==='direct'){
        if(!directClick||directClick.until<performance.now()||directClick.goal!==msg.request.goal||
            directClick.single!==msg.request.single)return
        directClick=undefined
      }
      const account=execution||msg.request.op==='direct'?await identity():undefined
      const reply = await chrome.runtime.sendMessage({from:'studio', request:msg.request,account})
      window.postMessage({channel:'atoms.extension.1', id:msg.id, reply}, location.origin)
    } catch { /* A missing or reloaded extension fails the next heartbeat. */ }
  })
})()
