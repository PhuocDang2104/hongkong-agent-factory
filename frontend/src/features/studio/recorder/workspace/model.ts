import {applyChange,blankWork,emptyRow,sampleSource,type Change,type Work} from './work'
import {rowCount} from './formula'
import {businessTable,exportCells,type Teaching} from './training'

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
export type Status='ready'|'planning'|'working'|'checking'|'finished'|'blocked'
export type FactoryRun={job:string;release:string;version:number;digest:string;proofRun:string;skills:string[];query:string;reason:string}
export type Plan={factory:FactoryRun;row:Row|null;actions:(Op|'database'|'sheets')[];revision:string;model:string;requestId:string;
  outcome:'match'|'review'|'missing'|'duplicate';order:string;delta:number|null}
export type Issue='planner'|'duplicate'|'unknown'|'stale'|'network'|'mismatch'|'wrong'|'earlier'|'formula'|'limit'|'edited'
export const fields:Field[]=['invoice','po','billed','amount']
export const standard:Op[]=['read','search','lookup','price',...fields,'forward','save']
export const appOf:Record<Op,App>={
  read:'messages',search:'database',lookup:'database',price:'database',
  invoice:'sheets',po:'sheets',billed:'sheets',amount:'sheets',forward:'sheets',reverse:'sheets',save:'sheets'
}
export type State={
  work:Work;guide:boolean;line:number;source:Source;revision:number;epoch:number;control:Control;speed:number;round:Round;status:Status;
  app:App;message:Message;plan?:Plan;steps:Op[];recipe:Op[];entries:Entry[];query:string;
  cells:Partial<Record<Field,string>>;rows:(Verified&{line:number;entries:Entry[];steps:Op[]})[];issue?:Issue;
  previous?:Message;practice:Message[];teaching?:Teaching;agentId?:string;demo?:'watching'|'complete'
}
export type Action=
  | {kind:'capture';source:Source}
  | {kind:'finishTeaching'}
  | {kind:'transfer'}
  | {kind:'invoice';message:Message}
  | {kind:'guide';enabled:boolean;source?:Source}
  | {kind:'work';change:Change;tab:Entry['tab']}
  | {kind:'do';op:Command;actor:Actor;tab:Entry['tab'];text?:string}
  | {kind:'control';value:Control}
  | {kind:'speed';value:number}
  | {kind:'start';round:Round;message:Message}
  | {kind:'reset'}
  | {kind:'bind';id:string;fingerprint:string;source:string;recipe:Op[]}
  | {kind:'planned';epoch:number;value:Plan}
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
  return {work:{...blankWork(),sheet:'ledger'},guide:true,line:2,source,practice,app:'messages',epoch:1,revision:0,control:'play',speed:1,round:'lesson',
    status:'working',message:practice[0],steps:[],recipe:[],entries:[],query:'',cells:{},rows:[]}
}
export const startDemo=(source:Source):State=>({...fresh(source),demo:'watching'})
// PA remains available after the demo, without recording or driving free edits.
export const freeMode=(s:State)=>!s.guide||s.demo==='complete'
export const sign=(s:State)=>s.steps.find((x):x is Sign=>x==='forward'||x==='reverse')
export function formula(s:State,op:Sign){
  const i=s.line
  return op==='forward'?'=C'+i+'-D'+i:'=D'+i+'-C'+i
}
export const selected=(s:State)=>s.source.orders.find(r=>r.code===s.query)
export function valueFor(s:State,field:Field){
  const result=s.plan?.row
  if(field==='amount')return s.steps.includes('price')?(result?.amount??selected(s)?.amount)?.toString():undefined
  if(!s.steps.includes('read'))return
  const source=result??s.message
  return (field==='po'?source.code:source[field]).toString()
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
export function demoCanvas(s:State, language:string){
  const result=s.rows.at(-1), plan=s.plan
  if(s.demo!=='complete'||s.round!=='replay'||s.status!=='finished'||!plan?.row||!result
    ||result.program!==plan.factory.digest||result.row.invoice!==plan.row.invoice)return
  return '/?view=canvas&lang='+encodeURIComponent(language)+'&workspaceRun='+encodeURIComponent(plan.requestId)
}
export const another=(s:State)=>s.practice.find(m=>m.invoice!==s.message.invoice&&!s.rows.some(r=>r.row.invoice===m.invoice))
export function next(s:State):Command|undefined{
  if(!s.guide)return
  if(s.status==='finished')return s.round==='lesson'&&another(s)?'another':undefined
  if(s.status!=='working')return
  // A live run may only use the tools returned by the verified plan for this message.
  const agent=s.round==='replay'||s.round==='challenge'
  if(agent&&!s.plan)return
  const actions=s.plan?.actions??standard
  const op=actions.find((k):k is Op=>!isApp(k)&&(k==='forward'||k==='reverse'?!sign(s):!s.steps.includes(k)))
  if(!op)return
  if(op==='read'&&s.work.thread&&s.work.thread!==s.message.invoice)return 'messages'
  if(appOf[op]==='sheets'&&s.work.sheet!=='ledger')return 'sheets'
  if((op==='lookup'||op==='price')&&(s.work.db.ran!==undefined||s.work.db.filter!==s.query||s.work.db.table!=='orders'))return 'database'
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
  const line=emptyRow(s.work.ledger,Math.max(2,(s.rows.at(-1)?.line??1)+1))
  if(line>rowCount)return {...s,status:'blocked',issue:'limit'}
  return {...s,demo:round==='replay'?s.demo:undefined,agentId:round==='teach'||round==='lesson'?undefined:s.agentId,work:{...s.work,thread:'',sheet:'ledger',db:{...s.work.db,table:'orders',ran:undefined,order:undefined,editor:false,filter:''}},
    line,app:'messages',message,previous:s.message,round,epoch:s.epoch+1,
    plan:undefined,status:round==='challenge'||round==='replay'?'planning':'working',control:round==='teach'?'manual':'play',steps:[],entries:[],
    recipe:round==='teach'||round==='lesson'?[]:s.recipe,issue:undefined,query:'',cells:{}}
}
export function valid(m:Message){
  return !!m&&/^[A-Z]{1,6}-[0-9]{1,6}$/.test(m.invoice)&&/^PO-[0-9]{1,6}$/.test(m.code)
    &&Number.isSafeInteger(m.billed)&&m.billed>=0&&m.billed<1e12
}
// Observe edits after the app accepts them. The tutorial is allowed to reject a
// recording for verification, never the user's change to a chat, query or cell.
function edit(s:State,change:Change,tab:Entry['tab']):State{
  const work=applyChange(s.work,change)
  let view:State={...s,work,control:'manual'}
  if(s.teaching?.active){
    const c=s.teaching
    if(change.type==='database'&&('ran' in change.patch||'table' in change.patch||
      'filter' in change.patch||'order' in change.patch||'sql' in change.patch)){
      const table=businessTable(work.db,s.source.orders)
      view.teaching={active:true,table,unsupported:!table,changed:c.changed||c.transferred}
    }else if(change.type==='cells'||change.type==='message'){
      view.teaching={...c,changed:true}
      if(change.type==='cells'&&change.sheet==='blank'&&c.table&&!c.transferred){
        const entries=Object.entries(exportCells(c.table))
        if(entries.every(([key,value])=>work.blank[key]===value))view.teaching.transferred=true
      }
    }
  }
  if(!s.guide||s.status!=='working')return view
  if(change.type==='cells'&&change.sheet==='ledger'){
    for(const [key,raw] of Object.entries(change.values)){
      if(+key.slice(1)!==s.line)continue
      const col='ABCDE'.indexOf(key[0])
      if(col<0)continue
      const op=col===4?(raw.toUpperCase().replace(/\s/g,'').startsWith('=D')?'reverse':'forward'):fields[col]
      const saved=raw.trim()&&ready(view,op)?act(view,{kind:'do',op,actor:'user',tab,text:raw}):undefined
      if(saved&&!saved.issue){
        view=saved
      }else{
        const cells={...view.cells}
        if(isField(op))delete cells[op]
        const steps=view.steps.filter(x=>col===4?x!=='forward'&&x!=='reverse':x!==op)
        view={...view,cells,steps,issue:raw?'edited':undefined}
      }
    }
  }
  return view
}
function cellFor(s:State,op:Op){
  if(isField(op))return 'ABCD'[fields.indexOf(op)]+s.line
  if(op==='forward'||op==='reverse')return 'E'+s.line
}
function guidedWork(s:State,op:Op):Work{
  const w=s.work
  const key=cellFor(s,op)
  if(key){
    const raw=isField(op)?valueFor(s,op):op==='forward'||op==='reverse'?formula(s,op):undefined
    if(raw!==undefined)return {...w,sheet:'ledger',ledger:{...w.ledger,[key]:raw}}
  }
  if(op==='search')return {...w,db:{...w.db,filter:s.message.code,table:'orders',ran:undefined,order:undefined,editor:false}}
  return w
}
export function recorded(s:State,n:number){
  const verified=s.rows.find(r=>r.line===n)
  if(!verified)return
  const {row,steps}=verified
  const raw=s.work.ledger
  const rule=steps.includes('forward')?'=C'+n+'-D'+n:'=D'+n+'-C'+n
  const values=[row.invoice,row.code,String(row.billed),String(row.amount),rule]
  const changed=values.some((v,i)=>v!==raw['ABCDE'[i]+n])||!!raw['F'+n]
  return {verified,changed}
}
export function independent(work=blankWork(),app:App='messages'):State{
  return {...fresh(sampleSource),app,work,control:'manual',guide:false,line:emptyRow(work.ledger)}
}

export function beginTeaching():State{
  const work=blankWork()
  work.db.sql=''
  return {...independent(work,'sheets'),teaching:{active:false}}
}

function act(s:State,event:Extract<Action,{kind:'do'}>):State{
  const {op,actor,tab,text}=event
  if(!isApp(op)&&op!=='another'&&!Object.hasOwn(appOf,op))return s
  if(freeMode(s))return isApp(op)&&actor==='user'?{...s,app:op}:s
  if(actor!=='user'&&op!==next(s))return s
  if(op==='another'){
    const msg=another(s)
    if(!msg||s.status!=='finished')return s
    const replay=begin(s,msg,'replay')
    return actor!=='user'&&s.control==='pause'?{...replay,control:'pause'}:replay
  }
  if(s.status==='checking'||s.status==='planning')return s
  const entry={op,actor,tab}
  const entries=[...s.entries.slice(-79),entry]
  const control=actor==='user'?'manual':s.control
  if(isApp(op)){
    const work={...s.work}
    if(actor!=='user'){
      if(op==='messages')work.thread=''
      if(op==='sheets')work.sheet='ledger'
      if(op==='database')work.db={...work.db,ran:undefined,order:undefined,editor:false,table:'orders',filter:s.query}
    }
    return {...s,work,control,app:op,entries,issue:s.status==='working'?undefined:s.issue}
  }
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
  const cell=cellFor(s,op)
  if(actor!=='user'&&cell&&s.work.ledger[cell])return {...view,control:'manual',issue:'edited'}
  const step:State={...view,work:guidedWork(view,op),entries,steps:s.steps.includes(op)?s.steps:[...s.steps,op]}
  if(op==='read'&&s.rows.some(r=>r.row.invoice===s.message.invoice)){
    return {...step,status:'blocked',issue:'duplicate'}
  }
  if(op==='search')step.query=s.message.code
  if(op==='lookup'&&(s.plan?.outcome==='missing'||!selected(s)))return {...step,status:'blocked',issue:'unknown'}
  if(isField(op))step.cells={...s.cells,[op]:valueFor(s,op)}
  if(op==='forward'||op==='reverse')step.steps=[...s.steps.filter(k=>k!=='forward'&&k!=='reverse'),op]
  if(op==='save'){
    if(actor==='pa'&&s.plan&&(s.plan.order!==s.query||s.plan.delta!==delta(s)))
      return {...s,status:'blocked',issue:'mismatch'}
    if(s.rows.length>=40)return {...s,status:'blocked',issue:'limit'}
    return {...step,status:'checking'}
  }
  return step
}

function validResult(s:State,plan:Plan){
  const row=plan.row
  if(plan.outcome==='missing'||plan.outcome==='duplicate')return row===null&&!plan.actions.includes('save')
  const order=s.source.orders.find(r=>r.code===s.message.code)
  return !!row&&!!order&&row.invoice===s.message.invoice&&row.code===s.message.code&&row.code===plan.order
    &&row.billed===s.message.billed&&row.amount===order.amount&&row.delta===plan.delta&&plan.actions.at(-1)==='save'
}

function reduce(s:State,a:Action):State{
  switch(a.kind){
    case 'work':return edit(s,a.change,a.tab)
    case 'capture':{
      if(s.guide||s.teaching?.active||a.source.revision==='local')return s
      const practice=samples(a.source)
      return {...s,practice,source:a.source,teaching:{active:true},message:practice[0]}
    }
    case 'finishTeaching':return s.teaching?{...s,teaching:{active:false}}:s
    case 'transfer':{
      if(!s.teaching?.active||Object.keys(s.work.blank).length)return s
      const table=businessTable(s.work.db,s.source.orders)
      if(!table)return s
      return {...s,app:'sheets',teaching:{active:true,table,transferred:true},
        work:{...s.work,blank:exportCells(table),sheet:'blank'}}
    }
    case 'invoice':{
      if(!s.teaching?.active||!s.practice.some(m=>m.code===a.message.code&&m.invoice===a.message.invoice&&m.billed===a.message.billed))return s
      const started=begin({...s,teaching:undefined,guide:true},a.message,'teach')
      return act(started,{kind:'do',op:'read',actor:'user',tab:'main'})
    }
    case 'guide':{
      if(s.status==='checking')return s
      if(!a.enabled)return {...s,guide:false,demo:undefined,plan:undefined,agentId:undefined,teaching:undefined,control:'manual',epoch:s.epoch+1}
      if(s.guide)return s
      if(s.source.revision==='local'&&!a.source)return s
      const base=a.source?{...fresh(a.source),work:s.work,app:s.app,epoch:s.epoch}:s
      const line=emptyRow(s.work.ledger,(base.rows.at(-1)?.line??1)+1)
      if(line>rowCount)return {...base,guide:true,control:'manual',status:'blocked',issue:'limit'}
      const message=base.practice.find(m=>!base.rows.some(r=>r.row.invoice===m.invoice))
      if(!message)return {...base,guide:true,control:'pause',status:'finished'}
      return {...base,guide:true,control:'pause',epoch:s.epoch+1,line,message,issue:undefined,plan:undefined,
        status:'working',steps:[],entries:[],recipe:[],cells:{},query:'',round:'lesson'}
    }
    case 'reset':{
      const clean=startDemo(s.source)
      return {...clean,epoch:s.epoch+1,speed:s.speed,work:{...s.work,ledger:{},sheet:'ledger',thread:'',db:clean.work.db}}
    }
    case 'start':return valid(a.message)&&s.status!=='checking'?begin({...s,teaching:undefined,guide:true},a.message,a.round):s
    case 'control':{
      if(!s.guide||s.status==='checking')return s
      const work=a.value==='play'?{...s.work,sheet:'ledger' as const,thread:'',
        db:{...s.work.db,ran:undefined,order:undefined,editor:false,table:'orders' as const,filter:s.query}}:s.work
      return {...s,work,control:a.value,issue:s.status==='working'?undefined:s.issue}
    }
    case 'speed':return [0.75,1,2,4].includes(a.value)?{...s,speed:a.value}:s
    case 'do':return act(s,a)
    case 'bind':
      // An approval belongs only to the exact row and recipe that Factory tested.
      if(!s.guide||s.agentId||s.status!=='finished'||!a.id||s.source.revision!==a.source||
        s.rows.at(-1)?.fingerprint!==a.fingerprint||!a.recipe.length||s.recipe.join()!==a.recipe.join())return s
      return {...s,agentId:a.id}
    case 'planned':
      if(!s.guide||s.epoch!==a.epoch||s.status!=='planning')return s
      if(a.value.revision!==s.source.revision||!a.value.requestId||!a.value.factory?.release||!a.value.factory.digest
        ||a.value.actions[0]!=='read'||!validResult(s,a.value)
        ||a.value.actions.some(k=>!['database','sheets'].includes(k)&&!Object.hasOwn(appOf,k)))
        return {...s,status:'blocked',issue:'planner'}
      return {...s,status:'working',plan:a.value}
    case 'retry':
      if(s.status!=='blocked')return s
      if(s.issue==='planner')return {...s,status:'planning',issue:undefined}
      return s.issue==='network'?{...s,status:'checking',issue:undefined}:s
    case 'error':return {...s,status:'blocked',issue:a.reason}
    case 'checked':{
      if(s.status!=='checking')return s
      const row=expected(s)
      if(a.value.revision!==s.source.revision||!a.value.fingerprint||
        (Object.keys(row) as (keyof Row)[]).some(k=>row[k]!==a.value.row[k]))return {...s,status:'blocked',issue:'mismatch'}
      if(s.rows.some(r=>r.row.invoice===row.invoice))return {...s,status:'blocked',issue:'duplicate'}
      return {...s,status:'finished',recipe:s.steps,issue:undefined,
        rows:[...s.rows,{...a.value,line:s.line,entries:s.entries,steps:s.steps}]}
    }
    default:return s
  }
}
export function transition(s:State,a:Action):State{
  if(s.demo==='watching'){
    // Only the viewer can start the second part or replay from the handoff.
    if(next(s)==='another'){
      if(a.kind!=='reset'&&!(a.kind==='do'&&a.op==='another'&&a.actor==='user'&&a.tab==='main'))return s
    }else if(!(a.kind==='do'&&a.actor!=='user')&&!['planned','checked','error','retry'].includes(a.kind))return s
  }
  const state=reduce(s,a)
  if(state.demo==='watching'&&a.kind==='checked'&&state.status==='finished'){
    if(next(state)==='another')return {...state,control:'pause',revision:s.revision+1}
    return {...state,demo:'complete',control:'manual',epoch:s.epoch+1,revision:s.revision+1}
  }
  return state===s?s:{...state,revision:s.revision+1}
}
