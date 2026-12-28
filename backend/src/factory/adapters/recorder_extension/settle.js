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
    function end(error){
      clearTimeout(timer)
      observer.disconnect()
      resources.disconnect()
      signal?.removeEventListener('abort',cancel)
      document.removeEventListener('input',change,true)
      document.removeEventListener('change',change,true)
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
        const busy=document.readyState==='loading'||[...document.querySelectorAll('[aria-busy=true]')]
          .some(el=>el.getClientRects().length&&!el.closest('[hidden],[aria-hidden=true]'))
        if(!busy&&ready()){
          stableSince??=now
          if(now-stableSince>=quiet)return end()
        }else stableSince=undefined
        if(now>=deadline)return end(Error('changed'))
        const delay=stableSince===undefined?50:quiet-(now-stableSince)
        timer=setTimeout(check,Math.min(deadline-now,delay))
      }catch(error){end(error)}
    }
    observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeOldValue:true,attributeFilter:['aria-busy','aria-disabled','aria-expanded','aria-selected',
        'aria-hidden','disabled','readonly','hidden','value','selected','checked','open']})
    signal?.addEventListener('abort',cancel,{once:true})
    document.addEventListener('input',change,true)
    document.addEventListener('change',change,true)
    check()
  })
}
