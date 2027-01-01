import { clean } from './composer'
import { describeRecipe, validRecipe, type Recipe } from './recipes'
import { addSkill, adjacentReviews, insertChoice, catalog, checkGraph, isSource, removeSkill, requireApproval, title, wire, type Block, type Graph, type Skill } from './pipeline'
import { inputKinds } from './inputReport'
import { deleteTrackerNode, restoreTrackerNode, hasReview, isProcessor, resolveChain, retarget, rowStep, setReview, supplierBlocks, supplierLayout, validPath } from './supplier/flow'
import { defaults, type Config, type NodeId, type Link, type NodePositions } from './supplier/types'

import { platform, platforms } from './ranking'

export type Edit = {
  op:'add_review'|'remove_review'|'add_step'|'remove_step'|'move_step'|'limit'|'repair'
    |'set_platform'|'focus_step'|'position'|'connect'|'disconnect'
  target:string
  after?:string
  recipe?:Recipe
}
export type Canvas = {config:Config; graph?:never;positions?:NodePositions}|{graph:Graph; config?:never}
export type ChangeSet = {before:Canvas;after:Canvas;text:string;edits?:Edit[]
  verified?:import('./supplier/verifiedEdits').Proposal;prompt?:string;notice?:'blocked'|'verified'|'unverified'
  requirement?:import('./intent').RevisionRequest; priorIntent?:import('./intent').Intent}
const norm=(value:string)=>clean(value).replace(/[-_–]+/g,' ').replace(/\s+/g,' ').trim()
const aliases:Record<string,string>={
  'gmail drafts':'gmail','gmail draft':'gmail','drafts':'gmail','gmail nhap':'gmail','nhap gmail':'gmail',
  'send email':'send','send mail':'send','gui thu':'send','gui':'send','hop thu':'mail','email':'mail',
  'risk assessment':'risk','risk platform':'risk','rui ro':'risk','ariba contracts':'ariba','sap ariba':'ariba',
  'supplier list':'suppliers','mail inbox':'mail','inbox':'mail','ai extract':'extract','ai summary':'summary',
  'match records':'join','status sheet':'sheet','bo loc':'filter','loc trung':'dedupe','xoa trung':'dedupe',
  'deduplicate':'dedupe','top 3':'top3','oldest first':'oldest','active only':'active','follow up':'waiting',
  'sort a z':'byName','loai trung':'dedupe','thu nhap':'gmail',
}
const label=(text:string)=>norm(text.replace(/^(?:the |a )?(?:node |step |nut |buoc )?| (?:node|step)$/g,''))
export function trackerKey(value:string):NodeId|undefined{
  const key=label(value)
  const blocks=supplierBlocks(defaults,v=>v)
  return (Object.keys(blocks) as NodeId[]).find(k=>k===aliases[key]||norm(k)===key||norm(blocks[k].title)===key)
}

// Only short, explicit imperative commands get immediate execution. Natural language,
// compound requests and questions go to the assistant for a reviewable proposal.
export function directEdit(value:string,tracker:boolean):Edit|undefined{
  const q=norm(value).replace(/^(?:please |hay |vui long )/,'').replace(/[.!]+$/,'')
  const match=q.match(/^(add|insert|attach|enable|them|gan|bat|remove|delete|disable|drop|bo|xoa|go|tat) (.+)$/)
  if(!match||/[?;,]|\b(?:and|or|if|then|not|never|except|unless|va|neu|roi|khong|hay|hoac|tru khi)\b/.test(q))return
  const remove=/^(remove|delete|disable|drop|bo|xoa|go|tat)$/.test(match[1])
  const gate=match[2].match(/^(?:the |a )?(?:(?:skill|ky nang) )?(?:hitl|human in the loop|human (?:review|approval))(?:(?: skill| gate| step))? (?:in |on |at |to |onto |after |from |for |vao |o |tai |sau |khoi |cho )?(.+)$/)
  if(gate){
    const target=label(gate[1])
    if(!target || tracker&&!trackerKey(target))return
    return {op:remove?'remove_review':'add_review',target}
  }
  if(!tracker)return
  const [target,after]=match[2].replace(/^(?:skill|node|step) /,'').split(/ (?:after|sau) /)
  const key=trackerKey(target)
  // Keep the existing "Remove Gmail / Mail inbox" branch commands in supplierQuery.
  // "Delete" and the node menu always remove just the selected task.
  if(key&&!after&&(/^(delete|drop|xoa)$/.test(match[1])||
    match[1]==='remove'&&key!=='mail'&&key!=='gmail'))return {op:'remove_step',target:key}
  if(!key||!isProcessor(key)||after&&!trackerKey(after))return
  return {op:remove?'remove_step':'add_step',target:key,after}
}
export const mentionsReview=(value:string)=>/\b(hitl|human in the loop|human review|human approval)\b/.test(norm(value))

