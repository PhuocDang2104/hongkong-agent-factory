// One in-memory observer. No storage, replay commands, page URLs or selectors on the wire.
let liveWatch
function canOfferLive(tab){
  if(!liveWatch||liveWatch.matched||liveWatch.tab===tab.id||!tab.url||targetInfo(tab,idle()).reason)return false
  const u=new URL(tab.url)
  return (u.protocol==='https:'||studioOrigin(u))&&!liveWatch.offers.has(tab.id)
}

function matchLive(watch,handle){
  if(liveWatch!==watch)return
  const next=handle&&[...watch.offers.values()].find(offer=>offer.handle===handle)
  if(next===watch.matched)return
  if(watch.matched){
    const previous=watch.matched
    watch.matched=undefined
    previous.port.postMessage({type:'detach'})
    watch.port.postMessage({type:'detached'})
  }
  if(next){
    watch.matched=next
    next.port.postMessage({type:'attach'})
  }
}

async function offerLive(watch,tab){
  if(liveWatch!==watch||!canOfferLive(tab))return
  const [injected]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['surfaces.js','fields.js','page.js']})
  requireOk(injected?.documentId,'restricted')
  if(liveWatch!==watch||!canOfferLive(tab))return
  const port=chrome.tabs.connect(tab.id,{documentId:injected.documentId,name:'atoms.live.target'})
  const offer={port,handle:'atoms-live-'+crypto.randomUUID()}
  watch.offers.set(tab.id,offer)
  port.onDisconnect.addListener(()=>{
    watch.offers.delete(tab.id)
    if(liveWatch===watch&&watch.matched===offer){
      watch.matched=undefined
      watch.port.postMessage({type:'detached'})
    }
  })
  port.onMessage.addListener(message=>{
    if(liveWatch!==watch||watch.matched!==offer||Date.now()>=watch.until)return
    const handle=offer.handle
    if(message.type==='linked')watch.port.postMessage({type:'linked',handle,values:watch.values})
    if(message.type==='action'&&watch.count<80){
      const {at,kind,control}=message
      watch.count++
      const detail=watch.values&&message.detail?{detail:message.detail}:{}
      watch.port.postMessage({type:'action',at,kind,control,handle,...detail})
    }
  })
  // Match the URL again inside the exact document to close the navigation race during injection.
  port.postMessage({type:'offer',origin:watch.origin,handle:offer.handle,current:tab.url,
    until:watch.until,vi:watch.vi,values:watch.values})
}

chrome.runtime.onConnect.addListener(port=>{
  const values=port.name==='atoms.live.controller.values'
  if(!values&&port.name!=='atoms.live.controller')return
  const sender=port.sender
  const origin=studio(sender?.url)
  if(liveWatch||!origin||!sender.tab||!sender.documentId||sender.frameId!==0||sender.id!==chrome.runtime.id){
    port.disconnect()
    return
  }
  const watch=liveWatch={port,origin,values,tab:sender.tab.id,id:crypto.randomUUID(),offers:new Map(),
    count:0,until:Date.now()+120000,vi:new URL(sender.url).searchParams.get('lang')!=='en'}
  function end(){
    if(watch!==liveWatch)return
    liveWatch=undefined
    clearTimeout(timer)
    for(const offer of watch.offers.values())offer.port.disconnect()
    port.disconnect()
  }
  const timer=setTimeout(end,120000)
  port.onDisconnect.addListener(end)
  port.onMessage.addListener(message=>{
    if(watch!==liveWatch)return
    if(Date.now()>=watch.until)return end()
    if(message.type==='match')matchLive(watch,message.handle)
  })
  port.postMessage({type:'ready'})
  // Only synthetic ATOMS tabs with existing host permission can advertise automatically.
  // All other sites need an explicit activeTab grant from the toolbar.
  void chrome.tabs.query({url:hosts}).then(tabs=>{
    for(const tab of tabs){
      if(!tab.url)continue
      const u=new URL(tab.url)
      const view=u.searchParams.get('view')
      if(studioOrigin(u)&&u.pathname==='/'&&(view==='workspace'||
        (view==='recorder'&&['sheet','demo','recipe'].some(key=>u.searchParams.has(key)))))
        void offerLive(watch,tab).catch(()=>{})
    }
  }).catch(()=>{})
})
