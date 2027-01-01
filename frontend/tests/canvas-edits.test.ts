import { describe, expect, it } from 'vitest'
import { compileEdits, directEdit, attachedGate, type Canvas, type Edit } from '../src/features/studio/canvasEdits'
import { defaults } from '../src/features/studio/supplier/types'
import { needsConfirmation } from '../src/features/studio/collaboration/commands'
import { supplierLayout, restoreTrackerNode, deleteTrackerNode, hasReview, resolveChain, validPath } from '../src/features/studio/supplier/flow'
import { removeSkill, addSkill, deskGraph, checkGraph, requireApproval, wire } from '../src/features/studio/pipeline'
import { inputKinds, inputWorkflow } from '../src/features/studio/inputReport'
import { recommend, reviewKey } from '../src/features/studio/proactive'

const initial:Canvas={config:defaults}
const apply=(before:Canvas,edit:Edit)=>compileEdits(before,[edit],false).after
const ask=(before:Canvas,text:string)=>apply(before,directEdit(text,!!before.config)!)
describe('Typed edits from Query, model and Proactive mode',()=>{
  it.each([[17,9],[9,17],[2,37]])('rejects conflicting caps %i and %i before any edit',(a,b)=>{
    const limit=(value:number):Edit=>({op:'limit',target:String(value)})
    const input=structuredClone(initial)
    expect(()=>compileEdits(input,[limit(a),{op:'add_review',target:'send'},limit(b)],false)).toThrow(/one row limit/)
    expect(input).toEqual(initial)
    expect(compileEdits(input,[limit(a),limit(a)],true).edits).toHaveLength(1)
    expect(needsConfirmation([limit(a)],'Limit to '+a)).toBe(true)
    expect(needsConfirmation([{op:'add_review',target:'send'}],'Add review',true)).toBe(true)
    expect(needsConfirmation([{op:'focus_step',target:'send'}],'Show Send',true)).toBe(false)
  })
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
    const answer={reason:'The brief requires a separate check before sending.',
      edits:[{op:'add_review',target:'send'} as Edit]}
    expect(recommend(initial,false)).toBeUndefined()
    const idea=recommend(initial,false,undefined,answer)!
    expect(idea.change.after.config?.verifySend).toBe(true)
    expect(recommend(initial,false,undefined,answer,idea.change.after)).toBeUndefined()
    expect(recommend(initial,false,'drafts',answer)).toBeUndefined()
    expect(()=>compileEdits(initial,[{op:'add_review',target:'send'},{op:'add_step',target:'unsupported'}],false)).toThrow()
    expect(initial.config?.verifySend).toBe(false)
  })
  it('retains the inbox and Gmail branch commands alongside individual node deletion',()=>{
    for(const name of ['the Mail inbox node','Gmail']){
      expect(directEdit('Remove '+name,true)).toBeUndefined()
      expect(directEdit('Delete '+name,true)?.op).toBe('remove_step')
    }
  })
  it('deletes exactly the selected step and supports a completely empty tracker',()=>{
    let config=defaults
    const ids=supplierLayout(config).spots.map(n=>n.id)
    expect(ids).toHaveLength(11)
    for(const id of ids){
      const before=supplierLayout(config).spots.map(n=>n.id)
      config=deleteTrackerNode(config,id)
      const {spots,links}=supplierLayout(config)
      expect(spots.map(n=>n.id)).toEqual(before.filter(k=>k!==id))
      expect(links.every(pair=>pair.every(k=>spots.some(n=>n.id===k)))).toBe(true)
      expect(validPath(config)).toBe(false)
      expect(recommend({config},false,undefined,{reason:'Check this row.',edits:[{op:'add_review',target:'join'}]})).toBeUndefined()
    }
    expect(supplierLayout(config).spots).toHaveLength(0)
  })
  it('restores individual steps and keeps deliberate disconnections',()=>{
    for(const id of ['ariba','suppliers','risk','filter','mail','join','sheet','gmail','send'] as const){
      const next=ask(initial,'Delete node '+id).config!
      expect(supplierLayout(next).spots).toHaveLength(10)
      expect(validPath(next)).toBe(false)
      expect(validPath(restoreTrackerNode(next,id))).toBe(true)
    }
    const next={...defaults,wires:supplierLayout(defaults).links.filter(([a])=>a!=='risk')}
    expect(validPath(restoreTrackerNode(deleteTrackerNode(next,'join'),'join'))).toBe(true)
    expect(validPath(restoreTrackerNode(deleteTrackerNode(next,'filter'),'filter'))).toBe(false)
  })
  it('lets any general node go, including the last one, without cascading into adjacent tasks',()=>{
    const start=deskGraph('banking')
    const out=start.nodes.find(n=>n.data.skill==='output')!
    const gated=apply({graph:start},{op:'add_review',target:out.id}).graph!
    let graph=removeSkill(gated,out.id)
    expect(graph.nodes).toEqual(gated.nodes.filter(n=>n.id!==out.id))
    expect(graph.nodes.at(-1)?.data.skill).toBe('hitl')
    expect(()=>checkGraph(graph)).toThrow()
    for(const n of gated.nodes)graph=removeSkill(graph,n.id)
    expect(graph).toEqual({nodes:[],edges:[]})
    expect(addSkill(graph,'filter',undefined,undefined,'first').nodes).toHaveLength(1)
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
  it.each(['hitl-2','final-2','manual-approval','hitl'])('recognizes existing approval %s by topology',id=>{
    const graph=inputWorkflow(['textInput','tableReport','hitl'])
    const gate=graph.nodes.find(n=>n.data.skill==='hitl')!
    gate.id=id
    gate.data.label='Approve Draft'
    graph.edges=[wire('textInput','tableReport'),wire('tableReport',id),wire(id,'output')]
    const output=graph.nodes.find(n=>n.id==='output')!
    output.data.label='Final Table'
    const before=structuredClone(graph)
    expect(attachedGate(graph,output)).toBe(gate)
    for(const target of ['tableReport','output']){
      expect(()=>requireApproval(graph,target)).toThrow(/already requires/)
      const answer={reason:'Check before output.',edits:[{op:'add_review',target} as Edit]}
      expect(recommend({graph},false,undefined,answer)).toBeUndefined()
    }
    expect(()=>ask({graph},'Add HITL to Final Table')).toThrow()
    expect(graph).toEqual(before)
    const removed=ask({graph},'Remove HITL from Final Table').graph!
    expect(removed.nodes.some(n=>n.data.skill==='hitl')).toBe(false)
    expect(inputKinds(removed)).toEqual(['textInput'])
    for(const target of ['tableReport','output']){
      const retry={reason:'Check before output.',edits:[{op:'add_review',target} as Edit]}
      expect(recommend({graph:removed},false,undefined,retry,{graph})).toBeUndefined()
    }
  })
  it('can propose a supported unique step, but never automatically restores a removed one',()=>{
    const graph=deskGraph('banking')
    const existing=graph.nodes.find(n=>n.data.skill==='unique')!
    const before={graph:removeSkill(graph,existing.id)}
    const request={reason:'The brief asks for distinct rows.',edits:[{op:'add_step',target:'unique'} as Edit]}
    const idea=recommend(before,false,undefined,request)!
    expect(idea.change.after.graph?.nodes.filter(n=>n.data.skill==='unique')).toHaveLength(1)
    expect(recommend(before,false,undefined,request,{graph})).toBeUndefined()
  })
  it('offers a valid, reversible change only on a model decision and keeps edits local',()=>{
    const graph=inputWorkflow(['textInput','tableReport'])
    const edits:Edit[]=[{op:'add_review',target:'output'}]
    expect(recommend({graph},false)).toBeUndefined()
    expect(recommend({graph},false,undefined,{edits})).toBeUndefined()
    const offered=recommend({graph},false,undefined,{edits,reason:'The owner needs to check the extracted rows.'})!
    expect(inputKinds(offered.change.after.graph!)).toEqual(['textInput'])
    expect(offered.change.after.graph!.nodes.filter(n=>n.data.skill==='hitl')).toHaveLength(1)
    expect(graph.nodes).toHaveLength(3)
    const key=reviewKey({graph})
    graph.nodes[0].position.x+=42
    expect(reviewKey({graph})).toBe(key)
    expect(reviewKey(offered.change.after)).not.toBe(key)
    for(const edit of [{op:'remove_step',target:'output'},{op:'add_step',target:'unique'},
      {op:'add_review',target:'textInput'},{op:'add_review',target:'ghost'}] as Edit[]){
      expect(recommend({graph},false,undefined,{edits:[edit],reason:'Model attempted a different action.'})).toBeUndefined()
    }
  })
})
