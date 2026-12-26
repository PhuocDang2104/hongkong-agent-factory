// One-off tasks never enter the recipe library.
function directStart(s,owner,controller,{goal,single}){
  requireOk(!active(s)&&s.phase!=='review','busy')
  requireOk(short(goal,3000)&&goal.trim()&&typeof single==='boolean','invalid')
  return update({...idle(),id:crypto.randomUUID(),owner,controller,phase:'direct',until:Date.now()+300000,
    direct:{stage:single?'target':'source',goal,excerpts:[],fields:[],edits:[]}})
}
async function inDocument(ref,message){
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
}
function literal(text,value){
  const escape=value.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')
  return new RegExp('(?<![\\p{L}\\p{N}_])'+escape+'(?![\\p{L}\\p{N}_])','iu').test(text)
}
function directProposal(s,request){
  requireOk(s.phase==='direct'&&request.id===s.id&&s.direct.stage==='review')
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
      literal(text,value)&&value!==f.current&&(!f.options.length||f.options.includes(value)))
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
  return {id:s.id,phase:'direct',stage:d.stage,goal:d.goal,current:target.origin,source:d.source,
    destination:d.target,reason,changes:d.edits.map(({field,value,key})=>{
      const f=d.fields[field]
      return {label:f.label,key,current:f.current,value}
    })}
}
async function directAction(s,tab,target,msg){
  const d=s.direct
  requireOk(!directPopup(s,tab,target).reason&&Date.now()<s.until)
  requireOk(msg.stage===d.stage)
  if(msg.op==='read'&&['source','target'].includes(d.stage)){
    const source=d.stage==='source'
    const [injected]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['direct.js']})
    requireOk(injected?.documentId,'restricted')
    const ref={tab:tab.id,doc:injected.documentId}
    const data=await inDocument(ref,{op:'read',id:s.id,source,until:s.until})
    const current=await chrome.tabs.get(tab.id)
    requireOk(current.active&&current.url===tab.url&&Date.now()<s.until)
    requireOk(Array.isArray(data)&&data.length&&new TextEncoder().encode(JSON.stringify(data)).length<=30000,'unsupported')
    if(source){
      s.from=ref
      d.source=target.origin
      d.excerpts=data
      d.stage='target'
    }else{
      s.to=ref
      d.target=target.origin
      d.fields=data
      d.stage='review'
    }
    return update(s)
  }
  requireOk(msg.op==='apply'&&d.stage==='approve'&&s.to.tab===tab.id&&target.origin===d.target)
  // Consume approval before touching the DOM, including on worker restart or popup close.
  d.stage='running'
  await update(s)
  s.steps=d.edits.map(e=>({kind:'fill',label:d.fields[e.field].label}))
  try{
    if(s.from)requireOk(await inDocument(s.from,{op:'check',id:s.id}))
    requireOk((await chrome.tabs.get(s.to.tab)).active)
    const result=await inDocument(s.to,{op:'apply',id:s.id,edits:d.edits})
    s.done=result?.done||0
    requireOk(result?.verified&&s.done===d.edits.length)
    s.phase='finished'
    s.origin=d.target
    s.directResult=true
  }catch{
    s.phase='error'
    s.reason='changed'
  }
  await forgetDirect(s)
  await update(s)
}
