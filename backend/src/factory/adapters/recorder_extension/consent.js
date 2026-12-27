// Session consent lives in the trusted extension, separate from transient runs.
// A new authorization replaces only the same agent on the same Studio tab.
// Do not retain full URLs, excerpts, field values, goals, titles or raw account names.
const grants=async()=>(await session.get('permissions')).permissions||[]
const usesTab=(g,id)=>g.from?.tab===id||g.to?.tab===id
// A direct instruction uses its own digest and can never borrow a saved workflow's grant.
const program=s=>s.flow||s.access
const sameProgram=(s,g)=>g.controller===s.controller&&g.owner===s.owner&&g.scope===s.scope&&
  g.account===s.account&&g.agent===program(s).agent&&g.digest===program(s).digest
async function dropGrants(remove){
  const all=await grants(),keep=all.filter(g=>!remove(g))
  if(keep.length!==all.length)await session.set({permissions:keep})
}
async function checkBound(ref,s){
  const tab=await chrome.tabs.get(ref.tab)
  requireOk(!targetInfo(tab,s).reason&&await hashText(tab.url)===ref.route&&
    await inDocument(ref,{op:'bound'}),'restricted')
}
async function bindPermission(s){
  const f=program(s)
  requireOk(f.tabs.every(role=>role==='source'?s.from:role==='target'&&s.to))
  for(const ref of [s.from,s.to])if(ref)await checkBound(ref,s)
  const next={key:crypto.randomUUID(),controller:s.controller,owner:s.owner,scope:s.scope,account:s.account,
    agent:f.agent,digest:f.digest,from:s.from,to:s.to}
  const others=(await grants()).filter(g=>!sameProgram(s,g))
  await session.set({permissions:[...others.slice(-31),next]})
  f.permission=next.key
}
async function reusePermission(s){
  const grant=(await grants()).find(g=>sameProgram(s,g))
  if(!grant)return false
  try{
    for(const ref of [grant.from,grant.to])if(ref)await checkBound(ref,s)
    if(program(s).record)await recording(s)
    Object.assign(s,{from:grant.from,to:grant.to})
    program(s).permission=grant.key
    if(s.flow)s.flow.stage='working'
    return true
  }catch{
    await dropGrants(g=>g.key===grant.key)
    return false
  }
}
async function checkPermission(s){
  const f=program(s)
  if(!f.permission)return
  const grant=(await grants()).find(g=>g.key===f.permission&&sameProgram(s,g))
  requireOk(grant,'restricted')
  for(const role of ['from','to']){
    const ref=s[role]
    requireOk(ref?.doc===grant[role]?.doc&&ref?.tab===grant[role]?.tab,'restricted')
    if(ref)await checkBound(ref,s)
  }
}
// Lock future writes to the initial set of columns, independent of row and values.
// A subset is allowed when the new message omits a value. Never expand silently.
async function bindFields(s,changes=s.flow.changes){
  const all=await grants()
  const grant=all.find(g=>g.key===program(s).permission&&sameProgram(s,g))
  requireOk(grant,'restricted')
  const group=s.flow?.group||''
  const fields=await Promise.all(changes.map(({kind,label})=>hashText(JSON.stringify([kind||'edit',group,label]))))
  if(grant.fields)requireOk(fields.every(key=>grant.fields.includes(key)),'changed')
  else{
    grant.fields=[...new Set(fields)]
    await session.set({permissions:all})
  }
}
async function reviewOrRun(s){
  if(!s.flow.permission){
    await tell(s,s.to,'review')
    await update(s)
    return
  }
  await checkPermission(s)
  await bindFields(s)
  await applyReviewed(s,await chrome.tabs.get(s.to.tab))
}
