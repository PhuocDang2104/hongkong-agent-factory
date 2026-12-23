// Reducer shared by the guided run, the person at the keyboard and the replay agent.
// A recipe stores field bindings, never typed literals, UI coordinates or executable strings.
export const apps=['messages','database','sheets'] as const
export type App=typeof apps[number]
export type Message={invoice:string;code:string;billed:number}
export type Order=Message & {request:string;vendor:string;amount:number}
export type Source={revision:string;source:string;orders:Order[]}
export type Row=Message & {amount:number;delta:number}
export type Verified={row:Row;fingerprint:string;program:string;revision:string}
export type Field='invoice'|'po'|'billed'|'amount'
export type Sign='forward'|'reverse'
export type Op='read'|'search'|'lookup'|'price'|Field|Sign|'save'
export type Command=Op|App|'another'
export type Actor='tour'|'user'|'pa'
export type Entry={op:Command;actor:Actor;tab:App|'main'}
export type Control='play'|'pause'|'manual'
export type Round='lesson'|'teach'|'replay'|'challenge'
export type Status='working'|'checking'|'finished'|'blocked'
export type Issue='duplicate'|'unknown'|'stale'|'network'|'mismatch'|'wrong'|'earlier'|'formula'|'limit'
export const fields:Field[]=['invoice','po','billed','amount']
export const standard:Op[]=['read','search','lookup','price',...fields,'forward','save']
export const appOf:Record<Op,App>={
  read:'messages',search:'database',lookup:'database',price:'database',
  invoice:'sheets',po:'sheets',billed:'sheets',amount:'sheets',forward:'sheets',reverse:'sheets',save:'sheets'
}
export type State={
  source:Source;revision:number;epoch:number;control:Control;speed:number;round:Round;status:Status;
  app:App;message:Message;steps:Op[];recipe:Op[];entries:Entry[];query:string;
  cells:Partial<Record<Field,string>>;rows:(Verified&{entries:Entry[];steps:Op[]})[];issue?:Issue;
  previous?:Message;practice:Message[]
}
export type Action=
  | {kind:'do';op:Command;actor:Actor;tab:Entry['tab'];text?:string}
  | {kind:'control';value:Control}
  | {kind:'speed';value:number}
  | {kind:'start';round:Round;message:Message}
  | {kind:'reset'}
  | {kind:'checked';value:Verified}
  | {kind:'error';reason:Issue}
  | {kind:'retry'}

