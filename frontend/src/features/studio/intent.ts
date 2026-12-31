import type { Canvas } from './canvasEdits'
import type { Revision, Session } from './factory'
import { hasReview, supplierLayout } from './supplier/flow'

export type Effect = {skill:string; anchor:string}
export type RevisionRequest=Effect & {field:string;detail:string;status:'required'|'waived'|'replace'}
export type Intent = {
  decisions?:Record<string,{status:string;detail:string;revised?:boolean}>
  choices?:Array<Effect & {status:'required'|'waived'|'uncertain'}>
  dismissed?:Effect[]
  observed?:Effect[]
}
const key=(e:Effect)=>JSON.stringify([e.skill,e.anchor])
export const sameEffect=(a:Effect,b:Effect)=>key(a)===key(b)

// Carry operator identifiers only. Never copy form inputs, rule values, or row data into intent.
export function effects(canvas:Canvas):Effect[]{
  const present=new Map<string,Effect>()
  const add=(skill:string,anchor='')=>{
    const e={skill,anchor}
    present.set(key(e),e)
  }
  if(canvas.config){
    for(const {id} of supplierLayout(canvas.config).spots){
      add(id)
      if(hasReview(canvas.config,id))add('hitl',id)
    }
  }else{
    const {nodes,edges}=canvas.graph
    // A transform on just one input branch is scoped to that branch. Its
    // presence says nothing about the combined result after a merge.
    const whole=new Set<string>()
    let tail=nodes.find(n=>n.data.skill==='output')
    while(tail&&!whole.has(tail.id)){
      const id=tail.id
      whole.add(id)
      const parents=edges.filter(e=>e.target===id&&nodes.some(n=>n.id===e.source&&n.data.skill!=='model'))
      tail=parents.length===1?nodes.find(n=>n.id===parents[0].source):undefined
    }
    for(const {id,data} of nodes){
      if(data.skill==='hitl'){
        const next=edges.filter(e=>e.source===id)
        const out=next.length===1&&nodes.find(n=>n.id===next[0].target&&n.data.skill==='output')
        if(out&&edges.filter(e=>e.target===out.id).length===1)add('hitl',out.id)
        else for(const e of edges)if(e.target===id)add('hitl',e.source)
      }else{
        const anchor=whole.has(id)?'':id
        add(data.skill,anchor)
        for(const op of data.recipe?.steps??[])add(op.op,anchor)
      }
    }
  }
  return [...present.values()].sort((a,b)=>key(a).localeCompare(key(b)))
}

export function transitions(before:Effect[],after:Effect[]){
  const missing=(a:Effect[],b:Effect[])=>a.filter(e=>!b.some(o=>sameEffect(o,e)))
  return {added:missing(after,before),removed:missing(before,after)}
}

export function decide(state:Intent,effect:Effect,status:'required'|'waived'|'uncertain'|'dismissed'):Intent{
  const rest=(state.dismissed??[]).filter(e=>!sameEffect(e,effect))
  if(status==='dismissed')return {...state,dismissed:[...rest,effect].slice(-64)}
  const choices=(state.choices??[]).filter(e=>!sameEffect(e,effect))
  return {...state,choices:[...choices,{...effect,status}].slice(-64),dismissed:rest}
}

export function revise(state:Intent,change:RevisionRequest):Intent{
  const {skill,anchor,field,detail,status}=change
  const decision={status:'user',detail,revised:true}
  const next={...state,decisions:{...state.decisions,[field]:decision}}
  return status==='replace'?next:decide(next,{skill,anchor},status)
}

export function trackIntent(state:Intent|undefined,current:Canvas,previous?:Canvas,confirmed=false):Intent{
  const observed=effects(current)
  const prior=previous?effects(previous):state?.observed
  let result:Intent={...state,observed}
  if(prior){
    const {added,removed}=transitions(prior,observed)
    for(const effect of removed){
      const waived=state?.choices?.some(c=>sameEffect(c,effect)&&c.status==='waived')
      if(!confirmed&&waived)continue
      result=decide(result,effect,confirmed?'waived':'uncertain')
    }
    for(const effect of added){
      if(confirmed)result=decide(result,effect,'required')
      else result={...result,choices:result.choices?.filter(e=>!sameEffect(e,effect)),
        dismissed:result.dismissed?.filter(e=>!sameEffect(e,effect))}
    }
  }
  return result
}

export function observeIntent(revision:Revision,current:Canvas,previous?:Canvas){
  const original=revision.factory?.graph
  return trackIntent(revision.intent,current,revision.intent?.observed?undefined:
    previous??(original?{graph:original}:undefined))
}

export function withIntent(session:Session,intent:Intent|undefined):Session{
  const revision=session.versions.at(-1)
  if(!revision)return session
  return {...session,versions:[...session.versions.slice(0,-1),{...revision,intent}]}
}
