// Isolated world. Wait for the requested effect, then for a quiet document.
// Some frameworks update .value without changing attributes, so recheck on a timer too.
globalThis.atomsSettle = function ({until, ready=()=>true, quiet=60, cap=1800, signal}){
  return new Promise((resolve,reject)=>{
    const deadline=Math.min(until,Date.now()+cap)
    let timer,stableSince
    const observer=new MutationObserver(records=>{
      // Ignore cosmetic animation and no-op attribute writes.
      if(records.some(r=>r.type!=='attributes'||r.oldValue!==r.target.getAttribute(r.attributeName))){
        stableSince=undefined
        check()
      }
    })
    // Resource completions can precede a framework's DOM update. Only use
    // the timing signal, without URLs, request headers or response bodies.
    const resources=new PerformanceObserver(change)
    resources.observe({entryTypes:['resource']})
    const scopes=atomsSurfaces.roots()
    function end(error){
      clearTimeout(timer)
      observer.disconnect()
      resources.disconnect()
      signal?.removeEventListener('abort',cancel)
      for(const {root} of scopes){
        root.removeEventListener('input',change,true)
        root.removeEventListener('change',change,true)
      }
      if(error)reject(error)
      else resolve()
    }
    function cancel(){end(Error('navigation'))}
    function change(){stableSince=undefined;check()}
    function check(){
      clearTimeout(timer)
      try{
        const now=Date.now()
        if(signal?.aborted||now>=until)return cancel()
        const busy=scopes.some(({root})=>root.readyState==='loading')||
          atomsSurfaces.all(scopes,'[aria-busy=true]').some(atomsSurfaces.visible)
        if(!busy&&ready()){
          stableSince??=now
          if(now-stableSince>=quiet)return end()
        }else stableSince=undefined
        if(now>=deadline)return end(Error('changed'))
        const delay=stableSince===undefined?50:quiet-(now-stableSince)
        timer=setTimeout(check,Math.min(deadline-now,delay))
      }catch(error){end(error)}
    }
    for(const {root} of scopes){
      observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,
        attributeOldValue:true,attributeFilter:['aria-busy','aria-disabled','aria-expanded','aria-selected',
          'aria-hidden','disabled','readonly','hidden','value','selected','checked','open']})
      root.addEventListener('input',change,true)
      root.addEventListener('change',change,true)
    }
    signal?.addEventListener('abort',cancel,{once:true})
    check()
  })
}
