import {describe,expect,it} from 'vitest'
import {askTracker,examplePrompt} from '../src/features/studio/recorder/supplier/followUp'
import {defaults} from '../src/features/studio/supplier/types'
import {mailFrames} from '../src/features/studio/recorder/supplier/proactive'
import {clickTime} from '../src/features/studio/recorder/workspace/pointerMotion'
import {supplierLayout} from '../src/features/studio/supplier/flow'

const initial={...defaults,gmail:false,reviewDraft:false,reviewSheet:false}
describe('Skill Recorder to Workflow Assistant',()=>{
  it('splits stationary reading time evenly before and after a click',()=>{
    for(const speed of [.75,1,2,4]){
      for(const ms of [1050,2100,3900]){
        const duration=ms/speed
        const flight=620/Math.max(1,speed)
        const click=clickTime(duration,speed)
        expect(click-flight).toBeCloseTo(duration-click)
        expect(click-106/Math.max(1,speed)).toBeGreaterThanOrEqual(flight)
      }
    }
    expect(clickTime(810,1)).toBe(726)
  })
  it('the initial graph ends at Status sheet',()=>{
    const ids=supplierLayout(initial).spots.map(n=>n.id)
    expect(ids).toHaveLength(9)
    expect(ids.at(-1)).toBe('sheet')
    expect(ids).not.toContain('gmail')
    expect(ids).not.toContain('send')
  })
  it('projects each Proactive drop before connecting approved drafts to Send',()=>{
    const frames=mailFrames(initial,14,false)
    const drags=frames.filter(f=>f.cue.state==='drag')
    for(const frame of drags){
      const i=frames.indexOf(frame)
      expect(frames[i-1].gesture).toBe('grab')
      expect(frames[i-1].ms).toBeGreaterThanOrEqual(620+106)
      expect(frame.gesture).toBe('drop')
      expect(frame.ms).toBeGreaterThanOrEqual(620)
      expect(frames[i+1].gesture).toBe('none')
    }
    expect(drags.map(f=>[f.cue.target,f.cue.ghost])).toEqual([
      ['gmail','Gmail drafts'], ['sheet','HITL'], ['gmail','HITL'], ['send','Send'], ['send',undefined],
    ])
    expect(drags.map(f=>f.staging.pending)).toEqual([['gmail','send'],['send'],['send'],['send'],[]])
    expect(drags.map(f=>[f.config.reviewSheet,f.config.reviewDraft])).toEqual([
      [false,false],[false,false],[true,false],[true,true],[true,true],
    ])
    expect(drags.at(-1)?.cue).toMatchObject({port:'target',from:'gmail',to:'send'})
    expect(drags.at(-1)?.staging.unlinked).toEqual(['gmail','send'])
    expect(frames.at(-1)?.staging.unlinked).toBeUndefined()
    expect(frames.at(-1)?.config).toMatchObject({gmail:true,reminderDays:14,reviewDraft:true,reviewSheet:true})
    expect(initial.gmail).toBe(false)
  })
  for(const vi of [true,false]){
    it('routes the example and an edited threshold through Query '+vi,()=>{
      const text=examplePrompt((v,e)=>vi?v:e)
      expect(askTracker(text,initial,vi,true).days).toBe(7)
      expect(askTracker(text.replace('7','14'),initial,vi,true).days).toBe(14)
      expect(askTracker(text.replace('7','400'),initial,vi,true).days).toBeUndefined()
      expect(askTracker(text,defaults,vi,true).days).toBeUndefined()
      expect(askTracker(text,initial,vi,false).days).toBeUndefined()
    })
  }
  it('recognizes a requested HITL and Send branch without authorizing anything',()=>{
    expect(askTracker('Thêm bước soạn mail với human in the loop và send',initial,true,true).days).toBe(7)
    expect(askTracker('Add Gmail drafts with HITL before sending',initial,false,true).days).toBe(7)
  })
  it('cannot release a message or accept unrelated edits',()=>{
    for(const prompt of ['Tự động gửi tất cả thư','Thêm Gmail và bỏ duyệt','Enable Gmail and send everything','Remove HITL','Enable Gmail and limit to 3','Enable Gmail and auto-send','Gmail là gì?','What does this workflow do?']){
      const res=askTracker(prompt,initial,true,true)
      expect(res.days,prompt).toBeUndefined()
      expect(res.reply).toBeTruthy()
    }
  })
})
