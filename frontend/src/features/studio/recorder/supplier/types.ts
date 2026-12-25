import type {Row,Tracker} from '../../supplier/types'
export type SourceApp='teams'|'ariba'|'risk'|'suppliers'
export type App=SourceApp|'sheet'|'gmail'|'canvas'
export type CaseRow=Row & {
  title:string; stage:string; vendorId:string; riskHistory:{version:number;status:string}[]
  thread:string; ownerName:string; eligible:boolean
}
export type SourceProps={
  app:SourceApp;rows:CaseRow[];selected:string;detail:boolean;watching:boolean
  open:(id:string)=>void;back:()=>void;visit:(app:SourceApp,id:string)=>void
}
export type DemoSession={tracker:Tracker; records:CaseRow[];activity:{at:number;summary:string}[]}
export type Translate=(vi:string,en:string)=>string
export const apps=['teams','ariba','risk','suppliers','sheet','gmail','canvas'] as const
export const firstId='AR-26001'
export const nextId='AR-26009'
