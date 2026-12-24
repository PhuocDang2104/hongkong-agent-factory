import {request} from '../recorder/flow'
import {messageFor,type Batch,type Draft,type Edit,type Localize,type Program,type Row,type Spec,type Revision} from '../recorder/learn/contracts'
import type {Message,Op} from '../recorder/workspace/model'

export type Origin='workspace'|'table'|'draft'|'variant'
export type Entry={id:string;kind:'saved'|'run';at:string;receipt:string;count?:number;batch?:Run['batch'];invoice?:{invoice:string;code:string;delta:number}}
export type Saved={id:string;title:string;kind:Origin;at:string;receipt:string;phase:'APPLIED';fromDraft?:Revision}
export type Summary=Saved&{source:string;steps:number;digest:string;lastRun:Entry|null}
export type DraftInfo=Revision&{title:string;ready:boolean}
export type Library={agents:Summary[];activity:Entry[];draft?:DraftInfo}
type Events={role:string;artifact:string}[]
export type Run={at:string;batch:Batch|'invoice'|'edit';receipt:string;rows:Row[]}
type Definition={spec:Spec;recipe:Op[]|null;events:Events}
export type Agent=Saved&Definition&{revision:string;latest?:Run|null;tests:Record<string,boolean>}
export type Test=Definition&{ticket:string;phase:'TESTED';report:{passed:boolean;rows:Row[];changed:Row[];checks:Record<string,boolean>}}
export type Source=
  | {kind:'workspace';fingerprint:string}
  | {kind:'draft';id:string;version:number}
  | {kind:'table';revision:string;program:Program}
  | {kind:'variant';id:string;digest:string;program:Program}

const route='learn/agents'
export function reviewDraft(draft:Draft):Source {
  return {kind:'draft',id:draft.id,version:draft.version}
}
export const library=(signal?:AbortSignal)=>request<Library>(route,undefined,signal)
export function agent(id:string,signal?:AbortSignal,receipt?:string|null){
  return request<Agent>(route+'/'+encodeURIComponent(id)+(receipt?'?receipt='+encodeURIComponent(receipt):''),undefined,signal)
}
export const review=(source:Source,signal:AbortSignal)=>request<Test>(route+'/review',source,signal)
export function save(test:Test,title:string){
  return request<Agent>(route+'/save',{ticket:test.ticket,digest:test.spec.digest,title:title.trim(),approve:true})
}
export type Input={batch:Batch;message?:Message;edit?:Edit}
export function run(item:Agent,input:Input,id:string){
  return request<Run>(route+'/'+item.id+'/run',{...input,digest:item.spec.digest,request:id})
}
export function remove(item:Agent){
  return request<{removed:true}>(route+'/'+item.id+'/remove',{digest:item.spec.digest})
}

type Section='home'|'agents'|'activity'
export const home=(lang:string,section:Section='home')=>'/?view=pa&lang='+lang+(section==='home'?'':'&tab='+section)
export const detail=(lang:string,id:string)=>home(lang,'agents')+'&agent='+encodeURIComponent(id)

export type ActivityFilter={scope:string|null;kind:Entry['kind']|'all'}
export function readActivityFilter(search:string):ActivityFilter{
  const query=new URLSearchParams(search)
  const kind=query.get('kind'),scope=query.get('scope')
  return {scope:scope&&/^[a-f0-9-]{36}$/.test(scope)?scope:null,kind:kind==='saved'||kind==='run'?kind:'all'}
}
export const filterQuery=({scope,kind}:ActivityFilter)=>
  (scope?'&scope='+encodeURIComponent(scope):'')+(kind==='all'?'':'&kind='+kind)
export const activity=(lang:string,filters:ActivityFilter)=>home(lang,'activity')+filterQuery(filters)

export const draftCanvas=(lang:string,draft?:Revision|null)=>home(lang)+'&draft='+
  (draft?encodeURIComponent(draft.id)+'&version='+draft.version:'1')
export const openTool=(lang:string,tool:string)=>'/?view=recorder&lang='+lang+'&from=pa&tool='+tool
export const workspace=(lang:string,mode?:'teach'|'free')=>'/?view=workspace&lang='+lang+(mode?'&mode='+mode:'')

export function errorFor(t:Localize,e:unknown){
  const code=(e as Error).message
  if(code==='404')return t('Không tìm thấy agent trong phiên này. Mở lại danh sách trên trình duyệt đã lưu.',
    'Agent not found in this session. Check the browser where you saved it.')
  if(code==='409')return t('Dữ liệu hoặc phiên thử đã thay đổi. Mở lại để kiểm tra trước khi tiếp tục.',
    'The data or review has changed. Reopen to verify before continuing.')
  return messageFor(t,e)
}
export function dateLabel(iso:string,language:string) {
  return new Intl.DateTimeFormat(language==='vi'?'vi-VN':'en-GB',{hour:'2-digit',minute:'2-digit',day:'numeric',
    month:'short',year:new Date(iso).getFullYear()===new Date().getFullYear()?undefined:'numeric'}).format(new Date(iso))
}
export const columns:Record<string,[string,string]>={
  invoice:['Số hóa đơn','Invoice'],code:['Mã','Code'],billed:['Tiền hóa đơn','Invoice total'],amount:['Số tiền','Amount'],
  delta:['Chênh lệch','Difference'],vendor:['Nhà cung cấp','Supplier'],request:['Đề nghị','Request'],service:['Dịch vụ','Service'],
  acknowledged:['Xác nhận (phút)','Acknowledged (min)'],impact:['Mức độ','Impact'],title:['Tiêu đề','Title'],
  'services.owner':['Phụ trách','Owner'],rows:['Số dòng','Row count'],declared:['Khai báo','Declared'],total:['Tổng','Total'],
  owner:['Phụ trách','Owner'],expectedRows:['Số dòng dự kiến','Expected rows'],result:['Kết quả','Result'],
}
export const column=(key:string,t:Localize)=>columns[key]?t(...columns[key]):key
export function signLabel(recipe:Op[],t:Localize) {
  return recipe.includes('reverse')?t('Giá trị PO − Hóa đơn','PO amount − Invoice total'):
    t('Hóa đơn − Giá trị PO','Invoice total − PO amount')
}
