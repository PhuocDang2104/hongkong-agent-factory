import {expect,it} from 'vitest'
import {change,controls,explain} from '../src/features/studio/assistant/workflow'
import type {Agent} from '../src/features/studio/assistant/agents'
import {compareNoteNumbers,describe} from '../src/features/studio/recorder/learn/contracts'

const en=(_:string,s:string)=>s
const vi=(s:string)=>s

it('shows each alternative and its correct operand in the explanation and recording review',()=>{
  const filter={skill:'filter',args:['amount','!=','$declared','or','service','contains','cdn']}
  expect(explain(filter,en)).toBe('Amount != Declared or Service contains cdn')
  expect(describe(filter,vi)).toBe('amount != declared hoặc service chứa cdn')
  expect(explain({skill:'compute',args:['price','>','5000','overpriced']},en)).toBe('overpriced = price > 5,000')
})

it('keeps limits on individual clauses independent and catches unmentioned thresholds',()=>{
  const step={skill:'filter',args:['weight','<','3','or','size','>=','25']}
  const program={source:'inventory',steps:[step]}
  expect(compareNoteNumbers('3 or 25',program)).toBeUndefined()
  expect(compareNoteNumbers('3 or 55',program)).toEqual({steps:'3 · 25',note:'55'})
  const options=controls({spec:{program}} as Agent,en)
  expect(options.map(o=>o.field)).toEqual([2,6])
  expect(change(program,options[1],'9').steps[0].args).toEqual(['weight','<','3','or','size','>=','9'])
  expect(step.args[6]).toBe('25')
})
