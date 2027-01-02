import {useEffect, useRef, useState, useSyncExternalStore, type SetStateAction} from 'react'
import {employeeSession, googleName, scoped, staff} from './employee'
import {PromptDrafts} from './assistant/promptDrafts'
import {request} from './recorder/flow'
import {browserInventory} from './recorder/learn/browserBridge'
import type {ExecutionPlan} from './assistant/execution'
import {maskLocal,protectedHistory} from './supplier/privacy'
import {planningRecipes} from './assistant/recipeLibrary'
import {studioContext,useReferences,type AttachmentLabel} from './assistant/references'
import type {Assessment} from './assistant/Intake'
import {exchanges,recentHistory,replyChars} from './assistant/history'
import {briefLimit,finishTransfer,preparePipProject, projectUrl, type Discovery, type PipRequest, type TableReview} from './assistant/queryProject'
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
  memory:Note|null;proposal:Offer|null;discovery?:Discovery|null;assessment?:Assessment;fileKey?:string;resume?:string;lookup?:string
}
export type ChatTurn = Response & {id:string;user:string;attachments?:AttachmentLabel[];applied?:boolean;adopted?:Revision;project?:string;skillRejected?:boolean}
type Thread = {id:string;turns:ChatTurn[];updatedAt:number;summary?:string}
type Library = {selected:string;threads:Thread[];notes:string[]}
const week=7*24*60*60*1000
const blank=():Thread=>({id:crypto.randomUUID(),turns:[],updatedAt:Date.now()})
function fresh():Library {
  const thread=blank()
  return {selected:thread.id,threads:[thread],notes:[]}
}
export const conversationKey=()=>scoped('atoms.pa.conversations.v1')
const temporary=new Map<string,Library>()
function store(key:string,next:Library){
  const clean=protectedHistory(next)
  const json=JSON.stringify(clean)
  try {
    localStorage.setItem(key,json)
    temporary.delete(key)
    try{sessionStorage.removeItem(key)}catch{ /* Storage partition unavailable. */ }
    return true
  }catch{
    temporary.set(key,clean)
    try{sessionStorage.setItem(key,json)}catch{ /* Memory only. */ }
    return false
  }
}

function retain(value:Library,threads:Thread[]){
  if(threads.some(thread=>thread.id===value.selected))return {...value,threads}
  const next=threads.find(thread=>!thread.turns.length)??blank()
  return {...value,selected:next.id,threads:[next,...threads.filter(thread=>thread!==next)]}
}

export function activeChats(value:Library,now=Date.now()){
  const dated=value.threads.map(thread=>Number.isFinite(thread.updatedAt)?thread:{...thread,updatedAt:now})
  const active=dated.filter(thread=>!thread.turns.length||thread.updatedAt+week>now)
  if(active.length===value.threads.length&&active.every((thread,i)=>thread===value.threads[i]))return value
  return retain(value,active)
}

function load(key:string):Library {
  try {
    let value=temporary.get(key)
    if(!value){
      let raw:string|null
      try{raw=localStorage.getItem(key)}
      catch{raw=sessionStorage.getItem(key)}
      value=JSON.parse(raw??'null')
    }
    if(value&&Array.isArray(value.threads)&&value.threads.some((x:Thread)=>x.id===value.selected)
       &&value.threads.every((x:Thread)=>typeof x.id==='string'&&Array.isArray(x.turns)
         &&x.turns.every(t=>typeof t.user==='string'&&typeof t.reply==='string'&&Array.isArray(t.tools)))
       &&Array.isArray(value.notes)&&value.notes.every((s:unknown)=>typeof s==='string')){
      const active=protectedHistory(activeChats(value))
      // Upgrade old locally saved transcripts, without a storage-event loop across tabs.
      if(JSON.stringify(active)!==JSON.stringify(value))store(key,active)
      return active
    }
  } catch { /* Keep working without browser storage. */ }
  return fresh()
}

