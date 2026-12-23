// Public Studio contract. Only the server advances a run. No external delivery.
export const supplierId = 'acb-supplier'
export type ReviewStep = 'ariba'|'risk'|'suppliers'|'mail'|'extract'|'summary'|'join'|'filter'
export type NodeId = ReviewStep|'sheet'|'ready'|'gmail'|'approve'|'send'
export type Config = {
  minDays:number; limit:number; activeOnly:boolean; owner:string; readyOnly:boolean
  reminderDays:number; language:'en'|'vi'; hour:number; sort:'age'|'supplier'
  mail:boolean; extract:boolean; gmail:boolean; minute?:number; checks?:ReviewStep[]; mailSummary?:boolean
}
export const defaults:Config = {minDays:0,limit:50,activeOnly:false,owner:'',readyOnly:false,reminderDays:7,language:'en',hour:8,sort:'age',mail:true,extract:false,gmail:true,minute:0,checks:[],mailSummary:true}
export type Source = {system:string; id:string; url:string; summary:string}
export type Row = {
  id:string; supplier:string; contract:string; risk:string; active:boolean; days:number; owner:string
  status:string; ready:boolean; next:string; sources:Source[]
}
export type Draft = {id:string; to:string; subject:string; body:string; status:'pending'|'approved'|'sent'|'rejected'}
export type Tracker = {
  revision:number; runId:string; phase:'idle'|'preview'|'checkpoint'|'review'|'drafts'|'complete'|'stopped'
  scheduleTime?:string; holding?:ReviewStep|null; accepted?:ReviewStep[]
  config:Config; scheduled:boolean; rows:Row[]; drafts:Draft[]; at:number; provider:string
}
export type Command = {
  action:'preview'|'run'|'review'|'approve'|'reject'|'send'|'schedule'|'pause'|'accept_step'|'decline_step'
  time?:string; step?:ReviewStep
  config?:Config; id?:string; body?:string
}
export type NodePositions = Partial<Record<NodeId,{x:number;y:number}>>
