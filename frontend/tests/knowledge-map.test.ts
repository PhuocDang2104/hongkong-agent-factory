import { describe, expect, it } from 'vitest'
import { captions, combine, dragTargets, layout, neighbors, type GraphPage } from '../src/features/studio/knowledgeMap'
import { mask } from '../src/features/studio/EnterpriseDetails'

const page:GraphPage = {
  source:'NEO4J', as_of:'2026-01-14', pending:0, usage:[], impact:[], more:true,
  nodes:[{id:'A',kind:'Agent',label:'Tracker'},{id:'B',kind:'Skill',label:'Risk'}],
  edges:[{source:'A',target:'B',type:'USES'}],
}

describe('Enterprise Graph', () => {
  it('deduplicates overlapping pages and preserves incoming and outgoing links to prior pages', () => {
    const b = {id:'B',kind:'Skill',label:'Updated'}
    const merged = combine(page, {
      ...page, source:'POSTGRES', pending:1, more:false,
      nodes:[b,{id:'C',kind:'Tool',label:'Read'}],
      edges:[...page.edges,{source:'B',target:'C',type:'USES'}],
    })
    expect(merged.nodes).toHaveLength(3)
    expect(merged.nodes[1]).toEqual(b)
    expect(merged.edges).toHaveLength(2)
    expect(merged.pending).toBe(1)
    expect(merged.source).toBe('POSTGRES')
    expect(neighbors(merged.edges,'B')).toEqual(new Set(['A','B','C']))
    expect(neighbors(merged.edges,'A')).not.toContain('C')
  })
  it('places a focused node at the origin and leaves existing coordinates untouched', () => {
    const prior = new Map([['A',{x:4,y:6}]])
    const graph = layout(page,prior,'A')
    expect(prior.get('A')).toEqual({x:4,y:6})
    expect(graph.get('A')).toEqual({x:0,y:0})
    expect(graph.get('B')).toBeDefined()
    expect(graph).toEqual(layout(page,prior,'A'))
    expect(layout({...page,nodes:[]}).size).toBe(0)
  })
  it('pulls immediate neighbors and keeps unrelated points fixed during drag', () => {
    const coords = new Map(['A','B','C','D'].map((id,i)=>[id,{x:i*100,y:0}]))
    const moved=dragTargets(coords,[...page.edges,{source:'B',target:'C',type:'REQUIRES'}],'A',100,0)
    expect([...moved.values()].map(p=>p.x)).toEqual([100,132,209,300])
    expect(coords.get('A')!.x).toBe(0)
  })
  it('prioritizes the focused caption and prevents text collisions', () => {
    const coords=new Map([['A',{x:0,y:0}],['B',{x:20,y:0}]])
    const labels=captions(page.nodes,coords,new Map(),'B',new Set(),380,480)
    expect(labels.get('B')?.y).toBeGreaterThan(0)
    expect(labels.get('A')?.y).toBeLessThan(0)
  })
  it('masks sensitive fields before requests and retains the case reference', () => {
    expect(mask('P-024 · demo@bank.invalid · 1234 5678 9123 · token=dummy'))
      .toBe('P-024 · [email] · [number] · [secret]')
  })
})
