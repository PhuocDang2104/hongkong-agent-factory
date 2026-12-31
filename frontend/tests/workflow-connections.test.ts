import { describe, expect, it } from 'vitest'
import { block, checkGraph, radar, removeSkill, requireApproval, wire, type Graph } from '../src/features/studio/pipeline'
import { inputWorkflow, inputKinds } from '../src/features/studio/inputReport'
import {
  addLooseSkill, alignNode, bypass, connectDraft, fromPortrait, planConnection, tidyWorkflow, toPortrait, visibleWorkflow,
} from '../src/features/studio/workflowConnections'

const out = (id: string) => ({id,handle:'out'} as const)
const input = (id: string) => ({id,handle:'in'} as const)

describe('Editing connections on the canvas', () => {
  it('shows both sides of a saved approval and reconnects only the selected endpoint', () => {
    const original = inputWorkflow(['textInput','tableReport','hitl'])
    const view = visibleWorkflow(original)
    expect(view.nodes.map(n => n.id)).toEqual(['textInput','tableReport','hitl','output'])
    expect(view.edges).toEqual(original.edges)
    const loose = {...original,edges:original.edges.filter(e => e.id !== 'hitl>output')}
    expect(() => checkGraph(loose)).toThrow()
    expect(visibleWorkflow(loose).nodes).toEqual(view.nodes)
    const plan = planConnection(visibleWorkflow(loose), input('output'), 'hitl')!
    const restored = connectDraft(loose, plan.connection)
    expect(restored).toEqual(original)
    expect(() => inputKinds(restored)).not.toThrow()
    expect(loose.edges).toHaveLength(2)
  })

  it('addresses two consecutive approvals by their own ids without redirecting wires', () => {
    // Existing graphs can already contain consecutive gates. They remain editable,
    // even though the insertion command now refuses to create this duplicate.
    const graph = requireApproval(radar(),'analyze')
    expect(()=>requireApproval(graph,'output')).toThrow(/already requires approval/)
    const prior=graph.nodes.at(-1)!
    const output=graph.nodes.find(n=>n.id==='output')!
    const saved={...block('hitl',output.position.x,output.position.y),id:'final-legacy'}
    output.position.x+=195
    graph.nodes.push(saved)
    graph.edges=[...graph.edges.filter(e=>e.target!=='output'),wire(prior.id,saved.id),wire(saved.id,'output')]
    const view = visibleWorkflow(graph)
    const [first,second] = graph.nodes.filter(n => n.data.skill === 'hitl')
    expect(view.nodes).toEqual(graph.nodes)
    expect(view.edges).toContainEqual(wire(first.id,second.id))
    expect(view.edges).toContainEqual(wire(second.id,'output'))
    const current = wire(first.id,second.id)
    const same = planConnection(view, out(first.id), second.id, current.id)!
    expect(connectDraft(graph,same.connection,current.id)).toBe(graph)
    expect(planConnection(view,out('analyze'),'output')!.connection).toEqual(wire('analyze','output'))
    expect(planConnection(view,input(second.id),'unique',current.id)!.connection).toEqual(wire('unique',second.id))
  })

  it('exposes overlapping legacy reviews without changing the saved run or user placements', () => {
    const original = inputWorkflow(['textInput','tableReport'])
    for (const id of ['tableReport','output']) {
      const graph = requireApproval(original,id)
      const gate = graph.nodes.at(-1)!
      const origin = original.nodes.find(n=>n.id===id)!
      gate.position = {x:origin.position.x+195, y:origin.position.y}
      graph.nodes = [...original.nodes,gate]
      const before = structuredClone(graph)
      const diagram = visibleWorkflow(graph)
      const approval=diagram.nodes.at(-1)!.position
      expect(approval.y).toBe(origin.position.y)
      expect(approval.x).toBeGreaterThan(diagram.nodes.find(n=>n.id==='tableReport')!.position.x+155)
      expect(approval.x).toBeLessThan(diagram.nodes.find(n=>n.id==='output')!.position.x-155)
      expect(diagram.edges).toEqual(graph.edges)
      expect(graph).toEqual(before)
      const disconnected={...diagram.draft,edges:[]}
      expect(visibleWorkflow(disconnected).nodes.at(-1)!.position).toEqual(diagram.nodes.at(-1)!.position)
      gate.position = {x:303,y:504}
      expect(visibleWorkflow(graph).nodes.at(-1)!.position).toEqual(gate.position)
    }
  })

  it('keeps a manually connected review visible on its own even if its neighbor is deleted', () => {
    const draft = addLooseSkill(inputWorkflow(['textInput','tableReport']),'hitl')
    const id = draft.nodes.at(-1)!.id
    const inbound = planConnection(visibleWorkflow(draft),out('tableReport'),id,'tableReport>output')!
    const half = connectDraft(draft,inbound.connection,'tableReport>output')
    expect(visibleWorkflow(half).nodes).toHaveLength(4)
    const graph = connectDraft(half,planConnection(visibleWorkflow(half),out(id),'output')!.connection)
    expect(inputKinds(graph)).toEqual(['textInput'])
    const remaining = removeSkill(graph,'tableReport')
    expect(remaining.nodes.some(n=>n.id===id)).toBe(true)
    expect(remaining.edges).toContainEqual(wire('textInput',id))
    expect(remaining.edges).toContainEqual(wire(id,'output'))
  })

  it('changes just one branch in place, leaving its siblings and original draft alone', () => {
    const original = radar()
    const edge = 'vision>merge'
    const plan = planConnection(visibleWorkflow(original), out('vision'), 'unique', edge)!
    const next = connectDraft(original, plan.connection, edge)
    expect(next.edges).toEqual(original.edges.map(e => e.id === edge ? wire('vision','unique') : e))
    expect(checkGraph(next)).toHaveLength(original.nodes.length)
    expect(original.edges).toContainEqual(wire('vision','merge'))
  })

  it.each(['input','limit','model','analyze','hitl','smartbotReply'] as const)(
    'places a single unattached %s tile on click or drop without editing any existing step', skill => {
      const original = inputWorkflow(['textInput','tableReport','hitl'])
      for (const position of [undefined, {x:116,y:120}, original.nodes[0].position]) {
        const next = addLooseSkill(original,skill,position)
        const tile = next.nodes.at(-1)!
        expect(tile.data.skill).toBe(skill)
        expect(next.nodes.slice(0,-1)).toEqual(original.nodes)
        expect(next.edges).toBe(original.edges)
        expect(original.nodes.some(n => n.id === tile.id)).toBe(false)
        expect(visibleWorkflow(next).nodes).toHaveLength(5)
        expect(visibleWorkflow(next).edges).toEqual(visibleWorkflow(original).edges)
      }
    })

  it('keeps a saved recipe and existing model separate until a manual connection is made', () => {
    const original = radar()
    const withModel = addLooseSkill(original,{base:'model',name:'Model copy',steps:[]})
    expect(withModel.nodes.filter(n=>n.data.skill === 'model')).toHaveLength(2)
    const next = addLooseSkill(withModel,{base:'limit',name:'Top five',steps:[{op:'limit',value:'5'}]}, {x:520,y:660})
    const tile = next.nodes.at(-1)!
    expect(tile.data).toMatchObject({skill:'limit',label:'Top five',text:'5'})
    expect(tile.position).toEqual({x:520,y:660})
    expect(next.edges).toEqual(original.edges)
    const connection = planConnection(visibleWorkflow(next),out('merge'),tile.id)!.connection
    expect(connectDraft(next,connection).edges).toEqual([...original.edges,wire('merge',tile.id)])
  })
  it('can place the first step on a cleared draft without creating placeholder connections', () => {
    const first = addLooseSkill({nodes:[],edges:[]},'input')
    expect(first.nodes[0].position).toEqual({x:0,y:0})
    expect(first.edges).toHaveLength(0)
  })

  it('rejects loops, duplicate paths, and inputs or outputs facing the wrong way', () => {
    const view = visibleWorkflow(radar())
    for (const [source,target] of [['merge','merge'],['unique','merge'],['analyze','extract'],
      ['merge','unique'],['output','analyze'],['vision','x'],['x','unknown']]) {
      expect(planConnection(view,out(source),target)).toBeUndefined()
    }
  })

  it('keeps a single model input separate from ordinary data connections', () => {
    const graph = radar()
    const view = visibleWorkflow({...graph,nodes:[...graph.nodes,{...block('model',30,40),id:'another'}]})
    expect(planConnection(view,out('model'),'unique')).toBeUndefined()
    expect(planConnection(view,out('another'),'analyze')).toBeUndefined()
    expect(planConnection(view,input('analyze'),'another','model>analyze')).toBeUndefined()
    expect(planConnection(view,{id:'analyze',handle:'model'},'x','model>analyze')).toBeUndefined()
    expect(planConnection(view,out('another'),'analyze','model>analyze')?.handle).toBe('model')
  })

  it('supports recording input on speech-to-text and respects the connection limit', () => {
    const graph: Graph = {nodes:[block('input',0,0),block('stt',150,0,undefined,'@recordings')],edges:[]}
    expect(planConnection(visibleWorkflow(graph),out('input'),'stt')).toBeDefined()
    graph.edges = Array.from({length:64}, (_,i) => wire('a'+i,'b'+i))
    expect(planConnection(visibleWorkflow(graph),out('input'),'stt')).toBeUndefined()
  })
})

