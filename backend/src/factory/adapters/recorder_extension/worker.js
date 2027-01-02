// The page can request a review. Only a click in the trusted toolbar popup grants execution.
importScripts('surfaces.js','direct-worker.js','execution.js','consent.js','accessibility.js','mapping.js','frames.js')
importScripts('watch.js')
const session=chrome.storage.session
const local=chrome.storage.local
const version=chrome.runtime.getManifest().version
const hosts=chrome.runtime.getManifest().host_permissions
const studioOrigin=u=>hosts.includes(u.protocol+'//'+u.hostname+'/*') &&
  (u.protocol==='https:' ? !u.port : ['8104','8080'].includes(u.port))
const ready=local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
const studio=url=>{
  try{
    const u=new URL(url)
    return studioOrigin(u)
      && u.pathname==='/' && u.searchParams.get('view')==='recorder'
      && !['sheet','demo','recipe'].some(k=>u.searchParams.has(k)) && u.origin
  }catch{return false}
}
chrome.runtime.onInstalled.addListener(async()=>{
  for(const tab of await chrome.tabs.query({url:hosts})){
    if(tab.url&&studioOrigin(new URL(tab.url)))await chrome.scripting.executeScript({target:{tabId:tab.id},files:['bridge.js']}).catch(()=>{})
  }
})
const idle=()=>({phase:'idle',steps:[],done:0})
const requireOk=(ok,reason='stale')=>{if(!ok)throw Error(reason)}
const agentKey=origin=>'agents.'+origin
async function agents(origin){
  const key=agentKey(origin)
  return (await local.get(key))[key]||[]
}
const active=s=>['armed','recording','queued','running','direct','execution'].includes(s.phase)
const safeStep=({kind,label,value,column})=>({kind,label,value,column})
function publicState(s,saved){
  return {version,phase:s.phase,id:s.id,origin:s.origin,done:s.done,reason:s.reason,direct:s.direct,directResult:s.directResult,
    steps:s.steps.map(safeStep),agents:saved.map(a=>({id:a.id,name:a.name,origin:a.origin,
      recipe:a.recipe,shared:!!a.sharing,steps:a.steps.map(safeStep)}))}
}
async function update(s){
  if(!active(s)&&s.phase!=='review')s.steps=s.steps.map(({kind,label})=>({kind,label}))
  await session.set({task:s})
  const review=s.flow?.stage==='review'
  const badge={armed:'…',recording:'REC',queued:'▶',running:'RUN',direct:'DOM',execution:review?'!':'PIP'}
  await chrome.action.setBadgeText({text:badge[s.phase]||''})
  await chrome.action.setBadgeBackgroundColor({color:s.phase==='recording'?'#cc3434':review?'#9b5200':'#224aba'})
  if(active(s))await chrome.alarms.create('expire',{when:s.until})
  else await chrome.alarms.clear('expire')
}
async function task(){
  await ready
  const s=(await session.get('task')).task||idle()
  if(active(s)&&Date.now()>=s.until){
    await stop(s,'expired')
    return (await session.get('task')).task||idle()
  }
  return s
}
async function stop(s,reason){
  if(s.flow)return stopExecution(s,reason)
  if(s.direct){
    if(reason&&s.access?.permission)await dropGrants(g=>g.key===s.access.permission)
    await forgetDirect(s)
  }
  if(s.tab&&s.doc)await chrome.tabs.sendMessage(s.tab,{type:'stop',id:s.id},{documentId:s.doc}).catch(()=>{})
  if(s.phase==='recording'&&s.steps.length)s.phase='review'
  else s.phase=reason?'error':'idle'
  s.reason=reason
  await update(s)
}
function targetInfo(tab,s){
  let u
  try{u=new URL(tab.url)}catch{return {reason:'restricted'}}
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||studio(u.href)||
     /(?:^|[/.-])(login|signin|checkout|payment|billing|auth|banking|password)(?:[/.-]|$)/i.test(u.host+u.pathname))
    return {reason:'restricted'}
  // The local demo and workbook use the same pathname. Keep just their non-sensitive view type.
  let view=''
  if(studioOrigin(u)&&u.searchParams.get('view')==='recorder'){
    view=['demo','sheet','recipe'].find(k=>u.searchParams.has(k))||'recorder'
  }
  if(s.phase==='queued'){
    if(tab.id===s.sourceTab)return {reason:'source'}
    if(s.origin!==u.origin||s.path!==u.pathname||s.view!==view)return {reason:'route'}
  }
  return {origin:u.origin,path:u.pathname,view}
}
const short=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x1f]/.test(v)
async function fromStudio(s,origin,tab,request,controllerDoc,account){
  const op=request?.op
  if(op==='ping')return {version}
  const saved=await agents(origin)
  if(s.owner&&s.owner!==origin){
    requireOk(!active(s),'busy')
    s=idle()
  }
  if(active(s)&&s.controller!==tab)throw Error('busy')
  if(op==='status')return publicState(s,saved)
  if(op==='direct')return directStart(s,origin,tab,request,controllerDoc,account)
  if(op==='propose')return directProposal(s,request)
  if(op==='cancel'){
    requireOk(s.id===request.id)
    await stop(s)
    if(s.phase!=='review')await update(idle())
    return
  }
  if(op==='finish'){
    requireOk(s.id===request.id&&s.phase==='recording')
    await stop(s)
    return
  }
  if(op==='reset'){
    requireOk(!active(s)&&s.id===request.id)
    return update(idle())
  }
  if(op==='arm'){
    requireOk(!active(s)&&s.phase!=='review','busy')
    return update({...idle(),owner:origin,controller:tab,phase:'armed',id:crypto.randomUUID(),until:Date.now()+120000})
  }
  if(op==='save'){
    requireOk(s.phase==='review'&&s.id===request.id&&s.steps.length)
    const recipe=request.recipe
    requireOk(short(request.name,64)&&request.name.trim()&&saved.length<12,'limit')
    requireOk(!atomsSurfaces.privateValue(request.name,false),'restricted')
    requireOk(recipe?.recording===s.id&&recipe.steps?.length===s.steps.length)
    const steps=s.steps.map((step,i)=>{
      const binding=recipe.steps[i]
      requireOk(binding.kind===step.kind)
      if(binding.column===null)return step
      requireOk(['fill','select'].includes(step.kind)&&short(binding.column,64)&&binding.column)
      requireOk(!atomsSurfaces.privateValue(binding.column),'restricted')
      return {...step,column:binding.column,value:undefined}
    })
    const agent={id:s.id,name:request.name.trim(),recipe,steps,origin:s.origin,path:s.path,view:s.view,sourceTab:s.tab}
    await local.set({[agentKey(origin)]:[agent,...saved.filter(a=>a.id!==s.id)]})
    return update(idle())
  }
  if(op==='publish'){
    requireOk(!active(s)&&uuid(request.session))
    const agent=saved.find(a=>a.id===request.id)
    requireOk(agent)
    if(request.allow===true){
      const purpose=request.purpose?.trim()
      requireOk(short(purpose,80)&&purpose&&!unsafeDescription.test(purpose)&&!atomsSurfaces.privateValue(purpose),'invalid')
      agent.sharing={purpose,owner:await scopeKey(origin,request.session),fingerprint:await hashText(crypto.randomUUID())}
    }else delete agent.sharing
    return local.set({[agentKey(origin)]:saved})
  }
  if(op==='remove'){
    requireOk(!active(s))
    return local.set({[agentKey(origin)]:saved.filter(a=>a.id!==request.id)})
  }
  requireOk(op==='queue'&&!active(s)&&s.phase!=='review','busy')
  const agent=saved.find(a=>a.id===request.id)
  requireOk(agent&&Array.isArray(request.values)&&request.values.length===agent.steps.length)
  const steps=agent.steps.map((step,i)=>{
    const value=request.values[i]
    if(!step.column){requireOk(value===null&&!atomsSurfaces.privateValue(step.value||''));return step}
    requireOk(short(value,160)&&value.length>0,'invalid')
    requireOk(!atomsSurfaces.privateValue(value),'restricted')
    return {...step,value}
  })
  await update({...idle(),owner:origin,controller:tab,phase:'queued',id:crypto.randomUUID(),
    sourceTab:agent.sourceTab,origin:agent.origin,path:agent.path,view:agent.view,name:agent.name,steps,until:Date.now()+120000})
}
async function fromPopup(s,msg){
  const tab=await chrome.tabs.get(msg.tab)
  const target=targetInfo(tab,s)
  if(msg.op==='frames'){
    const stage=s.direct?.stage||s.flow?.stage
    requireOk(msg.id===s.id&&msg.stage===stage&&['source','target'].includes(stage)&&
      !s.flow?.record&&!target.reason&&tab.active&&tab.id!==s.controller,'restricted')
    return frameOptions(tab)
  }
  if(msg.op==='permissions')return (await grants()).filter(g=>usesTab(g,tab.id)||g.controller===tab.id).length
  if(msg.op==='revoke'){
    await dropGrants(g=>usesTab(g,tab.id)||g.controller===tab.id)
    if(program(s)?.permission&&[s.from?.tab,s.to?.tab,s.controller].includes(tab.id))await stop(s)
    return
  }
  if(!active(s)&&s.phase!=='review'&&canOfferLive(tab)){
    if(msg.op==='state')return {phase:'live',id:liveWatch.id,current:target.origin}
    if(msg.op==='connectLive'){
      requireOk(tab.active&&msg.id===liveWatch.id,'restricted')
      return offerLive(liveWatch,tab)
    }
  }
  if(s.flow)return executionPopup(s,tab,target,msg)
  if(s.direct&&msg.op==='state')return directPopup(s,tab,target)
  if(msg.op==='state')return {phase:s.phase,id:s.id,origin:s.origin,reason:target.reason,
    current:target.origin,name:s.name,done:s.done,steps:s.steps.map(safeStep)}
  requireOk(s.id===msg.id)
  if(msg.op==='stop'&&active(s))return stop(s)
  requireOk(!target.reason,target.reason)
  requireOk(tab.active,'restricted')
  if(s.direct)return directAction(s,tab,target,msg)
  const run=s.phase==='queued'
  requireOk(msg.op==='start'&&(s.phase==='armed'||run))
  const [injected]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['surfaces.js','settle.js','page.js']})
  requireOk(injected?.documentId,'restricted')
  Object.assign(s,{phase:run?'running':'recording',tab:tab.id,doc:injected.documentId,
    origin:target.origin,path:target.path,view:target.view,until:Date.now()+120000})
  await update(s)
  try{
    const answer=await chrome.tabs.sendMessage(tab.id,{type:run?'run':'record',id:s.id,origin:s.origin,
      path:s.path,current:tab.url,steps:run?s.steps:[],until:s.until},{documentId:s.doc})
    requireOk(answer?.ok,'restricted')
  }catch{await stop(s,'restricted');throw Error('restricted')}
}
async function handle(msg,sender){
  const s=await task()
  if(msg.from==='studio'){
    if(['inventory','launch','watch','cancelRun'].includes(msg.request?.op)){
      return fromAssistant(s,sender,msg.request,msg.account)
    }
    if(msg.request?.op==='capabilities'){
      // The assistant only sees availability. No names, values, paths, or recording IDs.
      const u=new URL(sender.tab?.url||sender.url)
      requireOk(sender.frameId===0&&sender.tab&&studioOrigin(u)&&new URL(sender.url).origin===u.origin&&
        u.pathname==='/'&&['assistant','pa'].includes(u.searchParams.get('view')))
      if(active(s)||s.phase==='review')return 'busy'
      return (await agents(u.origin)).length?'recorded':'connected'
    }
    const origin=studio(sender.url)
    requireOk(origin&&sender.frameId===0&&sender.tab)
    return fromStudio(s,origin,sender.tab.id,msg.request,sender.documentId,msg.account)
  }
  if(msg.from==='popup'&&sender.url===chrome.runtime.getURL('popup.html'))return fromPopup(s,msg)
  requireOk(msg.from==='page'&&s.id===msg.id&&sender.tab?.id===s.tab&&sender.documentId===s.doc&&sender.frameId===0)
  if(msg.type==='stop'&&active(s))return stop(s,msg.reason)
  if(msg.type==='step'&&s.phase==='recording'){
    const step=msg.step
    requireOk(['click','check','select','fill'].includes(step.kind)&&short(step.label,100)&&short(step.value,160))
    requireOk(!atomsSurfaces.privateValue(step.label)&&!atomsSurfaces.privateValue(step.value),'restricted')
    requireOk(JSON.stringify(step.target).length<=1024)
    s.steps.push(step)
    if(s.steps.length>=40)return stop(s,'limit')
    return update(s)
  }
  if(s.flow)return recordedProgress(s,msg)
  requireOk(s.phase==='running'&&msg.type==='progress'&&s.done===msg.index)
  if(msg.reason){s.phase='error';s.reason=msg.reason}
  else if(++s.done===s.steps.length)s.phase='finished'
  await update(s)
}
let chain=Promise.resolve()
function serial(fn){
  const work=chain.then(fn)
  chain=work.catch(()=>{})
  return work
}
chrome.runtime.onMessage.addListener((msg,sender,answer)=>{
  serial(()=>handle(msg,sender)).then(value=>answer({ok:true,value}),error=>answer({ok:false,reason:
    ['busy','limit','source','route','invalid','restricted','unsupported','lost','changed','expired'].includes(error.message)?error.message:'stale'}))
  return true
})
chrome.alarms.onAlarm.addListener(()=>{void serial(async()=>{
  const s=await task()
  if(s.outcome&&s.outcome.expires<=Date.now())await update(idle())
})})
function closing(tab,removed=false,url){
  void serial(async()=>{
    await dropGrants(g=>usesTab(g,tab)||g.controller===tab&&(removed||url&&new URL(url).origin!==g.owner))
    const s=await task()
    if(active(s)&&[s.tab,s.controller,s.from?.tab,s.to?.tab].includes(tab))await stop(s,'navigation')
  })
}
chrome.tabs.onRemoved.addListener(id=>closing(id,true))
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status==='loading'||change.url)closing(id,false,change.url)
})
