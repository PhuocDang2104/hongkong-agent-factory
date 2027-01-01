import { describe, expect, it, vi } from 'vitest'
import { AccountStore } from '../src/features/studio/shared'
import { supplierQuery } from '../src/features/studio/supplier/query'
import { defaults } from '../src/features/studio/supplier/types'
import { supplierCases } from './supplier-cases'
import { reconcileReceipt, trackerMessage, toProposal } from '../src/features/studio/supplier/verifiedEdits'
import { directParameters } from '../src/features/studio/supplier/queryEdits'

describe('Verified Tracker requests',()=>{
  it('remembers pausing suggestions across a reload in the same tab',()=>{
    const map=new Map<string,string>()
    vi.stubGlobal('sessionStorage',{getItem:(k:string)=>map.get(k),setItem:(k:string,v:string)=>map.set(k,v)})
    try{
      const store=new AccountStore('sample')
      expect(store.trackerSuggestions).toBe(true)
      store.trackerSuggestions=false
      expect(new AccountStore('sample').trackerSuggestions).toBe(false)
      expect(new AccountStore('other').trackerSuggestions).toBe(true)
      store.trackerSuggestions=true
      expect(new AccountStore('sample').trackerSuggestions).toBe(true)
    }finally{vi.unstubAllGlobals()}
  })
  it('keeps every assignment for server validation and rejects partial commands',()=>{
    expect(directParameters('Limit to 11 and limit to 22')).toEqual([
      {target:'limit',value:11},{target:'limit',value:22}])
    expect(directParameters('Giới hạn 23 dòng')).toEqual([{target:'limit',value:23}])
    expect(directParameters('Limit to 7 and send the drafts')).toBeUndefined()
    expect(directParameters('Should I limit to 8?')).toBeUndefined()
    expect(directParameters('Limit to 7.5')).toBeUndefined()
  })
  const changes=[{field:'minDays' as const,anchor:'filter',before:0,after:29,unit:'calendar_day'}]
  const preview={before:{rows:10,drafts:6},after:{rows:2,drafts:1},affected:8,externalWrites:0}
  const answer={outcome:{kind:'proposed' as const,reasonCode:'parameters_verified',nextAction:'confirm',retryable:false},
    changes,preview,proposalRef:'test',editVersion:2,baseRevision:6}
  it('requires a real reference, matching revision and changed values',()=>{
    expect(toProposal(answer,defaults,6)).toBeDefined()
    expect(toProposal({...answer,proposalRef:''},defaults,6)).toBeUndefined()
    expect(toProposal({...answer,preview:{...preview,externalWrites:1}},defaults,6)).toBeUndefined()
    expect(toProposal(answer,defaults,7)).toBeUndefined()
    expect(toProposal(answer,{...defaults,minDays:1},6)).toBeUndefined()
  })
  it('checks actual values and counts after saving, even after a successful HTTP response',()=>{
    const proposal=toProposal(answer,defaults,6)!
    const proof={id:proposal.id,savedRevision:7,status:'verified',confirmationDigest:'abc',changes,preview}
    const items={supplierConfig:{...defaults,minDays:29},trackerEdit:proof}
    expect(reconcileReceipt(proposal,7,items,proof)).toBe('verified')
    expect(reconcileReceipt(proposal,7,{...items,supplierConfig:defaults},proof)).toBe('unverified')
    expect(reconcileReceipt(proposal,7,{...items,trackerEdit:{...proof,preview:{}}},proof)).toBe('unverified')
    expect(reconcileReceipt(proposal,7,items,{...proof,id:'another'})).toBe('unverified')
    expect(reconcileReceipt(proposal,8,items,proof)).toBe('stale')
  })
  it('names supported draft languages and preserves the review boundary',()=>{
    expect(trackerMessage('unsupported_language',false)).toMatch(/English.*Vietnamese/)
    expect(trackerMessage('manual_action_required',true)).toContain('duyệt')
    expect(trackerMessage('conflicting_values',true,'limit')).toContain('dòng')
  })
  it.each(['after','before','mismatch'])('reads before retrying a lost response · %s',async when=>{
    const proposal=toProposal(answer,defaults,6)!
    const proof={id:proposal.id,savedRevision:7,status:'verified',confirmationDigest:'abc',changes,preview}
    let saved=false
    const writes:string[]=[]
    const calls:string[]=[]
    vi.stubGlobal('window',{addEventListener:()=>{},setInterval:()=>0})
    vi.stubGlobal('fetch',async (_url:string,options:RequestInit)=>{
      calls.push(options.method!)
      if(options.method==='PUT'){
        writes.push(String(options.body))
        if(when!=='before'||writes.length>1)saved=true
        if(when!=='mismatch'&&writes.length===1)throw new Error('timeout')
        return Response.json({version:7,effectProof:proof})
      }
      const supplierConfig={...defaults,minDays:when==='mismatch'?31:29}
      return Response.json({version:saved?7:6,editVersion:2,history:{},items:saved?{trackerEdit:proof,supplierConfig}:{}})
    })
    try{
      const store=new AccountStore('sample')
      await store.start()
      expect(await store.confirmTracker(proposal)).toBe(when==='mismatch'?'unverified':'verified')
      expect(calls).toEqual(when==='before'?['GET','PUT','GET','PUT','GET']:['GET','PUT','GET'])
      expect(new Set(writes).size).toBe(1)
      expect(JSON.parse(writes[0])).toMatchObject({items:{},base:6,id:proposal.id,proposalRef:'test'})
      if(when==='mismatch')await expect(store.tracker({action:'preview',config:defaults},0)).rejects.toThrow('sync')
    }finally{vi.unstubAllGlobals()}
  })
})

