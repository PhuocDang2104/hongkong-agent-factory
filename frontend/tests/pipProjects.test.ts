import { afterEach, expect, it, vi } from 'vitest'
import { activeChats, attachProjectChats, conversationKey, currentPreview, projectChat, retirePreview } from '../src/features/studio/conversation'
import { preparePipProject, projectFromRoute, projectUrl, resolveCanvasRoute } from '../src/features/studio/assistant/queryProject'

it('reloads only permitted projects and never treats an existing title or ID as a transfer',()=>{
  const id=crypto.randomUUID()
  const storage=new Map<string,string>()
  vi.stubGlobal('sessionStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)})
  const project=preparePipProject(id,'turn','Create a table',crypto.randomUUID())
  const visit=(key:string)=>vi.stubGlobal('location',new URL(projectUrl('en',key),'https://studio.example'))
  visit('desk-shipping_west')
  expect(resolveCanvasRoute(['desk-shipping_west'])).toEqual({kind:'existing',id:'desk-shipping_west'})
  expect(resolveCanvasRoute([])).toEqual({kind:'unavailable'})
  visit(id)
  expect(resolveCanvasRoute([])).toEqual({kind:'transfer',project})
  expect(resolveCanvasRoute([id])).toEqual({kind:'existing',id})
  storage.clear()
  expect(resolveCanvasRoute([])).toEqual({kind:'unavailable'})
  vi.stubGlobal('location',new URL('https://studio.example/?view=canvas'))
  expect(resolveCanvasRoute([])).toEqual({kind:'blank'})
  vi.stubGlobal('location',new URL('https://studio.example/?project=bad&project=other'))
  expect(resolveCanvasRoute(['bad','other'])).toEqual({kind:'unavailable'})
})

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
  const ticket=crypto.randomUUID()
  preparePipProject(first.id,turn.id,complete,ticket)
  vi.stubGlobal('location',new URL(projectUrl('en',first.id),'https://studio.example'))
  expect(projectFromRoute()).toMatchObject({brief:complete,ticket})
  expect(projectFromRoute()).not.toHaveProperty('approval')
  expect(location.search).not.toContain(ticket)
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

it('revokes a stale write on refresh, preserving the original brief and requiring another approval',()=>{
  const storage=()=>{
    const data=new Map<string,string>()
    return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)}
  }
  vi.stubGlobal('localStorage',storage())
  vi.stubGlobal('sessionStorage',storage())
  vi.stubGlobal('window',new EventTarget())
  vi.stubGlobal('location',new URL(projectUrl('en',first.id),'https://studio.example'))
  const brief='Keep missing amounts separate. Use the sample order table.'
  function review(id:string){
    const ticket=crypto.randomUUID()
    const ready={...turn,id,assessment:{id:crypto.randomUUID()},discovery:{stage:'ready',brief,ticket,
      choices:[],expires:Date.now()+900000,language:'en',review:{generated:{id:'old'}}}}
    localStorage.setItem(conversationKey(),JSON.stringify({...original,threads:[{...first,updatedAt:Date.now(),turns:[ready]}]}))
    return preparePipProject(first.id,id,brief,ticket)
  }
  const originalRequest=review('initial')
  expect(currentPreview(originalRequest)).toBe(true)
  expect(currentPreview({...originalRequest,brief:'Not confirmed'})).toBe(false)
  expect(retirePreview(originalRequest)).toBe(true)
  expect(currentPreview(originalRequest)).toBe(false)
  expect(projectFromRoute()).toEqual({id:first.id})
  const recovered=JSON.parse(localStorage.getItem(conversationKey())!).threads[0].turns[0]
  expect(recovered.discovery).toEqual({stage:'ready',brief,choices:[]})
  expect(recovered).not.toHaveProperty('assessment')
  const updated=review('later')
  expect(retirePreview(originalRequest)).toBe(false)
  expect(currentPreview(updated)).toBe(true)
  expect(projectFromRoute()).toEqual(updated)
})
