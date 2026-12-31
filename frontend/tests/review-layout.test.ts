import {describe, expect, it} from 'vitest'
import {hasReview, supplierLayout, validPath} from '../src/features/studio/supplier/flow'
import {moveReview, newReview, reviewLayout} from '../src/features/studio/supplier/reviewLayout'
import {defaults, type Config, type NodePositions} from '../src/features/studio/supplier/types'

describe('Standalone review steps on existing supplier projects',()=>{
  it.each([false,true])('shows sheet and draft gates in sequence (stacked=%s)',stacked=>{
    const copy=structuredClone(defaults)
    const {spots,paths}=reviewLayout(copy,{},stacked)
    expect(spots).toHaveLength(13)
    expect(paths).toHaveLength(12)
    expect(paths.map(p=>[p.source,p.target])).toEqual(expect.arrayContaining([
      ['sheet','hitl-sheet'],['hitl-sheet','gmail'],['gmail','hitl-gmail'],['hitl-gmail','send'],
    ]))
    for(const path of paths){
      const from=spots.find(s=>s.id===path.source)!
      const to=spots.find(s=>s.id===path.target)!
      expect(from.output).toBe(true)
      expect(to.inputs).toContain(path.handle)
      expect(stacked?to.position.y:to.position.x).toBeGreaterThan(stacked?from.position.y:from.position.x)
    }
    expect(copy).toEqual(defaults)
  })
  it('shows both approvals before delivery and retains the existing join input',()=>{
    const config:Config={...defaults,checks:['risk','join'],verifySend:true}
    const {paths}=reviewLayout(config)
    expect(paths).toContainEqual(expect.objectContaining({source:'hitl-risk',target:'join',handle:'risk'}))
    expect(paths).toContainEqual(expect.objectContaining({source:'hitl-gmail',target:'hitl-send'}))
    expect(paths).toContainEqual(expect.objectContaining({source:'hitl-send',target:'send'}))
    expect(paths.filter(p=>p.link)).toHaveLength(supplierLayout(config).links.length)
  })
  it('round-trips a loose tile and custom positions without enabling any checks',()=>{
    const positions:NodePositions={'hitl-sheet':{x:555,y:468},'hitl-free-0':{x:400,y:50}}
    const {spots,paths}=reviewLayout(defaults,JSON.parse(JSON.stringify(positions)))
    expect(newReview(positions)).toBe('hitl-free-1')
    const loose=spots.find(n=>n.id==='hitl-free-0')!
    expect(spots.find(s=>s.id==='hitl-sheet')?.position).toEqual(positions['hitl-sheet'])
    expect(paths.some(p=>p.source===loose.id||p.target===loose.id)).toBe(false)
    expect(moveReview(defaults,positions,loose,'sheet')).toBeUndefined()
    const next=moveReview(defaults,positions,loose,'filter')!
    expect(next.config.checks).toEqual(['filter'])
    expect(next.positions).toEqual({'hitl-sheet':positions['hitl-sheet']})
    expect(validPath(next.config)).toBe(true)
    expect(defaults.checks).toEqual([])
  })
  it('never bypasses an unplugged approval and leaves other approvals alone',()=>{
    const {spots}=reviewLayout(defaults)
    const step=spots.find(s=>s.id==='hitl-sheet')!
    const next=moveReview(defaults,{},step,'loose')!
    expect(hasReview(next.config,'sheet')).toBe(false)
    expect(hasReview(next.config,'gmail')).toBe(true)
    expect(validPath(next.config)).toBe(false)
    const nextSpots=reviewLayout(next.config,next.positions).spots
    const loose=nextSpots.find(s=>s.id==='hitl-free-0')!
    expect(loose.position).not.toEqual(nextSpots.find(s=>s.id==='gmail')!.position)
    expect(next.config.wires).not.toContainEqual(['sheet','gmail'])
    expect(moveReview(defaults,{},step,'remove')!.config).toEqual({...defaults,reviewSheet:false})
  })
})