export const money=(value:number)=>new Intl.NumberFormat('vi-VN').format(value)
export const signed=(value:number)=>(value>0?'+':'')+money(value)
export function samples(source:Source):Message[]{
  const seen=new Set<string>()
  return source.orders.filter(row=>{
    if(seen.has(row.invoice))return false
    seen.add(row.invoice)
    return true
  }).map(({invoice,code,billed})=>({invoice,code,billed}))
}
export const fresh=(source:Source):State=>{
  const practice=samples(source)
  return {source,practice,app:'messages',epoch:1,revision:0,control:'play',speed:1,round:'lesson',
    status:'working',message:practice[0],steps:[],recipe:[],entries:[],query:'',cells:{},rows:[]}
}
export const sign=(s:State)=>s.steps.find((x):x is Sign=>x==='forward'||x==='reverse')
export function formula(s:State,op:Sign){
  const i=s.rows.length+2
  return op==='forward'?'=C'+i+'-D'+i:'=D'+i+'-C'+i
}
export const selected=(s:State)=>s.source.orders.find(r=>r.code===s.query)
export function valueFor(s:State,field:Field){
  if(field==='amount')return s.steps.includes('price')?selected(s)?.amount.toString():undefined
  if(!s.steps.includes('read'))return
  return (field==='po'?s.message.code:s.message[field]).toString()
}
export function delta(s:State){
  const rule=sign(s)
  if(!rule||!s.cells.amount||!s.cells.billed)return
  return (Number(s.cells.billed)-Number(s.cells.amount))*(rule==='forward'?1:-1)
}
export function expected(s:State):Row{
  return {invoice:s.cells.invoice!,code:s.cells.po!,billed:Number(s.cells.billed),
    amount:Number(s.cells.amount),delta:delta(s)!}
}
export const another=(s:State)=>s.practice.find(m=>m.invoice!==s.message.invoice&&!s.rows.some(r=>r.row.invoice===m.invoice))
export function next(s:State):Command|undefined{
  if(s.status==='finished')return s.round==='lesson'&&another(s)?'another':undefined
  if(s.status!=='working')return
  const plan=s.recipe.length?s.recipe:standard
  const op=plan.find(k=>k==='forward'||k==='reverse'?!sign(s):!s.steps.includes(k))
  if(!op)return
  return appOf[op]===s.app?op:appOf[op]
}
export const isApp=(v:string):v is App=>apps.some(a=>v===a)
export const isField=(v:string):v is Field=>fields.some(a=>v===a)
export function ready(s:State,op:Op){
  if(s.status!=='working')return false
  if(op==='read')return true
  if(isField(op))return valueFor(s,op)!==undefined
  if(op==='search')return s.steps.includes('read')
  if(op==='lookup')return s.steps.includes('search')&&s.query===s.message.code
  if(op==='price')return s.steps.includes('lookup')&&!!selected(s)
  if(op==='forward'||op==='reverse')return !!s.cells.billed&&!!s.cells.amount
  return op==='save'&&fields.every(f=>s.cells[f]!==undefined)&&delta(s)!==undefined
}
function begin(s:State,message:Message,round:Round):State{
  return {...s,app:'messages',message,previous:s.message,round,epoch:s.epoch+1,
    status:'working',control:round==='teach'?'manual':'play',steps:[],entries:[],
    recipe:round==='teach'||round==='lesson'?[]:s.recipe,issue:undefined,query:'',cells:{}}
}
export function valid(m:Message){
  return !!m&&/^[A-Z]{1,6}-[0-9]{1,6}$/.test(m.invoice)&&/^PO-[0-9]{1,6}$/.test(m.code)
    &&Number.isSafeInteger(m.billed)&&m.billed>=0&&m.billed<1e12
}
function act(s:State,event:Extract<Action,{kind:'do'}>):State{
  const {op,actor,tab,text}=event
  if(!isApp(op)&&op!=='another'&&!Object.hasOwn(appOf,op))return s
  if(actor!=='user'&&op!==next(s))return s
  if(op==='another'){
    const msg=another(s)
    if(!msg||s.status!=='finished')return s
    const replay=begin(s,msg,'replay')
    return actor!=='user'&&s.control==='pause'?{...replay,control:'pause'}:replay
  }
  if(s.status==='checking')return s
  const entry={op,actor,tab}
  const entries=[...s.entries.slice(-79),entry]
  const control=actor==='user'?'manual':s.control
  if(isApp(op))return {...s,control,app:op,entries,issue:s.status==='working'?undefined:s.issue}
  if(s.status!=='working')return s
  const view={...s,control,app:appOf[op],issue:undefined}
  if(!ready(s,op))return {...view,issue:'earlier'}
  if(text!==undefined){
    const raw=text.trim().toUpperCase()
    const wanted=op==='search'?s.message.code:isField(op)?valueFor(s,op):undefined
    const numeric=op==='amount'||op==='billed'
    const validAmount=/^(?:\d+|\d{1,3}([., ])\d{3}(?:\1\d{3})*)\s*₫?$/.test(raw)
    const literal=numeric&&validAmount?raw.replace(/[.,\s₫]/g,''):raw
    if((op==='forward'||op==='reverse')?raw.replace(/\s/g,'')!==formula(s,op):literal!==wanted){
      return {...view,issue:op==='forward'||op==='reverse'?'formula':'wrong'}
    }
  }
  const step:State={...view,entries,steps:s.steps.includes(op)?s.steps:[...s.steps,op]}
  if(op==='read'&&s.rows.some(r=>r.row.invoice===s.message.invoice)){
    return {...step,status:'blocked',issue:'duplicate'}
  }
  if(op==='search')step.query=s.message.code
  if(op==='lookup'&&!selected(s))return {...step,status:'blocked',issue:'unknown'}
  if(isField(op))step.cells={...s.cells,[op]:valueFor(s,op)}
  if(op==='forward'||op==='reverse')step.steps=[...s.steps.filter(k=>k!=='forward'&&k!=='reverse'),op]
  if(op==='save'){
    if(s.rows.length>=40)return {...s,status:'blocked',issue:'limit'}
    return {...step,status:'checking'}
  }
  return step
}

function reduce(s:State,a:Action):State{
  switch(a.kind){
    case 'reset':return {...fresh(s.source),epoch:s.epoch+1,speed:s.speed}
    case 'start':return valid(a.message)&&s.status!=='checking'?begin(s,a.message,a.round):s
    case 'control':return s.status==='checking'?s:{...s,control:a.value,issue:s.status==='working'?undefined:s.issue}
    case 'speed':return [0.75,1,2,4].includes(a.value)?{...s,speed:a.value}:s
    case 'do':return act(s,a)
    case 'retry':return s.status==='blocked'&&s.issue==='network'?{...s,status:'checking',issue:undefined}:s
    case 'error':return {...s,status:'blocked',issue:a.reason}
    case 'checked':{
      if(s.status!=='checking')return s
      const row=expected(s)
      if(a.value.revision!==s.source.revision||!a.value.fingerprint||
        (Object.keys(row) as (keyof Row)[]).some(k=>row[k]!==a.value.row[k]))return {...s,status:'blocked',issue:'mismatch'}
      if(s.rows.some(r=>r.row.invoice===row.invoice))return {...s,status:'blocked',issue:'duplicate'}
      return {...s,status:'finished',recipe:s.steps,issue:undefined,
        rows:[...s.rows,{...a.value,entries:s.entries,steps:s.steps}]}
    }
    default:return s
  }
}
export function transition(s:State,a:Action){
  const state=reduce(s,a)
  return state===s?s:{...state,revision:s.revision+1}
}
