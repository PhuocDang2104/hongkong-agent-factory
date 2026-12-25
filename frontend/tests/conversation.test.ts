import {afterEach, describe, expect, it, vi} from 'vitest'
import {conversationKey,historyForModel,summarizeMemory,type ChatTurn} from '../src/features/studio/conversation'

const turns:ChatTurn[]=Array.from({length:54},(_,i)=>({
  id:'turn-'+i,user:'Q'+i,reply:'R'+i,tools:[{name:'query_table',source:'feeds',count:3}],
  memory:{action:'remember',text:'still pending'},proposal:null,
}))

describe('Shared PA conversation',()=>{
  afterEach(()=>vi.unstubAllGlobals())
  it('limits model history to the current 48 exchanges without leaking UI metadata',()=>{
    const recent=historyForModel(turns)
    expect(recent).toHaveLength(48)
    expect(recent[0]).toEqual({user:'Q6',assistant:'R6'})
    expect(recent.at(-1)).toEqual({user:'Q53',assistant:'R53'})
    expect(turns).toHaveLength(54)
  })
  it('bounds past model text without changing the original transcript',()=>{
    const long={...turns[0],reply:'a'.repeat(3210)}
    expect(historyForModel([long])[0].assistant).toHaveLength(3210)
    expect(long.reply).toHaveLength(3210)
    const huge=turns.map(turn=>({...turn,reply:'ờ'.repeat(50000)}))
    const clipped=historyForModel(huge)
    expect(clipped.length).toBeLessThan(48)
    expect(clipped.at(-1)?.user).toBe('Q53')
    expect(clipped[0].assistant).toHaveLength(48000)
    expect(new TextEncoder().encode(JSON.stringify(clipped)).byteLength).toBeLessThanOrEqual(900000)
  })
  it('keeps the initial goal and recent corrections after compaction, without addresses',()=>{
    const memory=summarizeMemory('Send to alice@example.org',turns.map(t=>t.user))
    expect(memory).toContain('Send to [email]')
    expect(memory).toContain('Q53')
    expect(memory.split('\n')).toHaveLength(12)
    expect(memory).not.toContain('alice')
  })
  it('partitions preferences by the active demo profile',()=>{
    const keys=['','an.tm@acb.example','linh.nn@acb.example','vy.lt@acb.example'].map(user=>{
      vi.stubGlobal('sessionStorage',{getItem:()=>user})
      return conversationKey()
    })
    expect(new Set(keys).size).toBe(4)
  })
})
