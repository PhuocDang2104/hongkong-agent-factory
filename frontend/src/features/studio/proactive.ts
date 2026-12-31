import { compileEdits, type Canvas, type Edit } from './canvasEdits'
import { inputKinds } from './inputReport'
import { checkGraph } from './pipeline'
import { isProcessor, validPath } from './supplier/flow'
import { effects, sameEffect, transitions, type Intent } from './intent'
import type { NodeId, Tracker } from './supplier/types'

// The observer may decline. Validation can withhold a proposal, never invent one.
export function reviewable(canvas:Canvas,phase?:Tracker['phase']){
  if(canvas.config)return !(phase&&['checkpoint','review','drafts'].includes(phase)) &&
    !canvas.config.removed?.length && validPath(canvas.config)
  if(canvas.graph.nodes.some(n=>n.data.skill==='tableStep'))return false
  try{
    if(canvas.graph.nodes.some(n=>n.data.skill==='tableReport'))inputKinds(canvas.graph)
    else checkGraph(canvas.graph)
    return true
  }catch{return false}
}

// Only operator names may contribute to this key. Positions and rule literals never do.
export function reviewKey(canvas:Canvas){
  if(canvas.config)return JSON.stringify({...canvas.config,owner:undefined})
  return JSON.stringify([
    canvas.graph.nodes.map(n=>[n.id,n.data.skill,n.data.label,n.data.recipe?.steps.map(s=>s.op)]),
    canvas.graph.edges.map(e=>[e.source,e.target]),
  ])
}

export function recommend(canvas:Canvas,vi:boolean,phase?:Tracker['phase'],
  proposal?:{edits?:Edit[];clarification?:Edit;reason?:string},previous?:Canvas,intent?:Intent){
  const reason=proposal?.reason?.trim()
  if(!reason||reason.length>240||!reviewable(canvas,phase))return
  const edits=proposal?.clarification?[proposal.clarification]:proposal?.edits
  if(edits?.length!==1||proposal?.clarification&&proposal.edits)return
  const [edit]=edits
  if(edit.recipe)return
  if(edit.op==='add_review'){
    if(edit.after||canvas.graph&&!canvas.graph.nodes.some(n=>n.id===edit.target))return
  }else if(edit.op==='add_step'){
    if(canvas.config){
      if(edit.after||!isProcessor(edit.target as NodeId))return
    }else{
      if(!['unique','extract','parse'].includes(edit.target))return
      if(canvas.graph.nodes.some(n=>n.data.skill==='tableReport'||n.data.text?.startsWith('@')))return
      if(edit.after&&!canvas.graph.edges.some(e=>e.source===edit.after&&
        canvas.graph.nodes.some(n=>n.id===e.target&&n.data.skill==='output')))return
    }
  }else return
  try{
    const change=compileEdits(canvas,[edit],vi)
    const {added,removed}=transitions(effects(canvas),effects(change.after))
    if(added.length!==1||removed.length||!reviewable(change.after,phase))return
    const effect=added[0]
    const status=intent?.choices?.find(c=>sameEffect(c,effect))?.status
    if(status==='waived'||intent?.dismissed?.some(c=>sameEffect(c,effect)))return
    const ask=status==='uncertain'
    if(ask!==!!proposal?.clarification||(!ask&&previous&&effects(previous).some(e=>sameEffect(e,effect))))return
    return {change,reason,effect,ask}
  }
  catch{return}
}
