import {useEffect, useRef, useState} from 'react'
import {employeeSession, scoped, staff} from './employee'
import {request} from './recorder/flow'
import {prepareProject, projectUrl, type Discovery} from './assistant/queryProject'
import {lookup, type Bank} from './bank'
import {messageFor, type Batch, type Draft, type Edit, type Localize, type Mode, type Program, type Revision} from './recorder/learn/contracts'

export type AppView = {
  page:Mode|'canvas'|'workspace'|'assistant'|'agent'
  discovery?:boolean
  workspaceDemo?:'invoice'|'supplier'
  saved?:string
  receipt?:string
  history_run?:boolean
  section?:string
  agent?:string
  draft?:Revision|null
  job?:Revision|null
  batch?:Batch
  edit?:Edit|null
}
type Note = {action:'remember'|'forget';text:string}
type Offer = {ticket:string;title:string;program:Program;count:number;replaces:boolean;phase:string|null}
type Response = {
  reply:string;tools:{name:string;source:string;count:number|null}[]
  memory:Note|null;proposal:Offer|null;discovery?:Discovery|null
}
export type ChatTurn = Response & {id:string;user:string;applied?:boolean;adopted?:Revision;project?:string}
type Thread = {id:string;turns:ChatTurn[]}
type Library = {selected:string;threads:Thread[];notes:string[]}
const blank=():Thread=>({id:crypto.randomUUID(),turns:[]})
function fresh():Library {
  const thread=blank()
  return {selected:thread.id,threads:[thread],notes:[]}
}
export const conversationKey=()=>scoped('atoms.pa.conversations.v1')
const temporary=new Map<string,Library>()
function load(key:string):Library {
  const fallback=temporary.get(key)
  if(fallback)return fallback
  try {
    let raw:string|null
    try{raw=localStorage.getItem(key)}
    catch{raw=sessionStorage.getItem(key)}
    const value=JSON.parse(raw??'null')
    if(value&&Array.isArray(value.threads)&&value.threads.some((x:Thread)=>x.id===value.selected)
       &&value.threads.every((x:Thread)=>typeof x.id==='string'&&Array.isArray(x.turns)
         &&x.turns.every(t=>typeof t.user==='string'&&typeof t.reply==='string'&&Array.isArray(t.tools)))
       &&Array.isArray(value.notes)&&value.notes.every((s:unknown)=>typeof s==='string'))return value
  } catch { /* Keep working without browser storage. */ }
  return fresh()
}

export function historyForModel(turns:ChatTurn[],discovery=false){
  return turns.slice(-12).map(({user,reply,discovery:spec})=>({
    user,assistant:reply.slice(0,2400),...(discovery&&spec?{discovery:spec}:{})
  }))
}

