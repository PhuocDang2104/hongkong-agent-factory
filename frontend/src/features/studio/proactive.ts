import { compileEdits, trackerKey, type Canvas, type Edit } from './canvasEdits'
import { inputKinds } from './inputReport'
import { adjacentReviews, checkGraph } from './pipeline'
import { hasReview, validPath } from './supplier/flow'
import type { Tracker } from './supplier/types'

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

// Positions, editable text, rows and recipes are not part of an observation.
export function reviewKey(canvas:Canvas){
  if(canvas.config)return JSON.stringify({...canvas.config,owner:undefined})
  return JSON.stringify([
    canvas.graph.nodes.map(n=>[n.id,n.data.skill,n.data.label]),
    canvas.graph.edges.map(e=>[e.source,e.target]),
  ])
}

// Do not offer to put back a checkpoint or transform the user just removed.
function wasPresent(before:Canvas,edit:Edit){
  if(before.config){
    const id=trackerKey(edit.target)
    return edit.op==='add_review'?id&&hasReview(before.config,id):before.config.tools?.includes('dedupe')
  }
  const {graph}=before
  if(edit.op==='add_step')return graph.nodes.some(n=>n.data.skill==='unique')
  const task=graph.nodes.find(n=>n.id===edit.target)
  return task&&adjacentReviews(graph,task).length>0
}

export function recommend(canvas:Canvas,vi:boolean,phase?:Tracker['phase'],
  proposal?:{edits?:Edit[];reason?:string},previous?:Canvas){
  const reason=proposal?.reason?.trim()
  if(!reason||reason.length>240||proposal?.edits?.length!==1||!reviewable(canvas,phase))return
  const [edit]=proposal.edits
  if(edit.after||edit.recipe)return
  if(edit.op==='add_review'){
    if(canvas.graph&&!canvas.graph.nodes.some(n=>n.id===edit.target))return
  }else if(edit.op==='add_step'){
    if(edit.target!==(canvas.config?'dedupe':'unique'))return
    if(canvas.graph?.nodes.some(n=>n.data.skill==='unique'||n.data.skill==='tableReport'))return
  }else return
  if(previous&&wasPresent(previous,edit))return
  try{return {change:compileEdits(canvas,[edit],vi),reason}}
  catch{return}
}
