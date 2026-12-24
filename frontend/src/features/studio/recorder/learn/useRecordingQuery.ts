import {useEffect, useRef, useState} from 'react'
import type {QueryProject} from '../../assistant/queryProject'
import {useLanguage} from '../../language'
import {request} from '../flow'
import {messageFor,revision,type Catalog,type Context,type Batch,type Edit,type Workflow} from './contracts'

// A Query project owns a revision, never raw instructions from a URL. Submission is idempotent on reload.
export function useRecordingQuery(project:QueryProject|undefined, selected:string){
  const {t}=useLanguage()
  const [job,setJob]=useState<Workflow>()
  const [catalog,setCatalog]=useState<Catalog>()
  const [selection,selectResult]=useState<{batch:Batch;edit?:Edit}>({batch:'changed'})
  const [pending,setPending]=useState(false)
  const [error,fail]=useState('')
  const [attempt,reload]=useState(0)
  const requestRef=useRef<AbortController|null>(null)
  const active=project?.recording&&project.id===selected?project:undefined
  useEffect(()=>{
    if(!active?.recording)return
    const controller=new AbortController()
    const {draft,job:previous,digest}=active.recording
    const signal=controller.signal
    setPending(true)
    setJob(undefined)
    fail('')
    void (async()=>{
      const {catalog}=await request<Context>('learn/context',undefined,signal)
      const current=await request<Workflow>('learn/submit',{draft,job:previous,project:{id:active.id,digest}},signal)
      if(current.trace.project!==active.id||current.spec.digest!==digest)throw Error('409')
      if(signal.aborted)return
      setCatalog(catalog)
      setJob(current)
      selectResult({batch:current.result?.code??'changed',edit:current.result?.edit})
    })().catch(e=>{if(!signal.aborted)fail((e as Error).message)}).finally(()=>{
      if(!signal.aborted)setPending(false)
    })
    return ()=>{
      controller.abort()
      requestRef.current?.abort()
      requestRef.current=null
    }
  },[active,attempt])
  async function update(path:'advance'|'run',body:object){
    if(!job||requestRef.current||pending)return
    const controller=new AbortController()
    requestRef.current=controller
    setPending(true)
    fail('')
    try{
      const next=await request<Workflow>('learn/'+path,{job:revision(job),...body},controller.signal)
      if(next.id!==job.id||next.spec.digest!==job.spec.digest)throw Error('409')
      if(!controller.signal.aborted)setJob(next)
    }catch(e){
      if(!controller.signal.aborted)fail((e as Error).message)
    }finally{
      if(!controller.signal.aborted){requestRef.current=null;setPending(false)}
    }
  }
  if(!active)return
  return {id:active.id,brief:active.brief,job,catalog,selection,selectResult,busy:pending,
    error:error?messageFor(t,new Error(error)):'',retry:()=>reload(n=>n+1),
    advance:(action:string)=>void update('advance',{action}),run:(batch:Batch,edit?:Edit)=>void update('run',{batch,edit})}
}

export type RecordingQuery=NonNullable<ReturnType<typeof useRecordingQuery>>
