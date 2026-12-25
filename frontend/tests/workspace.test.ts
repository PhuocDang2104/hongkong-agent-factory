import {describe,expect,it} from 'vitest'
import {demoCanvas,expected,fresh,next,startDemo,transition,valid,type Command,type Plan,type Source,type State} from '../src/features/studio/recorder/workspace/model'

const source:Source={source:'test',revision:'one',orders:[
  {invoice:'A-1',code:'PO-1',request:'R1',vendor:'V',amount:3000,billed:3000},
  {invoice:'B-2',code:'PO-2',request:'R2',vendor:'V',amount:5000,billed:5001}
]}
const run=(s:State,op:Command,text?:string)=>transition(s,{kind:'do',op,actor:'user',tab:'main',text})
const planned=(s:State,changes:Partial<Plan>={})=>transition(s,{kind:'planned',epoch:s.epoch,
  value:{model:'test',revision:s.source.revision,requestId:'a'.repeat(32),order:s.message.code,delta:-1,outcome:'review',
    row:{...s.message,amount:5000,delta:-1},
    factory:{release:'qa',digest:'verified',version:1,skills:[],query:'',reason:'',job:'qa',proofRun:'1'},
    actions:['read','sheets','billed','database','search','lookup','price','sheets','amount','reverse','po','invoice','save'],
    ...changes}})
