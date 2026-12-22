import { expect, it } from 'vitest'
import { exceptions, reportFor, type Bank } from '../src/features/studio/bank'
import { briefs, templates, type Extra } from '../src/features/studio/bfsi'
import { initialRecord, type Desk } from '../src/features/studio/operations'

const today = '2026-12-22'
const b: Bank = { profile:[{ code:'X',team:'Test',role:'Ops',platform:'Cloud',name:'A',asOf:today }],
  orders:[],quotes:[],requests:[],policies:[],feeds:[],batches:[],services:[],incidents:[],vendors:[] }
const atm: Bank = { ...b, terminals:[{code:'T',zone:'HQ',owner:'X',policy:'TQ-16'}] }
const audit: Bank = { ...b, findings:[{code:'F',control:'SOD',unit:'A',cycle:'Q1',severity:'high',policy:'TL-20'}] }
const tx = {code:'T1',terminal:'T',date:today,journal:100,switch:100,debit:100,reversed:0,postings:1,policy:'GD-14'}
const action = {code:'A1',finding:'F',state:'submitted',owner:'X',due:today,revision:2,policy:'KN-17'}
const proof = {code:'E',action:'A1',revision:2,reviewer:'Y',validTo:today,policy:'BC-18'}
const grant = {code:'G',unit:'IT',scope:'IT',duty:'maker',system:'A',holder:'X',validTo:today,revoked:false,policy:'PQ-19'}
const cash = [20,21,22].map((n,i) => ({code:'C'+n,terminal:'T',date:'2026-12-'+n,
  opening:50-i*10,load:0,dispensed:10,counted:40-i*10,policy:'TM-13'}))
const run = (report:Extra, data:Bank) => exceptions(data,report,true).lines

it.each([...templates.atm,...templates.compliance])('routes both languages for %s', job => {
  for (const prompt of briefs[job]) {
    expect(reportFor(prompt)).toBe(job)
    expect(initialRecord({id:'new',bank:b,session:{versions:[{request:prompt}]}} as Desk).settings.action).toBe('report')
  }
})
it.each([
  [100,100,0,1,0], [0,0,100,1,0], [100,99,0,1,1], [0,100,0,1,1], [null,100,0,1,1], [100,100,0,2,1],
])('journal %i, switch %i, reversed %i, postings %i', (journal,switchAmount,reversed,postings,want) => {
  expect(run('journal',{...atm,journals:[{...tx,journal,switch:switchAmount!,reversed:reversed!,postings:postings!}]})).toHaveLength(want!)
})
it('calculates a two-day runway, blocks gaps and distinguishes a one-dong shortfall',()=>{
  expect(run('forecast',{...atm,balances:cash})).toEqual([])
  const less = cash.map(r=>({...r,opening:r.opening-1,counted:r.counted-1}))
  expect(run('forecast',{...atm,balances:less})[0]).toContain('1 VND')
  expect(run('forecast',{...atm,balances:[cash[0],cash[0],cash[2]]})[0]).toContain('xác minh')
  expect(run('cash',{...atm,balances:[{...cash[1],counted:null}]})).toHaveLength(1)
})
it('checks weekday ageing and missing evidence, excluding closed and not overdue cases',()=>{
  const ticket = {code:'D',transaction:'T1',owner:'X',state:'open',evidence:true,opened:'2026-12-18',policy:'TS-15'}
  const disputes = [ticket,{...ticket,code:'D2',opened:'2026-12-17'},{...ticket,code:'D3',evidence:false},
    {...ticket,code:'D4',transaction:'UNKNOWN'}, {...ticket,code:'D5',evidence:false,state:'closed'}]
  expect(run('disputes',{...atm,journals:[tx],disputes}).map(l=>l.split(' ')[0])).toEqual(['D2','D3','D4'])
})
it('orders overdue findings and excludes closed or due today',()=>{
  const actions = [action,{...action,code:'A2',due:'2026-12-01',state:'closed'},
    {...action,code:'A3',due:'2026-12-21'}, {...action,code:'A4',due:'2026-12-01'}]
  expect(run('deadlines',{...audit,actions}).map(l=>l.split(' ')[0])).toEqual(['A4','A3'])
})
it.each([[[],1],[[proof],0],[[{...proof,reviewer:'X'}],1],[[{...proof,revision:1}],1],
  [[{...proof,validTo:'2026-12-21'}],1],[[{...proof,revision:1},proof],0]] as [typeof proof[],number][])(
  'requires independent current evidence %j', (proofs,n)=>expect(run('evidence',{...audit,actions:[action],proofs})).toHaveLength(n))
it('checks conflicts per person and system, ignoring withdrawn rights',()=>{
  const checker = {...grant,code:'G2',duty:'checker'}
  for (const change of [{revoked:true},{system:'B'},{holder:'Y'}])
    expect(run('access',{...audit,grants:[grant,{...checker,...change}]})).toEqual([])
  expect(run('access',{...audit,grants:[grant,checker]})[0]).toContain('SoD')
  expect(run('access',{...audit,grants:[{...grant,scope:'HR'}]})[0]).toContain('Sai đơn vị')
})
it('requires distinct cycles in the same unit and an open action',()=>{
  const f = audit.findings![0]
  const repeat = (unit:string,cycle:string,state:string)=>run('recurrence',{...audit,
    findings:[f,{...f,code:'F2',unit,cycle}],actions:[{...action,state}]})
  expect(repeat('A','Q1','open')).toEqual([])
  expect(repeat('B','Q2','open')).toEqual([])
  expect(repeat('A','Q2','closed')).toEqual([])
  expect(repeat('A','Q2','open')).toHaveLength(1)
})
it('declines reports from another register',()=>{
  expect(()=>run('cash',audit)).toThrow()
  expect(()=>run('evidence',atm)).toThrow()
})
