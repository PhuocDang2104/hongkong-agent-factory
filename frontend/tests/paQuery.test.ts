import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {briefLimit, finishTransfer, prepareProject, projectFromRoute, projectUrl} from '../src/features/studio/assistant/queryProject'
import {historyForModel, type ChatTurn} from '../src/features/studio/conversation'
import {sessionKey} from '../src/features/studio/employee'

describe('personal chat to Studio Query',()=>{
  const storage=new Map<string,string>()
  beforeEach(()=>{
    storage.clear()
    vi.stubGlobal('sessionStorage',{
      getItem:(k:string)=>storage.get(k)??null,
      setItem:(k:string,v:string)=>storage.set(k,v),
      removeItem:(k:string)=>storage.delete(k)
    })
  })
  afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()})
  function visit(id:string){
    const url=projectUrl('vi',id)
    vi.stubGlobal('location',new URL(url,'https://studio.example'))
    return projectFromRoute()
  }
  it('carries only a reviewed brief in this tab and employee scope',()=>{
    const payload=prepareProject('  Create a table for supplier@example.com  ')
    expect(payload.brief).toBe('Create a table for [email]')
    expect(projectUrl('vi',payload.id)).not.toContain('supplier')
    expect(visit(payload.id)).toEqual(payload)
    storage.set(sessionKey,'an.tm@acb.example')
    expect(visit(payload.id)).toEqual({id:payload.id})
    storage.delete(sessionKey)
    finishTransfer(payload.id)
    expect(visit(payload.id)).toEqual({id:payload.id})
  })
  it('never accepts an URL as a prompt or replays a stale project',()=>{
    vi.useFakeTimers()
    const a=prepareProject('First'), b=prepareProject('Second')
    expect(visit('invalid&prompt=delete')).toBeUndefined()
    expect(visit(a.id)).toEqual({id:a.id})
    finishTransfer(a.id)
    expect(visit(b.id)).toEqual(b)
    vi.advanceTimersByTime(31*60*1000)
    expect(visit(b.id)).toEqual({id:b.id})
    expect(()=>prepareProject('  ')).toThrow()
    expect(()=>prepareProject('a'.repeat(briefLimit+1))).toThrow()
    const long=prepareProject('a'.repeat(briefLimit))
    expect(visit(long.id)).toEqual(long)
  })
  it('keeps suggestions with the correct personal chat and out of other views',()=>{
    const discovery={stage:'clarify' as const,brief:'',choices:['Manual','Daily']}
    const turn:ChatTurn={user:'Create an agent',reply:'When?',tools:[],id:'one',discovery,memory:null,proposal:null}
    expect(historyForModel([turn],true)[0]).toEqual({user:turn.user,assistant:turn.reply,discovery})
    expect(historyForModel([turn])[0]).toEqual({user:turn.user,assistant:turn.reply})
  })
})
