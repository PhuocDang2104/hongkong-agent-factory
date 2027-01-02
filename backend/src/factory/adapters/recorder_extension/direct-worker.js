// Direct tasks never enter the recipe library. Only the same exact instruction
// and source mode can reuse a consent. A changed task needs its own grant.
async function directStart(s,owner,controller,{goal,single,session},controllerDoc,account){
  requireOk(!active(s)&&s.phase!=='review','busy')
  requireOk(short(goal,3000)&&goal.trim()&&typeof single==='boolean','invalid')
  requireOk(!atomsSurfaces.privateValue(goal,false),'restricted')
  requireOk(uuid(session)&&controllerDoc&&/^[a-f0-9]{64}$/.test(account),'restricted')
  const scope=await scopeKey(owner,session)
  const access={agent:'direct',digest:await hashText(JSON.stringify([goal,single])),tabs:single?['target']:['source','target']}
  await dropGrants(g=>g.controller===controller&&(g.scope!==scope||g.account!==account||
    g.agent==='direct'&&g.digest!==access.digest))
  const work={...idle(),id:crypto.randomUUID(),owner,controller,controllerDoc,account,scope,session,access,
    phase:'direct',until:Date.now()+300000,direct:{stage:single?'target':'source',goal,excerpts:[],fields:[],edits:[]}}
  if(await reusePermission(work))return runDirect(work)
  return update(work)
}
async function inDocument(ref,message){
  if(ref.enhanced&&!message.source&&['read','observe','apply'].includes(message.op)){
    return accessibleAction(ref,message)
  }
  return callDocument(ref,message)
}
async function callDocument(ref,message){
  if(ref.frame&&message.op!=='forget')await checkFrame(ref)
  const [reply]=await chrome.scripting.executeScript({
    target:{tabId:ref.tab,documentIds:[ref.doc]},func:args=>globalThis.atomsDirect?.(args),args:[message]})
  return reply?.result
}
async function forgetDirect(s){
  for(const ref of [s.from,s.to]){
    if(ref)await inDocument(ref,{op:'forget',id:s.id}).catch(()=>{})
  }
  delete s.from
  delete s.to
  delete s.direct
  delete s.access
  delete s.session
}
function literal(text,value){
  const escape=value.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')
  return new RegExp('(?<![\\p{L}\\p{N}_])'+escape+'(?![\\p{L}\\p{N}_])','iu').test(text)
}
function directProposal(s,request){
  requireOk(s.phase==='direct'&&request.id===s.id&&s.direct.stage==='review'&&!s.access?.permission)
  s.direct.edits=checkedEdits(s.direct,request.edits)
  s.direct.stage='approve'
  return update(s)
}
function checkedEdits({fields,goal,excerpts,calculated},edits){
  requireOk(Array.isArray(edits)&&edits.length>=1&&edits.length<=8)
  const used=new Set()
  return edits.map(({field,evidence,key,value})=>{
    requireOk(Number.isInteger(field)&&field>=0&&field<fields.length&&!used.has(field))
    used.add(field)
    const f=fields[field]
    requireOk(Number.isInteger(evidence)&&evidence>=0&&evidence<=excerpts.length)
    const text=evidence===0?goal:excerpts[evidence-1]
    const number=evidence===excerpts.length&&value===calculated&&/^-\d+(?:\.\d+)?$/.test(value)
    requireOk(short(value,160)&&value&&value.trim()===value&&(number||!value.startsWith('-'))&&!/^[=+@]|[\p{C}]|@|:\/\/|(?:\d[ .()-]?){9,}/u.test(value)&&
      !atomsSurfaces.privateValue(value)&&literal(text,value)&&value!==f.current&&(!f.options.length||f.options.includes(value)))
    requireOk(fields.filter(c=>c.line===f.line&&c.label===f.label).length===1)
    if(f.line){
      requireOk(f.row.includes(key)&&(literal(text,key)||literal(goal,key)))
      requireOk(!fields.some(c=>c.line!==f.line&&c.row.some(v=>v.toLowerCase()===key.toLowerCase())))
    }else requireOk(key==='')
    return {field,evidence,key,value}
  })
}
function directPopup(s,tab,target){
  const d=s.direct
  const reason=target.reason||(s.from?.tab===tab.id?'source':s.to&&s.to.tab!==tab.id?'route':null)
  return {id:s.id,phase:'direct',stage:d.stage,goal:d.goal,current:s.to?.origin||target.origin,source:d.source,
    destination:d.target,reason,changes:d.edits.map(({field,value,key})=>{
      const f=d.fields[field]
      return {label:f.label,key,current:f.current,value}
    })}
}
async function directAction(s,tab,target,msg){
  const d=s.direct
  requireOk(!directPopup(s,tab,target).reason&&Date.now()<s.until)
  requireOk(msg.stage===d.stage)
  if(['read','allowSession'].includes(msg.op)&&['source','target'].includes(d.stage)){
    requireOk(msg.op==='read'||d.stage==='target'&&s.access)
    const source=d.stage==='source'
    const ref=await selectDocument(tab,target,msg,!source,false)
    if(msg.op==='allowSession'){
      s.to=ref
      await bindPermission(s)
      return runDirect(s)
    }
    const data=await inDocument(ref,{op:'read',id:s.id,source,until:s.until})
    const current=await chrome.tabs.get(tab.id)
    requireOk(current.active&&current.url===tab.url&&Date.now()<s.until)
    requireOk(Array.isArray(data)&&data.length&&new TextEncoder().encode(JSON.stringify(data)).length<=30000,'unsupported')
    if(source){
      s.from=ref
      d.source=ref.origin
      d.excerpts=data
      d.stage='target'
    }else{
      s.to=ref
      d.target=ref.origin
      d.fields=data
      d.stage='review'
    }
    return update(s)
  }
  requireOk(msg.op==='apply'&&d.stage==='approve'&&s.to.tab===tab.id&&s.to.origin===d.target&&
    await hashText(tab.url)===s.to.route)
  return applyDirect(s)
}
async function applyDirect(s,mapping){
  const d=s.direct
  // Manual approval must be consumed before any write. Session runs are
  // already marked running and their private planner response stays in memory.
  if(!s.access?.permission){
    d.stage='running'
    await update(s)
  }
  s.steps=d.edits.map(e=>({kind:'fill',label:d.fields[e.field].label}))
  try{
    if(s.access?.permission)await checkPermission(s)
    if(s.from)requireOk(await inDocument(s.from,{op:'check',id:s.id}))
    requireOk((await chrome.tabs.get(s.to.tab)).active)
    const result=await inDocument(s.to,{op:'apply',id:s.id,edits:d.edits})
    s.done=result?.done||0
    requireOk(result?.verified&&s.done===d.edits.length)
    if(s.access?.permission&&mapping)await storeMapping(s,mapping.learned)
    s.phase='finished'
    s.origin=d.target
    s.directResult=true
  }catch{
    if(s.access?.permission)await dropGrants(g=>g.key===s.access.permission)
    s.phase='error'
    s.reason='changed'
  }
  await forgetDirect(s)
  await update(s)
}

