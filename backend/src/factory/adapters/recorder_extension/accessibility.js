// Only a target selected in the toolbar can opt into this path. Keep node IDs and
// raw AX responses inside the worker. No page or planner supplies a CDP command.
async function accessibleAction(ref,message){
  const target={tabId:ref.tab}
  const send=(method,params={})=>chrome.debugger.sendCommand(target,method,params)
  const bound=async()=>{
    const tab=await chrome.tabs.get(ref.tab)
    requireOk(tab.active&&await hashText(tab.url)===ref.route&&
      await callDocument(ref,{op:'bound'}),'changed')
  }
  const applying=message.op==='apply'
  const probe=await callDocument(ref,{...message,op:'candidates',applying})
  requireOk(probe,'changed')
  await bound()
  await chrome.debugger.attach(target,'1.3')
  let done=0
  try{
    await bound()
    const {root}=await send('DOM.getDocument',{depth:0})
    const {nodeIds}=await send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:probe.selector})
    requireOk(nodeIds.length===probe.count,'changed')
    const labels=await Promise.all(probe.indices.map(async index=>{
      const point=probe.points[index]
      const ref=point?{backendNodeId:(await send('DOM.getNodeForLocation',point)).backendNodeId}:{nodeId:nodeIds[index]}
      const {nodes}=await send('Accessibility.getPartialAXTree',{...ref,fetchRelatives:false})
      const item=nodes[0]
      if(!item||item.ignored||!['textbox','searchbox','combobox','spinbutton'].includes(item.role?.value))return null
      if(item.properties?.some(p=>['disabled','readonly'].includes(p.name)&&p.value?.value))return null
      return {index,name:item.name?.value||''}
    }))
    await bound()
    requireOk(await callDocument(ref,{op:'names',labels,id:message.id}),'changed')
    if(!applying)return await callDocument(ref,{...message,enhanced:true})
    // Focus/selection and the exact element are checked in the isolated document.
    // Only a verified edit can reach insertText. Never retry a partial write.
    for(const edit of message.edits){
      await bound()
      const current=(await session.get('task')).task
      requireOk(current?.id===message.id&&current.to?.doc===ref.doc&&Date.now()<current.until,'changed')
      await checkPermission(current)
      if(current.from)requireOk(await callDocument(current.from,{op:'check',id:current.id}),'changed')
      const action=await callDocument(ref,{...message,op:'prepare',edit})
      requireOk(action==='input'||action==='dom','changed')
      if(action==='input'){
        requireOk(await callDocument(ref,{...message,op:'focusedInput',edit}),'changed')
        await send('Input.insertText',{text:edit.value})
      }
      requireOk(await callDocument(ref,{...message,op:'confirm',edit}),'changed')
      done++
    }
    return {done,verified:true}
  }catch(error){
    if(applying)return {done,verified:false}
    throw error
  }finally{
    await chrome.debugger.detach(target).catch(()=>{})
  }
}