export function useConversation(language:'vi'|'en',t:Localize,view:AppView,
  onAdopt:(draft:Draft)=>void,lock?:(busy:boolean)=>void,bank?:Bank){
  const key=conversationKey()
  const demo=view.page==='workspace'&&view.workspaceDemo
  const [lib,update]=useState(()=>demo?fresh():load(key))
  const [text,write]=useState('')
  const [pending,wait]=useState('')
  const [problem,error]=useState('')
  const [stale,invalidate]=useState(false)
  const [volatile,warn]=useState(false)
  const busy=!!pending
  const abort=useRef<AbortController|undefined>(undefined)
  const thread=lib.threads.find(x=>x.id===lib.selected)!
  const turns=thread.turns
  const input=useRef<HTMLTextAreaElement>(null)
  const feed=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(demo){
      // A page frozen for Back/Forward must not restore the temporary transcript.
      function reset(){
        abort.current?.abort()
        update(fresh());write('');error('');invalidate(false)
      }
      window.addEventListener('pagehide',reset)
      return ()=>window.removeEventListener('pagehide',reset)
    }
    function changed(e:StorageEvent){
      if(e.key!==key)return
      abort.current?.abort()
      update(load(key));write('')
      error(t('Cuộc trò chuyện vừa được cập nhật ở tab khác.','Conversation updated in another tab.'))
    }
    window.addEventListener('storage',changed)
    return ()=>window.removeEventListener('storage',changed)
  },[key,t,demo])
  useEffect(()=>()=>{abort.current?.abort()},[])
  useEffect(()=>{
    const list=feed.current
    // A new conversation starts at the welcome text, even in a short side panel.
    if(list)list.scrollTop=thread.turns.length||pending||problem?list.scrollHeight:0
  },[thread,pending,problem])
  function save(next:Library){
    if(key!==conversationKey())return
    if(demo){update(next);return}
    try {
      localStorage.setItem(key,JSON.stringify(next))
      temporary.delete(key);warn(false)
    } catch {
      temporary.set(key,next)
      try{sessionStorage.setItem(key,JSON.stringify(next))}catch{ /* Memory only */ }
      warn(true)
    }
    update(next)
  }
  function switchTo(next:Library){
    save(next);write('');error('');input.current?.focus()
  }
  function start(){
    const other=lib.threads.find(x=>x.turns.length===0)??blank()
    switchTo({...lib,selected:other.id,threads:[other,...lib.threads.filter(x=>x.id!==other.id)]})
  }
  function discard(){
    if(!confirm(t('Xóa cuộc trò chuyện này? Các ghi nhớ đã lưu vẫn được giữ.','Delete this chat? Saved preferences are kept.')))return
    const rest=lib.threads.filter(x=>x.id!==thread.id)
    if(!rest.length)rest.push(blank())
    switchTo({...lib,selected:rest[0].id,threads:rest})
  }
  function change(turns:ChatTurn[],notes=lib.notes) {
    save({selected:thread.id,notes,threads:[{id:thread.id,turns:turns.slice(-40)},
      ...lib.threads.filter(x=>x.id!==thread.id)]})
  }
  function remember(turn:ChatTurn,yes:boolean){
    const note=turn.memory
    if(!note)return
    const next=lib.notes.filter(n=>n!==note.text)
    if(yes&&note.action==='remember'){
      if(next.length>=12){error(t('Đã đủ 12 ghi nhớ. Xóa một mục trước nhé.','Remove a saved item first. The limit is 12.'));return}
      next.push(note.text)
    }
    change(turns.map(x=>x===turn?{...x,memory:null}:x),yes?next:lib.notes)
    if(yes)error('')
  }
  async function command(action:string,run:(signal:AbortSignal)=>Promise<void>){
    if(abort.current||busy||conversationKey()!==key)return
    const current=new AbortController()
    abort.current=current;wait(action);lock?.(true);error('')
    try{await run(current.signal)}
    catch(e){
      if((e as Error).message==='409')invalidate(true)
      if(!current.signal.aborted)error((e as Error).message==='409'?
        t('Phiên đã đổi hoặc đề xuất hết hạn. Mở lại trang và kiểm tra trước khi thử lại.',
          'Session changed or proposal expired. Reload and review before trying again.'):messageFor(t,e))
    }finally{
      if(abort.current===current){abort.current=undefined;wait('');lock?.(false)}
    }
  }
  function ask(value=text){
    const message=value.trim()
    if(!message||message.length>2000)return
    const role=employeeSession()
    return command('chat',async signal=>{
      const answer=await request<Response>('learn/chat',{
        message,locale:language,view:{...view,role:role?staff[role][language]:'',
          sample:bank&&role?lookup(bank,message,language==='vi')?.slice(0,1400):undefined},
        preferences:demo?[]:lib.notes,history:historyForModel(turns,view.discovery),
      },signal)
      if(signal.aborted||key!==conversationKey())return
      if(demo)answer.memory=null
      change([...turns,{...answer,id:crypto.randomUUID(),user:message}])
      write('')
      requestAnimationFrame(()=>input.current?.focus())
    })
  }
  function openQuery(turn:ChatTurn,brief:string){
    if(!view.discovery||turn.discovery?.stage!=='ready'||turn.project||turn!==turns.at(-1)
      ||busy||abort.current||key!==conversationKey())return
    try{
      const project=prepareProject(brief)
      change(turns.map(item=>item===turn?{...item,project:project.id,
        discovery:{stage:'ready' as const,brief:project.brief,choices:[]}}:item))
      location.assign(projectUrl(language,project.id))
    }catch{
      error(t('Không thể chuyển yêu cầu. Cho phép lưu dữ liệu trang web rồi thử lại.',
        'Could not transfer this brief. Allow site storage and try again.'))
    }
  }
  function adopt(turn:ChatTurn){
    const proposal=turn.proposal
    if(!proposal)return
    return command('adopt',async signal=>{
      const draft=await request<Draft>('learn/adopt',{ticket:proposal.ticket},signal)
      if(signal.aborted||key!==conversationKey())return
      change(turns.map(item=>item===turn?{...item,proposal:null,applied:true,adopted:{id:draft.id,version:draft.version}}:item))
      onAdopt(draft)
    })
  }
  return {lib,thread,turns,text,write,input,feed,start,discard,remember,ask,adopt,openQuery,busy,pending,problem,volatile,stale,
    choose:(selected:string)=>switchTo({...lib,selected}),
    forget:(value:string)=>save({...lib,notes:lib.notes.filter(n=>n!==value)}),
    dismiss:(turn:ChatTurn)=>change(turns.map(x=>x===turn?{...x,proposal:null}:x)),
    cancel:()=>{if(pending==='chat')abort.current?.abort()}}
}
