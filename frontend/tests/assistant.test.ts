import {describe,it,expect} from 'vitest'
import {activity,readActivityFilter} from '../src/features/studio/assistant/agents'
import {businessTable,programForTable} from '../src/features/studio/recorder/workspace/training'
import {beginTeaching,fresh,standard,transition,type State} from '../src/features/studio/recorder/workspace/model'
import {sampleSource} from '../src/features/studio/recorder/workspace/work'

const sample={...sampleSource,revision:'1'.repeat(64)}
describe('Teach from the new assistant',()=>{
  it('begins in an empty workbook without touching free work or starting a recording',()=>{
    const start=beginTeaching()
    expect(start).toMatchObject({guide:false,control:'manual',app:'sheets',teaching:{active:false},
      work:{sheet:'blank',blank:{},ledger:{},sent:[],db:{sql:''}}})
    const ready=transition(start,{kind:'capture',source:sample})
    expect(ready.teaching?.active).toBe(true)
    const local=transition(ready,{kind:'work',tab:'main',change:{type:'message',
      message:{at:1,id:'a',text:'PRIVATE',thread:'HD-001'}}})
    expect(JSON.stringify(local.teaching)).not.toContain('PRIVATE')
    const one=transition(local,{kind:'invoice',message:ready.practice[1]})
    expect(one).toMatchObject({round:'teach',control:'manual',guide:true,steps:['read'],message:{invoice:'HD-008'}})
    expect(one.work.sent).toHaveLength(1)
    expect(one.teaching).toBeUndefined()
  })
  it('rejects an invented sample or a stale import request',()=>{
    const state=transition(beginTeaching(),{kind:'capture',source:sample})
    expect(transition(state,{kind:'invoice',message:{...state.message,billed:12}})).toBe(state)
    const changed=transition(state,{kind:'work',tab:'main',change:{type:'cells',sheet:'blank',values:{A1:'existing'}}})
    expect(transition(changed,{kind:'transfer'}).work.blank).toEqual({A1:'existing'})
  })
  it('maps a numeric SELECT into a fresh workflow, with no raw SQL and no user messages',()=>{
    const start=transition(beginTeaching(),{kind:'capture',source:sample})
    const sql='SELECT code, billed, amount FROM orders WHERE amount >= 180000000 ORDER BY amount DESC LIMIT 3'
    const db=transition(start,{kind:'work',tab:'main',change:{type:'database',patch:{sql,ran:sql}}})
    expect(db.teaching?.table?.rows[0]).toEqual({code:'PO-008',billed:240080000,amount:240000000})
    const sheet=transition(db,{kind:'transfer'})
    expect(sheet.work.blank).toMatchObject({A1:'code',B1:'billed',C1:'amount',A2:'PO-008'})
    const solved=transition(sheet,{kind:'work',tab:'main',change:{type:'cells',sheet:'blank',values:{D2:'=B2-C2'}}})
    expect(programForTable(solved)).toEqual({source:'orders',steps:[
      {skill:'filter',args:['amount','>=','180000000']},{skill:'sort',args:['amount','desc']},
      {skill:'take',args:['3']},{skill:'compute',args:['billed','-','$amount','result']},
      {skill:'select',args:['code','billed','amount','result']},
    ]})
    const changed=transition(solved,{kind:'work',tab:'main',change:{type:'cells',sheet:'blank',values:{C2:'99'}}})
    expect(programForTable(changed)).toBeUndefined()
  })
  it('does not promote live edits, raw strings or unsupported queries to an agent',()=>{
    const db=beginTeaching().work.db
    for(const ran of ['DELETE FROM orders',"SELECT * FROM orders WHERE code='personal'",
      "SELECT * FROM orders WHERE vendor LIKE '%Ho%'","SELECT count(*) AS total FROM orders"]){
      expect(businessTable({...db,ran},sample.orders)).toBeUndefined()
    }
    const valid=businessTable({...db,ran:'SELECT code, delta FROM invoices WHERE delta > 0'},sample.orders)
    expect(valid?.rows).toEqual([{code:'PO-008',delta:80000}])
    expect(valid?.steps[0].skill).toBe('compute')
  })
})