function editTracker(cfg:Config,edit:Edit,vi:boolean){
  const t=(v:string,e:string)=>vi?v:e
  const {op,target,after}=edit
  const labels=supplierBlocks(cfg,t)
  const layout=supplierLayout(cfg)
  if(op==='repair')return {next:{...cfg,wires:layout.standard},text:t('Nối lại các bước theo thứ tự trên Canvas.','Reconnect the visible workflow steps.')}
  if(op==='limit'){
    const limit=Number(target)
    if(!Number.isInteger(limit)||limit<1||limit>100)throw Error(t('Chọn từ 1 đến 100 dòng.','Choose 1–100 rows.'))
    return {next:{...cfg,limit},text:t('Giới hạn số dòng','Limit rows')+' · '+limit}
  }
  const id=trackerKey(target)
  const invalid=t('Hãy chọn đúng tên một bước trên Canvas.','Choose one step by its name on this canvas.')
  if(!id)throw Error(invalid)
  const present=layout.spots.some(n=>n.id===id)
  const name=labels[id].title
  if(op==='add_review'||op==='remove_review'){
    const on=op==='add_review'
    if(!present)throw Error(invalid)
    if(hasReview(cfg,id)===on)throw Error(name+(on?t(' đã có HITL.',' already has HITL.'):t(' chưa có HITL.',' has no HITL to remove.')))
    const next=setReview(cfg,id,on)
    const text=(on?t('Thêm HITL tại ','Add HITL to '):t('Bỏ HITL tại ','Remove HITL from '))+name
    return {next,text}
  }
  if(!['add_step','remove_step','move_step'].includes(op))throw Error(invalid)
  const adding=op==='add_step'
  const remove=op==='remove_step'
  if(adding===present)throw Error(name+(present?t(' đã có trên Canvas.',' is already on the canvas.'):t(' chưa có trên Canvas.',' is not on the canvas.')))
  const missing=cfg.removed?.find(k=>k===id)
  if(remove)return {next:deleteTrackerNode(cfg,id),text:t('Xóa ','Remove ')+name}
  if(adding&&missing&&!after)return {next:restoreTrackerNode(cfg,missing),text:t('Khôi phục ','Restore ')+name}
  let next:Config
  let placement=''
  if(isProcessor(id)){
    if(!validPath(cfg))throw Error(t('Hãy nối lại sơ đồ trước khi chèn bước.','Reconnect this draft before inserting a step.'))
    const chain=resolveChain(cfg).filter(k=>k!==id)
    const anchor=after?trackerKey(after):chain.at(-1)
    if(!anchor||anchor!=='join'&&!chain.includes(anchor))throw Error(t('Chọn vị trí sau Ghép hồ sơ hoặc bộ lọc.','Insert after Match records or a processing step.'))
    chain.splice(chain.indexOf(anchor)+1,0,id)
    placement=t(' sau ',' after ')+labels[anchor].title
    const path:NodeId[]=['join',...chain,'sheet']
    const wires:Link[]=layout.links.filter(([a])=>a!=='join'&&!rowStep(a))
    path.slice(1).forEach((to,i)=>wires.push([path[i],to]))
    next={...cfg,tools:chain.filter(isProcessor),wires}
  }else{
    if(!['mail','gmail','summary','extract'].includes(id)||op==='move_step'||after)throw Error(invalid)
    next=retarget(cfg,id==='summary'?{...cfg,mail:true,mailSummary:adding}:{...cfg,[id]:adding})
  }
  return {next,text:(adding?t('Thêm ','Add '):t('Chuyển ','Move '))+name+placement}
}

