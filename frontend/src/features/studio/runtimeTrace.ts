import { recorderEnabled } from './deployment'
import type { Desk, Receipt, PendingReview, Registry } from './operations'
import { request } from './recorder/flow'

type Trigger='Canvas'|'Manual'|'Scheduled'|'Handoff'
type Result='ok'|'waiting'|'error'|'approved'|'rejected'
export type RunIdentity={
  agent_id:string;agent_name:string;agent_version:number;trigger:Trigger;run_id:string
}

export function identity(desk:Desk,trigger:string,prior?:string):RunIdentity {
  return {agent_id:desk.id,agent_name:desk.title.slice(0,150),agent_version:desk.version,
    trigger:(['Manual','Canvas','Scheduled'].includes(trigger)?trigger:'Handoff') as Trigger,
    run_id:prior??crypto.randomUUID().replaceAll('-','')}
}

type TraceStep={
  node:string;skill:string;label:string;parameter:string;parents:string[]
  inputs:string[];outputs:string[];input_count:number;output_count:number
  outcome:Result;duration_us:number;truncated:boolean
}
type Event={
  runtime:RunIdentity;origin:'canvas'|'supplier'|'recorder';status:NonNullable<Receipt['status']>;
  decision:''|'approved'|'rejected';private:boolean;steps:TraceStep[]
}
const recorded=new WeakMap<Receipt,Event>()
const inFlight=new Map<string,Promise<void>>()
const urls=new Map<string,string>()
const listeners=new Map<string,Set<(url:string)=>void>>()

export function watchTrace(key:string,notify:(url:string)=>void){
  const active=listeners.get(key)??new Set()
  listeners.set(key,active)
  active.add(notify)
  void traceLink(key).then(url=>{if(url&&active.has(notify))notify(url)})
  return ()=>{
    active.delete(notify)
    if(!active.size)listeners.delete(key)
  }
}
const valid=(key:string)=>/^[0-9a-f]{32}$/.test(key)
let config:Promise<Directory>|undefined
type Directory={base:string;capture:boolean;links:Record<string,string>}
const directory=(runs:string[])=>request<Directory>('learn/runtime/links',{runs},AbortSignal.timeout(4000))

function settings(){
  return config??=directory([]).catch(error=>{config=undefined;throw error})
}

function store(base:string,key:string,id:string){
  if(!valid(id)||!valid(key)||!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?\/project\/[a-zA-Z0-9_-]+\/traces$/.test(base))return
  if(urls.size>=512)urls.delete(urls.keys().next().value!)
  const url=base+'/'+id
  urls.set(key,url)
  listeners.get(key)?.forEach(notify=>notify(url))
}

let waiting=new Map<string,Array<(url?:string)=>void>>()
async function resolveLinks(){
  const batch=waiting
  waiting=new Map()
  const pending=Array.from(batch.keys())
  while(pending.length){
    const runs=pending.splice(0,32)
    try{
      const {base,links}=await directory(runs)
      for(const key of runs)if(links[key])store(base,key,links[key])
    }catch{ /* An unavailable dashboard never prevents reading a receipt. */ }
    for(const key of runs)for(const resolve of batch.get(key)!)resolve(urls.get(key))
  }
}

export async function traceLink(key:string){
  if(!recorderEnabled||!valid(key))return
  await inFlight.get(key)
  if(urls.has(key))return urls.get(key)
  return new Promise<string|undefined>(resolve=>{
    if(!waiting.size)queueMicrotask(()=>void resolveLinks())
    const resolvers=waiting.get(key)??[]
    resolvers.push(resolve)
    waiting.set(key,resolvers)
  })
}

