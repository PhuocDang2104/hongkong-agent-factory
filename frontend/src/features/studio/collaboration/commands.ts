import {directEdit, trackerKey, type Edit, type Canvas, type ChangeSet} from '../canvasEdits'
import {clean} from '../composer'
import {title} from '../pipeline'
import {supplierLayout, supplierBlocks} from '../supplier/flow'
import {maskLocal} from '../supplier/privacy'
import type {CursorCue} from './Pointer'

export function structure(canvas:Canvas,vi:boolean){
  if(canvas.config){
    const layout=supplierLayout(canvas.config)
    const labels=supplierBlocks(canvas.config,(v,e)=>vi?v:e)
    return {nodes:layout.spots.map(({id})=>({id:id as string,name:labels[id].title,skill:id as string})),
      links:layout.links.map(([a,b])=>[a,b] as string[])}
  }
  return {nodes:canvas.graph.nodes.map(n=>({id:n.id,name:title(n),skill:n.data.skill as string})),
    links:canvas.graph.edges.map(e=>[e.source,e.target])}
}

export function identify(canvas:Canvas,value:string){
  const key=clean(value)
  const found=structure(canvas,false).nodes.filter(n=>[n.name,n.id,n.skill].some(k=>clean(k)===key)
    ||(canvas.config&&n.id===trackerKey(value)))
  return found.length===1?found[0].id:undefined
}

export function observedChange(before:Canvas,after:Canvas){
  const a=structure(before,false),b=structure(after,false)
  const difference=(now:typeof a,old:typeof a)=>({
    steps:now.nodes.filter(n=>!old.nodes.some(m=>m.id===n.id)).map(n=>maskLocal(n.id)),
    wires:now.links.filter(([x,y])=>!old.links.some(([s,t])=>x===s&&y===t))
  })
  const added=difference(b,a),removed=difference(a,b)
  if(![added,removed].some(d=>d.steps.length||d.wires.length))return
  return maskLocal(JSON.stringify({added,removed})).slice(0,480)
}

export const refersHere=(q:string)=>/\b(this (?:one|node|step|block)|(?:node|buoc|nut|khoi) nay)\b/.test(clean(q))

// Only parse complete, unambiguous imperatives here. Leave other utterances to the model.
export function quickPlan(canvas:Canvas,prompt:string,focus:string):Edit[]|undefined{
  const q=clean(prompt).replace(/[.!]+$/,'').replace(/^(?:please |hay |vui long )/,'')
  if(!q||/[?;]|\b(if|or|not|instead|except|unless|neu|khong|hoac|tru khi)\b/.test(q))return
  const commands=q.split(/(?:,? (?:and then|then|and|va|roi|sau do) )/)
  const plan:Edit[]=[]
  for(const part of commands){
    if(refersHere(part)&&!focus)return
    const phrase=part.replace(/\b(this (?:one|node|step|block)|(?:node|buoc|nut|khoi) nay)\b/g,()=>focus)
      .replace(/\bh i t l\b/g,'hitl')
      .replace(/^(add|insert|them) (?:a |buoc )?(deduplication|deduplicate|loc trung|loai trung)(?: step)? /,'$1 deduplicate ')
    const edit=directEdit(phrase,!!canvas.config)
    if(edit&& (canvas.config||identify(canvas,edit.target))){
      plan.push(edit)
      continue
    }
    const match=phrase.match(/^(?:show me|point to|highlight|find|chi vao|tim|chi cho toi) (.+)$/)
    const move=phrase.match(/^(?:move|shift|di chuyen|keo) (.+?) (?:to the |sang |len |xuong )?(left|right|up|down|trai|phai|len|xuong)$/)
    const link=phrase.match(/^(connect|disconnect|noi|ngat) (.+?) (?:to|from|voi|den|toi) (.+)$/)
    const insert=phrase.match(/^(?:add|them|insert) (.+?) (?:after|sau) (.+)$/)
    if(!canvas.config&&insert&&identify(canvas,insert[2])){
      plan.push({op:'add_step',target:insert[1],after:insert[2]})
      continue
    }
    const target=identify(canvas,match?.[1]??move?.[1]??link?.[2]??'')
    if(!target)return
    if(match)plan.push({op:'focus_step',target})
    else if(move)plan.push({op:'position',target,after:({trai:'left',phai:'right',len:'up',xuong:'down'} as Record<string,string>)[move[2]]??move[2]})
    else if(link&&identify(canvas,link[3]))plan.push({op:/disconnect|ngat/.test(link[1])?'disconnect':'connect',target,after:link[3]})
    else return
  }
  return plan
}

export const verbalConfirmation=(prompt:string)=>
  /^(yes|ok|okay|apply|apply changes|do it|dong y|ap dung|duoc|co)[.!]*$/.test(clean(prompt))

export function needsConfirmation(edits:Edit[],prompt:string,explicitApply=false){
  if(explicitApply||edits.some(e=>e.op==='limit'))return edits.some(e=>e.op!=='focus_step')
  return edits.some(e=>!!e.recipe||['remove_step','remove_review','disconnect','repair'].includes(e.op))||
    !/^(?:please |hay |vui long )?(?:add|enable|attach|insert|move|shift|connect|limit|them|bat|gan|di chuyen|keo|noi|gioi han)\b/.test(clean(prompt))||
    /\?|\b(if|unless|except|not|never|should|neu|khong|dung|tru khi)\b/.test(clean(prompt))
}

export function preview(change:ChangeSet,vi:boolean){
  const {before,after,edits=[]}=change
  const old=structure(before,vi),next=structure(after,vi)
  const added=next.nodes.filter(n=>!old.nodes.some(m=>m.id===n.id)&&n.skill!=='hitl')
  const reviews=next.nodes.filter(n=>n.skill==='hitl'&&!old.nodes.some(m=>m.id===n.id))
  const removedReviews=old.nodes.filter(n=>n.skill==='hitl'&&!next.nodes.some(m=>m.id===n.id))
  const frames:CursorCue[]=[]
  let last:string|undefined
  edits.forEach(({op,target,after:anchor},i)=>{
    const step=edits.length>1?(i+1)+'/'+edits.length:undefined
    const label=change.text.split(' · ')[i]??change.text
    const id=identify(before,target)??identify(after,target)
    const dest=anchor?identify(after,anchor)??identify(before,anchor):undefined
    if(op==='add_step'||op==='add_review'||(op==='limit'&&after.graph)){
      const review=op==='add_review'
      const node=review?reviews.shift():added.shift()
      const from=node?next.links.find(([,b])=>b===node.id)?.[0]:undefined
      const to=node?next.links.find(([a])=>a===node.id)?.[1]:undefined
      frames.push({state:'point',target:'$add',label:vi?'Thêm kỹ năng':'Add skill',step})
      frames.push({state:'drag',target:review?id:from??to??dest,from,to,label,ghost:review?'HITL':node?.name??target,step})
      last=node?.id??id
    }else if(op==='connect'||op==='disconnect'){
      frames.push({state:'point',target:id,label,step},{state:'drag',target:dest,from:id,to:dest,label,step})
      last=dest
    }else{
      last=op==='limit'?'filter':id
      const removed=op==='remove_review'?(before.config?'hitl-'+id:removedReviews.shift()?.id):undefined
      frames.push({state:'point',label,target:removed??last,step})
    }
  })
  return {frames,last}
}
