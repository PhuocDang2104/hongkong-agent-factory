// Origin selection is confined to the extension popup. Only direct, visible
// children with an explicit URL are eligible for a separate host grant.
async function frameOptions(tab){
  const [top]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
    const choices=[]
    for(const el of document.querySelectorAll('iframe[src]')){
      if(el.contentDocument||el.hasAttribute('srcdoc')||el.hasAttribute('sandbox')||
         el.closest('[inert],[hidden],[aria-hidden=true]')||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue
      const r=el.getBoundingClientRect()
      const x=(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2
      const y=(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2
      if(document.elementFromPoint(x,y)!==el)continue
      for(let slot=0;slot<frames.length;slot++){
        if(frames[slot]===el.contentWindow)choices.push({slot,url:el.src})
      }
    }
    return choices
  }})
  const result=[]
  for(const {slot,url} of top?.result||[]){
    const info=targetInfo({url},{})
    if(info.reason)continue
    const u=new URL(url)
    if(u.hostname.includes('*')||u.origin===new URL(tab.url).origin||u.protocol!=='https:'&&!studioOrigin(u))continue
    result.push({slot,origin:u.origin,parent:top.documentId,route:await hashText(url)})
  }
  return result
}
async function checkFrame(ref){
  const options=await frameOptions({id:ref.tab,url:(await chrome.tabs.get(ref.tab)).url})
  requireOk(options.some(f=>f.parent===ref.frame.parent&&f.slot===ref.frame.slot&&f.route===ref.frame.route),'changed')
}
async function selectDocument(tab,target,msg,isTarget,recorded){
  const ref={tab:tab.id,origin:target.origin,route:await hashText(tab.url),
    enhanced:isTarget&&!recorded&&msg.enhanced===true}
  const injection={tabId:tab.id}
  if(msg.frame){
    requireOk(!recorded&&!ref.enhanced,'restricted')
    const frame=(await frameOptions(tab)).find(f=>f.parent===msg.frame.parent&&
      f.slot===msg.frame.slot&&f.route===msg.frame.route)
    requireOk(frame,'changed')
    const results=await chrome.scripting.executeScript({
      target:{tabId:tab.id,allFrames:true},args:[frame.slot,frame.origin],
      func:(slot,origin)=>window!==top&&parent===top&&parent.frames[slot]===window&&
        location.origin===origin?location.href:null,
    })
    const matches=results.filter(r=>r.result)
    requireOk(matches.length===1&&await hashText(matches[0].result)===frame.route,'restricted')
    injection.documentIds=[matches[0].documentId]
    ref.frame=frame
    ref.origin=frame.origin
  }
  const [injected]=await chrome.scripting.executeScript({target:injection,files:['surfaces.js','settle.js','direct.js']})
  requireOk(injected?.documentId,'restricted')
  ref.doc=injected.documentId
  return ref
}
