// This service worker is the only browser actuator. Pip can request a session and
// read its progress. It cannot select tabs, supply operations or approve a write.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v)
const unsafeDescription=/@|:\/\/|www\.|bearer|pass(word|code)|secret|otp|token|cookie|api.?key|(?:\d[ .()-]?){9,}|mật khẩu|tài khoản|thanh toán|\b(pay|submit|delete|send|approve|payment|buy|transfer|confirm)\b|gửi|xoá|xóa|phê duyệt/iu
const hashText=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('')
const scopeKey=(origin,session)=>hashText(origin+'|'+session)
async function published(origin,scope){
  return (await agents(origin)).filter(a=>a.sharing?.owner===scope)
}
// Send a narrow semantic action kind. Button labels and all other DOM data stay on-device.
function actionType(step){
  return step.kind==='click'&&/^(?:preview|show preview|xem trước)(?:\s|$)/iu.test(step.label)?'preview':step.kind
}
async function inventory(origin,scope){
  return {protocol:2,recordings:(await published(origin,scope)).map(agent=>({
    fingerprint:agent.sharing.fingerprint,purpose:agent.sharing.purpose,
    feed:agent.recipe.source,schema_id:agent.recipe.schema_id,
    columns:[...new Set(agent.steps.map(s=>s.column).filter(Boolean))],
    actions:agent.steps.map(actionType),
  }))}
}
async function controllerCall(s,endpoint,body){
  const result=await chrome.tabs.sendMessage(s.controller,{from:'execution',origin:s.owner,session:s.session,account:s.account,
    endpoint,body},{documentId:s.controllerDoc})
  requireOk(result?.ok,result?.status===409?'stale':result?.status===429?'busy':'lost')
  return result.value
}
function advance(s,action,details={}){
  return controllerCall(s,'step',{run:s.id,seq:s.flow.seq,action,...details})
}
function progress(s){
  const f=s.flow
  if(!f)return s.outcome||null
  return {id:s.id,agent:f.agent,stage:f.stage,source:f.tabs.includes('source'),target:f.tabs.includes('target'),
    last:f.last,steps:f.seq,changes:f.total,done:s.done,until:s.until}
}
async function fromAssistant(s,sender,request,account){
  const u=new URL(sender.tab?.url||sender.url)
  requireOk(sender.frameId===0&&sender.tab&&sender.documentId&&studioOrigin(u)&&new URL(sender.url).origin===u.origin&&
    u.pathname==='/'&&['pa','assistant','agents','recorder'].includes(u.searchParams.get('view'))&&
    !['sheet','demo','recipe'].some(k=>u.searchParams.has(k))&&uuid(request.session))
  const scope=await scopeKey(u.origin,request.session)
  requireOk(/^[a-f0-9]{64}$/.test(account),'restricted')
  if(request.op==='launch'||request.op==='inventory'){
    await dropGrants(g=>g.controller===sender.tab.id&&(g.owner!==u.origin||g.scope!==scope||g.account!==account||
      request.op==='launch'&&g.agent===request.id&&g.digest!==request.digest))
  }
  const device=await inventory(u.origin,scope)
  if(request.op==='inventory')return {device,browser:active(s)||s.phase==='review'?'busy':
    device.recordings.length?'recorded':'connected'}
  if(request.op==='launch'){
    requireOk(!active(s)&&s.phase!=='review','busy')
    const {id,digest,nonce,lookup}=request
    requireOk(uuid(id)&&/^[a-f0-9]{64}$/.test(digest)&&uuid(nonce)&&short(lookup,80))
    const work={...idle(),controller:sender.tab.id,controllerDoc:sender.documentId,owner:u.origin,scope,
      session:request.session,account,phase:'execution'}
    const command=await controllerCall(work,'begin',{id,digest,request:nonce,device,lookup})
    requireOk(uuid(command.run))
    const def=command.definition
    work.id=command.run
    work.until=Date.now()+Math.min(480,command.expires_in||480)*1000
    work.flow={agent:id,digest,tabs:def?.tabs||[],stage:def?.tabs?.[0],seq:command.seq,def,command,
      record:command.record,goal:command.goal||'',vi:command.language==='vi',last:'start',total:0}
    if(command.action==='finish')return endExecution(work,command)
    requireOk(work.flow.tabs.length&&['switch','bind'].includes(command.action))
    const reuse=await reusePermission(work)
    await update(work)
    if(reuse)nextStep(work)
    return progress(work)
  }
  if(s.scope!==scope||s.account!==account||sender.tab.id!==s.controller||s.controllerDoc!==sender.documentId)return null
  if(request.op==='watch'){
    if(!s.flow&&s.outcome&&Date.now()>s.outcome.expires)return null
    return progress(s)
  }
  requireOk(request.op==='cancelRun'&&s.flow&&s.id===request.id)
  if(s.flow.stage==='applying')throw Error('busy')
  return stopExecution(s)
}
async function tell(s,ref,stage){
  if(ref)await inDocument(ref,{op:'notice',id:s.id,until:s.until,stage,vi:s.flow.vi}).catch(()=>{})
}
async function endExecution(s,response,reason){
  if(s.flow.permission&&['changed','restricted','stale','lost'].includes(reason)){
    await dropGrants(g=>g.key===s.flow.permission)
  }
  const receipt=response?.receipt||{run:s.id,at:Math.floor(Date.now()/1000),actions:s.flow.seq,
    status:reason||'interrupted',done:s.done,total:s.flow.total}
  const outcome={...progress(s),stage:'finish',receipt,report:response?.report||{},expires:Date.now()+120000}
  if(s.tab&&s.doc)await chrome.tabs.sendMessage(s.tab,{type:'stop',id:s.id},{documentId:s.doc}).catch(()=>{})
  for(const ref of [s.from,s.to])if(ref)await inDocument(ref,{op:'forget',id:s.id}).catch(()=>{})
  if(receipt.status==='verified')await tell(s,s.to,'done')
  else if(!['unchanged','reported'].includes(receipt.status))await tell(s,s.to||s.from,'stopped')
  const next={...idle(),controller:s.controller,controllerDoc:s.controllerDoc,scope:s.scope,account:s.account,owner:s.owner,outcome}
  await update(next)
  if(Object.keys(outcome.report).length)await chrome.alarms.create('clear-report',{when:outcome.expires})
  return outcome
}
async function stopExecution(s,reason){
  const allowed=['stale','expired','restricted','unsupported','interrupted','changed','lost','ambiguous']
  const issue=reason&&!allowed.includes(reason)?'interrupted':reason
  const response=await advance(s,issue?'fail':'cancel',{reason:issue||'',done:s.done}).catch(()=>null)
  return endExecution(s,response,issue||'cancelled')
}
async function recording(s){
  const item=(await published(s.owner,s.scope)).find(a=>a.sharing.fingerprint===s.flow.record)
  requireOk(item,'stale')
  return item
}
async function canUse(s,tab,target){
  const f=s.flow
  if(target.reason||tab.id===s.controller)return 'restricted'
  if(f.stage==='target'&&tab.id===s.from?.tab)return 'source'
  if(f.stage==='review'&&tab.id!==s.to?.tab)return 'route'
  if(f.record&&['target','review'].includes(f.stage)){
    const item=await recording(s)
    if(item.sourceTab===tab.id||item.origin!==target.origin||item.path!==target.path||item.view!==target.view)return 'route'
  }
  return ''
}
async function executionPopup(s,tab,target,msg){
  const f=s.flow
  const reason=await canUse(s,tab,target)
  if(msg.op==='state')return {id:s.id,phase:'execution',stage:f.stage,reason,current:s.to?.origin||target.origin,source:s.from?.origin,
    name:f.def.title,goal:f.goal,recorded:!!f.record,finalTab:f.stage===f.tabs.at(-1),view:f.stage==='source'?f.def.source_view:f.def.target_view,
    changes:!reason&&f.stage==='review'?f.changes:[]}
  requireOk(msg.id===s.id&&f.stage===msg.stage&&tab.active&&!reason&&Date.now()<s.until)
  if(['grant','allowSession'].includes(msg.op)&&['source','target'].includes(f.stage)){
    const remember=msg.op==='allowSession'
    requireOk(!remember||f.stage===f.tabs.at(-1))
    const ref=await selectDocument(tab,target,msg,f.stage==='target',!!f.record)
    const current=await chrome.tabs.get(tab.id)
    requireOk(current.active&&current.url===tab.url)
    if(f.stage==='source')s.from=ref
    else s.to=ref
    if(!s.to&&f.tabs.includes('target')){
      f.stage='target'
      await tell(s,s.from,'target')
      return update(s)
    }
    if(remember)await bindPermission(s)
    f.stage='working'
    await update(s)
    nextStep(s)
    return
  }
  requireOk(msg.op==='apply'&&f.stage==='review'&&s.to.tab===tab.id)
  return applyReviewed(s,tab)
}
async function applyReviewed(s,tab){
  const f=s.flow
  f.stage='checking'
  await update(s)
  try{
    if(s.from)requireOk(await inDocument(s.from,{op:'check',id:s.id}),'changed')
    requireOk(await inDocument(s.to,{op:'check',id:s.id}),'changed')
    await checkPermission(s)
    const response=await advance(s,'approve',{authorization:f.permission?'session':'manual'})
    if(response.action==='finish'){await endExecution(s,response);return}
    requireOk(response.action==='apply'&&response.seq===f.seq+1)
    f.seq=response.seq
    f.stage='applying'
    await update(s)
    await checkPermission(s)
    requireOk((await chrome.tabs.get(s.to.tab)).active&&Date.now()<s.until)
    if(s.from)requireOk(await inDocument(s.from,{op:'check',id:s.id}),'changed')
    if(f.record){
      const item=await recording(s)
      requireOk(await inDocument(s.to,{op:'check',id:s.id}),'changed')
      const [injected]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[s.to.doc]},files:['surfaces.js','settle.js','page.js']})
      requireOk(injected?.documentId===s.to.doc)
      Object.assign(s,{tab:tab.id,doc:s.to.doc})
      await update(s)
      const answer=await chrome.tabs.sendMessage(tab.id,{type:'run',id:s.id,origin:item.origin,path:item.path,
        current:tab.url,steps:f.steps,until:s.until},{documentId:s.doc})
      requireOk(answer?.ok)
      return
    }
    const result=await inDocument(s.to,{op:'apply',id:s.id,edits:f.edits})
    s.done=result?.done||0
    requireOk(result?.verified&&s.done===f.total,'changed')
    await endExecution(s,await advance(s,'complete',{done:s.done}))
  }catch(error){await stopExecution(s,error.message)}
}
async function recordedProgress(s,msg){
  requireOk(s.flow.stage==='applying'&&s.flow.record&&msg.type==='progress'&&s.done===msg.index)
  if(msg.reason)return stopExecution(s,'changed')
  if(++s.done===s.flow.total){
    const result=await advance(s,'complete',{done:s.done}).catch(()=>null)
    return endExecution(s,result)
  }
  return update(s)
}
async function focusBoundTab(ref){
  const tab=await chrome.tabs.get(ref.tab)
  if(!tab.active)await chrome.tabs.update(ref.tab,{active:true})
  if(!(await chrome.windows.get(tab.windowId)).focused)await chrome.windows.update(tab.windowId,{focused:true})
  requireOk((await chrome.tabs.get(ref.tab)).active&&await inDocument(ref,{op:'focused'}),'changed')
}
async function prepareRecorded(s,command){
  const item=await recording(s)
  const f=s.flow
  const observed=await inDocument(s.to,{op:'read',id:s.id,source:false,until:s.until})
  requireOk(Array.isArray(observed),'restricted')
  f.steps=item.steps.map(step=>{
    if(!step.column)return actionType(step)==='preview'?{...step,verifyPreview:true}:step
    const value=command.params[step.column]
    requireOk(short(value,160)&&value.trim()&&!/^[=+@-]/.test(value)&&!unsafeDescription.test(value)&&!atomsSurfaces.privateValue(value))
    return {...step,value}
  })
  f.changes=f.steps.map(({label,value,kind})=>({label,value,kind}))
  f.total=f.steps.length
  f.stage='review'
}
async function observe(s){
  await checkPermission(s)
  const f=s.flow,command=f.command
  const ref=command.stage==='source'?s.from:s.to
  requireOk(ref&&Date.now()<s.until,'expired')
  if(command.action==='switch'||command.action==='bind'){
    if(ref===s.to)await tell(s,s.from,'hide')
    await focusBoundTab(ref)
    await tell(s,ref,'working')
    if(command.action==='bind'){
      await prepareRecorded(s,command)
      await reviewOrRun(s)
      return
    }
  }else if(command.action!=='wait'){
    requireOk(['reveal','up','down'].includes(command.action))
    requireOk(await inDocument(ref,{op:command.action,id:s.id,control:command.control,label:command.label}),'changed')
  }
  const view=await inDocument(ref,{op:'observe',id:s.id,source:ref===s.from,until:s.until,wait:command.action==='wait'})
  requireOk(view&&view.pane===command.stage&&new TextEncoder().encode(JSON.stringify(view)).length<=48000,'unsupported')
  f.last=command.action==='switch'?view.pane:command.action
  await update(s)
  return view
}
// Release the worker queue during inference, so cancellation, navigation and status
// checks stay responsive. Match the exact task and sequence before dispatching each action.
function nextStep(current){
  const {id}=current
  const seq=current.flow.seq
  let acknowledged=seq
  async function stillActive(){
    const s=await task()
    return s.id===id&&s.flow?.stage==='working'&&s.flow.seq===seq?s:null
  }
  async function work(){
    let workItem
    const view=await serial(async()=>{
      workItem=await stillActive()
      if(workItem)return observe(workItem)
    })
    if(!view)return
    let mapping
    if(view.pane==='target'&&workItem.flow.permission&&view.fields.length){
      const shape=await inDocument(workItem.to,{op:'shape',id})
      requireOk(shape,'changed')
      mapping=await hashText(JSON.stringify([workItem.flow.permission,shape]))
    }
    const response=await advance(workItem,'observe',{view,mapping})
    await serial(async()=>{
      const s=await stillActive()
      if(!s){
        // A cancel may race the previous observation. Close its newly returned sequence too.
        if(response.action!=='finish')await controllerCall(workItem,'step',{
          action:'cancel',run:id,seq:response.seq,
        }).catch(()=>{})
        return
      }
      const f=s.flow
      if(response.action==='finish'){await endExecution(s,response);return}
      requireOk(response.run===s.id&&response.seq===seq+1)
      acknowledged=f.seq=response.seq
      if(response.action==='review'){
        requireOk(view.pane==='target'&&await inDocument(s.to,{op:'check',id:s.id}),'changed')
        f.group=view.group||''
        f.edits=checkedEdits({fields:view.fields,goal:f.goal,excerpts:response.facts,calculated:response.calculated},response.edits)
        requireOk(await inDocument(s.to,{op:'unique',id:s.id,edits:f.edits}),'ambiguous')
        f.changes=f.edits.map(({field,value,key})=>({label:view.fields[field].label,key,current:view.fields[field].current,value}))
        f.total=f.edits.length
        f.stage='review'
        delete f.command
        await reviewOrRun(s)
        return
      }
      f.command=response
      await update(s)
      nextStep(s)
    })
  }
  void work().catch(error=>serial(async()=>{
    const s=await stillActive()
    if(s){
      // An observation can advance the server before a local DOM check rejects
      // the proposed edits. Close the acknowledged sequence, never the cached one.
      s.flow.seq=acknowledged
      await stopExecution(s,error.message)
    }
  }))
}
