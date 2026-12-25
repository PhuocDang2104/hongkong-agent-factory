import {describe,expect,it} from 'vitest'
import {askTracker,examplePrompt} from '../src/features/studio/recorder/supplier/followUp'
import {defaults} from '../src/features/studio/supplier/types'
import {supplierLayout} from '../src/features/studio/supplier/flow'

const initial={...defaults,gmail:false,reviewDraft:false,reviewSheet:false}
describe('Skill Recorder to Workflow Assistant',()=>{
  it('the initial graph ends at Status sheet',()=>{
    const ids=supplierLayout(initial).spots.map(n=>n.id)
    expect(ids).toHaveLength(9)
    expect(ids.at(-1)).toBe('sheet')
    expect(ids).not.toContain('gmail')
    expect(ids).not.toContain('send')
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
