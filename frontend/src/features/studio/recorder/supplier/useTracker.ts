import {useRef, useState} from 'react'
import {useLanguage} from '../../language'
import {request} from '../flow'
import type {DemoSession} from './types'

type Action='preview'|'run'|'review'|'approve'|'reject'|'send'
type Operation={action:Action;id?:string;body?:string}|{action:'extend';reminderDays:number}

export function useTracker(){
  const {language,t}=useLanguage()
  const [room]=useState(()=>crypto.randomUUID())
  const [session,update]=useState<DemoSession>()
  const [busy,lock]=useState(false)
  const [error,fail]=useState('')
  const pending=useRef<{retry:()=>void}|null>(null)
  const sending=useRef(false)

  function issue(command:Operation,after?:(next:DemoSession)=>void){
    if(pending.current||sending.current)return
    const payload={room,language:session?.tracker.config.language??language,revision:session?.tracker.revision??0,runId:session?.tracker.runId??'',
      mutation:crypto.randomUUID(),...command}
    // Re-send exactly the last mutation on a dropped response. Never send the next approval twice.
    async function send(){
      if(sending.current)return
      sending.current=true
      fail('')
      lock(true)
      try{
        const next=await request<DemoSession>('learn/supplier/command',payload)
        pending.current=null
        update(next)
        after?.(next)
      }catch(e){
        const stale=e instanceof Error&&['409','422'].includes(e.message)
        if(stale)pending.current=null
        fail(stale?t('Phiên không còn khớp. Hãy bắt đầu lại.','This session is no longer current. Restart the demo.'):
          t('Chưa nhận được kết quả. Hãy thử lại.','No response yet. Try again.'))
      }finally{
        sending.current=false
        lock(false)
      }
    }
    pending.current={retry:send}
    void send()
  }
  return {session,issue,busy,error,retry:pending.current?.retry}
}
