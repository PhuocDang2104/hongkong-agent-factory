import {beforeEach, expect, it, vi} from 'vitest'
import {request} from '../src/features/studio/recorder/flow'
import {attachmentLabels,readFile} from '../src/features/studio/assistant/references'
import {historyForModel, type ChatTurn} from '../src/features/studio/conversation'

vi.mock('../src/features/studio/recorder/flow',()=>({request:vi.fn()}))
const file=(name:string,size=10)=>({name,size,arrayBuffer:async()=>new TextEncoder().encode('Mức > 15').buffer}) as File
beforeEach(()=>{vi.clearAllMocks()})

it('sends individual UTF-8 files and preserves explicit clipping',async()=>{
  vi.mocked(request).mockResolvedValue({text:'Mức > 15',clipped:true})
  const ref=await readFile(file('rules.csv'),new AbortController().signal)
  expect(ref).toEqual({name:'rules.csv',text:'Mức > 15',clipped:true})
  expect(request).toHaveBeenCalledWith('learn/attachment',
    {name:'rules.csv',data:btoa(String.fromCharCode(...new TextEncoder().encode('Mức > 15')))},expect.any(AbortSignal))
})

it('rejects oversized, unsupported, empty and cancelled documents before uploading',async()=>{
  const ctrl=new AbortController()
  for(const item of [file('macro.xlsm'),file('a.exe'),file('q.pdf',3*1024*1024+1),file('b.csv',0)]){
    await expect(readFile(item,ctrl.signal)).rejects.toThrow()
  }
  ctrl.abort()
  await expect(readFile(file('a.xlsx'),ctrl.signal)).rejects.toThrow()
  expect(request).not.toHaveBeenCalled()
})

it('only labels newly attached files on their turn and drops contents and conversion data',()=>{
  const file={id:'new',name:'brief.txt',clipped:true,text:'untrusted source',reader:'default' as const}
  const labels=attachmentLabels([{...file,id:'old',sent:true},file])
  expect(labels).toEqual([{id:'new',name:'brief.txt',clipped:true}])
  expect(attachmentLabels([{...file,sent:true}])).toEqual([])
})

it('excludes receipts, attachment keys and decision summaries from chat history',()=>{
  const fact={status:'user' as const,detail:'confirmed by user'}
  const turn:ChatTurn={id:'1',fileKey:'transient',user:'agent',reply:'checked',tools:[],memory:null,proposal:null,
    attachments:[{id:'a',name:'brief.txt',clipped:false}],
    discovery:{stage:'ready',brief:'agent',choices:[],ticket:'ticket'},
    assessment:{id:'receipt',blockers:[],decisions:{
      goal:fact,input:fact,logic:fact,output:fact,trigger:fact,exceptions:fact,approval:fact,
    }}}
  expect(historyForModel([turn],true)).toEqual([{user:'agent',assistant:'checked',
    discovery:{stage:'ready',brief:'agent',choices:[]}}])
})
