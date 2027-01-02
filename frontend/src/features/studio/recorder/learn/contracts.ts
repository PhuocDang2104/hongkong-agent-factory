import type { Phase } from '../flow'

export type Localize = (vi: string, en: string) => string
export type Mode = 'home' | 'browser' | 'review' | 'journal' | 'record' | 'evidence' | 'proposal' | 'catalog'
export type Row = Record<string,string|number>
export type Sheet = {fields: Record<string,'number'|'text'>; rows: Row[]}
export type Binding = {example:string; count:number; policies:string[]; fingerprint:string}
export type Step = {skill:string; args:string[]}
export type Program = {source:string; steps:Step[]}

export function numericOperands({skill,args}:Step) {
  const result:number[]=[]
  if(skill==='filter'||skill==='compute'){
    for(let i=2;i<args.length;i+=4){
      if(/^-?\d+(\.\d+)?$/.test(args[i]))result.push(i)
    }
  }
  return result
}

export function filterText(args:string[],t:Localize,label=(s:string)=>s,format=(s:string)=>s) {
  const parts:string[]=[]
  for(let i=0;i<args.length;i+=4){
    const [column,op,raw='']=args.slice(i,i+3)
    const right=raw.startsWith('$')?label(raw.slice(1)):format(raw)
    parts.push(label(column)+' '+(op==='contains'?t('chứa','contains'):op)+' '+right)
  }
  return parts.join(t(' hoặc ',' or '))
}

// Highlight discrepancies for review, without interpreting a spoken correction as an edit.
export function compareNoteNumbers(note:string,program?:Program){
  const literals=new Set<string>()
  for(const step of program?.steps??[]){
    if(step.skill==='take'&&/^\d+$/.test(step.args[0]))literals.add(step.args[0])
    for(const i of numericOperands(step))literals.add(step.args[i])
  }
  if(!literals.size)return
  const outside=new Set((note.match(/-?\d+(?:[.,]\d+)?/g)??[]).filter(v=>!literals.has(v)))
  if(outside.size)return {steps:Array.from(literals).join(' · '),note:Array.from(outside).join(' · ')}
}
export type Pin = {id:string; tool:string; origin:'graph'|'sandbox'}
export type Path = {from:string; key:string; to:string; relation:string; example:string[]; count:number}
export type Catalog = {
  tables: Record<string,Sheet & {binding:Binding}>
  skills: Record<string,Pin>
  paths: Path[]
  policies: Record<string,Record<'vi'|'en',string>>
  source:'NEO4J'|'POSTGRES'
  edition:string
  revision:string
  asOf:string
}
export type Spec = {
  program:Program; columns:Sheet['fields']; bindings:Record<string,Binding>
  paths:Path[]; nodes:(Step & {pin:Pin})[]; digest:string
}
export type Revision = {id:string;version:number}
export type Draft = Revision & {
  refs: Record<string, {ms?:number; user?:string; source?:string; skill?:string; args?:string[]}>
  turns: {message:string; reply:string}[]
  findings: {observations:{fact:string;evidence:string[]}[];unclear:string[];candidates:string[]}
  suggestion:{state:'ready'|'clarify'|'unsupported'; title:string; reply:string; choices:string[]; evidence:string[][]}
  usage:{model:string; tokens:number; stage:'observe'|'plan'|'repair'}[]
  graph:string; revision:string
  spec:Spec|null; preview:Sheet|null
}
export type Batch = 'sample'|'changed'
export type Edit = {code:string;field:string;value:number}
export type Workflow = Revision & {
  trace:{draft:Revision;title:string;evidence:string[][];project?:string}
  query:string
  factory?:{release:string;digest:string;job:string;proofRun:string;skills:string[];recipe:import('../workspace/model').Op[]}
  phase:Phase
  spec:Spec
  report?:{passed:boolean;checks:Record<string,boolean>; rows:Row[]; changed:Row[];inputs:Record<Batch,Sheet>}
  events:{role:string;artifact:string}[]
  result?:{traceRun?:string;code:Batch;rows:Row[];receipt:string|null;repeat:boolean;edit?:Edit}
}
export type Context = {model:string; catalog:Catalog; draft:Draft|null; job:Workflow|null}
export type ImageFrame = {ms:number;jpeg:string}
export type Proof = {frames?:ImageFrame[];actions?:Program;live_draft?:Program;dom?:import('./domTimeline').DomSample[]}
export type Guidance = {text:string;answers:{label:string;apply:()=>void}[]}
export const revision = (item?:Revision | null) => ({id:item?.id ?? null,version:item?.version ?? 0})
export const sameRevision = (a?:Revision|null,b?:Revision|null)=>!!a && !!b && a.id===b.id && a.version===b.version