type Exchange=Pick<ChatTurn,'user'|'reply'|'id'>&{summary?:string}
const projectKey=(id:string)=>scoped('atoms.pip.project.'+id)
export function projectChat(id:string):Exchange[]{
  try {
    const saved=JSON.parse(localStorage.getItem(projectKey(id))??'null')
    if(Array.isArray(saved)&&saved.every(m=>typeof m.user==='string'&&typeof m.reply==='string')){
      const clean=protectedHistory(saved)
      if(JSON.stringify(clean)!==JSON.stringify(saved))localStorage.setItem(projectKey(id),JSON.stringify(clean))
      return clean
    }
  }catch{ /* The private introduction is optional on another device. */ }
  return load(conversationKey()).threads.find(thread=>thread.id===id)?.turns??[]
}
export function removeProjectChat(id:string){
  try{localStorage.removeItem(projectKey(id))}catch{ /* Device storage blocked. */ }
}

// A 409 invalidates the approval, not the person's brief. Drop the tab transfer as
// well, so refreshing Canvas cannot replay the stale write. Never replace a later
// turn or a preview obtained in a different tab.
export function retirePreview(request:PipRequest){
  finishTransfer(request.id,request)
  const key=conversationKey()
  const library=load(key)
  const thread=library.threads.find(item=>item.id===request.id)
  const turn=thread?.turns.at(-1)
  if(!thread||!turn||turn.project||turn.id!==request.turn||turn.discovery?.stage!=='ready'
    ||turn.discovery.ticket!==request.ticket)return false
  turn.discovery={stage:'ready',brief:turn.discovery.brief,choices:[]}
  delete turn.assessment
  store(key,{...library,selected:thread.id})
  window.dispatchEvent(new Event('pip:preview-expired'))
  return true
}

export function currentPreview(request:PipRequest){
  const turn=load(conversationKey()).threads.find(item=>item.id===request.id)?.turns.at(-1)
  return !!request.ticket&&turn?.id===request.turn&&!turn.project&&turn.discovery?.stage==='ready'
    &&turn.discovery.ticket===request.ticket&&turn.discovery.brief===request.brief
}

export function attachProjectChats(ids:Set<string>){
  const key=conversationKey()
  const lib=load(key)
  const remaining=lib.threads.filter(thread=>{
    const id=thread.turns.find(turn=>turn.project)?.project??thread.id
    if(!ids.has(id)||!thread.turns.length)return true
    try {
      const messages=thread.turns.map(({id,user,reply},i)=>({id,user,reply,summary:i?undefined:thread.summary}))
      localStorage.setItem(projectKey(id),JSON.stringify(messages))
      return false
    }catch{return true}
  })
  if(remaining.length!==lib.threads.length){
    store(key,retain(lib,remaining))
    window.dispatchEvent(new Event('pip:history'))
  }
}

// Reconcile on startup and wake as well as while Studio stays open in the background.
export function watchChatExpiry(){
  const key=conversationKey()
  let timer:number
  function sweep(){
    window.clearTimeout(timer)
    const times=load(key).threads.filter(thread=>thread.turns.length).map(thread=>thread.updatedAt+week)
    if(times.length)timer=window.setTimeout(sweep,Math.max(1,Math.min(week,Math.min(...times)-Date.now())))
    window.dispatchEvent(new Event('pip:history'))
  }
  sweep()
  const external=(event:StorageEvent)=>{if(event.key===key)sweep()}
  window.addEventListener('storage',external)
  window.addEventListener('pip:activity',sweep)
  window.addEventListener('pageshow',sweep)
  document.addEventListener('visibilitychange',sweep)
  return ()=>{
    window.clearTimeout(timer)
    window.removeEventListener('storage',external)
    window.removeEventListener('pip:activity',sweep)
    window.removeEventListener('pageshow',sweep)
    document.removeEventListener('visibilitychange',sweep)
  }
}

// Matches MESSAGE in domain/conversation.py.
export const messageLimit = briefLimit

// Compact older user decisions, keeping the initial goal and the latest corrections.
// Scoped to this private thread. Never put pre-creation history in shared session writes.
export function summarizeMemory(earlier:string, messages:string[]){
  const items=[...maskLocal(earlier).split('\n'),...messages.map(m=>maskLocal(m).replace(/\s+/g,' ').trim().slice(0,180))]
    .filter(Boolean)
  return (items.length>12?[items[0],...items.slice(-11)]:items).join('\n').slice(0,2400)
}

export function projectMemory(id:string){
  return projectChat(id)[0]?.summary??load(conversationKey()).threads.find(t=>t.id===id)?.summary??''
}


