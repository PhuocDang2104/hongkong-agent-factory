// A mapping is an optimization on a verified session grant, never permission.
// Keep only fingerprints and field/column indices. Resolve values afresh per run.
async function mappingContext(ref,{goal,fields,excerpts},id){
  if(new Set(fields.map(f=>JSON.stringify([f.line,f.label]))).size!==fields.length)return
  const surface=await callDocument(ref,{op:'shape',id})
  if(!surface)return
  const schema=await hashText(JSON.stringify([surface,fields.map(f=>[f.line,f.label,f.options])]))
  if(!excerpts.length){
    // An exact instruction can refill a cleared form. Do not memorize the text.
    if(fields.some(f=>f.line||f.current))return
    return {schema,goal}
  }
  // Only flat, unambiguous records are safe to re-bind without interpretation.
  // Free prose, conditions and multiple records go through the planner again.
  if(/\b(if|unless|when|except|only if|otherwise)\b|nếu|trừ khi|khi nào|điều kiện/iu.test(goal))return
  const pairs=excerpts.flatMap((text,i)=>text.split(/\s+[·|]\s+/u).map(part=>{
    const match=/^([^:=|·]{1,80}?)\s*[:=]\s*([^:=|·]{1,160})$/u.exec(part)
    return match&&{column:match[1].trim(),value:match[2].trim(),evidence:i+1}
  }))
  if(!pairs.length||pairs.some(p=>!p?.value||!p.column)||pairs.length>24)return
  const keys=pairs.map(p=>p.column.toLowerCase())
  if(new Set(keys).size!==keys.length)return
  return {schema:await hashText(JSON.stringify([schema,keys])),pairs}
}

function learnMapping(context,edits){
  if(!context)return
  const slots=[]
  const used=new Set()
  for(const {field,key,value,evidence} of edits){
    if(context.pairs){
      const matches=context.pairs.flatMap((p,i)=>p.value===value&&p.evidence===evidence?[i]:[])
      if(matches.length!==1)return
      const keys=key?context.pairs.flatMap((p,i)=>p.value===key?[i]:[]):[]
      if(key&&keys.length!==1)return
      used.add(matches[0])
      if(key)used.add(keys[0])
      slots.push({field,column:matches[0],rowKey:keys[0]??null})
    }else{
      const offset=context.goal.indexOf(value)
      if(evidence||offset<0||offset!==context.goal.lastIndexOf(value))return
      slots.push({field,offset,length:value.length})
    }
  }
  if(context.pairs&&used.size!==context.pairs.length)return
  return {schema:context.schema,slots}
}

async function mappedPlan(s,payload,context){
  if(!context)return
  const grant=(await grants()).find(g=>g.key===s.access.permission&&sameProgram(s,g))
  const mapping=grant?.mapping
  if(mapping?.schema!==context.schema)return
  const edits=[]
  for(const slot of mapping.slots){
    const source=context.pairs?.[slot.column]
    const value=source?.value??context.goal?.slice(slot.offset,slot.offset+slot.length)
    const key=context.pairs?.[slot.rowKey]?.value||''
    let field=slot.field
    if(key){
      // Re-select the row from the new identifier, never the previous line number.
      const label=payload.fields[slot.field].label
      const rows=payload.fields.flatMap((f,i)=>f.label===label&&f.row.includes(key)?[i]:[])
      if(rows.length!==1)return
      field=rows[0]
    }
    const target=payload.fields[field]
    if(!value||!target||target.options.length&&!target.options.includes(value))return
    if(value!==target.current)edits.push({field,key,value,evidence:source?.evidence||0})
  }
  return {reason:edits.length?'ready':'unchanged',edits}
}

async function storeMapping(s,mapping){
  const all=await grants()
  const grant=all.find(g=>g.key===s.access.permission&&sameProgram(s,g))
  if(!grant)return
  if(mapping)grant.mapping=mapping
  else delete grant.mapping
  await session.set({permissions:all})
}
