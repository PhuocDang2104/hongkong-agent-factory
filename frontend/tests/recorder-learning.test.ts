import { expect, it } from 'vitest'
import { keyframes } from '../src/features/studio/recorder/learn/media'
import { guidance } from '../src/features/studio/recorder/learn/workbook'
import { remember,patterns,type Episode,type Journal } from '../src/features/studio/recorder/learn/journal'
import { describe } from '../src/features/studio/recorder/learn/contracts'

const en=(_:string,english:string)=>english
function example(id:string,op='>'):Episode {
  return {id,time:10,program:{source:'incidents',steps:[{skill:'filter',args:['acknowledged',op,'15']}]}}
}
it('covers quiet clips as well as changes, with no duplicate frames',()=>{
  const samples=Array.from({length:60},(_,i)=>({ms:250*i,change:i===23?9:.1}))
  const frames=keyframes(samples)
  expect(frames).toHaveLength(12)
  expect(frames).toContain(23*250)
  expect(frames[0]).toBe(0)
  expect(frames.at(-1)).toBe(59*250)
  expect(frames).toEqual([...new Set(frames)].sort((a,b)=>a-b))
})
it('asks about meaningful boundaries before recording a comparison',()=>{
  let value=''
  const step={skill:'filter',args:['amount','','12']}
  const guide=guidance(en,step,(_,v)=>{value=v})
  expect(guide?.text).toContain('exactly 12')
  guide?.answers.find(a=>a.label==='>=')?.apply()
  expect(value).toBe('>=')
  step.args[1]=value
  expect(guidance(en,step,()=>{})).toBeUndefined()
  expect(describe(step,en)).toBe('amount >= 12')
})
it('counts only distinct, completed active episodes and keeps variants separate',()=>{
  const journal:Journal={status:'active',episodes:[]}
  for(const status of ['paused','idle','stopped'] as const) {
    expect(remember({...journal,status},example('one')).episodes).toHaveLength(0)
  }
  const first=remember(journal,example('a'))
  expect(remember(first,example('a')).episodes).toHaveLength(1)
  expect(patterns([example('a'),example('a'),example('b','>=')])).toHaveLength(0)
  expect(patterns([example('a'),example('b'),example('c','>=')])[0]).toHaveLength(2)
  expect(Array.from({length:51},(_,i)=>example('r'+i)).reduce(remember,journal).episodes).toHaveLength(40)
})
