import {hasReview, setReview, supplierLayout} from './flow'
import type {CanvasId, Config, Link, NodeId, NodePositions, ReviewId} from './types'

export const reviewId = (step:NodeId):ReviewId => `hitl-${step}`
export const isReview = (id:CanvasId):id is ReviewId => id.startsWith('hitl-')
export const isLoose = (id:string) => id.startsWith('hitl-free-')
type Point = {x:number;y:number}
type Spot = {
  id:CanvasId; step?:NodeId; position:Point; order:number; pill:boolean
  inputs:string[]; output:boolean
}
type Path = {
  id:string; source:CanvasId; target:CanvasId; handle:string
  link?:Link; review?:NodeId
}

export function freePosition(spots:Spot[],point?:Point) {
  const x=point?.x ?? Math.max(0,...spots.map(s=>s.position.x))/2
  let y=point?.y ?? 0
  while(spots.some(s=>Math.abs(s.position.x-x)<148&&Math.abs(s.position.y-y)<147)) y+=171
  return {x,y}
}

// Keep the tracker's execution contract separate from its visible wiring.
// Reviews run after a task, except the final consent which precedes Send.
export function reviewLayout(config:Config,positions:NodePositions={},stacked=false) {
  const base=supplierLayout(config,stacked)
  const checks=new Set(base.spots.filter(s=>hasReview(config,s.id)).map(s=>s.id))
  const slots=new Set(base.spots.filter(s=>checks.has(s.id)&&s.id!=='send').map(s=>s.order))
  const spots:Spot[]=[]
  const paths:Path[]=[]
  const gap=stacked?105:175
  const offset=(p:Point,n:number)=>stacked?{x:p.x,y:p.y+n*gap}:{x:p.x+n*gap,y:p.y}
  for(const s of base.spots){
    const {id,order,pill}=s
    const shift=[...slots].filter(k=>k<order).length
    const before=id==='send'&&checks.has(id)
    const position=(!stacked && positions[id])||offset(s.position,shift+Number(before))
    const inputs=base.standard.filter(([,b])=>b===id).map(([a])=>a)
    if(id==='join')for(const [a,b] of base.links)if(b===id&&!inputs.includes(a))inputs.push(a)
    spots.push({id,position,order,pill,inputs:before?['review']:inputs,output:s.output||checks.has(id)&&!before})
    if(!checks.has(id))continue
    const key=reviewId(id)
    spots.push({id:key,step:id,position:(!stacked&&positions[key])||offset(s.position,shift+Number(!before)),
      order,pill,inputs:before?inputs:['review'],output:before||s.output})
    paths.push({id:'review-'+id,source:before?key:id,target:before?id:key,handle:'review',review:id})
  }
  // Old projects can have custom positions for every task but no positions
  // for the newly exposed reviews. Never cover or move a hand-placed task.
  if(!stacked)for(const spot of spots){
    if(spot.step&&!positions[spot.id])
      spot.position=freePosition(spots.filter(s=>s!==spot),spot.position)
  }
  const loose=(Object.keys(positions) as CanvasId[]).filter(isLoose)
  for(const id of loose){
    const position=stacked?{x:base.spots.find(s=>s.pill)?.position.x??0,
      y:Math.max(0,...spots.map(s=>s.position.y))+gap}:positions[id]!
    spots.push({id,position,order:spots.length,pill:stacked,inputs:['review'],output:true})
  }
  for(const link of base.links){
    const [a,b]=link
    paths.push({id:a+'-'+b,source:checks.has(a)?reviewId(a):a,
      target:b==='send'&&checks.has(b)?reviewId(b):b,link,
      handle:b==='join'?a:base.standard.find(([,dest])=>dest===b)?.[0]??a})
  }
  return {...base,spots,paths,loose,checks}
}

// A loose tile is only a position, so adding one cannot enable approval or
// rewrite any existing link. Undo restores both the layout and the check.
export function newReview(positions:NodePositions) {
  for(let i=0;i<17;i++){
    const id:ReviewId=`hitl-free-${i}`
    if(!positions[id])return id
  }
}

export function moveReview(config:Config,positions:NodePositions,spot:Spot,to:NodeId|'loose'|'remove'){
  if(!isReview(spot.id)||to===spot.step)return
  const layout={...positions}
  delete layout[spot.id]
  let next=spot.step?setReview(config,spot.step,false):config
  if(to==='loose'){
    const id=newReview(layout)
    if(!id||!spot.step)return
    // Unplugging a review must not create a direct route past it.
    const wires=supplierLayout(config).links.filter(([a,b])=>spot.step==='send'?b!=='send':a!==spot.step)
    next={...next,wires}
    layout[id]=freePosition(reviewLayout(next,layout).spots,spot.position)
  }else if(to!=='remove'){
    if(hasReview(next,to)||!supplierLayout(next).spots.some(s=>s.id===to))return
    next=setReview(next,to,true)
  }
  return {config:next,positions:layout}
}