// Release the queue during the model call. Only the extension's fixed, same-origin
// planner can return automatic edits. User-supplied proposals stay in manual review.
async function runDirect(s){
  const d=s.direct
  d.stage='running'
  d.excerpts=[]
  d.target=s.to.origin
  if(s.from)d.source=s.from.origin
  await update(s)
  async function snapshot(ref,source){
    await focusBoundTab(ref)
    const data=await inDocument(ref,{op:'read',id:s.id,source,until:s.until})
    requireOk(Array.isArray(data)&&data.length&&new TextEncoder().encode(JSON.stringify(data)).length<=30000,'unsupported')
    return data
  }
  async function stillRunning(){
    const active=await task()
    return active.id===s.id&&active.access?.permission===s.access.permission&&active.direct?.stage==='running'
  }
  async function prepare(){
    const payload=await serial(async()=>{
      if(!await stillRunning())return
      await checkPermission(s)
      const excerpts=s.from?await snapshot(s.from,true):[]
      const fields=await snapshot(s.to,false)
      await checkPermission(s)
      return {goal:d.goal,fields,excerpts}
    })
    if(!payload)return
    const context=await mappingContext(s.to,payload,s.id)
    const cached=await mappedPlan(s,payload,context)
    const plan=cached||await controllerCall(s,'plan',payload)
    await serial(async()=>{
      if(!await stillRunning())return
      if(plan?.reason==='unchanged'){
        await checkPermission(s)
        for(const ref of [s.from,s.to])if(ref)requireOk(await inDocument(ref,{op:'check',id:s.id}),'changed')
        await forgetDirect(s)
        await update({...s,phase:'finished',reason:'unchanged',directResult:true})
        return
      }
      requireOk(plan?.reason==='ready',plan?.reason==='ambiguous'?'ambiguous':'missing')
      d.edits=checkedEdits(payload,plan.edits)
      await bindFields(s,d.edits.map(e=>({label:payload.fields[e.field].label})))
      // Never expose an unreviewed source or the model's proposed values through the public status.
      await focusBoundTab(s.to)
      const mapping=cached?null:{learned:learnMapping(context,d.edits)}
      await applyDirect({...s,direct:{...d,fields:payload.fields}},mapping)
    })
  }
  void prepare().catch(error=>serial(async()=>{
    const active=await task()
    if(active.id===s.id&&active.direct?.stage==='running'){
      await stop(active,['ambiguous','missing'].includes(error.message)?error.message:'changed')
    }
  }))
}
