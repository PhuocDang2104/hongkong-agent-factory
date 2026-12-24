import { describe, expect, it } from 'vitest'
import { compileEdits, type Canvas } from '../src/features/studio/canvasEdits'
import { needsConfirmation, observedChange, preview, quickPlan } from '../src/features/studio/collaboration/commands'
import { defaults } from '../src/features/studio/supplier/types'
import { hasReview, supplierLayout } from '../src/features/studio/supplier/flow'

const initial:Canvas={config:defaults,positions:{send:{x:800,y:300}}}
const plan=(text:string,focus='')=>quickPlan(initial,text,focus)
describe('Proactive canvas commands',()=>{
  it('resolves a pointing gesture without replacing an explicit name',()=>{
    expect(plan('Thêm HITL vào node này','filter')?.[0]).toMatchObject({op:'add_review',target:'filter'})
    expect(plan('Add H I T L to Send.','filter')?.[0]).toMatchObject({op:'add_review',target:'send'})
    expect(plan('Add HITL to this node')).toBeUndefined()
  })
  it('animates one plan and joins the inserted skill on both sides',()=>{
    const prompt='Add Deduplicate after Match records and add HITL to Send'
    const edits=plan(prompt)!
    expect(needsConfirmation(edits,prompt)).toBe(false)
    const change=compileEdits(initial,edits,false)
    const {frames,last}=preview(change,false)
    expect(frames.filter(f=>f.state==='drag')).toMatchObject([{from:'join',to:'filter'},{target:'send',ghost:'HITL'}])
    expect(last).toBe('send')
    expect(hasReview(change.after.config!,'send')).toBe(true)
    expect(supplierLayout(change.after.config!).links).toContainEqual(['dedupe','filter'])
    expect(observedChange(initial,change.after)).toContain('dedupe')
  })
  it('rolls back the whole plan if a later step is invalid',()=>{
    expect(()=>compileEdits(initial,plan('Add HITL to Filter and add HITL to Gmail drafts')!,false)).toThrow()
    expect(hasReview(defaults,'filter')).toBe(false)
  })
  it('only changes positions on move and does not send a layout event',()=>{
    const change=compileEdits(initial,plan('Move Send left')!,false)
    expect(change.after).toMatchObject({positions:{send:{x:700,y:300}},config:defaults})
    expect(observedChange(initial,change.after)).toBeUndefined()
    expect(initial.positions!.send?.x).toBe(800)
  })
  it('requires confirmation on removing a connection and can restore it',()=>{
    const prompt='Disconnect Filter from Status sheet'
    const edits=plan(prompt)!
    expect(needsConfirmation(edits,prompt)).toBe(true)
    const change=compileEdits(initial,edits,false)
    const repair=compileEdits(change.after,plan('Connect Filter to Status sheet')!,false)
    expect(supplierLayout(repair.after.config!).links).toContainEqual(['filter','sheet'])
    expect(()=>compileEdits(initial,[{op:'connect',target:'join',after:'send'}],false)).toThrow()
  })
  it.each(['Send all drafts','Approve the workflow','Click Run','Add HITL to Send or Filter',
    'What if I remove HITL from Gmail drafts?', 'Không thêm HITL vào Send', 'Add HITL to this node and send it'])(
    'does not interpret %s as a direct action',text=>expect(plan(text,'send')).toBeUndefined())
  it.each(['Remove HITL from Gmail drafts','Xóa node Filter','Delete Gmail drafts'])(
    'requires explicit confirmation for %s',text=>expect(needsConfirmation(plan(text)!,text)).toBe(true))
})