function task(graph:Graph,key:string,vi:boolean){
  const exact=graph.nodes.find(n=>n.id===key)
  if(exact)return exact
  const candidates=graph.nodes.filter(n=>[n.id,n.data.skill,title(n)].some(k=>norm(k)===norm(key)))
  if(candidates.length!==1)throw Error(vi?'Hãy chọn chính xác một bước theo tên.':'Name one specific step on this canvas.')
  return candidates[0]
}
export function attachedGate(graph:Graph,n:Block){
  const gates=adjacentReviews(graph,n)
  if(gates.length!==1)return
  const gate=gates[0]
  // Do not remove a shared review on behalf of just one of its inputs or outputs.
  const attached=graph.edges.filter(e=>(n.data.skill==='output'?e.source:e.target)===gate.id)
  return attached.length===1?gate:undefined
}
function editGraph(graph:Graph,edit:Edit,vi:boolean){
  const t=(v:string,e:string)=>vi?v:e
  const {op,target,after}=edit
  if(op==='add_step'||op==='limit'){
    const skill=op==='limit'?'limit':(Object.keys(catalog) as Skill[])
      .find(k=>[norm(k),norm(catalog[k][0])].includes(norm(target)))
    const recipe=edit.recipe
    if(recipe && (!after||skill!=='recipe'||recipe.base||!validRecipe(recipe)||
      graph.nodes.some(n=>n.data.skill==='tableReport'||n.data.text==='@pulse'||n.data.text==='@call-rank')))
      throw Error(t('Chọn luồng văn bản để thêm kỹ năng này.','Use a text workflow for this skill.'))
    if(!skill||['output','operation','context','hitl'].includes(skill)||(skill==='recipe'&&!recipe))
      throw Error(t('Kỹ năng này không thể thêm vào workflow.','This skill cannot be inserted here.'))
    if(op==='limit'&&!/^(?:[1-9]\d?|100)$/.test(target))throw Error(t('Chọn giới hạn 1–100.','Choose a limit from 1 to 100.'))
    const next=recipe?insertChoice(graph,recipe):addSkill(graph,skill,undefined,op==='limit'?target:undefined)
    let placement=''
    if(after){
      const anchor=task(graph,after,vi)
      const edge=graph.edges.filter(e=>e.source===anchor.id)
      if(isSource(skill)||edge.length!==1||anchor.data.skill==='model')
        throw Error(t('Hãy chọn bước có một đầu ra.','Choose a step with one outgoing connection.'))
      const inserted=next.nodes.at(-1)!
      const child=graph.nodes.find(n=>n.id===edge[0].target)!
      inserted.position={...child.position}
      next.nodes=[...graph.nodes.map(n=>n.position.x<child.position.x?n:{...n,position:{...n.position,x:n.position.x+198}}),inserted]
      next.edges=[...graph.edges.filter(e=>e!==edge[0]),wire(anchor.id,inserted.id),wire(inserted.id,child.id)]
      placement=t(' sau ',' after ')+title(anchor)
    }
    return {next,text:t('Thêm ','Add ')+(recipe?recipe.name+' ('+describeRecipe(recipe,vi)+')':catalog[skill][0])+(op==='limit'?' · '+target:'')+placement}
  }
  const node=task(graph,target,vi)
  if(op==='set_platform'){
    if(node.data.skill!=='apify'||!after)throw Error(t('Chọn nguồn Apify.','Select an Apify source.'))
    const value=platform(after)
    if(value==='board' && graph.nodes.some(n=>n.data.text==='@pulse'))
      throw Error(t('Hãy chọn nguồn bài đăng.','Supplier ranking requires a social platform.'))
    return {next:{...graph,nodes:graph.nodes.map(n=>n.id===node.id?{...n,data:{...n.data,text:value}}:n)},
      text:'Apify → '+platforms[value]}
  }
  if(op==='add_review')return {next:requireApproval(graph,node.id),text:t('Thêm HITL tại ','Add HITL to ')+title(node)}
  if(op==='remove_review'){
    const gate=attachedGate(graph,node)
    if(!gate)throw Error(t('Bước này chưa có HITL.','This step has no HITL to remove.'))
    return {next:removeSkill(graph,gate.id),text:t('Bỏ HITL tại ','Remove HITL from ')+title(node)}
  }
  if(op==='remove_step')return {next:removeSkill(graph,node.id),text:t('Xóa ','Remove ')+title(node)}
  throw Error(t('Không thể thay đổi riêng bước này.','This step cannot be changed in isolation.'))
}