// Never add the collected rows to the receipt, shared account or IndexedDB.
export class NodeLog {
  steps:TraceStep[]=[]
  private start=0
  constructor(readonly hidden=false){}
  begin(node:string,skill:string,rows:string[],parents:string[]=[],label='',parameter=''){
    this.start=performance.now()
    this.steps.push({node,skill,label,parameter,parents,inputs:rows,outputs:[],input_count:rows.length,output_count:0,
      outcome:'error',duration_us:0,truncated:false})
  }
  end(rows:string[],outcome:Result='ok'){
    const step=this.steps.at(-1)
    if(step)Object.assign(step,{outputs:rows,output_count:rows.length,outcome,
      duration_us:Math.min(3600000000,Math.max(0,Math.round((performance.now()-this.start)*1000)))})
  }
  attach(desk:Desk,receipt:Receipt,pending?:PendingReview,previous?:PendingReview,approve?:boolean){
    if(!recorderEnabled)return
    const runtime=identity(desk,receipt.trigger,previous?.traceRun)
    runtime.agent_version=receipt.version
    const decision=approve===undefined?'':approve?'approved':'rejected'
    let steps=this.steps
    if(previous){
      const gate=steps.findIndex(s=>s.node===previous.node)
      // evaluate() checks the prefix again on resume. It was already recorded before the pause.
      if(gate>=0&&previous.traceRun)steps=steps.slice(gate)
      if(!approve){
        this.begin(previous.node,'hitl',previous.rows)
        this.end([],'rejected')
        steps=this.steps
      }else if(gate>=0)this.steps[gate].outcome='approved'
    }
    if(!steps.length){
      this.begin('operation','operation',[],[],receipt.action)
      this.end(receipt.lines,receipt.status==='FAILED'?'error':'ok')
    }
    receipt.traceRun=runtime.run_id
    if(pending)pending.traceRun=runtime.run_id
    recorded.set(receipt,{runtime,origin:'canvas',private:this.hidden,status:receipt.status??'COMPLETED',decision,steps})
  }
}

function bounded(event:Event,capture:boolean,compact=false){
  const hidden=event.private||!capture
  // A large first node must not starve the final result or a review decision.
  const allowance=compact?Math.floor(48000/(2*event.steps.length)):40000
  const slice=(rows:string[])=>{
    let budget=allowance
    const selected:string[]=[]
    if(!hidden)for(const row of rows.slice(0,100)){
      if(budget<=0)break
      const value=row.slice(0,Math.min(4096,budget))
      budget-=value.length+1
      selected.push(value)
    }
    return selected
  }
  const steps=event.steps.map(row=>{
    const inputs=slice(row.inputs),outputs=slice(row.outputs)
    const operator=event.origin==='supplier'&&row.skill!=='hitl'?row.node:''
    return {...row,operator,node:row.node.slice(0,140),parents:row.parents.map(x=>x.slice(0,140)).slice(0,32),
      label:hidden?'':row.label.slice(0,140),parameter:hidden?'':row.parameter.slice(0,1024),inputs,outputs,
      truncated:inputs.length!==row.input_count||outputs.length!==row.output_count||
        inputs.some((x,i)=>x!==row.inputs[i])||outputs.some((x,i)=>x!==row.outputs[i])}
  })
  return {...event,runtime:{...event.runtime,agent_name:hidden?'':event.runtime.agent_name},steps}
}

export function publishTrace(event:Event){
  if(!recorderEnabled)return
  const key=event.runtime.run_id
  const previous=inFlight.get(key)
  const work=(async()=>{
    try{
      await previous
      const {base,capture}=await settings()
      if(!base)return
      if(event.origin==='supplier'&&event.runtime.trigger==='Scheduled'&&(await directory([key])).links[key])return
      let data=bounded(event,capture)
      const tooLarge=()=>new TextEncoder().encode(JSON.stringify(data)).length>290000
      if(tooLarge())data=bounded(event,capture,true)
      if(tooLarge())data=bounded(event,false)
      const {trace}=await request<{trace?:string}>('learn/runtime/report',data,AbortSignal.timeout(5000))
      if(trace)store(base,key,trace)
    }catch{ /* Never retry execution on a telemetry failure. */ }
  })()
  inFlight.set(key,work)
  void work.finally(()=>{if(inFlight.get(key)===work)inFlight.delete(key)})
}

export function committedTraces(before:Registry,after:Registry){
  const events:Event[]=[]
  for(const [id,state] of Object.entries(after)){
    if(before[id]===state)continue
    const first=state.history[0]
    const event=first&&recorded.get(first)
    if(event&&first!==before[id]?.history[0])events.push(event)
  }
  return ()=>events.forEach(publishTrace)
}
