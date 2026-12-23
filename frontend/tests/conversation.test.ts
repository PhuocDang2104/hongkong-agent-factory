import {afterEach, describe, expect, it, vi} from 'vitest'
import {conversationKey,historyForModel,type ChatTurn} from '../src/features/studio/conversation'

const turns:ChatTurn[]=Array.from({length:42},(_,i)=>({
  id:'turn-'+i,user:'Q'+i,reply:'R'+i,tools:[{name:'query_table',source:'feeds',count:3}],
  memory:{action:'remember',text:'still pending'},proposal:null,
}))

describe('Shared PA conversation',()=>{
  afterEach(()=>vi.unstubAllGlobals())
  it('limits model history to the current 12 exchanges without leaking UI metadata',()=>{
    const recent=historyForModel(turns)
    expect(recent).toHaveLength(12)
    expect(recent[0]).toEqual({user:'Q30',assistant:'R30'})
    expect(recent.at(-1)).toEqual({user:'Q41',assistant:'R41'})
    expect(turns).toHaveLength(42)
  })
  it('bounds past model text without changing the original transcript',()=>{
    const long={...turns[0],reply:'a'.repeat(3210)}
    expect(historyForModel([long])[0].assistant).toHaveLength(2400)
    expect(long.reply).toHaveLength(3210)
  })
  it('partitions preferences by the active demo profile',()=>{
    const keys=['','an.tm@acb.example','linh.nn@acb.example','vy.lt@acb.example'].map(user=>{
      vi.stubGlobal('sessionStorage',{getItem:()=>user})
      return conversationKey()
    })
    expect(new Set(keys).size).toBe(4)
  })
})