function arrange(canvas:Canvas,edit:Edit,vi:boolean):{canvas:Canvas;text:string}{
  const invalid=()=>Error(vi?'Kiểm tra lại bước và đường nối.':'Check the target step and connection.')
  const layout=canvas.config?supplierLayout(canvas.config):undefined
  const find=(value:string)=>{
    if(canvas.graph){
      const n=task(canvas.graph,value,vi)
      return {id:n.id,label:title(n),point:n.position}
    }
    const step=layout!.spots.find(s=>s.id===trackerKey(value))
    if(!step)throw invalid()
    return {id:step.id,label:supplierBlocks(canvas.config,(v,e)=>vi?v:e)[step.id].title,
      point:canvas.positions?.[step.id]??step.position}
  }
  const source=find(edit.target)
  if(edit.op==='focus_step')return {canvas,text:source.label}
  if(edit.op==='position'){
    const direction=edit.after
    if(!direction||!['left','right','up','down'].includes(direction))throw invalid()
    const position={x:source.point.x+(direction==='left'?-100:direction==='right'?100:0),
      y:source.point.y+(direction==='up'?-100:direction==='down'?100:0)}
    const text=(vi?'Di chuyển ':'Move ')+source.label+' · '+(vi?({left:'trái',right:'phải',up:'lên',down:'xuống'} as Record<string,string>)[direction]:direction)
    if(canvas.graph)return {canvas:{graph:{...canvas.graph,nodes:canvas.graph.nodes.map(n=>n.id===source.id?{...n,position}:n)}},text}
    return {canvas:{...canvas,positions:{...canvas.positions,[source.id]:position}},text}
  }
  const dest=find(edit.after??'')
  const a=source.id,b=dest.id
  const remove=edit.op==='disconnect'
  if(!['connect','disconnect'].includes(edit.op)||a===b)throw invalid()
  const text=(remove?(vi?'Ngắt ':'Disconnect '):(vi?'Nối ':'Connect '))+source.label+' → '+dest.label
  if(canvas.graph){
    const {nodes,edges}=canvas.graph
    const kept=edges.filter(e=>e.source!==a||e.target!==b)
    if((kept.length<edges.length)!==remove)throw invalid()
    if(!remove)kept.push(wire(a,b))
    return {canvas:{graph:{nodes,edges:kept}},text}
  }
  const kept=layout!.links.filter(([x,y])=>x!==a||y!==b)
  if((kept.length<layout!.links.length)!==remove)throw invalid()
  if(!remove){
    const link=layout!.standard.find(([x,y])=>x===a&&y===b)
    if(!link)throw invalid()
    kept.push(link)
  }
  return {canvas:{...canvas,config:{...canvas.config,wires:kept}},text}
}

// Pure, all-or-nothing compilation. Never call a workflow, outbox or approval API from an edit.
export function compileEdits(before:Canvas,edits:Edit[],vi:boolean):ChangeSet{
  if(!edits.length||edits.length>6)throw Error('Use 1–6 changes at a time.')
  // A Tracker has one fixed filter. A general graph can have distinct insertion points.
  const limits=new Map<string,string>()
  edits=edits.filter(edit=>{
    if(edit.op!=='limit')return true
    const anchor=before.config?'filter':edit.after?task(before.graph,edit.after,vi).id:''
    if(!limits.has(anchor)){
      limits.set(anchor,edit.target)
      return true
    }
    if(limits.get(anchor)!==edit.target)
      throw Error(vi?'Hãy chọn một giới hạn cho mỗi bước.':'Choose one row limit per step.')
    return false
  })
  let after=before
  const lines:string[]=[]
  for(const edit of edits){
    if(['focus_step','connect','disconnect','position'].includes(edit.op)){
      const result=arrange(after,edit,vi)
      after=result.canvas
      lines.push(result.text)
    }else if(after.config){
      const result=editTracker(after.config,edit,vi)
      const positions=after.positions?{...after.positions}:undefined
      const removed=edit.op==='remove_step'&&trackerKey(edit.target)
      if(positions&&removed)delete positions[removed]
      after={...after,config:result.next,...(positions?{positions}:{})}
      lines.push(result.text)
    }else{
      const result=editGraph(after.graph,edit,vi)
      after={graph:result.next}
      lines.push(result.text)
    }
  }
  const deleting=edits.some(e=>e.op==='remove_step'||e.op==='disconnect')||
    edits.every(e=>e.op==='position'||e.op==='focus_step')
  if(after.graph&&!deleting){
    if(after.graph.nodes.some(n=>n.data.skill==='tableReport'))inputKinds(after.graph)
    else checkGraph(after.graph)
  }
  if(after.config&&!deleting&&!after.config.removed?.length&&!validPath(after.config))throw Error(vi?'Cần sửa đường nối trước.':'Repair disconnected steps first.')
  return {before,after,text:lines.join(' · '),edits}
}