export const sources:Record<string,[string,string]> = {
  services:['Dịch vụ','Services'],incidents:['Sự cố','Incidents'],batches:['Lô dữ liệu','Batches'],
  requests:['Đề nghị mua hàng','Purchase requests'],vendors:['Nhà cung cấp','Suppliers'],
  orders:['Đơn hàng','Orders'],quotes:['Báo giá','Quotes'],feeds:['Bản tin','News feeds'],
}
export const skills:Record<string,[string,string]> = {
  read:['Đọc bảng','Read'],filter:['Lọc','Filter'],join:['Ghép bảng','Join'],compute:['Tính cột','Calculate'],
  group:['Nhóm','Group'],sort:['Sắp xếp','Sort'],take:['Lấy dòng đầu','First rows'],
  unique:['Bỏ trùng','Deduplicate'],select:['Chọn cột','Select columns'],output:['Ghi bảng mẫu','Sandbox output'],
}
export const nameOf=(t:Localize,id:string)=>t(...(sources[id]??skills[id]??[id,id]))
export function describe(step:Step,t:Localize) {
  const [a,b,c,d] = step.args
  const value = c?.replace(/^\$/,'') ?? ''
  switch (step.skill) {
    case 'filter': return filterText(step.args,t)
    case 'compute': return d+' = '+a+' '+b+' '+value
    case 'join': return a+' → '+b+'.code'
    case 'group': return a+' · '+d+' = '+b+'('+c+')'
    case 'sort': return a+(b==='desc'?' ↓ DESC':' ↑ ASC')
    case 'take': return t('Đầu bảng','First')+' · '+a
    case 'read': return nameOf(t,a)+' · '+a
    case 'output': return t('Bảng kết quả riêng','Private result table')
    default: return step.args.join(', ')
  }
}

export function clock(ms:number) {
  return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')
}
export function stamp(ms:number) {return clock(ms)+'.'+Math.floor(ms/100)%10}

export function messageFor(t:Localize,error:unknown) {
  switch ((error as Error).message) {
    case '409': return t('Phiên hoặc nguồn dữ liệu đã thay đổi. Tải lại trước khi tiếp tục.',
      'The session or source changed. Reload before continuing.')
    case '422': return t('Kiểm tra lại cột, kiểu dữ liệu và giá trị bạn nhập.',
      'Check the selected fields, data types and values.')
    case '429': return t('Đã chạm giới hạn yêu cầu. Thử lại sau nhé.','Request limit reached. Please try later.')
    case '413': return t('Bản ghi quá lớn. Bỏ bớt khung hình rồi gửi lại.','Too large. Remove some frames and retry.')
    case 'GRAPH_UNAVAILABLE':return t('Không đọc được graph. Vui lòng thử lại sau.','Could not read the graph. Try again later.')
    case 'PROVIDER_UNAVAILABLE':return t('Mô hình chưa trả về kết quả hợp lệ. Hãy thử lại.','The model did not return a valid response. Try again.')
    case 'PLANNING_TIMEOUT':return t('Factory chưa kịp kiểm tra xong quy trình. Hãy thử lại.',
      'Factory ran out of time while checking the workflow. Please try again.')
    case 'INVALID_MODEL_OUTPUT':return t('Factory không thể dùng kết quả từ mô hình. Hãy thử lại.',
      'Factory could not use the model response. Please try again.')
    case 'UNVERIFIED_FRAME':return t('Chưa đối chiếu được hình với các bước. Chọn khung rõ hơn rồi gửi lại.','The steps did not match the frames. Choose clearer frames.')
    case 'INVALID_PROPOSAL':return t('Quy trình chưa chạy được. Thêm ghi chú về cột hoặc công thức rồi thử lại.','Plan validation failed. Add a note about the columns or formula and try again.')
    case '503': return t('Chưa xác minh được kết quả từ graph hoặc AI. Thử lại với ví dụ rõ hơn.',
      'Could not verify the graph or AI result. Retry with a clearer example.')
    default: return t('Mất kết nối đến server test. Bản ghi vẫn ở trình duyệt.','Test server unavailable. Your clip is still local.')
  }
}