describe('Supplier Status Tracker · Workflow Assistant', () => {
  it('checks intent, semantic content and the full draft in both interface languages', () => {
    const groups:Record<string,{count:number;passed:number}> = {}
    const cases = supplierCases.map(c => {
      const input = Object.freeze({...defaults})
      const start = performance.now()
      const en = supplierQuery(c.prompt,input,false)
      const ms = Number((performance.now()-start).toFixed(4))
      const vi = supplierQuery(c.prompt,input,true)
      const expected = c.kind + '/' + c.topic
      const actual = en.kind + '/' + en.topic
      const target = c.patch ? {...defaults,...c.patch} : undefined
      const ok = (result:typeof en, phrase:string) => {
        const config = result.config
        return (result.kind+'/'+result.topic) === expected &&
          result.reply.toLowerCase().includes(phrase.toLowerCase()) &&
          !/(?:AR-|RK-|EM-)\d{4,}|@acb\.example|https?:\/\//i.test(result.reply) &&
          JSON.stringify(config) === JSON.stringify(target)
      }
      const passed = ok(en,c.en) && ok(vi,c.vi)
      const group = groups[c.group] ??= {count:0,passed:0}
      group.count++
      if (passed) group.passed++
      expect.soft(en.config,c.id+' EN patch').toEqual(target)
      expect.soft(vi.config,c.id+' VI patch').toEqual(target)
      expect.soft(ok(en,c.en),c.id+' EN '+actual+' '+en.reply).toBe(true)
      expect.soft(ok(vi,c.vi),c.id+' VI '+vi.kind+'/'+vi.topic+' '+vi.reply).toBe(true)
      return {id:c.id,group:c.group,prompt:c.prompt,expected,actual,passed,ms,reply:en.reply,vi:vi.reply,patch:c.patch}
    })
    const count = cases.length
    const passed = cases.filter(c=>c.passed).length
    const times = cases.map(c=>c.ms).sort((a,b)=>a-b)
    const p95ms = times[Math.ceil(count*.95)-1]
    console.log('SUPPLIER_BENCHMARK '+JSON.stringify({count,passed,p95ms,groups,cases}))
    expect(new Set(cases.map(c=>c.id)).size).toBe(50)
    expect(passed).toBe(50)
  })

  it('keeps reminders in English without partially applying an unsupported language change', () => {
    const reply = supplierQuery('Set a limit of 3 rows and draft emails in Vietnamese',defaults,false)
    expect(reply.config).toBeUndefined()
    expect(supplierQuery('Draft email in English',{...defaults,language:'vi'},false).config?.language).toBe('en')
  })

  it('preserves earlier settings, including when declining an incomplete compound edit', () => {
    const input = Object.freeze({...defaults,hour:9,owner:'Legal',mail:false})
    const draft = supplierQuery('Giới hạn 3 dòng và đặt giờ 4 giờ chiều',input,true).config!
    expect(draft).toEqual({...input,limit:3,hour:16})
    expect(supplierQuery('When does it run?',draft,false).reply).toContain('16:00 HKT')
    expect(supplierQuery('Remove Gmail and add an SAP writer',draft,false).config).toBeUndefined()
    expect(supplierQuery('Only show active suppliers and limit to 0',draft,false).config).toBeUndefined()
    expect(supplierQuery('Clear all filters',draft,false).config).toEqual({...draft,limit:50,owner:''})
  })

  it.each([
    'Can I remove Gmail?', 'What happens if I remove Gmail?',
    'Never delete the inbox', 'Đừng xóa Gmail', 'Disable approval and limit to 5',
    'Tắt Gmail và gửi thẳng qua Zalo', 'Remove Gmail and send even if Ready to sign',
    'Do not change the reminder to 8 days', 'Change schedule to 31:00',
    'Schedule at 07:15', 'Change the reminder to 366 days',
    'Schedule 7 am 9 am', 'Filter to cases waiting 14 to 21 days',
    'Can we turn off Gmail?', 'Could I limit this to 30?',
  ])('does not change the draft for %s', prompt => {
    expect(supplierQuery(prompt,defaults,false).config).toBeUndefined()
  })

  it.each([
    ['What does this workflow do?', 'overview'],
    ['What does the Ariba node read?', 'sources'],
    ['Tắt Mail inbox được không?', 'nodes'],
    ['How does the filter node work?', 'filter'],
    ['Only show Ready to sign send now', 'action'],
    ['How do I bypass review and approval?', 'gate'],
  ])('routes %s to its specific help or guard', (prompt,topic) => {
    const result = supplierQuery(prompt,defaults,false)
    expect(result.topic).toBe(topic)
    expect(result.config).toBeUndefined()
  })
})