const advance=(s:State)=>transition(s,{kind:'do',op:next(s)!,actor:'pa',tab:'main'})
function finish(s:State){
  for(let i=0;i<30&&s.status==='working';i++)s=advance(s)
  expect(s.status).toBe('checking')
  return s
}
function verify(s:State,revision='one'){
  return transition(s,{kind:'checked',value:{row:expected(s),revision,program:'verified',fingerprint:'receipt'}})
}
describe('Workspace actor and recording',()=>{
  it('keeps both demo rounds view-only, then opens the checked workbook for editing',()=>{
    const start=startDemo(source)
    const handoff=verify(finish(start))
    expect(next(handoff)).toBe('another')
    expect(handoff.control).toBe('pause')
    expect(advance(handoff)).toBe(handoff)
    expect(transition(handoff,{kind:'reset'})).toMatchObject({demo:'watching',round:'lesson',rows:[],steps:[]})
    const preparing=run(handoff,'another')
    expect(preparing).toMatchObject({control:'play',round:'replay',status:'planning'})
    const replay=planned(preparing)
    const checking=finish(replay)
    const edit={kind:'work',tab:'main',change:{type:'cells',sheet:'ledger',values:{A4:'Free'}}} as const
    for(const s of [start,handoff,preparing,replay,checking]){
      expect(run(s,'sheets')).toBe(s)
      if(s!==handoff)expect(run(s,'another')).toBe(s)
      expect(transition(s,edit)).toBe(s)
      expect(transition(s,{kind:'control',value:'pause'})).toBe(s)
      expect(transition(s,{kind:'guide',enabled:false})).toBe(s)
    }
    const offline=transition(checking,{kind:'error',reason:'network'})
    expect(offline).toMatchObject({demo:'watching',status:'blocked'})
    expect(transition(offline,edit)).toBe(offline)
    const free=verify(transition(offline,{kind:'retry'}))
    expect(free).toMatchObject({demo:'complete',guide:true,control:'manual',app:'sheets'})
    expect(free.rows).toHaveLength(2)
    for(const pending of [start,handoff,replay,checking,offline])expect(demoCanvas(pending,'vi')).toBeUndefined()
    expect(demoCanvas(free,'vi')).toBe('/?view=canvas&lang=vi&workspaceRun='+'a'.repeat(32))
    expect(demoCanvas({...free,rows:free.rows.map(r=>({...r,program:'another'}))},'en')).toBeUndefined()
    expect(demoCanvas(transition(free,{kind:'reset'}),'en')).toBeUndefined()
    expect(transition(free,edit).work.ledger).toMatchObject({A2:'A-1',A3:'B-2',A4:'Free'})
    expect(run(free,'database')).toMatchObject({app:'database',entries:free.entries})
    expect(transition(free,{kind:'reset'})).toMatchObject({demo:'watching',control:'play',rows:[]})
    expect(transition(free,{kind:'start',round:'challenge',message:source.orders[0]}).demo).toBeUndefined()
  })
  it('binds data to fields and repeats manual order and chosen formula',()=>{
    let lesson=run(fresh(source),'read')
    for(const op of ['billed','search','lookup','price','amount','forward','reverse','po','invoice','save'] as const){
      lesson=run(lesson,op)
    }
    const checked=verify(lesson)
    expect(checked.recipe).toEqual(['read','billed','search','lookup','price','amount','reverse','po','invoice','save'])
    const awaiting=run(checked,'another')
    expect(awaiting.status).toBe('planning')
    expect(next(awaiting)).toBeUndefined()
    expect(run(awaiting,'read')).toBe(awaiting)
    expect(finish(planned(awaiting)).plan?.outcome).toBe('review')
    const replay=finish(planned(awaiting))
    expect(replay.steps).toEqual(checked.recipe)
    expect(expected(replay)).toEqual({invoice:'B-2',code:'PO-2',billed:5001,amount:5000,delta:-1})
  })
  it('keeps a single-step handoff paused and rejects a stale auto-click',()=>{
    const handoff=transition(verify(finish(fresh(source))),{kind:'control',value:'pause'})
    const second=advance(handoff)
    expect(second.control).toBe('pause')
    expect(second.round).toBe('replay')
    expect(transition(second,{kind:'do',op:'another',actor:'pa',tab:'main'})).toBe(second)
  })
  it('requires reconciliation and the same catalog revision, only commits once',()=>{
    const attempt=finish(fresh(source))
    expect(run(attempt,'save')).toBe(attempt)
    expect(verify(attempt,'two')).toMatchObject({status:'blocked',issue:'mismatch',rows:[]})
    const done=verify(attempt)
    expect(verify(done)).toBe(done)
    const duplicate=transition(done,{kind:'start',message:done.message,round:'challenge'})
    expect(advance(planned(duplicate,{actions:['read'],outcome:'duplicate',order:'',delta:null,row:null}))).toMatchObject({issue:'duplicate',rows:done.rows})
    const reset=transition(attempt,{kind:'reset'})
    expect(verify(reset)).toBe(reset)
  })
  it('stops on invalid plans and ignores plans from a previous round',()=>{
    const waiting=run(verify(finish(fresh(source))),'another')
    expect(planned(waiting,{revision:'old'})).toMatchObject({issue:'planner',status:'blocked'})
    expect(planned(waiting,{row:null})).toMatchObject({issue:'planner',status:'blocked'})
    const reset=transition(waiting,{kind:'reset'})
    expect(planned(reset)).toBe(reset)
    const retry=transition(transition(waiting,{kind:'error',reason:'planner'}),{kind:'retry'})
    expect(retry.status).toBe('planning')
    expect(next(retry)).toBeUndefined()
  })
  it('requires source values, a valid grouping of digits and a typed expression',()=>{
    const start=run(fresh(source),'read')
    expect(run(start,'search','PO-2').issue).toBe('wrong')
    expect(run(start,'billed','30.00').issue).toBe('wrong')
    expect(run(start,'billed','3.000 ₫').cells.billed).toBe('3000')
    expect(run(start,'amount').issue).toBe('earlier')
    const row=finish(start)
    const editable:State={...row,status:'working',steps:row.steps.slice(0,-2)}
    expect(run(editable,'reverse','=D3-C3').issue).toBe('formula')
    expect(run(editable,'forward','=C2-D2').steps).toContain('forward')
    expect(valid({...start.message,billed:-1})).toBe(false)
    expect(valid({...start.message,billed:0})).toBe(true)
  })
})
