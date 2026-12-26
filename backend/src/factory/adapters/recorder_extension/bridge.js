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
  // No tab content traverses window.postMessage. Only the worker can ask this isolated
  // script to call either of these fixed, same-origin endpoints for a bound session.
  chrome.runtime.onMessage.addListener((msg,sender,answer)=>{
    if(sender.id!==chrome.runtime.id||sender.tab||msg?.from!=='execution'||!allowedView()||
       !['begin','step'].includes(msg.endpoint)||msg.origin!==location.origin)return
    fetch('/api/pa/learn/execution/'+msg.endpoint,{
      method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json','X-Recorder-Session':msg.session},
      body:JSON.stringify(msg.body),signal:AbortSignal.timeout(82000),
    }).then(async res=>answer(res.ok?{ok:true,value:await res.json()}:{ok:false,status:res.status}))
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
      const reply = await chrome.runtime.sendMessage({from:'studio', request:msg.request})
      window.postMessage({channel:'atoms.extension.1', id:msg.id, reply}, location.origin)
    } catch { /* A missing or reloaded extension fails the next heartbeat. */ }
  })
})()
