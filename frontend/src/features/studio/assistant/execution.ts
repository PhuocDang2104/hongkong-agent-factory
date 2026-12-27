import {request} from '../recorder/flow'
import {browserInventory,executionMessage} from '../recorder/learn/browserBridge'

export type ExecutionPlan={
  title:string;nodes:string[];tabs:('source'|'target')[];source_view:string;target_view:string
  feed:string;match:string;position:number;columns:string[];calculation:string;recording:string;approved:string
}
export type Receipt={authorization?:'manual'|'session';run:string;status:string;done:number;total:number;actions:number;at:number}
export type SavedExecution=ExecutionPlan & {id:string;digest:string;language:'vi'|'en';goal:string;last?:Receipt}
export type Progress={
  id:string;agent:string;stage:'source'|'target'|'working'|'checking'|'review'|'applying'|'finish'
  last?:string;steps?:number;changes?:number;receipt?:Receipt;report?:Record<string,string|number|string[]>
}
export function listExecutions(signal?:AbortSignal){
  return request<{agents:SavedExecution[]}>('learn/execution',undefined,signal)
}

export async function startExecution(agent:SavedExecution,lookup:string):Promise<Progress>{
  const {id,digest}=agent
  const nonce=crypto.randomUUID()
  if(agent.tabs.length){
    const {device,browser}=await browserInventory()
    if(browser==='busy')throw Error('busy')
    if(device.protocol!==2)throw Error('upgrade')
    return executionMessage<Progress>('launch',{id,digest,nonce,lookup},22000)
  }
  const result=await request<Pick<Progress,'receipt'|'report'>>('learn/execution/begin',{id,digest,request:nonce,lookup})
  if(!result.receipt)throw Error('interrupted')
  return {id:result.receipt.run,agent:id,stage:'finish',receipt:result.receipt,report:result.report}
}

export function watchExecution(){
  return executionMessage<Progress|null>('watch',{},2400)
}

export function cancelExecution(id:string){
  return executionMessage<Progress>('cancelRun',{id},10000)
}

export function removeExecution({id,digest}:SavedExecution){
  return request<{removed:string}>('learn/execution/remove',{id,digest})
}