describe('Workflow layout', () => {
  it('keeps the connection and its actions clear of intermediate tiles', () => {
    const nodes = [block('input',0,0),block('unique',240,92),block('output',480,92)]
    expect(bypass(nodes, 'input','unique')).toBeUndefined()
    expect(bypass(nodes, 'input','output')?.y).toBeLessThan(92)
    nodes[1].position.y = 260
    expect(bypass(nodes, 'input','output')).toBeUndefined()
  })
  it('spaces visible tiles evenly, keeps checkpoints and does not mutate the draft', () => {
    const graph = inputWorkflow(['textInput','tableReport','hitl'])
    const next = tidyWorkflow(graph,visibleWorkflow(graph))
    const [a,b,c,d] = visibleWorkflow(next).nodes.map(n => n.position.x)
    expect(b-a).toBe(c-b)
    expect(c-b).toBe(d-c)
    expect(next.edges).toEqual(graph.edges)
    expect(next.nodes.map(n => n.data)).toEqual(graph.nodes.map(n => n.data))
    expect(tidyWorkflow(next,visibleWorkflow(next))).toEqual(next)
    expect(next.nodes[0].position).not.toEqual(graph.nodes[0].position)
  })
  it('snaps by screen distance and maps a phone drag back to the same draft', () => {
    const nodes = [block('input',0,10),block('unique',100,100)]
    const position = {x:300,y:14}
    expect(alignNode(nodes,'unique',position,1)).toEqual({position:{x:300,y:10},guides:{y:51}})
    expect(alignNode(nodes,'unique',position,2).position).toEqual(position)
    expect(fromPortrait(toPortrait(position))).toEqual(position)
  })
})
