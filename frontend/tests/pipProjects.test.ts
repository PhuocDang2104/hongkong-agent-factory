import { afterEach, expect, it, vi } from 'vitest'
import { activeChats, attachProjectChats, conversationKey, projectChat } from '../src/features/studio/conversation'
import { preparePipProject, projectFromRoute, projectUrl } from '../src/features/studio/assistant/queryProject'

const week=7*86400000
const turn={id:'turn',user:'My question',reply:'My draft',tools:[],memory:null,proposal:null}
const first={id:crypto.randomUUID(),updatedAt:1,turns:[turn]}
const second={id:crypto.randomUUID(),updatedAt:week,turns:[turn]}
const original={selected:first.id,threads:[first,second],notes:['Language']}

afterEach(()=>vi.unstubAllGlobals())

it('expires only inactive unfinished chats and preserves explicit preferences',()=>{
  expect(activeChats(original,week)).toBe(original)
  const next=activeChats(original,week+1)
  expect(next.threads.find(s=>s.id===first.id)).toBeUndefined()
  expect(next.threads).toContain(second)
  expect(next.notes).toEqual(['Language'])
  expect(next.threads.find(s=>s.id===next.selected)?.turns).toEqual([])
  const old=activeChats({...original,threads:[{...first,updatedAt:NaN}]},week)
  expect(old.threads[0].updatedAt).toBe(week)
  expect(activeChats(old,week*2).threads[0].turns).toEqual([])
})

it('keeps the reviewed conversation local to its project and supports reload without duplicate agents',()=>{
  const data=new Map<string,string>()
  const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),
    removeItem:(k:string)=>data.delete(k)}
  vi.stubGlobal('localStorage',storage)
  vi.stubGlobal('sessionStorage',{getItem:(key:string)=>key===conversationKey()?null:data.get(key)??null,
    setItem:storage.setItem,removeItem:vi.fn()})
  vi.stubGlobal('window',new EventTarget())
  storage.setItem(conversationKey(),JSON.stringify({...original,threads:[{...first,updatedAt:Date.now()}]}))
  const complete='Measure latency in minutes. '.repeat(65)+'Keep missing values separate.'
  const plan={digest:'a'.repeat(64),design:{business:'table-analysis',title:'Time',source:'incidents',
    required:['acknowledged'],steps:[{skill:'filter',args:['acknowledged','>','15']}]}}
  preparePipProject(first.id,turn.id,complete,plan)
  vi.stubGlobal('location',new URL(projectUrl('en',first.id),'https://studio.example'))
  expect(projectFromRoute()).toMatchObject({brief:complete,approval:plan})
  expect(location.search).not.toContain('Measure')
  const request=preparePipProject(first.id,turn.id,'Review first 5')
  vi.stubGlobal('location',new URL(projectUrl('en',first.id),'https://studio.example'))
  expect(projectFromRoute()).toEqual(request)
  expect(preparePipProject(first.id,turn.id,'Review first 5')).toEqual(request)
  const converted=new Set([first.id])
  attachProjectChats(converted)
  attachProjectChats(converted)
  expect(projectChat(first.id)).toEqual([{id:turn.id,user:turn.user,reply:turn.reply}])
  expect(storage.getItem(conversationKey())).not.toContain(turn.user)
})