describe('Database demonstrations',()=>{
  it('keeps a header sort after an SQL limit in both the transferred table and the replay',()=>{
    const start=transition(beginTeaching(),{kind:'capture',source:sample})
    const sql='SELECT code, amount FROM orders WHERE amount >= 80000000 LIMIT 3'
    const sorted=transition(start,{kind:'work',tab:'main',change:{type:'database',patch:{
      editor:true,sql,ran:sql,order:{name:'amount',direction:1}}}})
    const sheet=transition(sorted,{kind:'transfer'})
    expect(sheet.work.blank).toMatchObject({A2:'PO-009',A3:'PO-001',A4:'PO-008'})
    expect(programForTable(sheet)?.steps).toEqual([
      {skill:'filter',args:['amount','>=','80000000']},
      {skill:'take',args:['3']},
      {skill:'sort',args:['amount','asc']},
      {skill:'select',args:['code','amount']},
    ])
    const dirty=transition(sorted,{kind:'work',tab:'main',change:{type:'database',patch:{sql:'SELECT * FROM invoices'}}})
    expect(programForTable(dirty)).toBeUndefined()
    expect(transition(dirty,{kind:'transfer'})).toBe(dirty)
    const vendor=transition(start,{kind:'work',tab:'main',
      change:{type:'database',patch:{order:{name:'vendor',direction:-1}}}})
    expect(programForTable(vendor)).toBeUndefined()
  })
})

describe('Save and keep working',()=>{
  it('attaches only the approved recording, keeps the same sheet, and detaches for new teaching',()=>{
    const start=fresh(sample)
    const row={...start.message,amount:start.message.billed,delta:0}
    const finished:State={...start,status:'finished',round:'teach',recipe:standard,steps:standard,
      rows:[{fingerprint:'verified',revision:sample.revision,row,line:2,steps:standard,entries:[],program:'test'}]}
    const bind={kind:'bind' as const,id:'agent',fingerprint:'verified',source:sample.revision,recipe:standard}
    expect(transition(start,bind)).toBe(start)
    expect(transition(finished,{...bind,source:'older'})).toBe(finished)
    expect(transition(finished,{...bind,fingerprint:'different'})).toBe(finished)
    expect(transition(finished,{...bind,recipe:standard.slice(1)})).toBe(finished)
    const attached=transition(finished,bind)
    expect(attached.agentId).toBe('agent')
    expect(transition(attached,{...bind,id:'other'})).toBe(attached)
    expect(attached.work).toBe(finished.work)
    expect(attached.rows).toBe(finished.rows)
    const next={kind:'start' as const,round:'challenge' as const,message:sample.orders[1]}
    expect(transition(attached,next)).toMatchObject({agentId:'agent',status:'planning',recipe:standard})
    for(const round of ['teach','lesson'] as const)expect(transition(attached,{...next,round}).agentId).toBeUndefined()
    expect(transition(attached,{kind:'guide',enabled:false}).agentId).toBeUndefined()
    expect(transition(attached,{kind:'reset'}).agentId).toBeUndefined()
  })
})

describe('Activity links',()=>{
  it('retains the selected agent and run kind across receipts and language changes',()=>{
    const scope='04a354f7-6a00-46a8-bdb5-d58349f4822d'
    for(const language of ['vi','en']){
      const url=new URL(activity(language,{scope,kind:'run'}),'https://atoms.test')
      expect(url.searchParams.get('lang')).toBe(language)
      expect(url.searchParams.get('tab')).toBe('activity')
      expect(readActivityFilter(url.search)).toEqual({scope,kind:'run'})
    }
    expect(readActivityFilter('?kind=other&scope=text')).toEqual({scope:null,kind:'all'})
    expect(activity('vi',{scope:null,kind:'saved'})).toBe('/?view=pa&lang=vi&tab=activity&kind=saved')
  })
})
