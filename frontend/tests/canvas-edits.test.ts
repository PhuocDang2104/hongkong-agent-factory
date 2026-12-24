import { describe, expect, it } from 'vitest'
import { compileEdits, directEdit, attachedGate, type Canvas, type Edit } from '../src/features/studio/canvasEdits'
import { defaults } from '../src/features/studio/supplier/types'
import { hasReview, resolveChain, validPath } from '../src/features/studio/supplier/flow'
import { deskGraph, checkGraph } from '../src/features/studio/pipeline'
import { recommend } from '../src/features/studio/proactive'

const initial:Canvas={config:defaults}
const apply=(before:Canvas,edit:Edit)=>compileEdits(before,[edit],false).after
const ask=(before:Canvas,text:string)=>apply(before,directEdit(text,!!before.config)!)
describe('Typed edits from Query, model and Proactive mode',()=>{
  it('matches the exact reported two-turn request without disabling the Gmail branch',()=>{
    const first=ask(initial,'add hitl skill in the Send node')
    expect(first.config).toMatchObject({gmail:true,reviewDraft:true,verifySend:true})
    const next=ask(first,'delete hitl in the Gmail drafts')
    expect(next.config).toMatchObject({gmail:true,reviewDraft:false,verifySend:true})
    expect(defaults).toMatchObject({reviewDraft:true,verifySend:false})
    expect(hasReview(next.config!,'sheet')).toBe(true)
    expect(ask(next,'Thêm HITL vào Nháp Gmail').config?.reviewDraft).toBe(true)
  })
  it('removes a gate without creating a hidden attachment on any other node',()=>{
    const c=ask(initial,'Bỏ HITL ở Gmail drafts')
    expect(c.config).toMatchObject({reviewDraft:false,verifySend:false,reviewSheet:true})
    const d=ask(c,'Remove HITL from Status sheet')
    expect(d.config).toMatchObject({reviewSheet:false,gmail:true,reviewDraft:false,verifySend:false})
    const both=ask(d,'Add HITL to Send')
    expect(ask(both,'Remove human-in-the-loop from Send').config).toMatchObject({reviewDraft:false,verifySend:false})
    expect(()=>ask(c,'Remove HITL from Gmail drafts')).toThrow()
    expect(()=>ask(both,'Add HITL to Send')).toThrow()
  })
  it.each(['What if I remove HITL from Gmail drafts?', 'Remove HITL and send automatically', 'Do not add hitl to send',
    'add hitl in Gmail or Send','Nếu bỏ HITL ở Send thì sao?', 'add HITL to Send?'])('never applies ambiguous text directly: %s',prompt=>{
    expect(directEdit(prompt,true)).toBeUndefined()
  })
  it('inserts, moves and reconnects processing nodes without losing controls',()=>{
    let current=ask(initial,'Add Deduplicate after Match records')
    current=ask(current,'Add Top 3 after Filter')
    expect(resolveChain(current.config!)).toEqual(['dedupe','filter','top3'])
    current=ask(current,'Thêm HITL vào Top 3')
    current=apply(current,{op:'move_step',target:'top3',after:'dedupe'})
    expect(resolveChain(current.config!)).toEqual(['dedupe','top3','filter'])
    expect(validPath(current.config!)).toBe(true)
    expect(current.config?.checks).toEqual(['top3'])
    current=ask(current,'Remove Top 3')
    expect(current.config?.checks).toEqual([])
    expect(validPath(current.config!)).toBe(true)
  })
  it('proposals do not edit the source or guess an unavailable target',()=>{
    const idea=recommend(initial,false)!
    expect(idea.change.after.config?.verifySend).toBe(true)
    expect(recommend(initial,false,'drafts')).toBeUndefined()
    expect(()=>compileEdits(initial,[{op:'add_review',target:'send'},{op:'add_step',target:'unsupported'}],false)).toThrow()
    expect(initial.config?.verifySend).toBe(false)
  })
  it('targets one specific task on a general canvas, preserving earlier approvals',()=>{
    const graph=deskGraph('banking')
    const out=graph.nodes.find(n=>n.data.skill==='output')!
    const start=apply({graph},{op:'add_review',target:out.id})
    const both=ask(start,'Add HITL to Deduplicate')
    const final=ask(both,'delete hitl in the Deduplicate node').graph!
    expect(attachedGate(final,out)).toBeTruthy()
    expect(final.nodes.filter(n=>n.data.skill==='hitl')).toHaveLength(1)
    expect(checkGraph(final)).toHaveLength(graph.nodes.length+1)
  })
})