export function historyForModel(turns:ChatTurn[],discovery=false){
  const history=turns.slice(-exchanges).map(({user,reply,discovery:spec})=>({
    user,assistant:reply.slice(0,replyChars),
    ...(discovery&&spec?{discovery:{stage:spec.stage,brief:spec.brief,choices:spec.choices}}:{})
  }))
  return recentHistory(history,exchanges)
}

export function useConversation(language:'vi'|'en',t:Localize,view:AppView,
  onAdopt:(draft:Draft)=>void,lock?:(busy:boolean)=>void,bank?:Bank,sessionDrafts?:PromptDrafts){
  const key=conversationKey()
  const demo=view.page==='workspace'&&view.workspaceDemo
  const [lib,update]=useState(()=>demo?fresh():load(key))
  const [localDrafts]=useState(()=>new PromptDrafts())
  const drafts=sessionDrafts??localDrafts
  const [pending,wait]=useState('')
  const [outgoing,setOutgoing]=useState('')
  const [problem,error]=useState('')
  const [stale,invalidate]=useState(false)
  const [volatile,warn]=useState(false)
  const abort=useRef<AbortController|undefined>(undefined)
  const thread=lib.threads.find(x=>x.id===lib.selected)!
  const turns=thread.turns
  const profile=googleName()
  const draftKey=(item:Thread)=>JSON.stringify([key,profile,item.turns.length?item.id:null])
  const draftFor=(item:Thread)=>drafts.read(draftKey(item))
  const text=useSyncExternalStore(drafts.subscribe,()=>draftFor(thread))
  const write=(value:SetStateAction<string>)=>drafts.write(draftKey(thread),value)
  const files=useReferences(key+':'+thread.id,t,thread.id)
  const busy=!!pending||!!files.loading
  const input=useRef<HTMLTextAreaElement>(null)
  const feed=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(demo){
      // A page frozen for Back/Forward must not restore the temporary transcript.
      function reset(){
        abort.current?.abort()
        update(fresh());drafts.clear();error('');invalidate(false)
      }
      window.addEventListener('pagehide',reset)
      return ()=>window.removeEventListener('pagehide',reset)
    }
    function refresh(){
      update(old=>{
        const latest=load(key)
        return old.threads.some(x=>x.turns.length&&!latest.threads.some(y=>x.id===y.id))?latest:old
      })
    }
    function changed(e:StorageEvent){
      if(e.key!==key)return
      abort.current?.abort()
      update(load(key))
      error(t('Cuộc trò chuyện vừa được cập nhật ở tab khác.','Conversation updated in another tab.'))
    }
    function expired(){update(load(key))}
    window.addEventListener('storage',changed)
    window.addEventListener('pip:history',refresh)
    window.addEventListener('pip:preview-expired',expired)
    return ()=>{
      window.removeEventListener('storage',changed)
      window.removeEventListener('pip:history',refresh)
      window.removeEventListener('pip:preview-expired',expired)
    }
  },[key,t,demo,drafts])
  useEffect(()=>()=>{abort.current?.abort()},[])
  useEffect(()=>{
    const list=feed.current
    // A new conversation starts at the welcome text, even in a short side panel.
    if(!list)return
    list.scrollTop=thread.turns.length||pending||problem?list.scrollHeight:0
    // On short screens keep the first suggested reply in view ahead of the secondary actions.
    if(!pending&&!problem&&thread.turns.at(-1)?.discovery?.stage==='clarify'){
      list.querySelector('.pa-answers :is(a,button)')?.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  },[thread,pending,problem])
  function save(next:Library){
    if(key!==conversationKey())return
    if(demo){update(next);return}
    const current=activeChats(next)
    warn(!store(key,current))
    update(current)
    window.dispatchEvent(new Event('pip:activity'))
  }
  function switchTo(next:Library){
    files.clear()
    save(next);error('');input.current?.focus()
  }
  function start(starter=''){
    const other=lib.threads.find(x=>x.turns.length===0)??blank()
    const unsent=draftFor(other)
    if(unsent.trim()&&unsent!==starter&&!confirm(t(
      'Bỏ yêu cầu chưa gửi trong cuộc trò chuyện mới?', 'Discard the unsent prompt in your new chat?')))return false
    drafts.write(draftKey(other),starter)
    switchTo({...lib,selected:other.id,threads:[other,...lib.threads.filter(x=>x.id!==other.id)]})
    return true
  }
  function discard(){
    if(!confirm(t('Xóa cuộc trò chuyện này? Các ghi nhớ đã lưu vẫn được giữ.','Delete this chat? Saved preferences are kept.')))return
    write('')
    const rest=lib.threads.filter(x=>x.id!==thread.id)
    if(!rest.length)rest.push(blank())
    switchTo({...lib,selected:rest[0].id,threads:rest})
  }
  function change(turns:ChatTurn[],notes=lib.notes) {
    save({selected:thread.id,notes,threads:[{id:thread.id,turns:turns.slice(-200),updatedAt:Date.now(),
      summary:summarizeMemory(thread.summary??'',turns.slice(0,-200).map(t=>t.user))},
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
  async function command(action:string,run:(signal:AbortSignal)=>Promise<void>,reviewed?:ChatTurn){
    if(abort.current||busy||conversationKey()!==key)return
    const current=new AbortController()
    abort.current=current;wait(action);lock?.(true);error('')
    try{await run(current.signal)}
    catch(e){
      if(current.signal.aborted||key!==conversationKey())return
      if((e as Error).message==='409'){
        if(reviewed?.discovery&&retirePreview({id:thread.id,turn:reviewed.id,
          brief:reviewed.discovery.brief,ticket:reviewed.discovery.ticket}))return
        const last=turns.at(-1)
        if(action==='chat'&&last?.assessment?.conflict){
          change(turns.map(item=>item===last?{...item,assessment:undefined,discovery:null}:item))
          error(t('Lựa chọn đã hết hạn. Gửi lại yêu cầu để kiểm tra nguồn hiện tại.',
            'This choice expired. Resend your request to check the current sources.'))
          return
        }
        invalidate(true)
      }
      if(!current.signal.aborted)error((e as Error).message==='409'?
        t('Phiên đã đổi hoặc đề xuất hết hạn. Mở lại trang và kiểm tra trước khi thử lại.',
          'Session changed or proposal expired. Reload and review before trying again.'):messageFor(t,e))
    }finally{
      if(abort.current===current){abort.current=undefined;wait('');lock?.(false)}
    }
  }
  async function preview(brief:string,assessment:string,signal:AbortSignal){
    const input_reports=!!employeeSession()
    const {device}=await browserInventory()
    const result=await request<{ticket:string;review?:TableReview;execution?:ExecutionPlan}|{clarify:string}>('learn/project/preview',{
      brief:maskLocal(brief.trim()),language,input_reports,assessment,...planningRecipes(),device,
    },signal)
    if('clarify' in result)return result
    return {ticket:result.ticket,review:result.review,execution:result.execution,language,expires:Date.now()+29*60*1000}
  }
  function ask(value=text){
    const message=value.trim()||(files.pending.length?t('Tóm tắt nội dung tệp đính kèm giúp mình.','Summarize the attached files.'):'')
    if(!message||message.length>messageLimit||files.loading)return
    const role=employeeSession()
    return command('chat',async signal=>{
      setOutgoing(maskLocal(message))
      const [agent,inventory]=view.discovery?await Promise.all([studioContext(),browserInventory()]):[view.agent,undefined]
      if(signal.aborted||key!==conversationKey())return
      const history=historyForModel(turns,view.discovery)
      const last=turns.at(-1)
      const question=last?.fileKey===files.key?last.assessment?.conflict:undefined
      const {protected_message,...incoming}=await request<Response & {protected_message?:string}>('learn/chat',{
        message,locale:language,thread:thread.id,...(view.discovery?{input_reports:!!role,references:files.payload,
          decision_version:2,...inventory,...planningRecipes(),
          resolution:question?.schemaVersion===1?{conflictId:question.conflictId,evidenceDigest:question.evidenceDigest}:undefined}:{}),
        view:{...view,agent,role:role?staff[role][language]:'',
          sample:bank&&role?lookup(bank,message,language==='vi')?.slice(0,1400):undefined},
        preferences:demo?[]:lib.notes,history,
        memory_summary:demo?'':summarizeMemory(thread.summary??'',turns.slice(0,turns.length-history.length).map(t=>t.user)),
      },signal)
      if(signal.aborted||key!==conversationKey())return
      // Mask chat before attaching a signed Factory preview. Its code must match the digest.
      const answer=protectedHistory(incoming)
      if(view.discovery&&answer.discovery?.stage==='ready'){
        if(!answer.assessment?.id||answer.assessment.blockers.length)throw Error('INVALID_PROPOSAL')
        wait('factory')
        const offer=await preview(answer.discovery.brief,answer.assessment.id,signal)
        if(signal.aborted||key!==conversationKey())return
        if('clarify' in offer){
          answer.discovery={stage:'clarify',brief:'',choices:[]}
          answer.reply=offer.clarify
          delete answer.assessment
        }else answer.discovery={...answer.discovery,...offer}
      }
      if(demo)answer.memory=null
      change([...turns,{...answer,id:crypto.randomUUID(),user:maskLocal(protected_message??message),fileKey:files.key,
        attachments:files.pending.length?protectedHistory(files.pending):undefined}])
      files.sent()
      if(value===text)write('')
      requestAnimationFrame(()=>{
        if(!feed.current?.contains(document.activeElement))input.current?.focus()
      })
    })
  }
  function createAgent(turn:ChatTurn,brief:string,open?:(project:PipRequest)=>void){
    if(!view.discovery||turn.discovery?.stage!=='ready'||turn.project||turn!==turns.at(-1)
      ||busy||abort.current||key!==conversationKey())return
    const {ticket,expires,language:locale}=turn.discovery
    if(!ticket||!expires||expires<=Date.now()||locale!==language||brief.trim()!==turn.discovery.brief
      ||(turn.fileKey??'')!==files.key)return ask(brief)
    if(turn.discovery.execution){
      return command('save',async signal=>{
        const {device}=await browserInventory()
        const saved=await request<{execution:{id:string}}>('learn/project',{
          project:turn.id,ticket,language,input_reports:!!employeeSession(),brief:maskLocal(brief.trim()),device,...planningRecipes(),
        },signal)
        if(signal.aborted||key!==conversationKey())return
        change(turns.map(x=>x!==turn?x:{...x,discovery:null,assessment:undefined,resume:saved.execution.id,
          reply:t('Mình đã lưu agent. Bạn có thể chạy ngay hoặc mở lại từ Agent của tôi.',
                  'Agent saved. Run it here or reopen it from My agents.')}))
        window.dispatchEvent(new Event('atoms:workflows'))
      },turn)
    }
    if(turn.discovery.review?.generated){
      if(brief.trim()!==turn.discovery.brief)return
      return decideSkill(turn,'approve',()=>transfer(turn,brief,open))
    }
    transfer(turn,brief,open)
  }
  function decideSkill(turn:ChatTurn,decision:'approve'|'reject',after:()=>void){
    const review=turn.discovery?.review
    const skill=review?.generated
    if(!review||!skill||turn!==turns.at(-1))return
    return command('skill',async signal=>{
      await request('learn/skills/decision',{id:skill.id,digest:review.approval.digest,decision},signal)
      if(!signal.aborted&&key===conversationKey())after()
    },turn)
  }
  function rejectSkill(turn:ChatTurn){
    return decideSkill(turn,'reject',()=>change(turns.map(x=>x===turn?{...x,discovery:null,skillRejected:true}:x)))
  }
  function transfer(turn:ChatTurn,brief:string,open?:(project:PipRequest)=>void){
    if(!turn.discovery)return
    try{
      const project=preparePipProject(thread.id,turn.id,brief,turn.discovery.ticket)
      change(turns.map(item=>item.id===turn.id?{...item,
        discovery:{...turn.discovery,stage:'ready' as const,brief:project.brief,choices:[]}}:item))
      if(open)open(project)
      else location.assign(projectUrl(language,project.id))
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
  return {lib,thread,turns,text,write,draftFor,input,feed,files,start,discard,remember,ask,adopt,createAgent,rejectSkill,busy,pending,outgoing,problem,volatile,stale,
    choose:(selected:string)=>switchTo({...lib,selected}),
    forget:(value:string)=>save({...lib,notes:lib.notes.filter(n=>n!==value)}),
    dismiss:(turn:ChatTurn)=>change(turns.map(x=>x===turn?{...x,proposal:null}:x)),
    cancel:()=>{if(pending==='chat'||pending==='factory')abort.current?.abort()}}
}
