import { describe,expect,it } from 'vitest'
import { compileEdits, type Canvas, type Edit } from '../src/features/studio/canvasEdits'
import { decide,effects,observeIntent,trackIntent,withIntent } from '../src/features/studio/intent'
import { recommend } from '../src/features/studio/proactive'
import { inputWorkflow } from '../src/features/studio/inputReport'
import { block, checkGraph, wire } from '../src/features/studio/pipeline'
import { defaults } from '../src/features/studio/supplier/types'
import { starter } from '../src/features/studio/factory'

const add:Edit={op:'add_review',target:'tableReport',after:''}
const draft:Canvas={graph:inputWorkflow(['textInput','tableReport'])}
const approved=compileEdits(draft,[add],false).after
const reason='The brief calls for sign-off.'
const output={...add,target:'output'}

describe('Revision-specific intent',()=>{
  it('distinguishes an approved deletion from a structural change, including after reopen',()=>{
    const confirmed=trackIntent(undefined,draft,approved,true)
    const uncertain=trackIntent(undefined,draft,approved)
    expect(confirmed.choices).toEqual([{skill:'hitl',anchor:'output',status:'waived'}])
    expect(uncertain.choices?.[0].status).toBe('uncertain')
    for(const edit of [output,add]){
      expect(recommend(draft,false,undefined,{edits:[edit],reason},undefined,confirmed)).toBeUndefined()
      expect(recommend(draft,false,undefined,{edits:[edit],reason},undefined,uncertain)).toBeUndefined()
      expect(recommend(draft,false,undefined,{clarification:edit,reason},approved,uncertain)?.ask).toBe(true)
    }
    const revised=withIntent(starter,confirmed)
    expect(starter.versions[0].intent).toBeUndefined()
    expect(observeIntent(JSON.parse(JSON.stringify(revised.versions.at(-1))),draft)).toEqual(confirmed)
    expect(trackIntent(confirmed,approved,draft,true).choices?.[0].status).toBe('required')
  })
  it('dismissal suppresses just that effect and never waives a policy or a different step',()=>{
    const canvas:Canvas={config:defaults}
    const first=recommend(canvas,false,undefined,{edits:[{op:'add_review',target:'join'}],reason})!
    const intent=decide(trackIntent(undefined,canvas),first.effect,'dismissed')
    expect(intent.choices).toBeUndefined()
    const current=trackIntent(intent,{config:{...defaults,limit:8}})
    expect(recommend(canvas,false,undefined,{edits:first.change.edits,reason},undefined,current)).toBeUndefined()
    expect(recommend(canvas,false,undefined,{edits:[{op:'add_review',target:'send'}],reason},undefined,current)).toBeDefined()
  })
  it('reflects the actual effect of a compiled transform, including an equivalent recipe',()=>{
    const source=block('input',0,0)
    source.data.text='Never forward this private value'
    const out=block('output',200,0)
    const canvas:Canvas={graph:{nodes:[source,out],edges:[wire(source.id,out.id)]}}
    for(const target of ['parse','extract','unique']){
      const edits:Edit[]=[{op:'add_step',target,after:source.id}]
      const idea=recommend(canvas,false,undefined,{edits,reason:'The user requested this transform.'})!
      expect(idea.effect).toEqual({skill:target,anchor:''})
      expect(effects(idea.change.after)).toContainEqual(idea.effect)
      const removed=trackIntent(undefined,canvas,idea.change.after,true)
      expect(JSON.stringify(removed)).not.toContain('private value')
      expect(recommend(canvas,false,undefined,{edits,reason},undefined,removed)).toBeUndefined()
    }
    const skill=block('recipe',120,0)
    skill.data.recipe={name:'Normalize',steps:[{op:'unique'}]}
    const reused:Canvas={graph:{nodes:[source,skill,out],edges:[wire(source.id,skill.id),wire(skill.id,out.id)]}}
    expect(checkGraph(reused.graph)).toHaveLength(3)
    expect(recommend(reused,false,undefined,{edits:[{op:'add_step',target:'unique',after:skill.id}],reason})).toBeUndefined()
    const merge=block('merge',170,0),other=block('rss',0,130)
    const combined:Canvas={graph:{nodes:[source,skill,other,merge,out],edges:[
      wire(source.id,skill.id),wire(skill.id,merge.id),wire(other.id,merge.id),wire(merge.id,out.id)]}}
    const addUnique:Edit={op:'add_step',target:'unique',after:merge.id}
    expect(checkGraph(combined.graph)).toHaveLength(5)
    expect(recommend(combined,false,undefined,{edits:[addUnique],reason})?.effect).toEqual({skill:'unique',anchor:''})
  })
})
